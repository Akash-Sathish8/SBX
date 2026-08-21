import { useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { cn } from '@/lib/cn';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { useGames } from '@/api/queries';
import { filterGames } from '@/lib/gameFilter';
import { LEAGUE_LABEL, type Game, type League, type TeamInfo } from '@/api/types';
import { SearchBox, CARD_SHADOW, CARD_SHADOW_LIFT, EMPTY_TEXT, LOADING_TEXT, STEP_TEXT } from './webParity';

// Step 2 of the log funnel — a pixel port of the web GamePicker (rank.tsx):
// the team's played games, most-recent first, narrowed by a text search
// (opponent, venue, city, or a date word — the mobile stand-in for the
// web's calendar).

// Tailwind only sees literal class strings, so the "already rated" green
// (#1f9d4d) is written out at both call sites rather than interpolated.
const PAGE = 60; // rows revealed at a time — this list lives in a plain ScrollView
const WINDOW_YEARS = 1; // history one fetch covers
const MAX_YEARS = 12; // backstop on widening — not a claim that history ends here
const SERVER_ROW_CAP = 2000; // listGames' hard ceiling (packages/db queries.ts)
const PER_YEAR = 260; // row budget per season (an MLB team plays ~200 incl. spring)

const isoToday = () => new Date().toISOString().slice(0, 10);
const isoYearsAgo = (n: number) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - n);
  return d.toISOString().slice(0, 10);
};

