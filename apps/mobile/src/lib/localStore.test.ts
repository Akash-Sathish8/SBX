import { describe, expect, test } from 'bun:test';
import { createLocalStore, type StorageAdapter } from './localStore';

interface Tick {
  id: string;
}
const isTick = (e: unknown): e is Tick => Boolean(e) && typeof (e as Tick).id === 'string';

/** In-memory storage with a settable delay, so writes can be made to overlap. */
function fakeStorage(opts: { delayMs?: number; failWrites?: boolean } = {}) {
  const data = new Map<string, string>();
  let writes = 0;
  const adapter: StorageAdapter = {
    async getItem(k) {
      if (opts.delayMs) await new Promise(r => setTimeout(r, opts.delayMs));
      return data.get(k) ?? null;
    },
    async setItem(k, v) {
      writes++;
      if (opts.delayMs) await new Promise(r => setTimeout(r, opts.delayMs));
      if (opts.failWrites) throw new Error('disk full');
      data.set(k, v);
    },
  };
  return { adapter, data, writes: () => writes };
}

const store = (storage: StorageAdapter, legacy?: () => Promise<Tick[]>) =>
  createLocalStore<Tick>({ key: 'k', queryKey: ['k'], validate: isTick, storage, legacy });

describe('createLocalStore', () => {
  test('concurrent updates do not lose writes — the reported bug', async () => {
    // Reads are slow enough that, unserialised, every append would read []
    // and the last write would win. This is the "punch two stadiums quickly
    // and one tick disappears" case.
    const fs = fakeStorage({ delayMs: 5 });
    const s = store(fs.adapter);

    await Promise.all(['a', 'b', 'c', 'd', 'e'].map(id => s.update(list => [...list, { id }])));

    const got = (await s.load()).map(t => t.id).sort();
    expect(got).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  test('a rapid double toggle ends ticked, not lost', async () => {
    // Two toggles of the same item must cancel out to the original state.
    const fs = fakeStorage({ delayMs: 3 });
    const s = store(fs.adapter);
    await s.update(() => [{ id: 'x' }]);

    const toggle = () =>
      s.update(list => (list.some(t => t.id === 'x') ? list.filter(t => t.id !== 'x') : [...list, { id: 'x' }]));
    await Promise.all([toggle(), toggle()]);

    expect((await s.load()).map(t => t.id)).toEqual(['x']);
  });

  test('a failed write reports failure and keeps the previous list', async () => {
    const ok = fakeStorage();
    const s1 = store(ok.adapter);
    await s1.update(() => [{ id: 'kept' }]);

    const bad = fakeStorage({ failWrites: true });
    const s2 = store(bad.adapter);
    const res = await s2.update(() => [{ id: 'never-lands' }]);

    expect(res.ok).toBe(false);
    expect(res.list).toEqual([]); // the list as it really is on disk
  });

  test('a failed write does not stall later writes', async () => {
    // The chain must survive a rejection or every subsequent write is dropped.
    let fail = true;
    const data = new Map<string, string>();
    const adapter: StorageAdapter = {
      async getItem(k) {
        return data.get(k) ?? null;
      },
      async setItem(k, v) {
        if (fail) throw new Error('nope');
        data.set(k, v);
      },
    };
    const s = store(adapter);

    expect((await s.update(() => [{ id: 'lost' }])).ok).toBe(false);
    fail = false;
    expect((await s.update(() => [{ id: 'saved' }])).ok).toBe(true);
    expect((await s.load()).map(t => t.id)).toEqual(['saved']);
  });

  test('malformed entries are dropped rather than thrown', async () => {
    const fs = fakeStorage();
    fs.data.set('k', JSON.stringify([null, { id: 'good' }, 42, { nope: true }]));
    expect((await store(fs.adapter).load()).map(t => t.id)).toEqual(['good']);
  });

  test('unparseable storage reads as empty', async () => {
    const fs = fakeStorage();
    fs.data.set('k', '{not json');
    expect(await store(fs.adapter).load()).toEqual([]);
  });

  test('legacy store is adopted only when the key is absent', async () => {
    const fs = fakeStorage();
    const legacy = async () => [{ id: 'from-legacy' }];
    expect((await store(fs.adapter, legacy).load()).map(t => t.id)).toEqual(['from-legacy']);

    // Once the new key holds anything — even an empty list — legacy is ignored.
    const s = store(fs.adapter, legacy);
    await s.update(() => []);
    expect(await s.load()).toEqual([]);
  });
});
