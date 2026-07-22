import { createFileRoute } from '@tanstack/react-router'
import { dbGetVenueAmenities, dbGetVenueFacts } from '../../server/queries'

// GET /api/venue-amenities?venueId= — curated in-stadium amenity intel
// (restrooms, charging, vendors, gates by concourse level + nearest section)
// plus the official venue-map link. Read-only editorial, seeded offline by
// scripts/build-venue-amenities.mjs; cacheable, unlike the UGC-adjacent
// synopses.
const cache = { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' }
const noStore = { 'Cache-Control': 'no-store' }

export const Route = createFileRoute('/api/venue-amenities')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url)
        const venueId = url.searchParams.get('venueId') || ''
        if (!venueId) return Response.json({ ok: false, error: 'Bad request.', data: null }, { status: 400, headers: noStore })
        const [amenities, facts] = await Promise.all([dbGetVenueAmenities(venueId), dbGetVenueFacts(venueId)])
        return Response.json({ ok: true, data: { officialMapUrl: facts.officialMapUrl, amenities } }, { headers: cache })
      },
    },
  },
})
