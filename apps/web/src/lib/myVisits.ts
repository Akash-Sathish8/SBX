// The stadium checklist's client store — MANUAL "I've been here" marks, shared
// by /stadiums (which writes them) and the home band / profile (which read
// them). Stored in localStorage under VISITS_KEY and, when signed in, mirrored
// to D1 via /api/visits. Diary-derived visits (stadiums from logged games) are
// NOT stored here — they're computed from rankings so the two never drift.
export interface MyVisit {
  venueId: string;
  ts: number; // ms — merge tie-break, mirrors MyRank.ts
}

export const VISITS_KEY = 'sbx:my-visits:v1';

export function loadMyVisits(): MyVisit[] {
  if (typeof window === 'undefined') return [];
  try {
    const arr = JSON.parse(window.localStorage.getItem(VISITS_KEY) || '[]');
    return Array.isArray(arr) ? arr.filter(v => v && typeof v.venueId === 'string') : [];
  } catch {
    return [];
  }
}

export function saveMyVisits(list: MyVisit[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VISITS_KEY, JSON.stringify(list));
  } catch {
    /* private mode / quota */
  }
}

// Union by venueId; the newer mark (higher ts) wins. Reconciles this device's
// localStorage with the account's server list on sign-in (same shape as
// mergeRankings in rank.tsx).
export function mergeVisits(a: MyVisit[], b: MyVisit[]): MyVisit[] {
  const byId = new Map<string, MyVisit>();
  for (const v of [...a, ...b]) {
    const cur = byId.get(v.venueId);
    if (!cur || v.ts >= cur.ts) byId.set(v.venueId, v);
  }
  return [...byId.values()];
}
