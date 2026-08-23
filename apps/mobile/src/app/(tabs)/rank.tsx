import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Trash2, Pencil, Share2 } from 'lucide-react-native';
import { AppHeader } from '@/components/AppHeader';
import { Button } from '@/components/ui/Button';
import { ShareCardSheet } from '@/components/share/ShareCardSheet';
import { BallotShareCard, rankingToCardRow } from '@/components/share/BallotShareCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { Display } from '@/components/ui/Type';
import { EmptyState } from '@/components/ui/EmptyState';
import { RatePanel } from '@/components/rank/RatePanel';
import { TeamPicker } from '@/components/rank/TeamPicker';
import { GamePicker, type GamePickerHandle } from '@/components/rank/GamePicker';
import { useQueryClient } from '@tanstack/react-query';
import { useGame, useVenues, venuesQuery, deleteRanking } from '@/api/queries';
import { useSession } from '@/auth/useSession';
import { removeMyRanking, saveMyRanking, useMyRankings } from '@/lib/myRankings';
import { avgPillars, type PillarKey } from '@/lib/pillars';
import { useTeamColors } from '@/lib/teamColors';
import { colors } from '@/theme/tokens';
import { score1 } from '@/lib/format';
import type { Game, League, TeamInfo, UserRanking } from '@/api/types';

// The web /rank add-flow, funnel and all: pick a league → pick the team you
// went to see → pick the game from its played history → rate it on the four
// pillars. Deep links ("Log this game" on a game screen) and re-rating an
// existing row skip the funnel and land straight on the rate step.

type RateTarget = { game: Game; initial?: Record<PillarKey, number>; editing?: UserRanking };

// ActivityIndicator is a React Native primitive, but its padding sits on the
// component's own style prop rather than a wrapper.
const styles = StyleSheet.create({ spinner: { paddingVertical: 24 } });

const pick4 = (r: UserRanking): Record<PillarKey, number> => ({
  fans: r.fans,
  food: r.food,
  unique: r.unique,
  stadium: r.stadium,
});

