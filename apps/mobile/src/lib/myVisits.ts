import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { queryClient } from './queryClient';
import { deleteVisit, putVisits } from '@/api/queries';
import type { VenueVisit } from '@/api/types';

// Local stadium-checklist state for signed-out fans; signed-in toggles mirror
// to /api/visits (manual list) and the server copy wins on sign-in.
const VISITS_KEY = 'sbx:my-visits:v1';
const QK = ['my-visits'] as const;

export async function loadMyVisits(): Promise<VenueVisit[]> {
  try {
    const arr = JSON.parse((await AsyncStorage.getItem(VISITS_KEY)) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

async function persist(list: VenueVisit[]): Promise<void> {
  try {
    await AsyncStorage.setItem(VISITS_KEY, JSON.stringify(list));
  } catch {}
  queryClient.setQueryData(QK, [...list]);
}

export async function toggleMyVisit(venueId: string, opts?: { sync?: boolean }): Promise<boolean> {
  const list = await loadMyVisits();
  const has = list.some(v => v.venueId === venueId);
  const next = has ? list.filter(v => v.venueId !== venueId) : [...list, { venueId, ts: Date.now() }];
  await persist(next);
  if (opts?.sync) {
    const call = has ? deleteVisit(venueId) : putVisits([{ venueId, ts: Date.now() }]);
    call.then(() => queryClient.invalidateQueries({ queryKey: ['visits'] })).catch(() => {});
  }
  return !has;
}

export async function syncMyVisitsAfterSignIn(): Promise<void> {
  try {
    const local = await loadMyVisits();
    if (local.length) await putVisits(local);
    queryClient.invalidateQueries({ queryKey: ['visits'] });
  } catch {}
}

export function useMyLocalVisits() {
  return useQuery({ queryKey: QK, queryFn: loadMyVisits, staleTime: Infinity });
}
