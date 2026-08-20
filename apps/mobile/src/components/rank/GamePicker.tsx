import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { colors, font } from '@/theme/tokens';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { useGames } from '@/api/queries';
import { filterGames } from '@/lib/gameFilter';
import { LEAGUE_LABEL, type Game, type League, type TeamInfo } from '@/api/types';
import { SearchBox, cardShadow, cardShadowLift, emptyText, loadingText, stepText } from './webParity';

// Step 2 of the log funnel — a pixel port of the web GamePicker (rank.tsx):
// the team's played games, most-recent first, narrowed by a text search
// (opponent, venue, city, or a date word — the mobile stand-in for the
// web's calendar).

const DONE_GREEN = '#1f9d4d';
const DATE_GOLD = '#9a7e00';
const SHOW_CAP = 60; // keep the tab's ScrollView light — search narrows the rest

const teamShort = (g: Game, side: 'home' | 'away') => g[side].location || g[side].displayName;

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : `${WD[d.getDay()]} ${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
};

export function GamePicker({
  league,
  team,
  existing,
  onBack,
  onPick,
}: {
  league: League;
  team: TeamInfo;
  existing: Set<string>;
  onBack: () => void;
  onPick: (g: Game) => void;
}) {
  // limit 1200: five seasons of one MLB team (spring training included) is
  // ~990 games — the default 400 silently hides everything before ~2024. The
  // API returns most-recent-first, so even a hit on the cap drops the OLDEST.
  const games = useGames({ league, team: team.abbr, limit: 1200 });
  const [q, setQ] = useState('');

  // You can only have attended a game that was actually PLAYED. `state==='post'`
  // is the reliable signal — date alone lets through games seeded on the schedule
  // but not yet played (they'd show a misleading 0–0). Most-recent first.
  const past = useMemo(
    () => (games.data ?? []).filter(g => g.state === 'post').sort((a, b) => b.date.localeCompare(a.date)),
    [games.data]
  );
  const shown = useMemo(() => filterGames(past, q), [past, q]);
  const capped = shown.slice(0, SHOW_CAP);

  return (
    <View style={{ gap: 14 }}>
      {/* .rk-backlink: 13px bold uppercase tracking-[.4px] muted */}
      <Pressable onPress={onBack} hitSlop={6} style={{ alignSelf: 'flex-start' }}>
        <Text
          style={{
            fontFamily: font.sansBold,
            fontSize: 13,
            letterSpacing: 0.4,
            textTransform: 'uppercase',
            color: colors.muted,
          }}
        >
          ← All teams
        </Text>
      </Pressable>
      <Text style={stepText}>Step 2 · {team.displayName}: pick the date you went</Text>

      {games.isLoading ? <Text style={loadingText}>Loading games…</Text> : null}
      {games.isError ? <Text style={emptyText}>Couldn't load games. Try again.</Text> : null}

      {games.data && past.length ? (
        <SearchBox value={q} onChangeText={setQ} placeholder="Search opponent, venue, or city…" />
      ) : null}

      {games.data ? (
        past.length ? (
          capped.length ? (
            <View style={{ gap: 11 }}>
              {capped.map(g => (
                <GameCard key={g.id} game={g} done={existing.has(g.id)} onPress={() => onPick(g)} />
              ))}
              {shown.length > SHOW_CAP ? (
                <Text style={[emptyText, { textAlign: 'center', paddingVertical: 6 }]}>
                  Showing {SHOW_CAP} of {shown.length} — search to narrow it down.
                </Text>
              ) : null}
            </View>
          ) : (
            <Text style={emptyText}>
              No games match.{' '}
              <Text
                onPress={() => setQ('')}
                style={{ fontFamily: font.sansX, color: colors.gold, textDecorationLine: 'underline' }}
              >
                Clear the search
              </Text>
            </Text>
          )
        ) : (
          <Text style={emptyText}>
            No past {LEAGUE_LABEL[league]} games found for {team.displayName}.
          </Text>
        )
      ) : null}
    </View>
  );
}

// One game card — web: rounded-lg border-[2.5px] bg-white px-4 py-3
// shadow-[4px_4px_0_0_#222] (green border once rated), hover lift + yellow.
// Grid areas date/teams/meta with "Rate →" centered on the right.
function GameCard({ game: g, done, onPress }: { game: Game; done: boolean; onPress: () => void }) {
  const [pressed, setPressed] = useState(false);
  // Only show a final once it's a real one — hide the 0–0 of completed games
  // whose score never ingested (a data gap, not a real scoreline).
  const hasScore = (g.away.score ?? 0) + (g.home.score ?? 0) > 0;
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
          backgroundColor: '#fff',
          borderWidth: 2.5,
          borderColor: done ? DONE_GREEN : colors.inkSoft,
          borderRadius: 8,
          paddingHorizontal: 16,
          paddingVertical: 12,
        },
        pressed ? cardShadowLift : cardShadow,
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text
          style={{
            fontFamily: font.sansX,
            fontSize: 11,
            letterSpacing: 0.5,
            textTransform: 'uppercase',
            color: DATE_GOLD,
          }}
        >
          {fmtDate(g.date)}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7, marginTop: 2 }}>
          <TeamLogo uri={g.away.logo} abbr={g.away.abbr} size={26} />
          <Text style={{ fontFamily: font.sansX, fontSize: 16, color: colors.inkSoft }}>{teamShort(g, 'away')}</Text>
          <Text style={{ fontFamily: font.sansBold, fontSize: 13, color: colors.muted }}>@</Text>
          <TeamLogo uri={g.home.logo} abbr={g.home.abbr} size={26} />
          <Text style={{ fontFamily: font.sansX, fontSize: 16, color: colors.inkSoft }}>{teamShort(g, 'home')}</Text>
          {hasScore ? (
            <View
              style={{
                marginLeft: 4,
                borderRadius: 5,
                borderWidth: 1.5,
                borderColor: '#ddd',
                backgroundColor: '#f4f4f4',
                paddingHorizontal: 7,
                paddingVertical: 1,
              }}
            >
              <Text style={{ fontFamily: font.sansX, fontSize: 14, color: colors.inkSoft }}>
                {g.away.score}–{g.home.score}
              </Text>
            </View>
          ) : null}
        </View>
        {g.venue.name ? (
          <Text
            numberOfLines={1}
            style={{
              fontFamily: font.sansSemi,
              fontSize: 12,
              letterSpacing: 0.3,
              textTransform: 'uppercase',
              color: colors.muted,
              marginTop: 3,
            }}
          >
            {g.venue.name}
            {g.venue.city ? ` · ${g.venue.city}` : ''}
          </Text>
        ) : null}
      </View>
      <Text
        style={{
          fontFamily: font.sansX,
          fontSize: 12,
          letterSpacing: 0.5,
          textTransform: 'uppercase',
          color: done ? DONE_GREEN : '#111',
        }}
      >
        {done ? 'Re-rate →' : 'Rate →'}
      </Text>
    </Pressable>
  );
}
