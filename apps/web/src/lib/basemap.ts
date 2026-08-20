// Is the Protomaps basemap actually available to serve?
//
// The venue map degrades to a caption row on any failure — but the 15s watchdog
// in VenueMap only fires when the STYLE fails to load, and the style loads fine
// (glyphs + sprites come from the Protomaps CDN) even when the tile archive is
// missing. So when /api/basemap 404s — no upload locally, or R2 disabled on the
// account in prod — maplibre paints a permanent gray void: style "loaded", tiles
// silently 404 forever, watchdog never trips. A cheap HEAD probe catches exactly
// that case up front and lets VenueMap skip straight to the caption.
//
// Memoized so N venue cards on a page share one probe. A `false` result evicts
// the memo so it re-probes on the next mount — the map self-heals after a tile
// upload without a page reload. Errors/timeouts resolve OPTIMISTICALLY (true):
// a slow or flaky network must not suppress a map that would actually work; the
// existing watchdog remains the backstop for that path.
let cached: Promise<boolean> | null = null;

export function probeBasemap(): Promise<boolean> {
  if (!cached) {
    cached = fetch('/api/basemap', { method: 'HEAD', signal: AbortSignal.timeout(6000) })
      .then(r => r.ok) // 404 (not uploaded) / 500 (R2 binding throws in prod) → false
      .catch(() => true); // timeout or network error: be optimistic, defer to the watchdog
    cached.then(ok => {
      if (!ok) cached = null;
    }); // never pin "missing"
  }
  return cached;
}

// Test seam — drop the memo so a fresh probe runs.
export function __resetBasemapProbe(): void {
  cached = null;
}
