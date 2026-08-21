import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Avatar } from '@/components/Avatar';
import { ReviewRow } from '@/components/ReviewRow';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { TicketCard } from '@/components/ui/TicketCard';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { Button } from '@/components/ui/Button';
import { Display, Eyebrow } from '@/components/ui/Type';
import { EmptyState } from '@/components/ui/EmptyState';
import { follow, unfollow, usePublicProfile, useInvalidate } from '@/api/queries';
import { useSession } from '@/auth/useSession';
import { score1 } from '@/lib/format';

// NativeWind's `leading-*` is a unitless multiple of the font size, so this
// fixed pixel leading has no class equivalent.
const styles = StyleSheet.create({ bio: { lineHeight: 19 } });

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <View className="flex-1 items-center">
      <Display className="text-[18px]">{value}</Display>
      <Eyebrow>{label}</Eyebrow>
    </View>
  );
}

export default function PublicProfile() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const profile = usePublicProfile(username);
  const { signedIn } = useSession();
  const invalidate = useInvalidate();
  const [busy, setBusy] = useState(false);

  const p = profile.data;
  if (!p) {
    return (
      <>
        <Stack.Screen options={{ title: username ? `@${username}`.toUpperCase() : 'FAN' }} />
        <EmptyState title={profile.isLoading ? 'Loading…' : 'Fan not found'} />
      </>
    );
  }

  async function toggleFollow() {
    if (!signedIn) {
      router.push('/sign-in');
      return;
    }
    setBusy(true);
    try {
      await (p!.isFollowing ? unfollow(p!.username) : follow(p!.username));
      Haptics.selectionAsync().catch(() => {});
      invalidate('u');
    } catch {}
    setBusy(false);
  }

  return (
    <>
      <Stack.Screen options={{ title: `@${p.username}`.toUpperCase() }} />
      <ScrollView contentContainerClassName="pb-8">
        <View className="p-4">
          <TicketCard className="gap-3 p-4">
            <View className="flex-row items-center gap-3.5">
              <Avatar avatar={p.avatar} name={p.displayName || p.username} size={54} />
              <View className="flex-1">
                <Display className="text-[19px]" numberOfLines={1}>
                  {p.displayName || p.username}
                </Display>
                <Text className="font-body-semi text-[13px] text-gold">@{p.username}</Text>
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
              <Text className="font-body text-[13px] text-muted" style={styles.bio}>
                {p.bio}
              </Text>
            ) : null}
            <View className="flex-row border-t border-t-line pt-3">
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
              className="mx-4 mb-2 flex-row items-center gap-2.5 rounded-[9px] border border-line bg-cream p-2.5"
            >
              <Display className="text-[15px] text-muted-dark">{String(i + 1).padStart(2, '0')}</Display>
              <TeamLogo uri={r.awayLogo} abbr={r.away} size={22} />
              <View className="flex-1">
                <Text numberOfLines={1} className="font-body-bold text-[13px] text-ink">
                  {r.away} @ {r.home}
                </Text>
                <Text numberOfLines={1} className="font-body text-[11px] text-muted">
                  {r.venue}
                </Text>
              </View>
              <Text className="font-display text-[15px] text-gold">{score1(r.score)}</Text>
            </View>
          ))
        ) : (
          <Text className="px-4 font-body text-[13px] text-muted">No games logged yet.</Text>
        )}

        {p.reviews.length > 0 && (
          <>
            <SectionHeader eyebrow="Their takes" title="Reviews" />
            {p.reviews.slice(0, 10).map(r => (
              <ReviewRow key={r.id} review={r} onVoted={() => invalidate('u')} />
            ))}
          </>
        )}
      </ScrollView>
    </>
  );
}
