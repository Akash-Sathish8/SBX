import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { Search } from 'lucide-react-native';
import { AppHeader } from '@/components/AppHeader';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { EmptyState } from '@/components/ui/EmptyState';
import { Display } from '@/components/ui/Type';
import { useExperiences, useFanScores, useVenues } from '@/api/queries';
import { matchExperienceForVenue } from '@/lib/experienceMatch';
import { acquireAnchor, cityKey, haversineMiles, loadAnchor, useCityCoords, type Anchor } from '@/lib/geo';
import { cardImg } from '@/api/config';
import { colors, font } from '@/theme/tokens';
import { punch } from '@/theme/shadows';
import { score1 } from '@/lib/format';
import { LEAGUE_LABEL, PRO_LEAGUES, type League, type Venue } from '@/api/types';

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
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          backgroundColor: active ? colors.brand : '#fff',
          borderWidth: 2,
          borderColor: colors.inkSoft,
          borderRadius: 6,
          paddingHorizontal: 12,
          paddingVertical: 7,
        },
        punch,
      ]}
    >
      {count != null && <Text style={{ fontFamily: font.display, fontSize: 15, color: colors.ink }}>{count}</Text>}
      <Text
        style={{
          fontFamily: font.sansBold,
          fontSize: 12,
          letterSpacing: 0.4,
          textTransform: 'uppercase',
          color: colors.inkSoft,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

// The web's smaller flat secondary chip (conference + sort rows).
function SubChip({ text, active, onPress }: { text: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        backgroundColor: active ? colors.brand : '#fff',
        borderWidth: 2,
        borderColor: colors.inkSoft,
        borderRadius: 6,
        paddingHorizontal: 11,
        paddingVertical: 6,
      }}
    >
      <Text
        style={{
          fontFamily: font.sansBold,
          fontSize: 11,
          letterSpacing: 0.3,
          textTransform: 'uppercase',
          color: colors.inkSoft,
        }}
      >
        {text}
      </Text>
    </Pressable>
  );
}

