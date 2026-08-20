import { Pressable, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Stack, router } from 'expo-router';
import { Avatar } from '@/components/Avatar';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { Display } from '@/components/ui/Type';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { useFeed } from '@/api/queries';
import { useSession } from '@/auth/useSession';
import { colors, font } from '@/theme/tokens';
import { score1, timeAgo } from '@/lib/format';
import type { FeedItem } from '@/api/types';

function FeedCard({ item }: { item: FeedItem }) {
  const author = item.author || 'fan';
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
      <Pressable
        onPress={() => router.push({ pathname: '/u/[username]', params: { username: author } })}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
      >
        <Avatar avatar={item.avatar} name={item.authorName || author} size={32} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: font.sansBold, fontSize: 13, color: colors.ink }}>@{author}</Text>
          <Text style={{ fontFamily: font.sans, fontSize: 11, color: colors.mutedDark }}>
            {item.kind === 'ranking' ? 'logged a game' : 'left a review'} · {timeAgo(item.createdAt)}
          </Text>
        </View>
        {item.kind === 'ranking' && item.ranking && (
          <View style={{ backgroundColor: colors.ink, borderRadius: 7, paddingHorizontal: 7, paddingVertical: 3 }}>
            <Text style={{ fontFamily: font.display, fontSize: 15, color: colors.brand }}>
              {score1(item.ranking.score)}
            </Text>
          </View>
        )}
      </Pressable>

      {item.kind === 'ranking' && item.ranking ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TeamLogo uri={item.ranking.awayLogo} abbr={item.ranking.away} size={24} />
          <Text style={{ flex: 1, fontFamily: font.sansBold, fontSize: 13, color: colors.ink }} numberOfLines={1}>
            {item.ranking.away} @ {item.ranking.home}
          </Text>
          <Text style={{ fontFamily: font.sans, fontSize: 11, color: colors.muted }} numberOfLines={1}>
            {item.ranking.venue}
          </Text>
        </View>
      ) : item.review ? (
        <Text style={{ fontFamily: font.sans, fontSize: 13, color: colors.inkSoft, lineHeight: 19 }} numberOfLines={4}>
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
      <View style={{ flex: 1, backgroundColor: colors.paper }}>
        <FlashList
          data={feed.data?.items ?? []}
          keyExtractor={(item, i) => `${item.kind}:${item.createdAt}:${i}`}
          renderItem={({ item }) => <FeedCard item={item} />}
          ListHeaderComponent={<View style={{ height: 14 }} />}
          ListEmptyComponent={
            <EmptyState
              title={feed.isLoading ? 'Loading…' : 'Quiet in here'}
              caption="Follow fans from their profiles and their gamedays show up here."
            />
          }
          contentContainerStyle={{ paddingBottom: 28 }}
          refreshing={feed.isRefetching}
          onRefresh={() => feed.refetch()}
        />
      </View>
    </>
  );
}
