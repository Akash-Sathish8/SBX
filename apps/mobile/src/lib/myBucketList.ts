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
  /** Snapback's own rank for this event, where it has rated one. Provenance
   *  for whoever curates this list; not rendered. */
  snapbackRank?: number;
}

// Curated: the events people name when asked what they'd go to once before
// they die. Order is the display order — deliberately interleaved so the list
// doesn't read as "America, then everyone else".
//
// Events only. Iconic *venues* are already tickable on the stadium checklist
// (/checklist), so putting Wrigley or Fenway here too would mean the same tick
// living in two places.
//
// `snapbackRank` is set where Snapback has rated that event, purely as
// provenance for whoever edits this list — the screen doesn't read it.
//
// Deliberately NOT joined to the `experiences` table. Where a row exists it is
// usually a single staging ("Super Bowl LVIII" at Allegiant, "2025 Rose Bowl")
// rather than the recurring event, so linking would point people at a venue
// that hosted it once. Revisit if recurring-event rows ever land.
export const BUCKET_LIST: BucketListItem[] = [
  { id: 'super-bowl', label: 'Super Bowl', sport: 'NFL', snapbackRank: 12 },
  { id: 'world-cup-match', label: 'World Cup Match', sport: 'Soccer' },
  { id: 'the-masters', label: 'The Masters', sport: 'Golf' },
  { id: 'olympics', label: 'Olympics', sport: 'Olympics' },
  { id: 'wimbledon', label: 'Wimbledon', sport: 'Tennis' },
  { id: 'kentucky-derby', label: 'Kentucky Derby', sport: 'Horse Racing', snapbackRank: 2 },
  { id: 'monaco-grand-prix', label: 'Monaco Grand Prix', sport: 'Motor Racing' },
  { id: 'world-series', label: 'World Series', sport: 'MLB', snapbackRank: 37 },
  { id: 'champions-league-final', label: 'Champions League Final', sport: 'Soccer' },
  { id: 'indy-500', label: 'Indy 500', sport: 'Motor Racing', snapbackRank: 3 },
  { id: 'nba-finals', label: 'NBA Finals', sport: 'NBA' },
  { id: 'tour-de-france', label: 'Tour de France', sport: 'Cycling' },
  { id: 'stanley-cup-final', label: 'Stanley Cup Final', sport: 'NHL' },
  { id: 'the-open-championship', label: 'The Open Championship', sport: 'Golf' },
  { id: 'ncaaf-national-championship', label: 'NCAAF National Championship', sport: 'NCAAF' },
  { id: 'el-clasico', label: 'El Clásico', sport: 'Soccer' },
  { id: 'daytona-500', label: 'Daytona 500', sport: 'NASCAR', snapbackRank: 44 },
  { id: 'the-ashes', label: 'The Ashes', sport: 'Cricket' },
  { id: 'final-four', label: 'Final Four', sport: 'NCAAM' },
  { id: 'le-mans-24-hours', label: '24 Hours of Le Mans', sport: 'Motor Racing' },
  { id: 'ryder-cup', label: 'Ryder Cup', sport: 'Golf', snapbackRank: 13 },
  { id: 'rugby-world-cup-final', label: 'Rugby World Cup Final', sport: 'Rugby' },
  { id: 'us-open-tennis', label: 'US Open Tennis', sport: 'Tennis', snapbackRank: 124 },
  { id: 'the-game', label: 'The Game (Ohio State–Michigan)', sport: 'NCAAF' },
  { id: 'iron-bowl', label: 'Iron Bowl', sport: 'NCAAF', snapbackRank: 41 },
  { id: 'boston-marathon', label: 'Boston Marathon', sport: 'Running' },
  { id: 'red-river-rivalry', label: 'Red River Rivalry', sport: 'NCAAF', snapbackRank: 7 },
  { id: 'army-navy-game', label: 'Army–Navy Game', sport: 'NCAAF' },
  { id: 'rose-bowl', label: 'Rose Bowl', sport: 'NCAAF' },
  { id: 'belmont-stakes', label: 'Belmont Stakes', sport: 'Horse Racing' },
  { id: 'wrestlemania', label: 'WrestleMania', sport: 'WWE', snapbackRank: 9 },
];

export interface BucketTick {
  id: string;
  ts: number;
}

export async function loadMyBucketList(): Promise<BucketTick[]> {
  try {
    const arr = JSON.parse((await AsyncStorage.getItem(KEY)) || '[]');
    if (!Array.isArray(arr)) return [];
    // Array.isArray alone would pass [null] through, and the screen reads .id
    // off every entry — a corrupt store would take the screen down on open.
    return arr.filter((t: unknown): t is BucketTick => Boolean(t) && typeof (t as BucketTick).id === 'string');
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
