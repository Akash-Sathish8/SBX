import { Pressable, ScrollView, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { MapPin } from 'lucide-react-native';
import { TicketCard } from '@/components/ui/TicketCard';
import { StubEdge } from '@/components/ui/StubEdge';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { Button } from '@/components/ui/Button';
import { Display, Eyebrow } from '@/components/ui/Type';
import { EmptyState } from '@/components/ui/EmptyState';
import { useGame, useMatchScore } from '@/api/queries';
import { cn } from '@/lib/cn';
import { colors } from '@/theme/tokens';
import { gameDay, gameTime } from '@/lib/format';
import type { GameTeam, League } from '@/api/types';
import { LEAGUE_LABEL } from '@/api/types';

function BigTeam({ team, score }: { team: GameTeam; score: number | null }) {
  return (
    <View className="flex-1 items-center gap-1.5">
      <TeamLogo uri={team.logo} abbr={team.abbr} size={64} />
      <Text numberOfLines={2} className="text-center font-body-x text-[13px] text-ink">
        {team.displayName}
      </Text>
      {score != null && (
        <Display className={cn('text-[30px]', team.winner ? 'text-ink' : 'text-muted')}>{score}</Display>
      )}
    </View>
  );
}

export default function GameDetail() {
  const { id, league } = useLocalSearchParams<{ id: string; league: League }>();
  const game = useGame(id, league);
  const live = useMatchScore(game.data ?? undefined);

  const g = game.data;
  if (!g) {
    return (
      <>
        <Stack.Screen options={{ title: 'GAME' }} />
        <EmptyState
          title={game.isLoading ? 'Loading…' : 'Game not found'}
          caption={game.isLoading ? undefined : 'This one may have left the index.'}
        />
      </>
    );
  }

  const homeScore = live.data?.home.score ?? g.home.score;
  const awayScore = live.data?.away.score ?? g.away.score;
  const detail = live.data?.detail ?? g.detail;
  const isLive = (live.data?.status ?? g.state) === 'in';
  const showScores = (live.data?.status ?? g.state) !== 'pre';

  return (
    <>
      <Stack.Screen options={{ title: g.shortName || 'GAME' }} />
      <ScrollView contentContainerClassName="gap-3.5 p-4 pb-8">
        <TicketCard className="gap-3 p-4">
          <View className="flex-row items-center gap-2">
            <Eyebrow className="text-gold">{LEAGUE_LABEL[g.league]}</Eyebrow>
            <View className="flex-1" />
            {isLive && <View className="h-2 w-2 rounded-[4px] bg-live" />}
            <Text className={cn('font-body-semi text-[12px] uppercase', isLive ? 'text-live' : 'text-muted')}>
              {g.state === 'pre' ? `${gameDay(g.date)} · ${gameTime(g.date)}` : detail}
            </Text>
          </View>
          <View className="flex-row items-start gap-2">
            <BigTeam team={g.away} score={showScores ? awayScore : null} />
            <Display className="mt-[22px] text-[18px] text-muted-dark">@</Display>
            <BigTeam team={g.home} score={showScores ? homeScore : null} />
          </View>
          <StubEdge bg={colors.paper} />
          {g.venue.name ? (
            <Pressable
              onPress={() => g.venue.id && router.push({ pathname: '/venue/[id]', params: { id: g.venue.id } })}
              className="flex-row items-center gap-2"
            >
              <MapPin size={15} color={colors.gold} />
              <Text className="flex-1 font-body-bold text-[13px] text-ink">
                {g.venue.name}
                {g.venue.city ? `, ${g.venue.city}` : ''}
              </Text>
              {g.venue.id && <Text className="font-body-semi text-[12px] text-gold">Venue guide →</Text>}
            </Pressable>
          ) : null}
        </TicketCard>

        <Button
          title="Log this game"
          variant="punch"
          size="lg"
          onPress={() => router.push({ pathname: '/(tabs)/rank', params: { gameId: g.id, league: g.league } })}
        />
        <Text className="text-center font-body text-[12.5px] text-muted">
          Were you in the building? Rate it on the four pillars and it joins your rankings.
        </Text>
      </ScrollView>
    </>
  );
}
