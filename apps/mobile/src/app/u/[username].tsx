import { useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { Stack, router, useLocalSearchParams } from 'expo-router'
import * as Haptics from 'expo-haptics'
import { Avatar } from '@/components/Avatar'
import { ReviewRow } from '@/components/ReviewRow'
import { SectionHeader } from '@/components/ui/SectionHeader'
import { TicketCard } from '@/components/ui/TicketCard'
import { TeamLogo } from '@/components/ui/TeamLogo'
import { Button } from '@/components/ui/Button'
import { Display, Eyebrow } from '@/components/ui/Type'
import { EmptyState } from '@/components/ui/EmptyState'
import { follow, unfollow, usePublicProfile, useInvalidate } from '@/api/queries'
import { useSession } from '@/auth/useSession'
import { colors, font } from '@/theme/tokens'
import { score1 } from '@/lib/format'

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={{ alignItems: 'center', flex: 1 }}>
      <Display size={18}>{value}</Display>
      <Eyebrow>{label}</Eyebrow>
    </View>
  )
}

export default function PublicProfile() {
  const { username } = useLocalSearchParams<{ username: string }>()
  const profile = usePublicProfile(username)
  const { signedIn } = useSession()
  const invalidate = useInvalidate()
  const [busy, setBusy] = useState(false)

  const p = profile.data
  if (!p) {
    return (
      <>
        <Stack.Screen options={{ title: username ? `@${username}`.toUpperCase() : 'FAN' }} />
        <EmptyState title={profile.isLoading ? 'Loading…' : 'Fan not found'} />
      </>
    )
  }

  async function toggleFollow() {
    if (!signedIn) {
      router.push('/sign-in')
      return
    }
    setBusy(true)
    try {
      await (p!.isFollowing ? unfollow(p!.username) : follow(p!.username))
      Haptics.selectionAsync().catch(() => {})
      invalidate('u')
    } catch {}
    setBusy(false)
  }

  return (
    <>
      <Stack.Screen options={{ title: `@${p.username}`.toUpperCase() }} />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <View style={{ padding: 16 }}>
          <TicketCard style={{ padding: 16, gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <Avatar avatar={p.avatar} name={p.displayName || p.username} size={54} />
              <View style={{ flex: 1 }}>
                <Display size={19} numberOfLines={1}>
                  {p.displayName || p.username}
                </Display>
                <Text style={{ fontFamily: font.sansSemi, fontSize: 13, color: colors.gold }}>
                  @{p.username}
                </Text>
              </View>
              {!p.mine && (
                <Button
                  title={p.isFollowing ? 'Following' : 'Follow'}
                  variant={p.isFollowing ? 'outline' : 'punch'}
                  size="sm"
                  loading={busy}
                  onPress={toggleFollow}
                />
              )}
            </View>
            {p.bio ? (
              <Text style={{ fontFamily: font.sans, fontSize: 13, color: colors.muted, lineHeight: 19 }}>
                {p.bio}
              </Text>
            ) : null}
            <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12 }}>
              <Stat label="Logged" value={p.rankings.length} />
              <Stat label="Followers" value={p.followers} />
              <Stat label="Following" value={p.following} />
            </View>
          </TicketCard>
        </View>

        <SectionHeader eyebrow="Their board" title="Rankings" />
        {p.rankings.length ? (
          p.rankings.slice(0, 15).map((r, i) => (
            <View
              key={r.gameId}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                marginHorizontal: 16,
                marginBottom: 8,
                backgroundColor: colors.cream,
                borderWidth: 1,
                borderColor: colors.line,
                borderRadius: 9,
                padding: 10,
              }}
            >
              <Display size={15} color={colors.mutedDark}>
                {String(i + 1).padStart(2, '0')}
              </Display>
              <TeamLogo uri={r.awayLogo} abbr={r.away} size={22} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ fontFamily: font.sansBold, fontSize: 13, color: colors.ink }}>
                  {r.away} @ {r.home}
                </Text>
                <Text numberOfLines={1} style={{ fontFamily: font.sans, fontSize: 11, color: colors.muted }}>
                  {r.venue}
                </Text>
              </View>
              <Text style={{ fontFamily: font.display, fontSize: 15, color: colors.gold }}>
                {score1(r.score)}
              </Text>
            </View>
          ))
        ) : (
          <Text style={{ paddingHorizontal: 16, fontFamily: font.sans, fontSize: 13, color: colors.muted }}>
            No games logged yet.
          </Text>
        )}

        {p.reviews.length > 0 && (
          <>
            <SectionHeader eyebrow="Their takes" title="Reviews" />
            {p.reviews.slice(0, 10).map((r) => (
              <ReviewRow key={r.id} review={r} onVoted={() => invalidate('u')} />
            ))}
          </>
        )}
      </ScrollView>
    </>
  )
}
