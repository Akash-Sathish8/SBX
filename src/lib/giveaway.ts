// First-pitch ticket giveaway (?gw=1 on intel links) — ALL campaign-specific
// client code lives in this one file so the whole campaign is deletable after
// the draw. The prompt shell/flow stays generic in IntelPrompt/venue.tsx.

export const GIVEAWAY = {
  series: 'First pitch series',
  serial: 'No. 001',
  overline: 'Official giveaway',
  headlinePre: 'Jack takes', // plain part of the headline
  headlineHi: 'the mound', // yellow-highlight-boxed part
  dateLine: 'Fri · Aug 7 · Arlington',
  winners: 25,
  finePrint: 'No purchase necessary · 25 winners · One entry per fan',
}

// Globe Life Field (the Rangers' park — the campaign venue). Landing on its
// venue page auto-opens the giveaway card, no ?gw link needed.
export const GIVEAWAY_VENUE_ID = '231'

// Separate key from the plain intel prompt, and set ONLY once an entry lands
// (tip posted or feedback sent) — never on dismissal. The card keeps coming
// back on the campaign venue until the fan actually enters. v2: under v1
// dismissal ALSO wrote the key, so anyone who said "maybe later" back then
// would stay suppressed forever under the new entry-only rule.
const KEY = 'sbx:giveaway-firstpitch-done:v2'

export function isGiveawaySuppressed(): boolean {
  if (typeof window === 'undefined') return true // never auto-open during SSR
  try { return window.localStorage.getItem(KEY) === '1' } catch { return false }
}

export function suppressGiveaway(): void {
  if (typeof window === 'undefined') return
  try { window.localStorage.setItem(KEY, '1') } catch { /* private mode */ }
}

// Record the entry. Never throws; one retry on network error. A false `ok`
// after the retry still shows congrats client-side — the fan DID contribute,
// and the team has a reconciliation query for the rare missing row.
export async function enterGiveaway(venueId: string, source: 'tip' | 'feedback'): Promise<{ ok: boolean; alreadyEntered?: boolean; closed?: boolean }> {
  const post = async () => {
    const r = await fetch('/api/giveaway', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ source, venueId }),
    })
    const j = await r.json().catch(() => ({}) as any)
    return { ok: !!j?.ok, alreadyEntered: !!j?.alreadyEntered, closed: !!j?.closed }
  }
  try { return await post() } catch { /* retry once */ }
  try { return await post() } catch { return { ok: false } }
}
