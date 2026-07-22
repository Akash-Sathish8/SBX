import { createFileRoute } from '@tanstack/react-router'
import { dbGetSectionSynopses } from '../../server/queries'

// GET /api/section-synopses?scope=&targetId= — per-section fan-consensus
// synopses distilled offline from tips + reviews (read-only; derived editorial,
// not UGC). Empty until scripts/build-section-synopses.mjs seeds them.
const noStore = { 'Cache-Control': 'no-store' }
const SCOPES = new Set(['venue', 'event'])

export const Route = createFileRoute('/api/section-synopses')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url)
        const scope = url.searchParams.get('scope') || ''
        const targetId = url.searchParams.get('targetId') || ''
        if (!SCOPES.has(scope) || !targetId) return Response.json({ ok: false, error: 'Bad request.', data: [] }, { status: 400, headers: noStore })
        const data = await dbGetSectionSynopses(scope, targetId)
        return Response.json({ ok: true, data }, { headers: noStore })
      },
    },
  },
})
