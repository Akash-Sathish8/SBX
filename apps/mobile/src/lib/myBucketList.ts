import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { createLocalStore } from './localStore';
import { queryClient } from './queryClient';
import { trpcClient } from '@/api/trpc';

// A fan's personal lists: the curated bucket list of events, plus whatever they
// add themselves. One local store and one table (checklist_items) because the
// two behave identically — a row is "this is on my list", `done` is whether
// it's ticked — and one sync path is less to keep correct than two.
//
// The CATALOG of curated events is not here — it lives in the D1
// bucket_list_events table and is read through useBucketListEvents(), so the
// list can be curated without shipping a build. Rows here are per-fan state,
// keyed by the catalog's slug for kind='bucket'.
//
// Storage goes through createLocalStore, which serialises writes: the old
// hand-rolled load -> mutate -> persist silently dropped a tick when two taps
// landed together, which on a checklist is the easiest thing to do by accident.
//
// Signed-out fans get local-only, in the myVisits idiom. Signing in merges the
// two lists as a UNION: nothing is dropped just because the other side hadn't
// seen it, and where both know an item the newer ts wins, so an un-tick on one
// device isn't resurrected by an older tick on another.

const KEY = 'sbx:my-checklist:v1';
/** Pre-sync key, ticks only. Folded in once on first load, then left alone. */
const LEGACY_KEY = 'sbx:my-bucket-list:v1';
const QK = ['my-checklist'] as const;

/** One row of either list. Mirrors the checklist_items table. */
export interface ChecklistEntry {
  id: string;
  kind: 'bucket' | 'custom';
  /** Custom entries carry their own label; bucket labels live in the catalog. */
  label?: string | null;
  sport?: string | null;
  done: boolean;
  ts: number;
}

const isEntry = (e: unknown): e is ChecklistEntry => {
  if (!e || typeof e !== 'object') return false;
  const o = e as ChecklistEntry;
  return (
    typeof o.id === 'string' &&
    (o.kind === 'bucket' || o.kind === 'custom') &&
    typeof o.done === 'boolean' &&
    typeof o.ts === 'number'
  );
};

/** First run after the sync migration: adopt the ticks-only store. */
async function adoptLegacyTicks(): Promise<ChecklistEntry[]> {
  try {
    const legacy = JSON.parse((await AsyncStorage.getItem(LEGACY_KEY)) || '[]');
    if (!Array.isArray(legacy)) return [];
    return legacy
      .filter(
        (t: unknown): t is { id: string; ts?: number } => Boolean(t) && typeof (t as { id: unknown }).id === 'string'
      )
      .map(t => ({
        id: t.id,
        kind: 'bucket' as const,
        done: true,
        ts: typeof t.ts === 'number' ? t.ts : Date.now(),
      }));
  } catch {
    return [];
  }
}

const store = createLocalStore<ChecklistEntry>({
  key: KEY,
  queryKey: QK,
  validate: isEntry,
  legacy: adoptLegacyTicks,
  storage: AsyncStorage,
});

export const loadMyChecklist = store.load;

/** Push one row up; failures are swallowed — the local list is the fallback. */
function push(entry: ChecklistEntry, sync?: boolean): void {
  if (!sync) return;
  trpcClient.checklist.save
    .mutate({ items: [entry] })
    .then(() => queryClient.invalidateQueries({ queryKey: QK }))
    .catch(() => {});
}

/**
 * Toggle a curated event. The row is kept with done=false rather than deleted,
 * so an un-tick is a fact the union merge can carry — deleting it would let a
 * stale tick on another device bring it back.
 *
 * Resolves to the ticked state that actually landed — on a failed write that
 * is the unchanged state, so the screen never shows a tick which isn't on
 * disk. Only landed writes are pushed up.
 */
export async function toggleBucketItem(id: string, opts?: { sync?: boolean }): Promise<boolean> {
  const { ok, list } = await store.update(current => {
    const cur = current.find(e => e.id === id);
    return [...current.filter(e => e.id !== id), { id, kind: 'bucket', done: !cur?.done, ts: Date.now() }];
  });
  const landed = list.find(e => e.id === id);
  if (ok && landed) push(landed, opts?.sync);
  return Boolean(landed?.done);
}

export async function addCustomItem(
  label: string,
  sport: string | null,
  opts?: { sync?: boolean }
): Promise<ChecklistEntry> {
  const entry: ChecklistEntry = {
    // Local id: unique per device without a server round-trip to mint one.
    id: `c-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`,
    kind: 'custom',
    label: label.trim(),
    sport: sport?.trim() || null,
    done: false,
    ts: Date.now(),
  };
  const { ok } = await store.update(current => [...current.filter(e => e.id !== entry.id), entry]);
  if (ok) push(entry, opts?.sync);
  return entry;
}

export async function toggleCustomItem(id: string, opts?: { sync?: boolean }): Promise<boolean> {
  const { ok, list } = await store.update(current => {
    const cur = current.find(e => e.id === id);
    if (!cur) return current;
    return [...current.filter(e => e.id !== id), { ...cur, done: !cur.done, ts: Date.now() }];
  });
  const landed = list.find(e => e.id === id);
  if (ok && landed) push(landed, opts?.sync);
  return Boolean(landed?.done);
}

/** Custom entries can be deleted outright — unlike a curated event, which the app always shows. */
export async function removeCustomItem(id: string, opts?: { sync?: boolean }): Promise<void> {
  await store.update(current => current.filter(e => e.id !== id));
  if (opts?.sync) {
    trpcClient.checklist.remove
      .mutate({ id })
      .then(() => queryClient.invalidateQueries({ queryKey: QK }))
      .catch(() => {});
  }
}

/**
 * Union merge on sign-in: every item from either side survives, and where both
 * know an item the newer ts wins. The merged list is pushed up and adopted
 * locally, so the two sides end up identical.
 */
export async function syncChecklistAfterSignIn(): Promise<void> {
  try {
    const [local, server] = await Promise.all([store.load(), trpcClient.checklist.list.query()]);
    const byId = new Map<string, ChecklistEntry>();
    for (const e of [...(server as ChecklistEntry[]), ...local]) {
      const prev = byId.get(e.id);
      if (!prev || e.ts > prev.ts) byId.set(e.id, e);
    }
    const merged = [...byId.values()];
    if (merged.length) await trpcClient.checklist.save.mutate({ items: merged });
    await store.update(() => merged);
  } catch {
    // offline or auth hiccup — the local list stands, next sign-in catches up
  }
}

export function useMyChecklist() {
  return useQuery({ queryKey: QK, queryFn: store.load, staleTime: Infinity });
}
