import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Stack } from 'expo-router';
import { AdmitOneCard } from '@/components/AdmitOneCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { useFanScores, useVenues } from '@/api/queries';
import { colors, font } from '@/theme/tokens';

type Sort = 'score' | 'count';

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
      <View style={{ flex: 1, backgroundColor: colors.paper }}>
        <View style={{ flexDirection: 'row', gap: 8, padding: 16, paddingBottom: 8 }}>
          {(
            [
              ['score', 'By score'],
              ['count', 'Most rated'],
            ] as const
          ).map(([key, label]) => (
            <Pressable
              key={key}
              onPress={() => setSort(key)}
              style={{
                paddingVertical: 6,
                paddingHorizontal: 14,
                borderRadius: 50,
                borderWidth: 2,
                borderColor: sort === key ? colors.ink : colors.line,
                backgroundColor: sort === key ? colors.brand : colors.cream,
              }}
            >
              <Text
                style={{
                  fontFamily: font.sansBold,
                  fontSize: 12,
                  textTransform: 'uppercase',
                  color: sort === key ? colors.ink : colors.muted,
                }}
              >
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
          contentContainerStyle={{ paddingBottom: 28 }}
          refreshing={fanScores.isRefetching}
          onRefresh={() => fanScores.refetch()}
        />
      </View>
    </>
  );
}
