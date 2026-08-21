import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { queryClient } from './queryClient';
import { createLocalStore } from './localStore';
import { deleteVisit, putVisits } from '@/api/queries';
import type { VenueVisit } from '@/api/types';

// Local stadium-checklist state for signed-out fans; signed-in toggles mirror
// to /api/visits (manual list) and the server copy wins on sign-in.
const VISITS_KEY = 'sbx:my-visits:v1';
const QK = ['my-visits'] as const;

const isVisit = (e: unknown): e is VenueVisit =>
  Boolean(e) && typeof (e as VenueVisit).venueId === 'string' && typeof (e as VenueVisit).ts === 'number';

const store = createLocalStore<VenueVisit>({
  key: VISITS_KEY,
  queryKey: QK,
  validate: isVisit,
  storage: AsyncStorage,
});

export const loadMyVisits = store.load;

export async function toggleMyVisit(venueId: string, opts?: { sync?: boolean }): Promise<boolean> {
  // Serialised: two quick punches used to read the same list and the second
  // write dropped the first tick.
  const { ok, list } = await store.update(current =>
    current.some(v => v.venueId === venueId)
      ? current.filter(v => v.venueId !== venueId)
      : [...current, { venueId, ts: Date.now() }]
  );
  const has = list.some(v => v.venueId === venueId);
  // Don't push a change the device couldn't even save.
  if (ok && opts?.sync) {
    const call = has ? putVisits([{ venueId, ts: Date.now() }]) : deleteVisit(venueId);
    call.then(() => queryClient.invalidateQueries({ queryKey: ['visits'] })).catch(() => {});
  }
  return has;
}

export async function syncMyVisitsAfterSignIn(): Promise<void> {
  try {
    const local = await loadMyVisits();
    if (local.length) await putVisits(local);
    queryClient.invalidateQueries({ queryKey: ['visits'] });
  } catch {}
}

export function useMyLocalVisits() {
  return useQuery({ queryKey: QK, queryFn: store.load, staleTime: Infinity });
}
