import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Stack } from 'expo-router';
import { AdmitOneCard } from '@/components/AdmitOneCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { useFanScores, useVenues } from '@/api/queries';
import { cn } from '@/lib/cn';

type Sort = 'score' | 'count';

// FlashList is not a NativeWind interop target, so its content padding is a
// StyleSheet rather than a contentContainerClassName.
const styles = StyleSheet.create({ listContent: { paddingBottom: 28 } });

export default function CommunityRankings() {
  const venues = useVenues();
  const fanScores = useFanScores();
  const [sort, setSort] = useState<Sort>('score');

  const rows = useMemo(() => {
    if (!venues.data || !fanScores.data) return [];
    return venues.data
      .filter(v => fanScores.data[v.id]?.count)
      .map(v => ({ venue: v, ...fanScores.data[v.id] }))
      .sort((a, b) => (sort === 'score' ? b.score - a.score : b.count - a.count));
  }, [venues.data, fanScores.data, sort]);

  return (
    <>
      <Stack.Screen options={{ title: 'TOP EXPERIENCES' }} />
      <View className="flex-1 bg-paper">
        <View className="flex-row gap-2 p-4 pb-2">
          {(
            [
              ['score', 'By score'],
              ['count', 'Most rated'],
            ] as const
          ).map(([key, label]) => (
            <Pressable
              key={key}
              onPress={() => setSort(key)}
              className={cn(
                'rounded-full border-2 px-3.5 py-1.5',
                sort === key ? 'border-ink bg-brand' : 'border-line bg-cream'
              )}
            >
              <Text className={cn('font-body-bold text-[12px] uppercase', sort === key ? 'text-ink' : 'text-muted')}>
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
        <FlashList
          data={rows}
          keyExtractor={r => r.venue.id}
          renderItem={({ item, index }) => (
            <AdmitOneCard
              rank={index + 1}
              name={item.venue.name}
              city={item.venue.city}
              score={item.score}
              count={item.count}
              venueId={item.venue.id}
            />
          )}
          ListEmptyComponent={
            <EmptyState
              title={venues.isLoading || fanScores.isLoading ? 'Loading…' : 'No rankings yet'}
              caption="Once fans log games, the community board fills in."
            />
          }
          contentContainerStyle={styles.listContent}
          refreshing={fanScores.isRefetching}
          onRefresh={() => fanScores.refetch()}
        />
      </View>
    </>
  );
}
