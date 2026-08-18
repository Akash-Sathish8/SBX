import { Pressable, Text, View } from 'react-native'
import { router } from 'expo-router'
import { TicketCard } from '@/components/ui/TicketCard'
import { Display } from '@/components/ui/Type'
import { colors, font } from '@/theme/tokens'
import { score1 } from '@/lib/format'

// Ranked-experience ticket: brand "ADMIT ONE" rail on the left, venue + score
// on the stock — the app version of the web homepage's ranked cards.
export function AdmitOneCard({
  rank,
  name,
  city,
  score,
  count,
  venueId,
}: {
  rank: number
  name: string
  city?: string
  score: number
  count: number
  venueId: string
}) {
  return (
    <Pressable onPress={() => router.push({ pathname: '/venue/[id]', params: { id: venueId } })}>
      <TicketCard style={{ flexDirection: 'row', overflow: 'hidden', marginHorizontal: 16, marginBottom: 10 }}>
        <View
          style={{
            backgroundColor: colors.brand,
            width: 30,
            alignItems: 'center',
            justifyContent: 'center',
            borderRightWidth: 2,
            borderRightColor: colors.ink,
          }}
        >
          <Text
            style={{
              fontFamily: font.sansX,
              fontSize: 9,
              letterSpacing: 2,
              color: colors.ink,
              transform: [{ rotate: '-90deg' }],
              width: 80,
              textAlign: 'center',
            }}
          >
            ADMIT ONE
          </Text>
        </View>
        <View style={{ flex: 1, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Display size={22} color={colors.mutedDark}>
            {String(rank).padStart(2, '0')}
          </Display>
          <View style={{ flex: 1 }}>
            <Display size={15} numberOfLines={1}>
              {name}
            </Display>
            <Text style={{ fontFamily: font.sans, fontSize: 12, color: colors.muted }}>
              {city || ''}
              {count ? `  ·  ${count} rating${count === 1 ? '' : 's'}` : ''}
            </Text>
          </View>
          <View
            style={{
              backgroundColor: colors.ink,
              borderRadius: 8,
              paddingHorizontal: 8,
              paddingVertical: 4,
            }}
          >
            <Text style={{ fontFamily: font.display, fontSize: 16, color: colors.brand }}>
              {score1(score)}
            </Text>
          </View>
        </View>
      </TicketCard>
    </Pressable>
  )
}
