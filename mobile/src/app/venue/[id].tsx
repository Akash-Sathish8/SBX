import { useMemo, useRef, useState } from 'react'
import { Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { Stack, router, useLocalSearchParams } from 'expo-router'
import { Image } from 'expo-image'
import { Navigation } from 'lucide-react-native'
import * as Haptics from 'expo-haptics'
import { GameStub } from '@/components/GameStub'
import { ReviewRow } from '@/components/ReviewRow'
import { ShareCardSheet } from '@/components/share/ShareCardSheet'
import { ReviewShareCard } from '@/components/share/ReviewShareCard'
import { ExpertNotes } from '@/components/venue/ExpertNotes'
import { StadiumAmenities } from '@/components/venue/StadiumAmenities'
import { FieldPhotoStrip } from '@/components/venue/FieldPhotoStrip'
import { WhatToKnow } from '@/components/venue/WhatToKnow'
import { SectionHeader } from '@/components/ui/SectionHeader'
import { TeamLogo } from '@/components/ui/TeamLogo'
import { Button } from '@/components/ui/Button'
import { Display, Eyebrow } from '@/components/ui/Type'
import { EmptyState } from '@/components/ui/EmptyState'
import {
  postReview,
  useGames,
  useReviews,
  useVenue,
  useVenueStats,
  useInvalidate,
} from '@/api/queries'
import { useSession } from '@/auth/useSession'
import { cardImg } from '@/api/config'
import { colors, font } from '@/theme/tokens'
import { punchLg } from '@/theme/shadows'
import { score1 } from '@/lib/format'
import type { PublicReview } from '@/api/types'

function localISO(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export default function VenueDetail() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { venue, isLoading } = useVenue(id)
  const stats = useVenueStats(id)
  const reviews = useReviews('venue', id)
  const invalidate = useInvalidate()
  const { signedIn } = useSession()
  const [reviewDraft, setReviewDraft] = useState('')
  const [posting, setPosting] = useState(false)
  const [shareRv, setShareRv] = useState<PublicReview | null>(null)
  const scrollRef = useRef<ScrollView>(null)

  const upcoming = useGames({ venueId: id, from: localISO(new Date()), limit: 8 })
  const upcomingGames = useMemo(
    () => (upcoming.data ?? []).filter((g) => !g.completed).slice(0, 8),
    [upcoming.data],
  )

  if (!venue) {
    return (
      <>
        <Stack.Screen options={{ title: 'VENUE' }} />
        <EmptyState title={isLoading ? 'Loading…' : 'Venue not found'} />
      </>
    )
  }

  const s = stats.data
  const cityLine = [venue.city, venue.state].filter(Boolean).join(', ')

  function openDirections() {
    const q = encodeURIComponent(`${venue!.name} ${cityLine}`)
    // Apple Maps deep link; falls back to Google Maps on failure.
    Linking.openURL(`maps://?q=${q}`).catch(() =>
      Linking.openURL(`https://maps.google.com/?q=${q}`).catch(() => {}),
    )
  }

  async function submitReview() {
    if (!signedIn) {
      router.push('/sign-in')
      return
    }
    if (!reviewDraft.trim()) return
    setPosting(true)
    try {
      await postReview({ scope: 'venue', targetId: venue!.id, body: reviewDraft.trim() })
      setReviewDraft('')
      invalidate('reviews')
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
    } catch {}
    setPosting(false)
  }

  return (
    <>
      <Stack.Screen options={{ title: venue.name.toUpperCase() }} />
      <ScrollView ref={scrollRef} contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        <View style={{ margin: 16, borderWidth: 2, borderColor: colors.ink, borderRadius: 12, overflow: 'hidden', ...punchLg }}>
          <Image
            source={{ uri: cardImg(venue.image) }}
            style={{ width: '100%', height: 190, backgroundColor: '#e9e9e6' }}
            contentFit="cover"
            cachePolicy="disk"
          />
          <View style={{ backgroundColor: colors.cream, padding: 14, gap: 8 }}>
            <Display size={21}>{venue.name}</Display>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ flex: 1, fontFamily: font.sans, fontSize: 13, color: colors.muted }}>
                {cityLine}
                {venue.indoor != null ? ` · ${venue.indoor ? 'Indoor' : 'Open air'}` : ''}
              </Text>
              {s && s.count > 0 && (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    backgroundColor: colors.brand,
                    borderWidth: 2,
                    borderColor: colors.ink,
                    borderRadius: 8,
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                  }}
                >
                  <Text style={{ fontFamily: font.display, fontSize: 16, color: colors.ink }}>
                    {score1(s.score)}
                  </Text>
                  <Text style={{ fontFamily: font.sansSemi, fontSize: 10, color: colors.ink }}>
                    {s.count} FAN{s.count === 1 ? '' : 'S'}
                  </Text>
                </View>
              )}
            </View>
            {venue.teams.length > 0 && (
              <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                {venue.teams.map((t) => (
                  <Pressable
                    key={`${t.league}:${t.id}`}
                    onPress={() =>
                      router.push({ pathname: '/team/[id]', params: { id: t.id, league: t.league } })
                    }
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
                  >
                    <TeamLogo uri={t.logo} abbr={t.abbr} size={22} />
                    <Text style={{ fontFamily: font.sansSemi, fontSize: 12, color: colors.muted }}>
                      {t.abbr}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
            <Button
              title="Directions"
              variant="dark"
              size="sm"
              icon={<Navigation size={14} color={colors.brand} />}
              onPress={openDirections}
            />
          </View>
        </View>

        {s && s.count > 0 && (
          <View style={{ flexDirection: 'row', marginHorizontal: 16, gap: 8 }}>
            {(
              [
                ['Fans', s.fans],
                ['Food', s.food],
                ['Unique', s.unique],
                ['Stadium', s.stadium],
              ] as const
            ).map(([label, v]) => (
              <View
                key={label}
                style={{
                  flex: 1,
                  backgroundColor: colors.cream,
                  borderWidth: 1,
                  borderColor: colors.line,
                  borderRadius: 9,
                  alignItems: 'center',
                  paddingVertical: 8,
                }}
              >
                <Display size={16}>{score1(v)}</Display>
                <Eyebrow>{label}</Eyebrow>
              </View>
            ))}
          </View>
        )}

        {upcomingGames.length > 0 && (
          <>
            <SectionHeader eyebrow="Get in the building" title="Upcoming" />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingBottom: 4 }}
            >
              {upcomingGames.map((g) => (
                <GameStub key={`${g.league}:${g.id}`} game={g} />
              ))}
            </ScrollView>
          </>
        )}

        {/* self-hiding: renders nothing until curated notes exist */}
        <ExpertNotes scope="venue" targetId={venue.id} />

        <SectionHeader eyebrow="From fans who went" title="What to know" />
        <WhatToKnow scope="venue" targetId={venue.id} scrollRef={scrollRef} />

        <SectionHeader eyebrow="The word" title="Reviews" />
        <View style={{ paddingHorizontal: 16, paddingBottom: 12, gap: 8 }}>
          <TextInput
            multiline
            placeholder={signedIn ? 'How was your experience here?' : 'Sign in to leave a review…'}
            placeholderTextColor={colors.mutedDark}
            value={reviewDraft}
            onChangeText={setReviewDraft}
            onFocus={() => {
              if (!signedIn) router.push('/sign-in')
            }}
            style={{
              backgroundColor: colors.cream,
              borderWidth: 2,
              borderColor: colors.line,
              borderRadius: 10,
              padding: 12,
              minHeight: 64,
              textAlignVertical: 'top',
              fontFamily: font.sans,
              fontSize: 14,
              color: colors.ink,
            }}
          />
          {reviewDraft.trim() ? (
            <Button title="Post review" variant="brand" size="sm" loading={posting} onPress={submitReview} />
          ) : null}
        </View>
        {reviews.data?.length ? (
          reviews.data.map((r) => (
            <ReviewRow
              key={r.id}
              review={r}
              onVoted={() => invalidate('reviews')}
              onShare={r.mine ? () => setShareRv(r) : undefined}
            />
          ))
        ) : (
          <Text style={{ paddingHorizontal: 16, fontFamily: font.sans, fontSize: 13, color: colors.muted }}>
            {reviews.isLoading ? 'Loading reviews…' : 'Be the first to review this venue.'}
          </Text>
        )}

        {/* both self-hiding: curated data exists for a handful of venues */}
        <FieldPhotoStrip venueId={venue.id} />
        <StadiumAmenities venueId={venue.id} venueName={venue.name} />
      </ScrollView>

      {shareRv ? (
        <ShareCardSheet onClose={() => setShareRv(null)}>
          <ReviewShareCard
            r={{
              venueName: venue.name,
              venueCity: venue.city,
              author: shareRv.author,
              body: shareRv.body,
              rating: shareRv.rating,
              createdAt: shareRv.createdAt,
              net: shareRv.up - shareRv.down,
            }}
          />
        </ShareCardSheet>
      ) : null}
    </>
  )
}
