import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { ChevronRight, ClipboardList, Landmark, Rss, Search, Stamp, Trophy } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { AppHeader } from '@/components/AppHeader';
import { HomeHero } from '@/components/HomeHero';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { EmptyState } from '@/components/ui/EmptyState';
import { cn } from '@/lib/cn';
import { useSearch, useVenues } from '@/api/queries';
import { matchVenueForExperience } from '@/lib/experienceMatch';
import { colors } from '@/theme/tokens';
import { gameDay } from '@/lib/format';
import { LEAGUE_LABEL } from '@/api/types';

// The home screen is a feature overview (Akash: "top experiences shouldn't be
// the thing here") — a launcher into the app's main surfaces. The fan-ranked
// experiences list still lives one tap away behind the Fan rankings tile.
const FEATURES: { icon: LucideIcon; title: string; caption: string; to: Href }[] = [
  { icon: Landmark, title: 'Every venue', caption: 'Search all buildings', to: '/stadiums' },
  { icon: ClipboardList, title: 'Log a game', caption: 'Rate your gamedays', to: '/rank' },
  { icon: Stamp, title: 'Stadium checklist', caption: "See how many stadiums you've visited", to: '/checklist' },
  { icon: Trophy, title: 'Fan rankings', caption: "The community's top experiences", to: '/rankings' },
  { icon: Rss, title: 'Following feed', caption: 'What the fans you follow are logging', to: '/feed' },
];

function FeatureCard({ icon: Icon, title, caption, to }: (typeof FEATURES)[number]) {
  return (
    <Pressable
      onPress={() => router.push(to)}
      className="mx-4 flex-row items-center gap-3 rounded-[10px] border-2 border-ink bg-cream p-[13px] shadow-punch"
    >
      <View className="rounded-[9px] border-2 border-ink bg-brand p-2">
        <Icon size={19} color={colors.ink} strokeWidth={2.4} />
      </View>
      <View className="flex-1">
        <Text className="font-body-x text-[13px] uppercase tracking-[.4px] text-ink">{title}</Text>
        <Text className="mt-px font-body text-[12px] text-muted">{caption}</Text>
      </View>
      <ChevronRight size={17} color={colors.mutedDark} />
    </Pressable>
  );
}

function ResultRow({
  image,
  abbr,
  title,
  subtitle,
  disabled,
  muted,
  onPress,
}: {
  image?: string;
  abbr?: string;
  title: string;
  subtitle?: string;
  // Experiences at places Snapback doesn't track have no venue page to open.
  disabled?: boolean;
  // Dimmed only once we KNOW there's no destination — not while it's resolving.
  muted?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      className={cn('flex-row items-center gap-3 border-b border-b-line px-4 py-2.5', muted && 'opacity-55')}
    >
      <TeamLogo uri={image} abbr={abbr} size={34} />
      <View className="flex-1">
        <Text numberOfLines={1} className="font-body-bold text-[14px] text-ink">
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={1} className="font-body text-[12px] text-muted">
            {subtitle}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export default function Explore() {
  const [q, setQ] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searching = q.trim().length >= 2;

  const search = useSearch(q);
  // Needed only to turn an experience row into a venue link; the list is cached
  // for a day and the Stadiums tab pulls it anyway.
  const venues = useVenues(undefined, { enabled: searchOpen });

  if (searchOpen) {
    const d = searching ? search.data : undefined;
    return (
      <View className="flex-1 bg-paper">
        <AppHeader />
        <View className="px-4 pt-4 pb-2">
          <View className="flex-row items-center gap-2 rounded-[10px] border-2 border-ink bg-cream px-3">
            <Search size={17} color={colors.muted} strokeWidth={2.5} />
            <TextInput
              autoFocus
              placeholder="Search teams, venues, games…"
              placeholderTextColor={colors.mutedDark}
              value={q}
              onChangeText={setQ}
              autoCorrect={false}
              className="flex-1 py-[11px] font-body text-[15px] text-ink"
            />
            <Pressable
              onPress={() => {
                setQ('');
                setSearchOpen(false);
              }}
            >
              <Text className="font-body-semi text-[13px] text-gold">Cancel</Text>
            </Pressable>
          </View>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled">
          {d?.teams.map(t => (
            <ResultRow
              key={`t:${t.league}:${t.id}`}
              image={t.logo}
              abbr={t.abbr}
              title={t.displayName}
              subtitle={`${LEAGUE_LABEL[t.league]}${t.venueName ? ` · ${t.venueName}` : ''}`}
              onPress={() => router.push({ pathname: '/team/[id]', params: { id: t.id, league: t.league } })}
            />
          ))}
          {d?.venues.map(v => (
            <ResultRow
              key={`v:${v.id}`}
              image={v.image}
              abbr={v.name.slice(0, 2)}
              title={v.name}
              subtitle={[v.city, v.state].filter(Boolean).join(', ')}
              onPress={() => router.push({ pathname: '/venue/[id]', params: { id: v.id } })}
            />
          ))}
          {d?.games.map(g => (
            <ResultRow
              key={`g:${g.league}:${g.id}`}
              abbr={LEAGUE_LABEL[g.league]}
              title={g.shortName || g.name}
              subtitle={`${gameDay(g.date)}${g.venueName ? ` · ${g.venueName}` : ''}`}
              onPress={() => router.push({ pathname: '/game/[id]', params: { id: g.id, league: g.league } })}
            />
          ))}
          {d?.experiences.map(e => {
            // The API has always returned these; mobile just never drew them, so
            // an experience match was invisible — and because the empty state
            // ignored them too, a search matching only an experience rendered
            // "No matches". Rank is the identity here, so it leads the row.
            // Until the venue list lands we don't yet know whether this row has
            // a destination — render it normally rather than flashing it dimmed.
            const resolving = !venues.data;
            const venue = venues.data ? matchVenueForExperience(e.name, venues.data) : null;
            return (
              <ResultRow
                key={`e:${e.rank}`}
                image={e.image}
                abbr={`#${e.rank}`}
                title={e.name}
                subtitle={`Ranked #${e.rank} in America · ${e.final.toFixed(2)}${e.location ? ` · ${e.location}` : ''}`}
                disabled={!venue}
                muted={!resolving && !venue}
                onPress={() => {
                  if (venue) router.push({ pathname: '/venue/[id]', params: { id: venue.id } });
                }}
              />
            );
          })}
          {d && !d.teams.length && !d.venues.length && !d.games.length && !d.experiences.length && (
            <EmptyState title="No matches" caption="Try a team, a stadium, or a matchup." />
          )}
          {!searching && (
            <EmptyState title="Search SBX" caption="Teams, stadiums, or matchups — two letters starts it." />
          )}
        </ScrollView>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-paper">
      <AppHeader />
      <ScrollView contentContainerClassName="pb-7">
        <HomeHero onSearchPress={() => setSearchOpen(true)} />
        <SectionHeader eyebrow="What's inside" title="Your gameday HQ" />
        <View className="gap-2.5">
          {FEATURES.map(f => (
            <FeatureCard key={f.title} {...f} />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
