import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { ChevronRight, Landmark, ListOrdered, Pencil, Rss, Trophy, UserRound } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { AppHeader } from '@/components/AppHeader';
import { Avatar } from '@/components/Avatar';
import { ReviewRow } from '@/components/ReviewRow';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { TicketCard } from '@/components/ui/TicketCard';
import { Button } from '@/components/ui/Button';
import { Display, Eyebrow } from '@/components/ui/Type';
import { Diary } from '@/components/profile/Diary';
import { ShareCardSheet } from '@/components/share/ShareCardSheet';
import { ReviewShareCard } from '@/components/share/ReviewShareCard';
import { FavoritesRow } from '@/components/profile/FavoritesRow';
import { MyGuides } from '@/components/profile/MyGuides';
import { ProfileStats } from '@/components/profile/ProfileStats';
import {
  deleteVenuePlan,
  postFeedback,
  useMyReviews,
  useProfile,
  useServerRankings,
  useVenuePlans,
  useVenues,
} from '@/api/queries';
import { LEAGUE_LABEL, PRO_LEAGUES, type ProfilePlan, type PublicReview } from '@/api/types';
import { useSession } from '@/auth/useSession';
import { authClient } from '@/auth/authClient';
import { useMyRankings } from '@/lib/myRankings';
import { queryClient } from '@/lib/queryClient';
import { cn } from '@/lib/cn';
import { colors } from '@/theme/tokens';
import { score1 } from '@/lib/format';
import { useDismissKeyboardOnBlur } from '@/lib/useDismissKeyboardOnBlur';

// `leading-*` compiles to a unitless multiple of the font size and
// textAlignVertical is React Native-only, so neither has a class equivalent.
const styles = StyleSheet.create({
  blurb: { lineHeight: 20 },
  bio: { lineHeight: 19 },
  feedbackInput: { textAlignVertical: 'top' },
});

const CARD_LIST = 'mx-4 overflow-hidden rounded-[10px] border border-line bg-cream';
const STAT_BAND = 'flex-row border-t border-t-line pt-3';

// ↔ web src/routes/profile.tsx + src/components/profile/ProfileView.tsx —
// the same Letterboxd-style profile: identity (avatar, bio, stats, stadium
// chips), pinned favorite venues, saved guides (private), the diary of every
// logged game, ratings stats, and reviews. Signed out, the diary + stats still
// render from this phone's local rankings (web parity), topped by the
// create-account banner.

function Row({ icon, label, onPress }: { icon: React.ReactNode; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} className="flex-row items-center gap-3 border-b border-b-line p-3.5">
      {icon}
      <Text className="flex-1 font-body-bold text-[14px] text-ink">{label}</Text>
      <ChevronRight size={17} color={colors.mutedDark} />
    </Pressable>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <View className="flex-1 items-center">
      <Display className="text-[20px]">{value}</Display>
      <Eyebrow>{label}</Eyebrow>
    </View>
  );
}

