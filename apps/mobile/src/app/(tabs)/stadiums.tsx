import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { Search } from 'lucide-react-native';
import { AppHeader } from '@/components/AppHeader';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { EmptyState } from '@/components/ui/EmptyState';
import { Display } from '@/components/ui/Type';
import { useExperiences, useFanScores, useVenues } from '@/api/queries';
import { matchExperienceForVenue } from '@/lib/experienceMatch';
import { acquireAnchor, cityKey, haversineMiles, loadAnchor, useCityCoords, type Anchor } from '@/lib/geo';
import { cardImg } from '@/api/config';
import { cn } from '@/lib/cn';
import { Image } from '@/theme/styled';
import { score1 } from '@/lib/format';
import { LEAGUE_LABEL, PRO_LEAGUES, type League, type Venue } from '@/api/types';
import { useDismissKeyboardOnBlur } from '@/lib/useDismissKeyboardOnBlur';

// FlashList is not a NativeWind interop target, so its content padding is a
// StyleSheet rather than a contentContainerClassName.
const styles = StyleSheet.create({ listContent: { paddingHorizontal: 10, paddingBottom: 28 } });

const SCORE_PILL = 'flex-row items-center gap-1 rounded-full';
const HERO_META = 'font-body-semi text-[11px] mt-2';

// ↔ web src/routes/venues.tsx — the EVERY VENUE explore page: dark hero with
// search, league tally chips (counts), conference sub-filter for the college
// sports, and the same three sorts — Top rated (Snapback expert score from
// experiences.json), Near you (device fix + city-centroid haversine), A–Z.
// Deliberately NOT a checklist surface: punching lives at /checklist.

const CHIP_LEAGUES: League[] = [...PRO_LEAGUES, 'college-football', 'college-basketball'];

const hasLeague = (v: Venue, l: League) => v.teams.some(t => t.league === l);
const leagueTags = (v: Venue) => [...new Set(v.teams.map(t => LEAGUE_LABEL[t.league]))].join(' · ');
// Dedupe tenants by team id for DISPLAY — a school playing two sports at one
// building is listed once per league in the data but shows once on the card.
const uniqTeams = (v: Venue) => [...new Map(v.teams.map(t => [t.id, t])).values()];

function matches(v: Venue, needle: string): boolean {
  if (v.name.toLowerCase().includes(needle)) return true;
  if ((v.city ?? '').toLowerCase().includes(needle)) return true;
  if ((v.state ?? '').toLowerCase().includes(needle)) return true;
  return v.teams.some(t => t.displayName.toLowerCase().includes(needle) || t.abbr.toLowerCase().includes(needle));
}

// The web's white brutalist tally chip: Anton count + league label, brand when active.
function CountChip({
  count,
  label,
  active,
  onPress,
}: {
  count?: number;
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className={cn(
        'flex-row items-center gap-1.5 rounded-[6px] border-2 border-ink-soft px-3 py-[7px] shadow-punch',
        active ? 'bg-brand' : 'bg-white'
      )}
    >
      {count != null && <Text className="font-display text-[15px] text-ink">{count}</Text>}
      <Text className="font-body-bold text-[12px] uppercase tracking-[.4px] text-ink-soft">{label}</Text>
    </Pressable>
  );
}

// The web's smaller flat secondary chip (conference + sort rows).
function SubChip({ text, active, onPress }: { text: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      className={cn('rounded-[6px] border-2 border-ink-soft px-[11px] py-1.5', active ? 'bg-brand' : 'bg-white')}
    >
      <Text className="font-body-bold text-[11px] uppercase tracking-[.3px] text-ink-soft">{text}</Text>
    </Pressable>
  );
}

