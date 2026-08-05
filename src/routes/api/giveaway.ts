import { createFileRoute } from '@tanstack/react-router'
import { getUserFromRequest } from '@/lib/auth.functions'
import { dbAddGiveawayEntry, dbHasGiveawayEntry, dbCountRecentTips, dbCountRecentSiteFeedback } from '../../server/queries'

const noStore = { 'Cache-Control': 'no-store' }
const isSlug = (s: any) => typeof s === 'string' && /^[a-z0-9:_-]{1,40}$/i.test(s)
const SOURCES = new Set(['tip', 'feedback'])

// End of Aug 7 CT — no new entries after the draw date.
const GIVEAWAY_CLOSES = '2026-08-08T04:00:00Z'
// The entry claim must follow a real contribution within this window.
const CONTRIB_WINDOW_MS = 10 * 60_000

// POST-only: record a first-pitch giveaway entry after the fan contributed a
// tip or website feedback via the ?gw=1 prompt. One entry per fan (PK).
// Deliberately no GET — the team draws winners via `wrangler d1 execute`.
export const Route = createFileRoute('/api/giveaway')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await getUserFromRequest(request)
        if (!user) return Response.json({ ok: false, error: 'Sign in to enter.' }, { status: 401, headers: noStore })
        if (new Date().toISOString() >= GIVEAWAY_CLOSES) {
          return Response.json({ ok: false, closed: true, error: 'The giveaway has closed.' }, { status: 410, headers: noStore })
        }
        let body: any
        try { body = await request.json() } catch { return Response.json({ ok: false, error: 'Invalid request.' }, { status: 400, headers: noStore }) }
        const source = String(body?.source ?? '')
        if (!SOURCES.has(source)) return Response.json({ ok: false, error: 'Bad request.' }, { status: 400, headers: noStore })
        const venueId = isSlug(body?.venueId) ? String(body.venueId) : null
        // Already in: skip the legitimacy check — they earned their entry before.
        if (await dbHasGiveawayEntry(user.id)) {
          return Response.json({ ok: true, alreadyEntered: true }, { headers: noStore })
        }
        // Legitimacy: an entry claim must follow a real contribution of the
        // claimed kind — blocks bare-curl entries without a tip/feedback row.
        const sinceIso = new Date(Date.now() - CONTRIB_WINDOW_MS).toISOString()
        const contributed = source === 'tip'
          ? await dbCountRecentTips(user.id, sinceIso)
          : await dbCountRecentSiteFeedback(user.id, sinceIso)
        if (contributed < 1) {
          return Response.json({ ok: false, error: 'Leave a tip or feedback first to enter.' }, { status: 403, headers: noStore })
        }
        await dbAddGiveawayEntry(user.id, source, venueId)
        return Response.json({ ok: true, alreadyEntered: false }, { headers: noStore })
      },
    },
  },
})
