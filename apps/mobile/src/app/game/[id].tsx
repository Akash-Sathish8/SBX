import { Pressable, ScrollView, Text, View } from 'react-native'
import { Stack, router, useLocalSearchParams } from 'expo-router'
import { MapPin } from 'lucide-react-native'
import { TicketCard } from '@/components/ui/TicketCard'
import { StubEdge } from '@/components/ui/StubEdge'
import { TeamLogo } from '@/components/ui/TeamLogo'
import { Button } from '@/components/ui/Button'
import { Display, Eyebrow } from '@/components/ui/Type'
import { EmptyState } from '@/components/ui/EmptyState'
import { useGame, useMatchScore } from '@/api/queries'
import { colors, font } from '@/theme/tokens'
import { gameDay, gameTime } from '@/lib/format'
import type { GameTeam, League } from '@/api/types'
import { LEAGUE_LABEL } from '@/api/types'

function BigTeam({ team, score }: { team: GameTeam; score: number | null }) {
  return (
    <View style={{ alignItems: 'center', gap: 6, flex: 1 }}>
      <TeamLogo uri={team.logo} abbr={team.abbr} size={64} />
      <Text
        numberOfLines={2}
        style={{ fontFamily: font.sansX, fontSize: 13, color: colors.ink, textAlign: 'center' }}
      >
        {team.displayName}
      </Text>
      {score != null && (
        <Display size={30} color={team.winner ? colors.ink : colors.muted}>
          {score}
        </Display>
      )}
    </View>
  )
}

export default function GameDetail() {
  const { id, league } = useLocalSearchParams<{ id: string; league: League }>()
  const game = useGame(id, league)
  const live = useMatchScore(game.data ?? undefined)

  const g = game.data
  if (!g) {
    return (
      <>
        <Stack.Screen options={{ title: 'GAME' }} />
        <EmptyState
          title={game.isLoading ? 'Loading…' : 'Game not found'}
          caption={game.isLoading ? undefined : 'This one may have left the index.'}
        />
      </>
    )
  }

  const homeScore = live.data?.home.score ?? g.home.score
  const awayScore = live.data?.away.score ?? g.away.score
  const detail = live.data?.detail ?? g.detail
  const isLive = (live.data?.status ?? g.state) === 'in'
  const showScores = (live.data?.status ?? g.state) !== 'pre'

  return (
    <>
      <Stack.Screen options={{ title: g.shortName || 'GAME' }} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 14 }}>
        <TicketCard style={{ padding: 16, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Eyebrow color={colors.gold}>{LEAGUE_LABEL[g.league]}</Eyebrow>
            <View style={{ flex: 1 }} />
            {isLive && (
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.live }} />
            )}
            <Text
              style={{
                fontFamily: font.sansSemi,
                fontSize: 12,
                textTransform: 'uppercase',
                color: isLive ? colors.live : colors.muted,
              }}
            >
              {g.state === 'pre' ? `${gameDay(g.date)} · ${gameTime(g.date)}` : detail}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
            <BigTeam team={g.away} score={showScores ? awayScore : null} />
            <Display size={18} color={colors.mutedDark} style={{ marginTop: 22 }}>
              @
            </Display>
            <BigTeam team={g.home} score={showScores ? homeScore : null} />
          </View>
          <StubEdge bg={colors.paper} />
          {g.venue.name ? (
            <Pressable
              onPress={() =>
                g.venue.id && router.push({ pathname: '/venue/[id]', params: { id: g.venue.id } })
              }
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
            >
              <MapPin size={15} color={colors.gold} />
              <Text style={{ flex: 1, fontFamily: font.sansBold, fontSize: 13, color: colors.ink }}>
                {g.venue.name}
                {g.venue.city ? `, ${g.venue.city}` : ''}
              </Text>
              {g.venue.id && (
                <Text style={{ fontFamily: font.sansSemi, fontSize: 12, color: colors.gold }}>
                  Venue guide →
                </Text>
              )}
            </Pressable>
          ) : null}
        </TicketCard>

        <Button
          title="Log this game"
          variant="punch"
          size="lg"
          onPress={() =>
            router.push({ pathname: '/(tabs)/rank', params: { gameId: g.id, league: g.league } })
          }
        />
        <Text style={{ fontFamily: font.sans, fontSize: 12.5, color: colors.muted, textAlign: 'center' }}>
          Were you in the building? Rate it on the four pillars and it joins your rankings.
        </Text>
      </ScrollView>
    </>
  )
}
