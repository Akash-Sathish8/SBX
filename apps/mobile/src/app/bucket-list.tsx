import { useMemo } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { Check } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { toggleBucketItem, useMyBucketList } from '@/lib/myBucketList';
import { useBucketListEvents } from '@/api/queries';
import { EmptyState } from '@/components/ui/EmptyState';
import type { BucketListEvent } from '@/api/types';
import { cn } from '@/lib/cn';
import { colors } from '@/theme/tokens';

// The bucket list — the events, next to the stadium checklist's buildings.
// Same punch language as /checklist (ticked = ink border + punch shadow,
// untouched = faint line border) so the two read as one family.

function EventRow({ item, done, onToggle }: { item: BucketListEvent; done: boolean; onToggle: () => void }) {
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={`${item.label}, ${item.sport}`}
      className="mb-2.5"
    >
      <View
        className={cn(
          'flex-row items-center gap-3 rounded-[10px] border-2 bg-cream px-4 py-3.5',
          done ? 'border-ink shadow-punch' : 'border-line opacity-[.72]'
        )}
      >
        {/* The punch box: filled brand-yellow once ticked. */}
        <View
          className={cn(
            'h-7 w-7 items-center justify-center rounded-[6px] border-2',
            done ? 'border-ink bg-brand' : 'border-line bg-paper'
          )}
        >
          {done ? <Check size={16} color={colors.ink} strokeWidth={3.5} /> : null}
        </View>
        <View className="flex-1">
          <Text className="font-body-x text-[15px] text-ink">{item.label}</Text>
          <Text className="font-body-semi text-[11px] uppercase tracking-[0.5px] text-muted">{item.sport}</Text>
        </View>
      </View>
    </Pressable>
  );
}

export default function BucketList() {
  // Catalog from D1, ticks from this device — curating the list no longer
  // needs a build.
  const events = useBucketListEvents();
  const ticks = useMyBucketList();

  const list = events.data ?? [];
  const ticked = useMemo(() => new Set((ticks.data ?? []).map(t => t.id)), [ticks.data]);
  const done = list.filter(i => ticked.has(i.id)).length;

  return (
    <>
      <Stack.Screen options={{ title: 'BUCKET LIST' }} />
      <ScrollView className="flex-1 bg-paper" contentContainerClassName="pb-7">
        <SectionHeader eyebrow="Once in a lifetime" title="The bucket list" />

        <View className="gap-1.5 px-4 pb-3">
          <View className="flex-row justify-between">
            <Text className="font-body-x text-[13px] uppercase text-ink">
              {done} of {list.length} punched
            </Text>
            {/* Local-only for now; account sync arrives with the custom checklist. */}
            <Text className="font-body text-[12px] text-muted">Saved on this phone</Text>
          </View>
          <View className="h-2.5 overflow-hidden rounded-[6px] bg-ink">
            <View
              className="h-full bg-brand"
              style={{ width: `${list.length ? Math.round((done / list.length) * 100) : 0}%` }}
            />
          </View>
        </View>

        <View className="px-4">
          {!list.length ? (
            <EmptyState
              title={events.isLoading ? 'Loading…' : "Couldn't load the list"}
              caption={events.isLoading ? 'Fetching the bucket list.' : 'Pull down or try again in a moment.'}
            />
          ) : null}
          {list.map(item => (
            <EventRow
              key={item.id}
              item={item}
              done={ticked.has(item.id)}
              onToggle={() => {
                Haptics.selectionAsync().catch(() => {});
                toggleBucketItem(item.id);
              }}
            />
          ))}
        </View>
      </ScrollView>
    </>
  );
}
