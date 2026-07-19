import { createFileRoute } from '@tanstack/react-router'
import { getUserFromRequest } from '@/lib/auth.functions'
import { dbGetVisits, dbUpsertVisits, dbDeleteVisit, dbDiaryVenueIds, type VenueVisit } from '../../server/queries'

const noStore = { 'Cache-Control': 'no-store' }

// Defensive: only persist well-formed rows (this is user-supplied JSON).
function sanitize(v: any): VenueVisit | null {
  if (!v || typeof v.venueId !== 'string' || !v.venueId) return null
  return {
    venueId: v.venueId,
    ts: typeof v.ts === 'number' && isFinite(v.ts) ? v.ts : Date.now(),
  }
}

// Full checklist state: manual marks + diary-derived venue ids (locked checks).
async function state(userId: string) {
  const [manual, diary] = await Promise.all([dbGetVisits(userId), dbDiaryVenueIds(userId)])
  return { manual, diary }
}

// GET = the signed-in user's visits. PUT = upsert-all (post-login bulk merge OR
// a single toggle). DELETE ?venueId= = un-check one manual mark.
export const Route = createFileRoute('/api/visits')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const user = await getUserFromRequest(request)
        if (!user) return Response.json({ ok: false, error: 'Not signed in' }, { status: 401, headers: noStore })
        return Response.json({ ok: true, data: await state(user.id) }, { headers: noStore })
      },
      PUT: async ({ request }) => {
        const user = await getUserFromRequest(request)
        if (!user) return Response.json({ ok: false, error: 'Not signed in' }, { status: 401, headers: noStore })
        let body: any
        try { body = await request.json() } catch { return Response.json({ ok: false, error: 'Invalid request.' }, { status: 400 }) }
        const incoming = (Array.isArray(body?.visits) ? body.visits.map(sanitize).filter(Boolean) : []) as VenueVisit[]
        await dbUpsertVisits(user.id, incoming)
        return Response.json({ ok: true, data: await state(user.id) }, { headers: noStore })
      },
      DELETE: async ({ request }) => {
        const user = await getUserFromRequest(request)
        if (!user) return Response.json({ ok: false, error: 'Not signed in' }, { status: 401, headers: noStore })
        const venueId = new URL(request.url).searchParams.get('venueId')
        if (venueId) await dbDeleteVisit(user.id, venueId)
        return Response.json({ ok: true, data: await state(user.id) }, { headers: noStore })
      },
    },
  },
})
