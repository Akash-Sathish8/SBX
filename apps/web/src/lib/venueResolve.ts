import { cachedQuery } from './dataCache';
import type { Venue } from './espn';
import { api } from './trpcClient';

// Best-effort venue lookup by NAME for the post-log handoff: a ranked game may
// carry no venue id (legacy rows, ESPN-live parses), only the building's name.
// Case-insensitive exact match against the memoised /api/venues list; null on
// miss or network failure — the handoff is a nicety, never a hard requirement.
// (game.tsx keeps its richer display resolver with the tenant/city fallback —
// that one decides what intel to SHOW; this one only decides where to navigate.)
export async function resolveVenueByName(name?: string | null): Promise<Venue | null> {
  const q = (name ?? '').trim().toLowerCase();
  if (!q) return null;
  try {
    const res: any = await cachedQuery('venues', () => api().venues.list.query());
    const list: Venue[] = Array.isArray(res?.data) ? res.data : [];
    return list.find(v => v.name.toLowerCase() === q) ?? null;
  } catch {
    return null;
  }
}
