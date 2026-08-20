import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { ChevronRight, Landmark, ListOrdered, Pencil, Rss, UserRound } from 'lucide-react-native';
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
import { colors, font } from '@/theme/tokens';
import { score1 } from '@/lib/format';

// ↔ web src/routes/profile.tsx + src/components/profile/ProfileView.tsx —
// the same Letterboxd-style profile: identity (avatar, bio, stats, stadium
// chips), pinned favorite venues, saved guides (private), the diary of every
// logged game, ratings stats, and reviews. Signed out, the diary + stats still
// render from this phone's local rankings (web parity), topped by the
// create-account banner.

function Row({ icon, label, onPress }: { icon: React.ReactNode; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 14,
        paddingHorizontal: 14,
        borderBottomWidth: 1,
        borderBottomColor: colors.line,
      }}
    >
      {icon}
      <Text style={{ flex: 1, fontFamily: font.sansBold, fontSize: 14, color: colors.ink }}>{label}</Text>
      <ChevronRight size={17} color={colors.mutedDark} />
    </Pressable>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={{ alignItems: 'center', flex: 1 }}>
      <Display size={20}>{value}</Display>
      <Eyebrow>{label}</Eyebrow>
    </View>
  );
}

// Stadium-checklist chip — one per pro league with visits (web header chips).
function StadiumChip({ label, ghost }: { label: string; ghost?: boolean }) {
  return (
    <Pressable
      onPress={() => router.push('/checklist')}
      style={{
        borderWidth: 2,
        borderColor: ghost ? colors.line : colors.ink,
        backgroundColor: ghost ? 'transparent' : colors.brand,
        borderRadius: 4,
        paddingHorizontal: 8,
        paddingVertical: 4,
      }}
    >
      <Text
        style={{
          fontFamily: font.sansBold,
          fontSize: 10,
          letterSpacing: 0.5,
          textTransform: 'uppercase',
          color: ghost ? colors.muted : colors.ink,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export default function You() {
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
      <View style={{ flex: 1, backgroundColor: colors.paper }}>
        <AppHeader />
        <ScrollView contentContainerStyle={{ paddingBottom: 28 }}>
          <View style={{ padding: 16 }}>
            <TicketCard style={{ padding: 18, gap: 12, alignItems: 'center' }}>
              <UserRound size={38} color={colors.mutedDark} strokeWidth={1.8} />
              <Display size={22}>Your Snapback</Display>
              <Text
                style={{
                  fontFamily: font.sans,
                  fontSize: 14,
                  color: colors.muted,
                  textAlign: 'center',
                  lineHeight: 20,
                }}
              >
                Create a free account so your diary, reviews, and favorites follow you to any device.
                {rankings.length
                  ? `\n\nYou have ${rankings.length} game${rankings.length === 1 ? '' : 's'} logged on this phone ready to sync.`
                  : ''}
              </Text>
              <Button title="Sign in" variant="punch" size="lg" onPress={() => router.push('/sign-in')} />
            </TicketCard>
          </View>
          <View
            style={{
              marginHorizontal: 16,
              marginBottom: 16,
              backgroundColor: colors.cream,
              borderWidth: 1,
              borderColor: colors.line,
              borderRadius: 10,
              overflow: 'hidden',
            }}
          >
            <Row
              icon={<Landmark size={18} color={colors.ink} />}
              label="Stadium checklist"
              onPress={() => router.push('/checklist')}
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
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <AppHeader />
      <ScrollView contentContainerStyle={{ paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
        <View style={{ padding: 16 }}>
          <TicketCard style={{ padding: 16, gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <Avatar avatar={p?.avatar} name={p?.displayName || username} size={54} />
              <View style={{ flex: 1 }}>
                <Display size={19} numberOfLines={1}>
                  {p?.displayName || username || 'Fan'}
                </Display>
                <Text style={{ fontFamily: font.sansSemi, fontSize: 13, color: colors.gold }}>@{username}</Text>
                {sinceYear ? (
                  <Text
                    style={{
                      fontFamily: font.sansBold,
                      fontSize: 10,
                      letterSpacing: 0.6,
                      textTransform: 'uppercase',
                      color: colors.mutedDark,
                      marginTop: 2,
                    }}
                  >
                    Member since {sinceYear}
                  </Text>
                ) : null}
              </View>
              <Pressable
                onPress={() => router.push('/edit-profile')}
                hitSlop={8}
                accessibilityLabel="Edit profile"
                style={{
                  backgroundColor: colors.brand,
                  borderWidth: 2,
                  borderColor: colors.ink,
                  borderRadius: 16,
                  padding: 7,
                }}
              >
                <Pencil size={14} color={colors.ink} />
              </Pressable>
            </View>
            {p?.bio ? (
              <Text style={{ fontFamily: font.sans, fontSize: 13, color: colors.muted, lineHeight: 19 }}>{p.bio}</Text>
            ) : (
              <Pressable onPress={() => router.push('/edit-profile')}>
                <Text
                  style={{
                    fontFamily: font.sans,
                    fontSize: 13,
                    fontStyle: 'italic',
                    color: colors.mutedDark,
                    lineHeight: 19,
                  }}
                >
                  Add a bio so fans know what you're about — tap to edit your profile.
                </Text>
              </Pressable>
            )}
            {p?.stadiums ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                {chipLeagues.map(l => {
                  const s = p.stadiums[l]!;
                  return <StadiumChip key={l} label={`🏟 ${LEAGUE_LABEL[l]} ${s.visited}/${s.total}`} />;
                })}
                {!chipLeagues.length ? <StadiumChip ghost label="🏟 Start your stadium checklist →" /> : null}
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12 }}>
              <Stat label="Games" value={summary.games} />
              <Stat label="Venues" value={summary.venuesN} />
              <Stat label="Avg" value={summary.avg ? score1(summary.avg) : '–'} />
            </View>
            <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12 }}>
              <Stat label="Followers" value={p?.followers ?? 0} />
              <Stat label="Following" value={p?.following ?? 0} />
            </View>
          </TicketCard>
        </View>

        <View
          style={{
            marginHorizontal: 16,
            backgroundColor: colors.cream,
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 10,
            overflow: 'hidden',
          }}
        >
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
          <Text style={{ paddingHorizontal: 16, fontFamily: font.sans, fontSize: 13, color: colors.muted }}>
            You haven't written any reviews yet.
          </Text>
        )}

        <SectionHeader eyebrow="Help us build" title="Feedback" />
        <View style={{ paddingHorizontal: 16, gap: 10 }}>
          <TextInput
            multiline
            placeholder="What should SBX do better?"
            placeholderTextColor={colors.mutedDark}
            value={feedback}
            onChangeText={t => {
              setFeedback(t);
              if (feedbackState !== 'idle') setFeedbackState('idle');
            }}
            style={{
              backgroundColor: colors.cream,
              borderWidth: 2,
              borderColor: colors.line,
              borderRadius: 10,
              padding: 12,
              minHeight: 84,
              textAlignVertical: 'top',
              fontFamily: font.sans,
              fontSize: 14,
              color: colors.ink,
            }}
          />
          {feedbackState === 'sent' && (
            <Text style={{ fontFamily: font.sansSemi, fontSize: 13, color: colors.gold }}>Sent — thank you!</Text>
          )}
          {feedbackState === 'error' && (
            <Text style={{ fontFamily: font.sansSemi, fontSize: 13, color: colors.danger }}>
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
