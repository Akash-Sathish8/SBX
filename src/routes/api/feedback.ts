import { createFileRoute } from '@tanstack/react-router'
import { getUserFromRequest } from '@/lib/auth.functions'
import { dbAddSiteFeedback, dbCountRecentSiteFeedback } from '../../server/queries'

const noStore = { 'Cache-Control': 'no-store' }
const isSlug = (s: any) => typeof s === 'string' && /^[a-z0-9:_-]{1,40}$/i.test(s)
const HOURLY_LIMIT = 5

// POST-only: website feedback from the ?intel=1 prompt lands in the private
// site_feedback table. Deliberately no GET — the team reads via
// `wrangler d1 execute`; nothing here is ever shown to other users.
export const Route = createFileRoute('/api/feedback')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await getUserFromRequest(request)
        if (!user) return Response.json({ ok: false, error: 'Sign in to send feedback.' }, { status: 401, headers: noStore })
        let body: any
        try { body = await request.json() } catch { return Response.json({ ok: false, error: 'Invalid request.' }, { status: 400, headers: noStore }) }
        const text = String(body?.body ?? '').trim()
        if (text.length < 1 || text.length > 1000) return Response.json({ ok: false, error: 'Feedback must be 1–1000 characters.' }, { status: 400, headers: noStore })
        // Context fields are optional and best-effort — bad shapes become null.
        const venueId = isSlug(body?.venueId) ? String(body.venueId) : null
        const path = typeof body?.path === 'string' && body.path.startsWith('/') ? body.path.slice(0, 200) : null
        // Human-paced writes: a count-recent check is enough (the check-then-
        // insert race at worst lets one extra row through).
        const sinceIso = new Date(Date.now() - 3600_000).toISOString()
        if (await dbCountRecentSiteFeedback(user.id, sinceIso) >= HOURLY_LIMIT) {
          return Response.json({ ok: false, error: 'You have sent a lot of feedback — try again in a bit.' }, { status: 429, headers: noStore })
        }
        await dbAddSiteFeedback(user.id, text, venueId, path)
        return Response.json({ ok: true }, { headers: noStore })
      },
    },
  },
})