// Stadium-checklist chip — one per pro league with visits (web header chips).
function StadiumChip({ label, ghost }: { label: string; ghost?: boolean }) {
  return (
    <Pressable
      onPress={() => router.push('/checklist')}
      className={cn('rounded-[4px] border-2 px-2 py-1', ghost ? 'border-line bg-transparent' : 'border-ink bg-brand')}
    >
      <Text className={cn('font-body-bold text-[10px] uppercase tracking-[.5px]', ghost ? 'text-muted' : 'text-ink')}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function You() {
  // Returning to this tab used to bring the keyboard back up over the tab bar.
  const feedbackRef = useRef<TextInput>(null);
  useDismissKeyboardOnBlur(feedbackRef);

  const { signedIn, user } = useSession();
  const profile = useProfile(signedIn);
  const myRankings = useMyRankings();
  const serverRankings = useServerRankings(signedIn);
  const myReviews = useMyReviews(signedIn);
  const venuePlans = useVenuePlans(signedIn);
  const venues = useVenues();
  const [feedback, setFeedback] = useState('');
  const [feedbackState, setFeedbackState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [shareRv, setShareRv] = useState<PublicReview | null>(null);

  // Signed in, D1 is authoritative (web rule); the local mirror covers the
  // gap while it loads and is the whole story signed out.
  const rankings = useMemo(
    () => (signedIn ? serverRankings.data : undefined) ?? myRankings.data ?? [],
    [signedIn, serverRankings.data, myRankings.data]
  );

  const summary = useMemo(() => {
    const games = rankings.length;
    const venuesN = new Set(rankings.map(r => (r.venue ?? '').trim().toLowerCase()).filter(Boolean)).size;
    const avg = games ? rankings.reduce((s, r) => s + r.score, 0) / games : 0;
    return { games, venuesN, avg };
  }, [rankings]);

  const venuesById = useMemo(() => new Map((venues.data ?? []).map(v => [v.id, v])), [venues.data]);

  // Optimistic guide delete; the DELETE response returns the refreshed list,
  // which we adopt (web convention).
  const deletePlan = (id: string) => {
    queryClient.setQueryData(['venue-plans'], (prev: ProfilePlan[] | undefined) =>
      (prev ?? []).filter(p => p.id !== id)
    );
    deleteVenuePlan(id)
      .then(list => queryClient.setQueryData(['venue-plans'], list))
      .catch(() => {});
  };

  async function sendFeedback() {
    if (!feedback.trim()) return;
    setFeedbackState('sending');
    try {
      await postFeedback({ body: feedback.trim(), path: 'app:you' });
      setFeedback('');
      setFeedbackState('sent');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch {
      setFeedbackState('error');
    }
  }

  if (!signedIn) {
    // Web parity: the create-account banner up top, then the diary + stats
    // this phone already knows about (rankings work signed out).
    return (
      <View className="flex-1 bg-paper">
        <AppHeader />
        <ScrollView contentContainerClassName="pb-7">
          <View className="p-4">
            <TicketCard className="items-center gap-3 p-[18px]">
              <UserRound size={38} color={colors.mutedDark} strokeWidth={1.8} />
              <Display>Your Snapback</Display>
              <Text className="text-center font-body text-[14px] text-muted" style={styles.blurb}>
                Create a free account so your diary, reviews, and favorites follow you to any device.
                {rankings.length
                  ? `\n\nYou have ${rankings.length} game${rankings.length === 1 ? '' : 's'} logged on this phone ready to sync.`
                  : ''}
              </Text>
              <Button title="Sign in" variant="punch" size="lg" onPress={() => router.push('/sign-in')} />
            </TicketCard>
          </View>
          <View className={cn(CARD_LIST, 'mb-4')}>
            <Row
              icon={<Landmark size={18} color={colors.ink} />}
              label="Stadium checklist"
              onPress={() => router.push('/checklist')}
            />
            <Row
              icon={<Trophy size={18} color={colors.ink} />}
              label="Bucket list"
              onPress={() => router.push('/bucket-list')}
            />
          </View>
          {rankings.length ? (
            <>
              <Diary rankings={rankings} mine shareHandle={null} />
              <ProfileStats rankings={rankings} mine />
            </>
          ) : null}
        </ScrollView>
      </View>
    );
  }

  const p = profile.data;
  const username = p?.username ?? user?.username ?? '';
  const sinceYear = p?.createdAt ? new Date(p.createdAt).getFullYear() : null;
  const chipLeagues = PRO_LEAGUES.filter(l => (p?.stadiums?.[l]?.visited ?? 0) > 0);

  return (
    <View className="flex-1 bg-paper">
      <AppHeader />
      <ScrollView contentContainerClassName="pb-7" keyboardShouldPersistTaps="handled">
        <View className="p-4">
          <TicketCard className="gap-3.5 p-4">
            <View className="flex-row items-center gap-3.5">
              <Avatar avatar={p?.avatar} name={p?.displayName || username} size={54} />
              <View className="flex-1">
                <Display className="text-[19px]" numberOfLines={1}>
                  {p?.displayName || username || 'Fan'}
                </Display>
                <Text className="font-body-semi text-[13px] text-gold">@{username}</Text>
                {sinceYear ? (
                  <Text className="mt-0.5 font-body-bold text-[10px] uppercase tracking-[.6px] text-muted-dark">
                    Member since {sinceYear}
                  </Text>
                ) : null}
              </View>
              <Pressable
                onPress={() => router.push('/edit-profile')}
                hitSlop={8}
                accessibilityLabel="Edit profile"
                className="rounded-2xl border-2 border-ink bg-brand p-[7px]"
              >
                <Pencil size={14} color={colors.ink} />
              </Pressable>
            </View>
            {p?.bio ? (
              <Text className="font-body text-[13px] text-muted" style={styles.bio}>
                {p.bio}
              </Text>
            ) : (
              <Pressable onPress={() => router.push('/edit-profile')}>
                <Text className="font-body text-[13px] italic text-muted-dark" style={styles.bio}>
                  Add a bio so fans know what you're about — tap to edit your profile.
                </Text>
              </Pressable>
            )}
            {p?.stadiums ? (
              <View className="flex-row flex-wrap gap-[7px]">
                {chipLeagues.map(l => {
                  const s = p.stadiums[l]!;
                  return <StadiumChip key={l} label={`🏟 ${LEAGUE_LABEL[l]} ${s.visited}/${s.total}`} />;
                })}
                {!chipLeagues.length ? <StadiumChip ghost label="🏟 Start your stadium checklist →" /> : null}
              </View>
            ) : null}
            <View className={STAT_BAND}>
              <Stat label="Games" value={summary.games} />
              <Stat label="Venues" value={summary.venuesN} />
              <Stat label="Avg" value={summary.avg ? score1(summary.avg) : '–'} />
            </View>
            <View className={STAT_BAND}>
              <Stat label="Followers" value={p?.followers ?? 0} />
              <Stat label="Following" value={p?.following ?? 0} />
            </View>
          </TicketCard>
        </View>

        <View className={CARD_LIST}>
          <Row
            icon={<ListOrdered size={18} color={colors.ink} />}
            label="My rankings"
            onPress={() => router.push('/rank')}
          />
          <Row
            icon={<Landmark size={18} color={colors.ink} />}
            label="Stadium checklist"
            onPress={() => router.push('/checklist')}
          />
          <Row
            icon={<Trophy size={18} color={colors.ink} />}
            label="Bucket list"
            onPress={() => router.push('/bucket-list')}
          />
          <Row
            icon={<Rss size={18} color={colors.ink} />}
            label="Following feed"
            onPress={() => router.push('/feed')}
          />
          <Row
            icon={<UserRound size={18} color={colors.ink} />}
            label="My public profile"
            onPress={() => router.push({ pathname: '/u/[username]', params: { username } })}
          />
        </View>

        <FavoritesRow favorites={p?.favorites ?? []} venuesById={venuesById} mine />

        <MyGuides plans={venuePlans.data ?? []} venuesById={venuesById} onDelete={deletePlan} />

        <Diary rankings={rankings} mine shareHandle={username || null} />

        <ProfileStats rankings={rankings} stadiums={p?.stadiums} mine />

        <SectionHeader eyebrow="Your takes" title={`Reviews · ${myReviews.data?.length ?? 0}`} />
        {myReviews.data?.length ? (
          myReviews.data.map(r => (
            <ReviewRow
              key={r.id}
              review={r}
              onVoted={() => queryClient.invalidateQueries({ queryKey: ['my-reviews'] })}
              // /api/reviews?by=mine rows carry no venue name — only share the
              // venue-scope ones we can resolve locally (web parity: share
              // requires a venueName).
              onShare={r.scope === 'venue' && venuesById.get(r.targetId) ? () => setShareRv(r) : undefined}
            />
          ))
        ) : (
          <Text className="px-4 font-body text-[13px] text-muted">You haven't written any reviews yet.</Text>
        )}

        <SectionHeader eyebrow="Help us build" title="Feedback" />
        <View className="gap-2.5 px-4">
          <TextInput
            ref={feedbackRef}
            multiline
            placeholder="What should SBX do better?"
            placeholderTextColor={colors.mutedDark}
            value={feedback}
            onChangeText={t => {
              setFeedback(t);
              if (feedbackState !== 'idle') setFeedbackState('idle');
            }}
            className="min-h-[84px] rounded-[10px] border-2 border-line bg-cream p-3 font-body text-[14px] text-ink"
            style={styles.feedbackInput}
          />
          {feedbackState === 'sent' && <Text className="font-body-semi text-[13px] text-gold">Sent — thank you!</Text>}
          {feedbackState === 'error' && (
            <Text className="font-body-semi text-[13px] text-danger">
              Couldn’t send right now — try again in a bit.
            </Text>
          )}
          <Button
            title="Send feedback"
            variant="brand"
            disabled={!feedback.trim()}
            loading={feedbackState === 'sending'}
            onPress={sendFeedback}
          />
          <Button
            title="Sign out"
            variant="outline"
            onPress={async () => {
              await authClient.signOut();
              queryClient.invalidateQueries();
            }}
          />
        </View>
      </ScrollView>

      {shareRv ? (
        <ShareCardSheet onClose={() => setShareRv(null)}>
          <ReviewShareCard
            r={{
              venueName: venuesById.get(shareRv.targetId)?.name ?? '',
              venueCity: venuesById.get(shareRv.targetId)?.city,
              venueImage: venuesById.get(shareRv.targetId)?.image,
              teamLogo: venuesById.get(shareRv.targetId)?.teams?.[0]?.logo,
              teamColor: venuesById.get(shareRv.targetId)?.teams?.[0]?.color,
              author: shareRv.author,
              body: shareRv.body,
              rating: shareRv.rating,
              createdAt: shareRv.createdAt,
              net: shareRv.up - shareRv.down,
            }}
          />
        </ShareCardSheet>
      ) : null}
    </View>
  );
}