const teamShort = (g: Game, side: 'home' | 'away') => g[side].location || g[side].displayName;

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : `${WD[d.getDay()]} ${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
};

export interface GamePickerHandle {
  /** Reveal the next chunk, widening the fetched window when one runs out. */
  loadMore: () => void;
}

export function GamePicker({
  league,
  team,
  existing,
  ref,
  onBack,
  onPick,
}: {
  league: League;
  // Only abbr and displayName are read, so a venue's team (which carries no
  // location/shortDisplayName) can be handed straight in from a deep link.
  team: Pick<TeamInfo, 'abbr' | 'displayName'>;
  existing: Set<string>;
  // The parent ScrollView owns scroll position, so it calls loadMore() from its
  // scroll handler. Keeping the trigger an event (rather than an effect watching
  // a counter prop) is what keeps every setState below inside a handler.
  ref?: React.Ref<GamePickerHandle>;
  onBack: () => void;
  onPick: (g: Game) => void;
}) {
  // Only the most recent season is fetched when you land here. Loading more
  // first reveals what's already fetched, then widens the window by another
  // year — instead of the old limit:1200, which pulled a team's entire
  // multi-season history (~1000 rows for MLB) before showing a single game.
  // State resets on a new team come from the `key` at the call site.
  const [years, setYears] = useState(WINDOW_YEARS);
  const [shown, setShown] = useState(PAGE);
  const [exhausted, setExhausted] = useState(false);
  const [q, setQ] = useState('');

  const games = useGames(
    {
      league,
      team: team.abbr,
      from: isoYearsAgo(years),
      to: isoToday(),
      limit: PER_YEAR * years,
      // listGames sorts ascending and caps at 2000 rows, so without this a wide
      // window drops its NEWEST games — the ones someone logging a game wants.
      order: 'desc',
    },
    // Widening swaps the query key; without this the list would blank out and
    // snap back to the top on every load-more.
    { keepPrevious: true }
  );

  // You can only have attended a game that was actually PLAYED. `state==='post'`
  // is the reliable signal — date alone lets through games seeded on the schedule
  // but not yet played (they'd show a misleading 0–0). Most-recent first.
  const past = useMemo(
    () => (games.data ?? []).filter(g => g.state === 'post').sort((a, b) => b.date.localeCompare(a.date)),
    [games.data]
  );
  const filtered = useMemo(() => filterGames(past, q), [past, q]);
  const capped = filtered.slice(0, shown);

  const moreToReveal = filtered.length > shown;
  // At the server's row ceiling a wider window returns the same rows, which
  // would otherwise read as "no older games exist" — so it caps, never exhausts.
  const atRowCap = (games.data?.length ?? 0) >= SERVER_ROW_CAP;
  const cappedOut = !exhausted && (years >= MAX_YEARS || atRowCap);
  const canWiden = !exhausted && !cappedOut;
  const canLoadMore = moreToReveal || canWiden;

  // Row count at the last widen. A widen that comes back the same size means
  // we've run past the start of this team's history — noticed on the next
  // attempt, which keeps the check in the handler instead of an effect.
  const countAtWiden = useRef<number | null>(null);

  const loadMore = () => {
    if (moreToReveal) {
      setShown(n => n + PAGE);
      return;
    }
    if (games.isFetching || !canWiden) return;
    if (countAtWiden.current !== null && countAtWiden.current === past.length && !atRowCap) {
      setExhausted(true);
      return;
    }
    countAtWiden.current = past.length;
    setYears(y => y + 1);
    setShown(n => n + PAGE);
  };
  useImperativeHandle(ref, () => ({ loadMore }));

  const widening = games.isFetching && years > WINDOW_YEARS;

  return (
    <View className="gap-3.5">
      {/* .rk-backlink: 13px bold uppercase tracking-[.4px] muted */}
      <Pressable onPress={onBack} hitSlop={6} className="self-start">
        <Text className={STEP_TEXT}>← All teams</Text>
      </Pressable>
      <Text className={STEP_TEXT}>Step 2 · {team.displayName}: pick the date you went</Text>

      {games.isLoading ? <Text className={LOADING_TEXT}>Loading games…</Text> : null}
      {games.isError ? <Text className={EMPTY_TEXT}>Couldn't load games. Try again.</Text> : null}

      {games.data && past.length ? (
        <SearchBox value={q} onChangeText={setQ} placeholder="Search opponent, venue, or city…" />
      ) : null}

      {games.data ? (
        past.length ? (
          capped.length ? (
            <View className="gap-[11px]">
              {capped.map(g => (
                <GameCard key={g.id} game={g} done={existing.has(g.id)} onPress={() => onPick(g)} />
              ))}
              {widening ? (
                <Text className={cn(EMPTY_TEXT, 'py-1.5 text-center')}>Loading earlier games…</Text>
              ) : canLoadMore ? (
                // Scrolling to the bottom loads the next chunk on its own; this
                // is the manual fallback (and what a search with few hits needs).
                <Pressable onPress={loadMore} className="py-2">
                  <Text className="text-center font-body-x text-xs uppercase tracking-[0.5px] text-gold">
                    Load earlier games
                  </Text>
                </Pressable>
              ) : exhausted ? (
                <Text className={cn(EMPTY_TEXT, 'py-1.5 text-center')}>
                  That's every {LEAGUE_LABEL[league]} game we have for {team.displayName}.
                </Text>
              ) : (
                // Stopped at a cap, not at the end of the history — say what's
                // loaded rather than claiming there's nothing older.
                <Text className={cn(EMPTY_TEXT, 'py-1.5 text-center')}>
                  Showing the most recent {past.length} games.
                </Text>
              )}
            </View>
          ) : (
            <Text className={EMPTY_TEXT}>
              No games match.{' '}
              <Text onPress={() => setQ('')} className="font-body-x text-gold underline">
                Clear the search
              </Text>
            </Text>
          )
        ) : (
          <Text className={EMPTY_TEXT}>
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
      className={cn(
        'flex-row items-center gap-3.5 rounded-lg border-[2.5px] bg-white px-4 py-3',
        done ? 'border-[#1f9d4d]' : 'border-ink-soft',
        pressed ? CARD_SHADOW_LIFT : CARD_SHADOW
      )}
    >
      <View className="flex-1">
        {/* DATE_GOLD (#9a7e00) is this card's own accent, not a palette token. */}
        <Text className="font-body-x text-[11px] uppercase tracking-[.5px] text-[#9a7e00]">{fmtDate(g.date)}</Text>
        <View className="mt-0.5 flex-row flex-wrap items-center gap-[7px]">
          <TeamLogo uri={g.away.logo} abbr={g.away.abbr} size={26} />
          <Text className="font-body-x text-[16px] text-ink-soft">{teamShort(g, 'away')}</Text>
          <Text className="font-body-bold text-[13px] text-muted">@</Text>
          <TeamLogo uri={g.home.logo} abbr={g.home.abbr} size={26} />
          <Text className="font-body-x text-[16px] text-ink-soft">{teamShort(g, 'home')}</Text>
          {hasScore ? (
            <View className="ml-1 rounded-[5px] border-[1.5px] border-[#ddd] bg-[#f4f4f4] px-[7px] py-px">
              <Text className="font-body-x text-[14px] text-ink-soft">
                {g.away.score}–{g.home.score}
              </Text>
            </View>
          ) : null}
        </View>
        {g.venue.name ? (
          <Text numberOfLines={1} className="mt-[3px] font-body-semi text-[12px] uppercase tracking-[.3px] text-muted">
            {g.venue.name}
            {g.venue.city ? ` · ${g.venue.city}` : ''}
          </Text>
        ) : null}
      </View>
      <Text
        className={cn('font-body-x text-[12px] uppercase tracking-[.5px]', done ? 'text-[#1f9d4d]' : 'text-[#111]')}
      >
        {done ? 'Re-rate →' : 'Rate →'}
      </Text>
    </Pressable>
  );
}
