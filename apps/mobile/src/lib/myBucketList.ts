import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { createLocalStore } from './localStore';

// Which bucket-list events this fan has ticked.
//
// The CATALOG of events is no longer here — it lives in the D1
// bucket_list_events table and is read through useBucketListEvents(), so the
// list can be curated without shipping a build. This module is only the
// per-device ticks, keyed by the catalog's slug.
//
// Storage goes through createLocalStore, which serialises writes: the old
// hand-rolled load -> mutate -> persist silently dropped a tick when two taps
// landed together, which on a checklist is the easiest thing to do by accident.

const KEY = 'sbx:my-bucket-list:v1';
const QK = ['my-bucket-list'] as const;

export interface BucketTick {
  id: string;
  ts: number;
}

const isTick = (e: unknown): e is BucketTick =>
  Boolean(e) && typeof (e as BucketTick).id === 'string' && typeof (e as BucketTick).ts === 'number';

const store = createLocalStore<BucketTick>({
  key: KEY,
  queryKey: QK,
  validate: isTick,
  storage: AsyncStorage,
});

export const loadMyBucketList = store.load;

/**
 * Toggle one event. Resolves to the ticked state that actually landed — on a
 * failed write that is the unchanged state, so the screen never shows a tick
 * which isn't on disk.
 */
export async function toggleBucketItem(id: string): Promise<boolean> {
  const { list } = await store.update(current =>
    current.some(t => t.id === id) ? current.filter(t => t.id !== id) : [...current, { id, ts: Date.now() }]
  );
  return list.some(t => t.id === id);
}

export function useMyBucketList() {
  return useQuery({ queryKey: QK, queryFn: store.load, staleTime: Infinity });
}