function VenueCard({ venue, expert, fan }: { venue: Venue; expert?: number; fan?: { score: number; count: number } }) {
  const teams = uniqTeams(venue);
  const tags = leagueTags(venue);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/venue/[id]', params: { id: venue.id } })}
      className="m-1.5 flex-1"
    >
      <View className="overflow-hidden rounded-[10px] border-2 border-ink bg-cream shadow-punch">
        <View>
          <Image
            source={{ uri: cardImg(venue.image) }}
            className="h-[88px] w-full bg-[#101010]"
            contentFit="cover"
            cachePolicy="disk"
          />
          {tags ? (
            <View className="absolute left-1.5 top-1.5 rounded-[3px] bg-brand px-1.5 py-0.5 shadow-[2px_2px_0_0_#000]">
              <Text className="font-body-x text-[8.5px] uppercase tracking-[.5px] text-[#111]">{tags}</Text>
            </View>
          ) : null}
        </View>
        <View className="gap-1 p-2">
          <Text numberOfLines={1} className="font-body-x text-[11px] uppercase text-ink">
            {venue.name}
          </Text>
          <Text numberOfLines={1} className="font-body text-[10.5px] text-muted">
            {[venue.city, venue.state].filter(Boolean).join(', ')}
          </Text>
          {teams.length > 0 && (
            <View className="flex-row items-center gap-[5px]">
              {teams.slice(0, 3).map(t => (
                <TeamLogo key={t.id} uri={t.logo} abbr={t.abbr} size={15} />
              ))}
              <Text numberOfLines={1} className="shrink font-body-semi text-[10px] text-muted-dark">
                {teams.map(t => t.abbr).join(' · ')}
              </Text>
            </View>
          )}
          {(expert != null || (fan && fan.count > 0)) && (
            <View className="mt-px flex-row items-center gap-[5px]">
              {expert != null && (
                <View className={cn(SCORE_PILL, 'bg-ink-soft px-[7px] py-0.5')}>
                  <Text className="font-display text-[11px] text-brand">{expert.toFixed(1)}</Text>
                  <Text className="font-body-semi text-[8px] uppercase text-[#d5d5cc]">Expert</Text>
                </View>
              )}
              {fan && fan.count > 0 && (
                <View className={cn(SCORE_PILL, 'border-[1.5px] border-ink bg-brand px-[7px] py-[1.5px]')}>
                  <Text className="font-display text-[11px] text-ink">{score1(fan.score)}</Text>
                  <Text className="font-body-semi text-[8px] uppercase text-ink">
                    {fan.count} fan{fan.count === 1 ? '' : 's'}
                  </Text>
                </View>
              )}
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}

export default function Venues() {
  // Returning to this tab used to bring the keyboard back up over the tab bar.
  const searchRef = useRef<TextInput>(null);
  useDismissKeyboardOnBlur(searchRef);

  const [filter, setFilter] = useState<'all' | League>('all');
  const [conf, setConf] = useState<string | null>(null);
  const [sort, setSort] = useState<'top' | 'near' | 'az'>('top');
  const [q, setQ] = useState('');
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [locErr, setLocErr] = useState<string | null>(null);
  const chipsRef = useRef<ScrollView>(null);

  const venues = useVenues(); // no league param = every building in D1
  const fanScores = useFanScores();
  const experiences = useExperiences();
  const coords = useCityCoords();

  // Each venue's Snapback expert score (the /rankings match) — default sort key.
  const expScore = useMemo(() => {
    const m: Record<string, number> = {};
    if (venues.data && experiences.data)
      for (const v of venues.data) {
        const e = matchExperienceForVenue(v, experiences.data);
        if (e) m[v.id] = e.final;
      }
    return m;
  }, [venues.data, experiences.data]);

  const count = (l: League) => (venues.data ?? []).filter(v => hasLeague(v, l)).length;

  const isCollege = filter === 'college-football' || filter === 'college-basketball';
  // Conferences present for the active college sport (short name + count).
  const confList = useMemo(() => {
    if (!venues.data || !isCollege) return [];
    const m = new Map<string, { short: string; n: number }>();
    for (const v of venues.data) {
      const t = v.teams.find(x => x.league === filter && x.conference);
      if (!t?.conference) continue;
      const e = m.get(t.conference) || { short: t.conferenceShort || t.conference, n: 0 };
      e.n++;
      m.set(t.conference, e);
    }
    return [...m.entries()]
      .map(([name, x]) => ({ name, short: x.short, n: x.n }))
      .sort((a, b) => a.short.localeCompare(b.short));
  }, [venues.data, filter, isCollege]);

  const pickFilter = (f: 'all' | League) => {
    setFilter(f);
    setConf(null);
  };

  // "Near you": reuse the persisted anchor, else prompt for a device fix.
  const pickSort = (s: 'top' | 'near' | 'az') => {
    setSort(s);
    setLocErr(null);
    if (s !== 'near' || anchor) return;
    loadAnchor().then(saved => {
      if (saved) {
        setAnchor(saved);
        return;
      }
      acquireAnchor()
        .then(setAnchor)
        .catch(() => setLocErr('Location unavailable — showing top rated.'));
    });
  };

  // Filter chain (league → conference → search), then the web's three sorts.
  const list = useMemo(() => {
    let arr = venues.data ?? [];
    if (filter !== 'all') arr = arr.filter(v => hasLeague(v, filter));
    if (conf) arr = arr.filter(v => v.teams.some(t => t.league === filter && t.conference === conf));
    const needle = q.trim().toLowerCase();
    if (needle) arr = arr.filter(v => matches(v, needle));
    arr = [...arr];
    if (sort === 'az') {
      arr.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sort === 'near' && anchor && coords.data) {
      const dist = (v: Venue) => {
        const c = coords.data[cityKey(v.city, v.state)];
        return c ? haversineMiles(anchor, c) : Infinity;
      };
      arr.sort((a, b) => dist(a) - dist(b) || a.name.localeCompare(b.name));
    } else {
      arr.sort((a, b) => (expScore[b.id] ?? -1) - (expScore[a.id] ?? -1) || a.name.localeCompare(b.name));
    }
    return arr;
  }, [venues.data, filter, conf, q, sort, anchor, coords.data, expScore]);

  return (
    <View className="flex-1 bg-paper">
      <AppHeader />
      <FlashList<Venue>
        data={list}
        keyExtractor={v => v.id}
        numColumns={2}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        renderItem={({ item }) => <VenueCard venue={item} expert={expScore[item.id]} fan={fanScores.data?.[item.id]} />}
        ListHeaderComponent={
          <View className="-mx-2.5 mb-2">
            {/* dark hero, web /venues parity */}
            <View className="border-b-[3px] border-b-ink bg-ink-soft px-4 pt-[22px] pb-[18px]">
              <View className="self-start rounded-[3px] bg-brand px-[9px] py-1 shadow-[3px_3px_0_0_#000]">
                <Text className="font-body-bold text-[10px] uppercase tracking-[1.1px] text-[#111]">
                  NFL · NBA · MLB · NHL · CFB · CBB
                </Text>
              </View>
              <View className="mt-3 mb-3.5 flex-row items-center gap-2">
                <Display className="text-[34px] text-white">Every</Display>
                <View className="bg-brand px-2 pb-0.5 shadow-[4px_4px_0_0_#000]">
                  <Display className="text-[34px]">Venue</Display>
                </View>
              </View>
              <View className="flex-row items-center gap-2 rounded-[10px] bg-white px-3 shadow-[4px_4px_0_0_#000]">
                <Search size={16} color="#9a9a92" strokeWidth={2.5} />
                <TextInput
                  ref={searchRef}
                  placeholder="Search a venue, team, or city…"
                  placeholderTextColor="#9a9a92"
                  value={q}
                  onChangeText={setQ}
                  autoCorrect={false}
                  className="flex-1 py-[11px] font-body-md text-[14px] text-ink"
                />
                {q.length > 0 && (
                  <Pressable onPress={() => setQ('')} hitSlop={8}>
                    <Text className="font-body-semi text-[13px] text-gold">Clear</Text>
                  </Pressable>
                )}
              </View>
              {/* header-embedded horizontal ScrollViews mount pre-scrolled inside
                  FlashList — pin back to 0 whenever the content resizes (counts
                  arriving) so the rail always opens on "All venues" */}
              <ScrollView
                ref={chipsRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                onContentSizeChange={() => chipsRef.current?.scrollTo({ x: 0, animated: false })}
                contentContainerClassName="gap-2.5 pt-4 pr-4 pb-1"
              >
                <CountChip label="All venues" active={filter === 'all'} onPress={() => pickFilter('all')} />
                {CHIP_LEAGUES.map(l => (
                  <CountChip
                    key={l}
                    count={venues.data ? count(l) : undefined}
                    label={LEAGUE_LABEL[l]}
                    active={filter === l}
                    onPress={() => pickFilter(l)}
                  />
                ))}
              </ScrollView>
              {isCollege && confList.length > 0 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerClassName="gap-2 pt-2.5 pr-4"
                >
                  <SubChip text="All conferences" active={conf === null} onPress={() => setConf(null)} />
                  {confList.map(c => (
                    <SubChip
                      key={c.name}
                      text={`${c.n} ${c.short}`}
                      active={conf === c.name}
                      onPress={() => setConf(c.name)}
                    />
                  ))}
                </ScrollView>
              )}
              <View className="mt-3 flex-row flex-wrap items-center gap-2">
                <Text className="font-body-x text-[11px] uppercase tracking-[.8px] text-[#bdbdb5]">Sort</Text>
                <SubChip text="Top rated" active={sort === 'top'} onPress={() => pickSort('top')} />
                <SubChip text="Near you" active={sort === 'near'} onPress={() => pickSort('near')} />
                <SubChip text="A–Z" active={sort === 'az'} onPress={() => pickSort('az')} />
              </View>
              {sort === 'near' && anchor && !locErr && (
                <Text className={cn(HERO_META, 'text-[#bdbdb5]')}>Nearest to {anchor.label}</Text>
              )}
              {sort === 'near' && locErr && <Text className={cn(HERO_META, 'text-brand')}>{locErr}</Text>}
            </View>
          </View>
        }
        ListEmptyComponent={
          venues.isLoading ? (
            <Text className="px-4 pt-3 font-body text-[13px] text-muted">Loading venues…</Text>
          ) : (
            <EmptyState
              title="No venues here"
              caption={q.trim() ? `Nothing matches “${q.trim()}”.` : 'Try a different filter.'}
            />
          )
        }
        contentContainerStyle={styles.listContent}
        refreshing={venues.isRefetching}
        onRefresh={() => {
          venues.refetch();
          fanScores.refetch();
        }}
      />
    </View>
  );
}
