import { describe, it, expect, vi, afterEach } from 'vitest';
import { probeBasemap, __resetBasemapProbe } from './basemap';

afterEach(() => {
  __resetBasemapProbe();
  vi.restoreAllMocks();
});

describe('probeBasemap', () => {
  it('resolves true when the HEAD probe is ok (basemap uploaded)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 200 }))
    );
    expect(await probeBasemap()).toBe(true);
  });

  it('resolves false when the basemap is missing (404) and re-probes next call', async () => {
    const f = vi.fn(async () => new Response(null, { status: 404 }));
    vi.stubGlobal('fetch', f);
    expect(await probeBasemap()).toBe(false);
    // a false result evicts the memo, so the next mount re-probes (self-heals
    // once tiles are uploaded, no reload) — now serve a 200
    f.mockResolvedValueOnce(new Response(null, { status: 200 }));
    expect(await probeBasemap()).toBe(true);
  });

  it('memoizes an ok result — one probe shared across many venue cards', async () => {
    const f = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', f);
    await Promise.all([probeBasemap(), probeBasemap(), probeBasemap()]);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('resolves true optimistically on network error (defers to the watchdog)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      })
    );
    expect(await probeBasemap()).toBe(true);
  });
});
