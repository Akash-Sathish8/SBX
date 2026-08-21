import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ThumbsUp, ThumbsDown, BadgeCheck, Share2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Avatar } from '@/components/Avatar';
import { voteReview } from '@/api/queries';
import { useSession } from '@/auth/useSession';
import { colors } from '@/theme/tokens';
import { timeAgo, score1 } from '@/lib/format';
import type { PublicReview } from '@/api/types';

// NativeWind's `leading-*` is a unitless multiple of the font size, so a fixed
// pixel leading has no class equivalent and stays in a StyleSheet.
const styles = StyleSheet.create({ body: { lineHeight: 20 } });

export function ReviewRow({
  review,
  onVoted,
  onShare,
}: {
  review: PublicReview;
  onVoted?: () => void;
  // Own reviews only — the caller supplies it where a venue name is resolvable
  // (web parity: Reviews.tsx gates its share on rv.mine && venueName).
  onShare?: () => void;
}) {
  const { signedIn } = useSession();

  async function vote(v: 1 | -1) {
    // App policy: voting requires an account (the web's anon cookie doesn't
    // carry over to the explicit-cookie native client).
    if (!signedIn) {
      router.push('/sign-in');
      return;
    }
    Haptics.selectionAsync().catch(() => {});
    try {
      await voteReview(review.id, review.myVote === v ? 0 : v);
      onVoted?.();
    } catch {}
  }

  return (
    <View className="mx-4 mb-2.5 gap-2 rounded-[10px] border border-line bg-cream p-3">
      <View className="flex-row items-center gap-2.5">
        <Avatar avatar={review.avatar} name={review.author} size={30} />
        <Pressable
          className="flex-1 flex-row items-center gap-1"
          onPress={() => router.push({ pathname: '/u/[username]', params: { username: review.author } })}
        >
          <Text className="font-body-bold text-[13px] text-ink">@{review.author}</Text>
          {(review.official || review.verified) && <BadgeCheck size={14} color={colors.gold} />}
          <Text className="font-body text-[11px] text-muted-dark">· {timeAgo(review.createdAt)}</Text>
        </Pressable>
        {review.rating != null && (
          <View className="rounded-[6px] bg-ink px-1.5 py-0.5">
            <Text className="font-display text-[13px] text-brand">{score1(review.rating)}</Text>
          </View>
        )}
      </View>
      <Text className="font-body text-[13.5px] text-ink-soft" style={styles.body}>
        {review.body}
      </Text>
      <View className="flex-row items-center gap-3.5">
        <Pressable onPress={() => vote(1)} className="flex-row items-center gap-1">
          <ThumbsUp size={14} color={review.myVote === 1 ? colors.gold : colors.mutedDark} />
          <Text className="font-body-semi text-[12px] text-muted">{review.up}</Text>
        </Pressable>
        <Pressable onPress={() => vote(-1)} className="flex-row items-center gap-1">
          <ThumbsDown size={14} color={review.myVote === -1 ? colors.danger : colors.mutedDark} />
          <Text className="font-body-semi text-[12px] text-muted">{review.down}</Text>
        </Pressable>
        {review.mine && onShare ? (
          <Pressable onPress={onShare} className="ml-auto flex-row items-center gap-1">
            <Share2 size={13} color={colors.mutedDark} />
            <Text className="font-body-semi text-[12px] text-muted">Share</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