function VenueCard({ venue, expert, fan }: { venue: Venue; expert?: number; fan?: { score: number; count: number } }) {
  const teams = uniqTeams(venue);
  const tags = leagueTags(venue);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/venue/[id]', params: { id: venue.id } })}
      style={{ flex: 1, margin: 6 }}
    >
      <View
        style={[
          {
            borderWidth: 2,
            borderColor: colors.ink,
            borderRadius: 10,
            overflow: 'hidden',
            backgroundColor: colors.cream,
          },
          punch,
        ]}
      >
        <View>
          <Image
            source={{ uri: cardImg(venue.image) }}
            style={{ width: '100%', height: 88, backgroundColor: '#101010' }}
            contentFit="cover"
            cachePolicy="disk"
          />
          {tags ? (
            <View
              style={{
                position: 'absolute',
                top: 6,
                left: 6,
                backgroundColor: colors.brand,
                borderRadius: 3,
                paddingHorizontal: 6,
                paddingVertical: 2,
                boxShadow: '2px 2px 0 0 #000',
              }}
            >
              <Text
                style={{
                  fontFamily: font.sansX,
                  fontSize: 8.5,
                  letterSpacing: 0.5,
                  textTransform: 'uppercase',
                  color: '#111',
                }}
              >
                {tags}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={{ padding: 8, gap: 4 }}>
          <Text
            numberOfLines={1}
            style={{ fontFamily: font.sansX, fontSize: 11, textTransform: 'uppercase', color: colors.ink }}
          >
            {venue.name}
          </Text>
          <Text numberOfLines={1} style={{ fontFamily: font.sans, fontSize: 10.5, color: colors.muted }}>
            {[venue.city, venue.state].filter(Boolean).join(', ')}
          </Text>
          {teams.length > 0 && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              {teams.slice(0, 3).map(t => (
                <TeamLogo key={t.id} uri={t.logo} abbr={t.abbr} size={15} />
              ))}
              <Text
                numberOfLines={1}
                style={{ flexShrink: 1, fontFamily: font.sansSemi, fontSize: 10, color: colors.mutedDark }}
              >
                {teams.map(t => t.abbr).join(' · ')}
              </Text>
            </View>
          )}
          {(expert != null || (fan && fan.count > 0)) && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 1 }}>
              {expert != null && (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    backgroundColor: colors.inkSoft,
                    borderRadius: 999,
                    paddingHorizontal: 7,
                    paddingVertical: 2,
                  }}
                >
                  <Text style={{ fontFamily: font.display, fontSize: 11, color: colors.brand }}>
                    {expert.toFixed(1)}
                  </Text>
                  <Text
                    style={{ fontFamily: font.sansSemi, fontSize: 8, color: '#d5d5cc', textTransform: 'uppercase' }}
                  >
                    Expert
                  </Text>
                </View>
              )}
              {fan && fan.count > 0 && (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    backgroundColor: colors.brand,
                    borderWidth: 1.5,
                    borderColor: colors.ink,
                    borderRadius: 999,
                    paddingHorizontal: 7,
                    paddingVertical: 1.5,
                  }}
                >
                  <Text style={{ fontFamily: font.display, fontSize: 11, color: colors.ink }}>{score1(fan.score)}</Text>
                  <Text
                    style={{ fontFamily: font.sansSemi, fontSize: 8, color: colors.ink, textTransform: 'uppercase' }}
                  >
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
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <AppHeader />
      <FlashList<Venue>
        data={list}
        keyExtractor={v => v.id}
        numColumns={2}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        renderItem={({ item }) => <VenueCard venue={item} expert={expScore[item.id]} fan={fanScores.data?.[item.id]} />}
        ListHeaderComponent={
          <View style={{ marginHorizontal: -10, marginBottom: 8 }}>
            {/* dark hero, web /venues parity */}
            <View
              style={{
                backgroundColor: colors.inkSoft,
                paddingHorizontal: 16,
                paddingTop: 22,
                paddingBottom: 18,
                borderBottomWidth: 3,
                borderBottomColor: colors.ink,
              }}
            >
              <View
                style={{
                  alignSelf: 'flex-start',
                  backgroundColor: colors.brand,
                  borderRadius: 3,
                  paddingHorizontal: 9,
                  paddingVertical: 4,
                  boxShadow: '3px 3px 0 0 #000',
                }}
              >
                <Text
                  style={{
                    fontFamily: font.sansBold,
                    fontSize: 10,
                    letterSpacing: 1.1,
                    textTransform: 'uppercase',
                    color: '#111',
                  }}
                >
                  NFL · NBA · MLB · NHL · CFB · CBB
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, marginBottom: 14 }}>
                <Display size={34} color="#fff">
                  Every
                </Display>
                <View
                  style={{
                    backgroundColor: colors.brand,
                    paddingHorizontal: 8,
                    paddingBottom: 2,
                    boxShadow: '4px 4px 0 0 #000',
                  }}
                >
                  <Display size={34}>Venue</Display>
                </View>
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  backgroundColor: '#fff',
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  boxShadow: '4px 4px 0 0 #000',
                }}
              >
                <Search size={16} color="#9a9a92" strokeWidth={2.5} />
                <TextInput
                  placeholder="Search a venue, team, or city…"
                  placeholderTextColor="#9a9a92"
                  value={q}
                  onChangeText={setQ}
                  autoCorrect={false}
                  style={{ flex: 1, paddingVertical: 11, fontFamily: font.sansMedium, fontSize: 14, color: colors.ink }}
                />
                {q.length > 0 && (
                  <Pressable onPress={() => setQ('')} hitSlop={8}>
                    <Text style={{ fontFamily: font.sansSemi, fontSize: 13, color: colors.gold }}>Clear</Text>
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
                contentContainerStyle={{ gap: 10, paddingTop: 16, paddingRight: 16, paddingBottom: 4 }}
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
                  contentContainerStyle={{ gap: 8, paddingTop: 10, paddingRight: 16 }}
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
              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                <Text
                  style={{
                    fontFamily: font.sansX,
                    fontSize: 11,
                    letterSpacing: 0.8,
                    textTransform: 'uppercase',
                    color: '#bdbdb5',
                  }}
                >
                  Sort
                </Text>
                <SubChip text="Top rated" active={sort === 'top'} onPress={() => pickSort('top')} />
                <SubChip text="Near you" active={sort === 'near'} onPress={() => pickSort('near')} />
                <SubChip text="A–Z" active={sort === 'az'} onPress={() => pickSort('az')} />
              </View>
              {sort === 'near' && anchor && !locErr && (
                <Text style={{ marginTop: 8, fontFamily: font.sansSemi, fontSize: 11, color: '#bdbdb5' }}>
                  Nearest to {anchor.label}
                </Text>
              )}
              {sort === 'near' && locErr && (
                <Text style={{ marginTop: 8, fontFamily: font.sansSemi, fontSize: 11, color: colors.brand }}>
                  {locErr}
                </Text>
              )}
            </View>
          </View>
        }
        ListEmptyComponent={
          venues.isLoading ? (
            <Text
              style={{
                paddingHorizontal: 16,
                paddingTop: 12,
                fontFamily: font.sans,
                fontSize: 13,
                color: colors.muted,
              }}
            >
              Loading venues…
            </Text>
          ) : (
            <EmptyState
              title="No venues here"
              caption={q.trim() ? `Nothing matches “${q.trim()}”.` : 'Try a different filter.'}
            />
          )
        }
        contentContainerStyle={{ paddingHorizontal: 10, paddingBottom: 28 }}
        refreshing={venues.isRefetching}
        onRefresh={() => {
          venues.refetch();
          fanScores.refetch();
        }}
      />
    </View>
  );
}
