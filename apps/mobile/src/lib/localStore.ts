import { queryClient } from './queryClient';

// One local-list store, shared by every "things I've saved on this phone" list
// (visits, rankings, bucket-list ticks). It exists to kill two bugs the old
// per-module copies each carried:
//
//  1. Lost writes. Every module did load -> mutate -> persist with nothing
//     serialising them, so two taps landing together both read the same
//     snapshot and the second write clobbered the first. On a checklist that
//     is a silently dropped tick: punch two stadiums quickly and one is gone
//     after a restart, with no error anywhere.
//
//  2. A failed write still showing as saved. persist() swallowed AsyncStorage
//     errors and updated React Query regardless, so the UI said "saved" and
//     the entry vanished on relaunch.
//
// `update()` chains onto the previous operation, so each mutation reads the
// result of the last write rather than a stale copy, and the query cache is
// only written after the storage write actually lands.
//
// The storage adapter is passed in rather than imported, so this module has
// no react-native dependency and the serialisation can be unit-tested with a
// fake — the race is invisible to typecheck and lint, so a test is the only
// thing that keeps it fixed.

export interface StorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export interface LocalStore<T> {
  /** Read the persisted list. Malformed entries are dropped, never thrown. */
  load(): Promise<T[]>;
  /**
   * Apply `fn` to the current list and persist the result. Serialised against
   * every other update on this store. Resolves to the list actually persisted;
   * on a write failure the previous list is returned and the cache is left
   * alone, so the UI reflects what is really on disk.
   */
  update(fn: (list: T[]) => T[]): Promise<{ ok: boolean; list: T[] }>;
}

export function createLocalStore<T>(opts: {
  key: string;
  queryKey: readonly unknown[];
  /** Drops entries a bad write or an older build could have left behind. */
  validate: (entry: unknown) => entry is T;
  /** Read once when `key` holds nothing, to adopt an earlier store's shape. */
  legacy?: () => Promise<T[]>;
  storage: StorageAdapter;
}): LocalStore<T> {
  const { storage } = opts;
  // The tail of the operation chain. Every update appends to it, which is what
  // makes concurrent callers see each other's writes.
  let chain: Promise<unknown> = Promise.resolve();

  async function load(): Promise<T[]> {
    try {
      const raw = await storage.getItem(opts.key);
      if (raw === null) return opts.legacy ? await opts.legacy() : [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(opts.validate) : [];
    } catch {
      return [];
    }
  }

  function update(fn: (list: T[]) => T[]): Promise<{ ok: boolean; list: T[] }> {
    const run = chain.then(async () => {
      const before = await load();
      const next = fn(before);
      try {
        await storage.setItem(opts.key, JSON.stringify(next));
      } catch {
        // Disk full or storage unavailable: keep the old list visible rather
        // than showing a change that isn't on disk.
        return { ok: false, list: before };
      }
      queryClient.setQueryData(opts.queryKey, [...next]);
      return { ok: true, list: next };
    });
    // Keep the chain alive even if one update rejects, or every later write
    // on this store would be dropped.
    chain = run.catch(() => {});
    return run;
  }

  return { load, update };
}
