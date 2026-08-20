import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Stack, router } from 'expo-router';
import { Avatar } from '@/components/Avatar';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { useFeed } from '@/api/queries';
import { useSession } from '@/auth/useSession';
import { score1, timeAgo } from '@/lib/format';
import type { FeedItem } from '@/api/types';

// FlashList is not a NativeWind interop target, and `leading-*` compiles to a
// unitless multiple of the font size, so neither has a class equivalent.
const styles = StyleSheet.create({
  listContent: { paddingBottom: 28 },
  reviewBody: { lineHeight: 19 },
});

function FeedCard({ item }: { item: FeedItem }) {
  const author = item.author || 'fan';
  return (
    <View className="mx-4 mb-2.5 gap-2 rounded-[10px] border border-line bg-cream p-3">
      <Pressable
        onPress={() => router.push({ pathname: '/u/[username]', params: { username: author } })}
        className="flex-row items-center gap-2.5"
      >
        <Avatar avatar={item.avatar} name={item.authorName || author} size={32} />
        <View className="flex-1">
          <Text className="font-body-bold text-[13px] text-ink">@{author}</Text>
          <Text className="font-body text-[11px] text-muted-dark">
            {item.kind === 'ranking' ? 'logged a game' : 'left a review'} · {timeAgo(item.createdAt)}
          </Text>
        </View>
        {item.kind === 'ranking' && item.ranking && (
          <View className="rounded-[7px] bg-ink px-[7px] py-[3px]">
            <Text className="font-display text-[15px] text-brand">{score1(item.ranking.score)}</Text>
          </View>
        )}
      </Pressable>

      {item.kind === 'ranking' && item.ranking ? (
        <View className="flex-row items-center gap-2">
          <TeamLogo uri={item.ranking.awayLogo} abbr={item.ranking.away} size={24} />
          <Text className="flex-1 font-body-bold text-[13px] text-ink" numberOfLines={1}>
            {item.ranking.away} @ {item.ranking.home}
          </Text>
          <Text className="font-body text-[11px] text-muted" numberOfLines={1}>
            {item.ranking.venue}
          </Text>
        </View>
      ) : item.review ? (
        <Text className="font-body text-[13px] text-ink-soft" style={styles.reviewBody} numberOfLines={4}>
          {item.review.body}
        </Text>
      ) : null}
    </View>
  );
}

export default function Feed() {
  const { signedIn, loading } = useSession();
  const feed = useFeed(signedIn);

  if (!signedIn && !loading) {
    return (
      <>
        <Stack.Screen options={{ title: 'FOLLOWING' }} />
        <EmptyState
          title="Sign in for your feed"
          caption="Follow fans to see the games they log and the reviews they leave."
        >
          <Button title="Sign in" variant="punch" onPress={() => router.push('/sign-in')} />
        </EmptyState>
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: 'FOLLOWING' }} />
      <View className="flex-1 bg-paper">
        <FlashList
          data={feed.data?.items ?? []}
          keyExtractor={(item, i) => `${item.kind}:${item.createdAt}:${i}`}
          renderItem={({ item }) => <FeedCard item={item} />}
          ListHeaderComponent={<View className="h-3.5" />}
          ListEmptyComponent={
            <EmptyState
              title={feed.isLoading ? 'Loading…' : 'Quiet in here'}
              caption="Follow fans from their profiles and their gamedays show up here."
            />
          }
          contentContainerStyle={styles.listContent}
          refreshing={feed.isRefetching}
          onRefresh={() => feed.refetch()}
        />
      </View>
    </>
  );
}
