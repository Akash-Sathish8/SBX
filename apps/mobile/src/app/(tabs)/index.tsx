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
import { useSearch } from '@/api/queries';
import { colors, font } from '@/theme/tokens';
import { punch } from '@/theme/shadows';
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
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          marginHorizontal: 16,
          backgroundColor: colors.cream,
          borderWidth: 2,
          borderColor: colors.ink,
          borderRadius: 10,
          paddingHorizontal: 13,
          paddingVertical: 13,
        },
        punch,
      ]}
    >
      <View
        style={{ backgroundColor: colors.brand, borderWidth: 2, borderColor: colors.ink, borderRadius: 9, padding: 8 }}
      >
        <Icon size={19} color={colors.ink} strokeWidth={2.4} />
      </View>
      <View style={{ flex: 1 }}>
        <Text
          style={{
            fontFamily: font.sansX,
            fontSize: 13,
            textTransform: 'uppercase',
            letterSpacing: 0.4,
            color: colors.ink,
          }}
        >
          {title}
        </Text>
        <Text style={{ fontFamily: font.sans, fontSize: 12, color: colors.muted, marginTop: 1 }}>{caption}</Text>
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
  onPress,
}: {
  image?: string;
  abbr?: string;
  title: string;
  subtitle?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 10,
        paddingHorizontal: 16,
        borderBottomWidth: 1,
        borderBottomColor: colors.line,
      }}
    >
      <TeamLogo uri={image} abbr={abbr} size={34} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontFamily: font.sansBold, fontSize: 14, color: colors.ink }}>
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={1} style={{ fontFamily: font.sans, fontSize: 12, color: colors.muted }}>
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

  if (searchOpen) {
    const d = searching ? search.data : undefined;
    return (
      <View style={{ flex: 1, backgroundColor: colors.paper }}>
        <AppHeader />
        <View style={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              backgroundColor: colors.cream,
              borderWidth: 2,
              borderColor: colors.ink,
              borderRadius: 10,
              paddingHorizontal: 12,
            }}
          >
            <Search size={17} color={colors.muted} strokeWidth={2.5} />
            <TextInput
              autoFocus
              placeholder="Search teams, venues, games…"
              placeholderTextColor={colors.mutedDark}
              value={q}
              onChangeText={setQ}
              autoCorrect={false}
              style={{ flex: 1, paddingVertical: 11, fontFamily: font.sans, fontSize: 15, color: colors.ink }}
            />
            <Pressable
              onPress={() => {
                setQ('');
                setSearchOpen(false);
              }}
            >
              <Text style={{ fontFamily: font.sansSemi, fontSize: 13, color: colors.gold }}>Cancel</Text>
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
          {d && !d.teams.length && !d.venues.length && !d.games.length && (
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
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <AppHeader />
      <ScrollView contentContainerStyle={{ paddingBottom: 28 }}>
        <HomeHero onSearchPress={() => setSearchOpen(true)} />
        <SectionHeader eyebrow="What's inside" title="Your gameday HQ" />
        <View style={{ gap: 10 }}>
          {FEATURES.map(f => (
            <FeatureCard key={f.title} {...f} />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
