// Base URL for the deployed SBX backend. Override for local dev by putting
// EXPO_PUBLIC_API_URL=http://<lan-ip>:3000 in mobile/.env.local (wrangler dev).
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'https://sbx.snapbacksports.com').replace(/\/+$/, '');

// The web app fetches relative paths (/api/*, /data/*, /img/*) — in the app
// every one of them must be absolutized against the deployed origin.
export function absUrl(path: string): string {
  if (!path) return path;
  if (/^(https?:|data:)/.test(path)) return path;
  return API_URL + (path.startsWith('/') ? path : '/' + path);
}

// Counterpart of the web's src/lib/img.ts, with one deliberate difference:
// the web resizes ESPN art through wsrv.nl (browser needs the WebP savings);
// natively we use ESPN's own combiner resizer instead — first-party CDN, no
// third-party proxy to rate-limit us into blank images. Pass a smaller `w`
// for thumbnails (logos) — keep values bucketed so every call site shares
// one cached URL per image.
export function cardImg(url?: string, w = 720): string | undefined {
  if (!url) return undefined;
  const espn = url.match(/^https?:\/\/a\.espncdn\.com(\/i\/[^?]+)/);
  if (espn) {
    return `https://a.espncdn.com/combiner/i?img=${espn[1]}&w=${w}`;
  }
  return absUrl(url);
}
