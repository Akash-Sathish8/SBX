import { useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Navigation, Pencil } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { GameStub } from '@/components/GameStub';
import { ReviewRow } from '@/components/ReviewRow';
import { ShareCardSheet } from '@/components/share/ShareCardSheet';
import { ReviewShareCard } from '@/components/share/ReviewShareCard';
import { ExpertNotes } from '@/components/venue/ExpertNotes';
import { StadiumAmenities } from '@/components/venue/StadiumAmenities';
import { FieldPhotoStrip } from '@/components/venue/FieldPhotoStrip';
import { WhatToKnow } from '@/components/venue/WhatToKnow';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { Button } from '@/components/ui/Button';
import { Display, Eyebrow } from '@/components/ui/Type';
import { EmptyState } from '@/components/ui/EmptyState';
import { postReview, useGames, useReviews, useVenue, useVenueStats, useInvalidate } from '@/api/queries';
import { useSession } from '@/auth/useSession';
import { cardImg } from '@/api/config';
import { Image } from '@/theme/styled';
import { colors } from '@/theme/tokens';
import { score1 } from '@/lib/format';
import type { PublicReview } from '@/api/types';

// textAlignVertical is a React Native-only style with no Tailwind utility.
const styles = StyleSheet.create({ reviewInput: { textAlignVertical: 'top' } });

function localISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function VenueDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { venue, isLoading } = useVenue(id);
  const stats = useVenueStats(id);
  const reviews = useReviews('venue', id);
  const invalidate = useInvalidate();
  const { signedIn } = useSession();
  const [reviewDraft, setReviewDraft] = useState('');
  const [posting, setPosting] = useState(false);
  const [shareRv, setShareRv] = useState<PublicReview | null>(null);

  const upcoming = useGames({ venueId: id, from: localISO(new Date()), limit: 8 });
  const upcomingGames = useMemo(() => (upcoming.data ?? []).filter(g => !g.completed).slice(0, 8), [upcoming.data]);

  if (!venue) {
    return (
      <>
        <Stack.Screen options={{ title: 'VENUE' }} />
        <EmptyState title={isLoading ? 'Loading…' : 'Venue not found'} />
      </>
    );
  }

  const s = stats.data;
  const cityLine = [venue.city, venue.state].filter(Boolean).join(', ');

  function openDirections() {
    const q = encodeURIComponent(`${venue!.name} ${cityLine}`);
    // Apple Maps deep link; falls back to Google Maps on failure.
    Linking.openURL(`maps://?q=${q}`).catch(() => Linking.openURL(`https://maps.google.com/?q=${q}`).catch(() => {}));
  }

  async function submitReview() {
    if (!signedIn) {
      router.push('/sign-in');
      return;
    }
    if (!reviewDraft.trim()) return;
    setPosting(true);
    try {
      await postReview({ scope: 'venue', targetId: venue!.id, body: reviewDraft.trim() });
      setReviewDraft('');
      invalidate('reviews');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch {}
    setPosting(false);
  }

  return (
    <>
      <Stack.Screen options={{ title: venue.name.toUpperCase() }} />
      <ScrollView contentContainerClassName="pb-8" keyboardShouldPersistTaps="handled">
        <View className="m-4 overflow-hidden rounded-xl border-2 border-ink shadow-punch-lg">
          <Image
            source={{ uri: cardImg(venue.image) }}
            className="h-[190px] w-full bg-[#e9e9e6]"
            contentFit="cover"
            cachePolicy="disk"
          />
          <View className="gap-2 bg-cream p-3.5">
            <Display className="text-[21px]">{venue.name}</Display>
            <View className="flex-row items-center gap-2">
              <Text className="flex-1 font-body text-[13px] text-muted">
                {cityLine}
                {venue.indoor != null ? ` · ${venue.indoor ? 'Indoor' : 'Open air'}` : ''}
              </Text>
              {s && s.count > 0 && (
                <View className="flex-row items-center gap-1.5 rounded-lg border-2 border-ink bg-brand px-2 py-[3px]">
                  <Text className="font-display text-[16px] text-ink">{score1(s.score)}</Text>
                  <Text className="font-body-semi text-[10px] text-ink">
                    {s.count} FAN{s.count === 1 ? '' : 'S'}
                  </Text>
                </View>
              )}
            </View>
            {venue.teams.length > 0 && (
              <View className="flex-row flex-wrap gap-2.5">
                {venue.teams.map(t => (
                  <Pressable
                    key={`${t.league}:${t.id}`}
                    onPress={() => router.push({ pathname: '/team/[id]', params: { id: t.id, league: t.league } })}
                    className="flex-row items-center gap-[5px]"
                  >
                    <TeamLogo uri={t.logo} abbr={t.abbr} size={22} />
                    <Text className="font-body-semi text-[12px] text-muted">{t.abbr}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            <View className="flex-row flex-wrap gap-2">
              <Button
                title="Directions"
                variant="dark"
                size="sm"
                icon={<Navigation size={14} color={colors.brand} />}
                onPress={openDirections}
              />
              {/* A venue with exactly one tenant can skip the sport and team
                  steps entirely. Shared grounds (MetLife, SoFi) preselect only
                  the sport — guessing which tenant you saw would be wrong. */}
              {/* 31 venues have no tenant teams at all (Arthur Ashe, Bethpage,
                  the event grounds) — there is no league to open the funnel on,
                  so the action is hidden rather than left inert. */}
              <Button
                title="Log a game"
                variant="brand"
                size="sm"
                disabled={!venue.teams[0]?.league}
                icon={<Pencil size={14} color={colors.ink} />}
                onPress={() => {
                  const only = venue.teams.length === 1 ? venue.teams[0] : null;
                  const league = only?.league ?? venue.teams[0]?.league;
                  if (!league) return;
                  router.push({
                    pathname: '/rank',
                    params: only ? { league, teamAbbr: only.abbr, teamName: only.displayName } : { league },
                  });
                }}
              />
            </View>
          </View>
        </View>

        {s && s.count > 0 && (
          <View className="mx-4 flex-row gap-2">
            {(
              [
                ['Fans', s.fans],
                ['Food', s.food],
                ['Unique', s.unique],
                ['Stadium', s.stadium],
              ] as const
            ).map(([label, v]) => (
              <View key={label} className="flex-1 items-center rounded-[9px] border border-line bg-cream py-2">
                <Display className="text-[16px]">{score1(v)}</Display>
                <Eyebrow>{label}</Eyebrow>
              </View>
            ))}
          </View>
        )}

        {upcomingGames.length > 0 && (
          <>
            <SectionHeader eyebrow="Get in the building" title="Upcoming" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-3 px-4 pb-1">
              {upcomingGames.map(g => (
                <GameStub key={`${g.league}:${g.id}`} game={g} />
              ))}
            </ScrollView>
          </>
        )}

        {/* self-hiding: renders nothing until curated notes exist */}
        <ExpertNotes scope="venue" targetId={venue.id} />

        <SectionHeader eyebrow="From fans who went" title="What to know" />
        <WhatToKnow key={`venue:${venue.id}`} scope="venue" targetId={venue.id} />

        <SectionHeader eyebrow="The word" title="Reviews" />
        <View className="gap-2 px-4 pb-3">
          <TextInput
            multiline
            placeholder={signedIn ? 'How was your experience here?' : 'Sign in to leave a review…'}
            placeholderTextColor={colors.mutedDark}
            value={reviewDraft}
            onChangeText={setReviewDraft}
            onFocus={() => {
              if (!signedIn) router.push('/sign-in');
            }}
            className="min-h-16 rounded-[10px] border-2 border-line bg-cream p-3 font-body text-[14px] text-ink"
            style={styles.reviewInput}
          />
          {reviewDraft.trim() ? (
            <Button title="Post review" variant="brand" size="sm" loading={posting} onPress={submitReview} />
          ) : null}
        </View>
        {reviews.data?.length ? (
          reviews.data.map(r => (
            <ReviewRow
              key={r.id}
              review={r}
              onVoted={() => invalidate('reviews')}
              onShare={r.mine ? () => setShareRv(r) : undefined}
            />
          ))
        ) : (
          <Text className="px-4 font-body text-[13px] text-muted">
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
              venueImage: venue.image,
              teamLogo: venue.teams?.[0]?.logo,
              teamColor: venue.teams?.[0]?.color,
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
  );
}
