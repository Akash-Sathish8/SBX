import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { queryClient } from './queryClient';

// The bucket list — the once-in-a-lifetime events, as opposed to the stadium
// checklist next door (myVisits.ts), which is about buildings you've been to.
//
// Local-only for now, in the myVisits idiom: AsyncStorage plus a react-query
// key so screens re-render on toggle. Account sync lands with the custom
// checklist, which needs a D1 table anyway — both will share it rather than
// this growing its own one-off endpoint.

const KEY = 'sbx:my-bucket-list:v1';
const QK = ['my-bucket-list'] as const;

export interface BucketListItem {
  /** Stable slug — the storage key, so renaming a label never loses a tick. */
  id: string;
  label: string;
  /** The sport shown under the label. */
  sport: string;
}

// Curated and deliberately short: these are the events people name when asked
// what they'd go to once before they die. Order is the display order.
//
// Not linked to the `experiences` table on purpose. Only 7 of these match
// anything there, and those matches are single instances ("Super Bowl LVIII"
// at Allegiant) rather than the recurring event — linking "Super Bowl" to one
// past game would be wrong. The remaining 4 (Masters, Wimbledon, Olympics,
// Monaco) have no row at all.
export const BUCKET_LIST: BucketListItem[] = [
  { id: 'the-masters', label: 'The Masters', sport: 'Golf' },
  { id: 'super-bowl', label: 'Super Bowl', sport: 'NFL' },
  { id: 'world-cup-match', label: 'World Cup Match', sport: 'Soccer' },
  { id: 'world-series', label: 'World Series', sport: 'MLB' },
  { id: 'wimbledon', label: 'Wimbledon', sport: 'Tennis' },
  { id: 'kentucky-derby', label: 'Kentucky Derby', sport: 'Horse Racing' },
  { id: 'indy-500', label: 'Indy 500', sport: 'Motor Racing' },
  { id: 'olympics', label: 'Olympics', sport: 'Olympics' },
  { id: 'ncaaf-national-championship', label: 'NCAAF National Championship', sport: 'NCAAF' },
  { id: 'nba-finals', label: 'NBA Finals', sport: 'NBA' },
  { id: 'monaco-grand-prix', label: 'Monaco Grand Prix', sport: 'Motor Racing' },
];

export interface BucketTick {
  id: string;
  ts: number;
}

export async function loadMyBucketList(): Promise<BucketTick[]> {
  try {
    const arr = JSON.parse((await AsyncStorage.getItem(KEY)) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

async function persist(list: BucketTick[]): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(list));
  } catch {}
  queryClient.setQueryData(QK, [...list]);
}

/** Toggle one event. Returns the new ticked state. */
export async function toggleBucketItem(id: string): Promise<boolean> {
  const list = await loadMyBucketList();
  const has = list.some(t => t.id === id);
  await persist(has ? list.filter(t => t.id !== id) : [...list, { id, ts: Date.now() }]);
  return !has;
}

export function useMyBucketList() {
  return useQuery({ queryKey: QK, queryFn: loadMyBucketList, staleTime: Infinity });
}
