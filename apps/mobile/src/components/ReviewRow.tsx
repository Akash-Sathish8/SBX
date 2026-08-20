import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ThumbsUp, ThumbsDown, BadgeCheck, Share2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Avatar } from '@/components/Avatar';
import { voteReview } from '@/api/queries';
import { useSession } from '@/auth/useSession';
import { colors, font } from '@/theme/tokens';
import { timeAgo, score1 } from '@/lib/format';
import type { PublicReview } from '@/api/types';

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
    <View
      style={{
        marginHorizontal: 16,
        marginBottom: 10,
        backgroundColor: colors.cream,
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: 10,
        padding: 12,
        gap: 8,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Avatar avatar={review.avatar} name={review.author} size={30} />
        <Pressable
          style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1 }}
          onPress={() => router.push({ pathname: '/u/[username]', params: { username: review.author } })}
        >
          <Text style={{ fontFamily: font.sansBold, fontSize: 13, color: colors.ink }}>@{review.author}</Text>
          {(review.official || review.verified) && <BadgeCheck size={14} color={colors.gold} />}
          <Text style={{ fontFamily: font.sans, fontSize: 11, color: colors.mutedDark }}>
            · {timeAgo(review.createdAt)}
          </Text>
        </Pressable>
        {review.rating != null && (
          <View style={{ backgroundColor: colors.ink, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 }}>
            <Text style={{ fontFamily: font.display, fontSize: 13, color: colors.brand }}>{score1(review.rating)}</Text>
          </View>
        )}
      </View>
      <Text style={{ fontFamily: font.sans, fontSize: 13.5, color: colors.inkSoft, lineHeight: 20 }}>
        {review.body}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Pressable onPress={() => vote(1)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <ThumbsUp size={14} color={review.myVote === 1 ? colors.gold : colors.mutedDark} />
          <Text style={{ fontFamily: font.sansSemi, fontSize: 12, color: colors.muted }}>{review.up}</Text>
        </Pressable>
        <Pressable onPress={() => vote(-1)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <ThumbsDown size={14} color={review.myVote === -1 ? colors.danger : colors.mutedDark} />
          <Text style={{ fontFamily: font.sansSemi, fontSize: 12, color: colors.muted }}>{review.down}</Text>
        </Pressable>
        {review.mine && onShare ? (
          <Pressable
            onPress={onShare}
            style={{ marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 4 }}
          >
            <Share2 size={13} color={colors.mutedDark} />
            <Text style={{ fontFamily: font.sansSemi, fontSize: 12, color: colors.muted }}>Share</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
