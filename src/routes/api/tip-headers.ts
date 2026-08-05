import { createFileRoute } from '@tanstack/react-router'
import { buildTipHeaders } from '../../server/tipHeaders'

// GET /api/tip-headers?venueId= — Claude-written one-line headers for this
// venue's untitled fan tips, used only by the guide builder's quick-pick
// chips. Headers persist in the tip_headers table (write-once per tip), so
// the model only runs for tips with no saved row; the edge cache on top means
// even the DB read is skipped within the window. New tips get their header on
// the first builder open after the cache rolls. Failures (no key, model
// hiccup) are no-store 503s — the builder silently falls back to clipped tip
// bodies, and nothing empty gets pinned in cache.
const cache = { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' }
const noStore = { 'Cache-Control': 'no-store' }

export const Route = createFileRoute('/api/tip-headers')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url)
        const venueId = url.searchParams.get('venueId') || ''
        if (!venueId) return Response.json({ ok: false, error: 'Bad request.', data: {} }, { status: 400, headers: noStore })
        try {
          const data = await buildTipHeaders(venueId)
          return Response.json({ ok: true, data }, { headers: cache })
        } catch {
          return Response.json({ ok: false, error: 'Headers unavailable.', data: {} }, { status: 503, headers: noStore })
        }
      },
    },
  },
})
