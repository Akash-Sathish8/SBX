import { Pressable, Text, View } from 'react-native'
import { router } from 'expo-router'
import { TicketCard } from '@/components/ui/TicketCard'
import { StubEdge } from '@/components/ui/StubEdge'
import { TeamLogo } from '@/components/ui/TeamLogo'
import { Eyebrow } from '@/components/ui/Type'
import { colors, font } from '@/theme/tokens'
import { gameTime } from '@/lib/format'
import type { Game, GameTeam } from '@/api/types'
import { LEAGUE_LABEL } from '@/api/types'

function TeamRow({ team, live, showScore }: { team: GameTeam; live: boolean; showScore: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <TeamLogo uri={team.logo} abbr={team.abbr} size={26} />
      <Text
        numberOfLines={1}
        style={{ flex: 1, fontFamily: font.sansBold, fontSize: 14, color: colors.ink }}
      >
        {team.shortName || team.abbr}
      </Text>
      {showScore && team.score != null && (
        <Text
          style={{
            fontFamily: font.display,
            fontSize: 17,
            color: live ? colors.live : team.winner ? colors.ink : colors.muted,
          }}
        >
          {team.score}
        </Text>
      )}
    </View>
  )
}

// One "tonight" ticket stub — the app version of the web homepage's
// perforated game cards.
export function GameStub({ game, width = 230 }: { game: Game; width?: number }) {
  const live = game.state === 'in'
  return (
    <Pressable
      onPress={() =>
        router.push({ pathname: '/game/[id]', params: { id: game.id, league: game.league } })
      }
    >
      <TicketCard style={{ width, padding: 12, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Eyebrow color={colors.gold}>{LEAGUE_LABEL[game.league]}</Eyebrow>
          <View style={{ flex: 1 }} />
          {live && (
            <View
              style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.live }}
            />
          )}
          <Text
            style={{
              fontFamily: font.sansSemi,
              fontSize: 11,
              color: live ? colors.live : colors.muted,
              textTransform: 'uppercase',
            }}
          >
            {game.state === 'pre' ? gameTime(game.date) : game.detail}
          </Text>
        </View>
        <TeamRow team={game.away} live={live} showScore={game.state !== 'pre'} />
        <TeamRow team={game.home} live={live} showScore={game.state !== 'pre'} />
        <StubEdge bg={colors.paper} />
        <Text numberOfLines={1} style={{ fontFamily: font.sans, fontSize: 11, color: colors.muted }}>
          {game.venue.name || 'Venue TBD'}
          {game.venue.city ? ` · ${game.venue.city}` : ''}
        </Text>
      </TicketCard>
    </Pressable>
  )
}
