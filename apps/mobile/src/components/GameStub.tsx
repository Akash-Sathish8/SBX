import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { TicketCard } from '@/components/ui/TicketCard';
import { StubEdge } from '@/components/ui/StubEdge';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { Eyebrow } from '@/components/ui/Type';
import { cn } from '@/lib/cn';
import { colors } from '@/theme/tokens';
import { gameTime } from '@/lib/format';
import type { Game, GameTeam } from '@/api/types';
import { LEAGUE_LABEL } from '@/api/types';

function TeamRow({ team, live, showScore }: { team: GameTeam; live: boolean; showScore: boolean }) {
  return (
    <View className="flex-row items-center gap-2">
      <TeamLogo uri={team.logo} abbr={team.abbr} size={26} />
      <Text numberOfLines={1} className="flex-1 font-body-bold text-[14px] text-ink">
        {team.shortName || team.abbr}
      </Text>
      {showScore && team.score != null && (
        <Text className={cn('font-display text-[17px]', live ? 'text-live' : team.winner ? 'text-ink' : 'text-muted')}>
          {team.score}
        </Text>
      )}
    </View>
  );
}

// One "tonight" ticket stub — the app version of the web homepage's
// perforated game cards.
export function GameStub({ game, className }: { game: Game; className?: string }) {
  const live = game.state === 'in';
  return (
    <Pressable onPress={() => router.push({ pathname: '/game/[id]', params: { id: game.id, league: game.league } })}>
      <TicketCard className={cn('w-[230px] gap-2 p-3', className)}>
        <View className="flex-row items-center gap-1.5">
          <Eyebrow className="text-gold">{LEAGUE_LABEL[game.league]}</Eyebrow>
          <View className="flex-1" />
          {live && <View className="h-[7px] w-[7px] rounded-[4px] bg-live" />}
          <Text className={cn('font-body-semi text-[11px] uppercase', live ? 'text-live' : 'text-muted')}>
            {game.state === 'pre' ? gameTime(game.date) : game.detail}
          </Text>
        </View>
        <TeamRow team={game.away} live={live} showScore={game.state !== 'pre'} />
        <TeamRow team={game.home} live={live} showScore={game.state !== 'pre'} />
        <StubEdge bg={colors.paper} />
        <Text numberOfLines={1} className="font-body text-[11px] text-muted">
          {game.venue.name || 'Venue TBD'}
          {game.venue.city ? ` · ${game.venue.city}` : ''}
        </Text>
      </TicketCard>
    </Pressable>
  );
}