export default function Rank() {
  const params = useLocalSearchParams<{
    gameId?: string;
    league?: League;
    // From a venue page: jump the funnel to that venue's team.
    teamAbbr?: string;
    teamName?: string;
  }>();
  const { signedIn, user } = useSession();
  // No sport preselected: opening the tab fires no team/game requests at all.
  const [league, setLeague] = useState<League | null>(null);
  const [team, setTeam] = useState<Pick<TeamInfo, 'abbr' | 'displayName'> | null>(null);
  const [rate, setRate] = useState<RateTarget | null>(null);
  const [sharing, setSharing] = useState(false);
  // A saved ranking keeps the two clubs' logos but not their colours, so the
  // share card resolves them from the venues list. Only fetched once the sheet
  // is open — the tab itself has no use for it, and the card falls back to
  // neutral fills while it loads.
  const shareVenues = useVenues(undefined, { enabled: sharing });
  const teamColors = useTeamColors(shareVenues.data);
  // Deep-link / re-rate loader: the game to fetch before entering the rate step.
  const [pending, setPending] = useState<{ id: string; league: League; editing?: UserRanking } | null>(null);
  const [loadErr, setLoadErr] = useState(false);

  // The game list paginates off this ScrollView's position: one loadMore() per
  // entry into the bottom zone, guarded so a 16ms scroll stream doesn't fire it
  // every frame.
  const gamePickerRef = useRef<GamePickerHandle>(null);
  const wasNearBottom = useRef(false);

  const myRankings = useMyRankings();
  // Only needed for the post-save venue handoff — don't pay for the full venue
  // list just because someone opened the tab.
  // The venue list is read once, in the post-save handoff below. Fetching it
  // there (rather than subscribing here) keeps it off the tab's open path
  // without racing the save: a subscription started when the rate step opens
  // can still be in flight when someone rates quickly and taps save.
  const qc = useQueryClient();
  const scrollRef = useRef<ScrollView>(null);

  // The tab screen stays mounted, so its scroll offset survives navigation —
  // arriving via "Log this game" (or tapping edit at the bottom of the list)
  // would otherwise open the rate panel at the top while the view sits at the
  // bottom. Pin back to the top whenever the funnel advances.
  useEffect(() => {
    if (pending || rate || team) scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [pending, rate, team]);

  // Deep link from a game detail screen's "Log this game" CTA — or a profile
  // diary row, in which case the game is already ranked and this is an edit
  // (mirrors the web's /rank?edit= prefill).
  useEffect(() => {
    if (params.gameId && params.league) {
      // oxlint-disable-next-line react/set-state-in-effect -- one-shot router signal: the funnel state must outlive the params, which this effect clears with router.setParams
      setTeam(null);
      setRate(null);
      setLoadErr(false);
      const editing = (myRankings.data ?? []).find(r => r.gameId === params.gameId);
      setPending({ id: params.gameId, league: params.league, editing });
      router.setParams({ gameId: undefined, league: undefined });
    }
  }, [params.gameId, params.league, myRankings.data]);

  // Deep link from a venue page's "Log a game" CTA. The venue knows its team,
  // so the funnel opens on step 2 (pick the date) rather than the sport list.
  // With no team — a shared venue like MetLife — only the sport is preselected.
  useEffect(() => {
    if (!params.league || params.gameId) return;
    // The tab stays mounted, so a previous rate panel, pending load or team
    // would otherwise survive the link and win over it — a shared-venue link
    // carries no team and would land on whoever was picked last.
    // oxlint-disable-next-line react/set-state-in-effect -- one-shot router signal, same as the game deep link above
    setRate(null);
    setPending(null);
    setLoadErr(false);
    setLeague(params.league);
    setTeam(params.teamAbbr && params.teamName ? { abbr: params.teamAbbr, displayName: params.teamName } : null);
    router.setParams({ league: undefined, teamAbbr: undefined, teamName: undefined });
  }, [params.league, params.gameId, params.teamAbbr, params.teamName]);

  const pendingGame = useGame(pending?.id, pending?.league);
  useEffect(() => {
    if (!pending) return;
    if (pendingGame.data) {
      // oxlint-disable-next-line react/set-state-in-effect -- bridges the async useGame result into the funnel; `rate` is also set by GamePicker/handleSave so it can't be derived
      setRate({
        game: pendingGame.data,
        initial: pending.editing ? pick4(pending.editing) : undefined,
        editing: pending.editing,
      });
      setPending(null);
    } else if (pendingGame.isError || pendingGame.data === null) {
      setLoadErr(true);
      setPending(null);
    }
  }, [pending, pendingGame.data, pendingGame.isError]);

  const existing = new Set((myRankings.data ?? []).map(r => r.gameId));

  async function handleSave(game: Game, scores: Record<PillarKey, number>) {
    // Same MyRank construction the web's /rank page does — venueId is what
    // fan scores aggregate by.
    const rank: UserRanking = {
      gameId: game.id,
      league: game.league,
      away: game.away.location || game.away.displayName,
      home: game.home.location || game.home.displayName,
      awayLogo: game.away.logo,
      homeLogo: game.home.logo,
      date: game.date.slice(0, 10),
      venue: game.venue.name || '',
      venueId: game.venue.id,
      city: game.venue.city,
      ...scores,
      score: avgPillars(scores),
      ts: Date.now(),
    };
    await saveMyRanking(rank, { sync: signedIn });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setRate(null);
    setTeam(null);
    // The web's post-rate handoff: land on the venue you just rated. The games
    // API doesn't always carry a venue id, so fall back to a name match.
    let vid = rank.venueId;
    if (!vid) {
      // Cached after the first lookup (24h staleTime), so this is a real
      // request only the first time a game arrives without a venue id.
      const all = await qc.fetchQuery(venuesQuery()).catch(() => []);
      vid = all.find(v => v.name.toLowerCase() === rank.venue.trim().toLowerCase())?.id;
    }
    if (vid) router.push({ pathname: '/venue/[id]', params: { id: vid } });
  }

  function startEdit(r: UserRanking) {
    // Fetch the real Game (not the ranking snapshot) so the rate panel's
    // benchmarks resolve, same as the web's edit deep link.
    setTeam(null);
    setRate(null);
    setLoadErr(false);
    setPending({ id: r.gameId, league: r.league, editing: r });
  }

  async function remove(r: UserRanking) {
    await removeMyRanking(r.gameId);
    if (signedIn) deleteRanking(r.gameId).catch(() => {});
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  }

  return (
    <View className="flex-1 bg-paper">
      <AppHeader />
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="pb-7"
        scrollEventThrottle={16}
        onScroll={e => {
          const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
          const near = contentOffset.y + layoutMeasurement.height >= contentSize.height - 600;
          // Edge-triggered: one bump per entry into the zone, not per frame.
          if (near && !wasNearBottom.current) gamePickerRef.current?.loadMore();
          wasNearBottom.current = near;
        }}
      >
        <SectionHeader
          eyebrow="Your ballot"
          title={rate ? 'Rate your experience' : team ? 'Which game?' : 'Log a game'}
        />

        <View className="gap-3.5 px-4">
          {loadErr ? (
            <Text className="font-body text-[13px] text-danger">Couldn't load that game. Try again.</Text>
          ) : null}
          {pending ? (
            <ActivityIndicator style={styles.spinner} color={colors.muted} />
          ) : rate ? (
            <>
              <RatePanel
                game={rate.game}
                initial={rate.initial}
                backLabel={rate.editing ? '← Back to my rankings' : '← Pick another game'}
                saveLabel={rate.editing ? 'Update ranking' : 'Add to my rankings'}
                onBack={() => setRate(null)}
                onSave={s => handleSave(rate.game, s)}
              />
              {!signedIn && (
                <Pressable onPress={() => router.push('/sign-in')}>
                  <Text className="text-center font-body-semi text-[13px] text-gold">
                    Saved on this phone — sign in to sync it to your profile
                  </Text>
                </Pressable>
              )}
            </>
          ) : team && league ? (
            <GamePicker
              // Remount on a new team/league so the window resets to one season.
              key={`${league}:${team.abbr}`}
              ref={gamePickerRef}
              league={league}
              team={team}
              existing={existing}
              onBack={() => setTeam(null)}
              onPick={g => {
                setLoadErr(false);
                setRate({ game: g });
              }}
            />
          ) : (
            <TeamPicker
              league={league}
              onLeague={l => {
                setLeague(l);
                setTeam(null);
              }}
              onPick={t => {
                setLoadErr(false);
                setTeam(t);
              }}
            />
          )}
        </View>

        <SectionHeader eyebrow={`${myRankings.data?.length ?? 0} logged`} title="My rankings" />
        {myRankings.data?.length ? (
          <View className="px-4 pb-2.5">
            <Button
              title="Share my rankings"
              variant="punch"
              size="sm"
              icon={<Share2 size={14} color={colors.ink} />}
              onPress={() => setSharing(true)}
            />
          </View>
        ) : null}
        {myRankings.data?.length ? (
          myRankings.data.map((r, i) => (
            <View
              key={r.gameId}
              className="mx-4 mb-2 flex-row items-center gap-2.5 rounded-[9px] border border-line bg-cream p-2.5"
            >
              <Display className="text-[16px] text-muted-dark">{String(i + 1).padStart(2, '0')}</Display>
              <TeamLogo uri={r.awayLogo} abbr={r.away} size={24} />
              <View className="flex-1">
                <Text numberOfLines={1} className="font-body-bold text-[13px] text-ink">
                  {r.away} @ {r.home}
                </Text>
                <Text numberOfLines={1} className="font-body text-[11px] text-muted">
                  {r.venue}
                  {r.date ? ` · ${r.date}` : ''}
                </Text>
              </View>
              <Text className="font-display text-[16px] text-gold">{score1(r.score)}</Text>
              <Pressable onPress={() => startEdit(r)} hitSlop={6}>
                <Pencil size={16} color={colors.muted} />
              </Pressable>
              <Pressable onPress={() => remove(r)} hitSlop={6}>
                <Trash2 size={16} color={colors.danger} />
              </Pressable>
            </View>
          ))
        ) : (
          <EmptyState title="Nothing logged yet" caption="Every game you rate lands here, ranked by your scores." />
        )}
      </ScrollView>

      {sharing ? (
        <ShareCardSheet onClose={() => setSharing(false)}>
          <BallotShareCard
            rows={(myRankings.data ?? []).map(rankingToCardRow)}
            total={myRankings.data?.length ?? 0}
            handle={(user as { username?: string } | null)?.username ?? null}
            colors={teamColors}
          />
        </ShareCardSheet>
      ) : null}
    </View>
  );
}
