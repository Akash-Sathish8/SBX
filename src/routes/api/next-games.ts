import { createFileRoute } from '@tanstack/react-router'
import { dbNextHomeGames } from '../../server/queries'
import { isLeague } from '../../lib/sports'

// GET /api/next-games?league=nfl -> { [venueId]: { date, shortName } } — each
// venue's next upcoming game. Powers "Plan this trip" on unvisited checklist
// cards. Schedules move slowly, so this is cacheable.
export const Route = createFileRoute('/api/next-games')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const league = new URL(request.url).searchParams.get('league')
        if (!isLeague(league)) return Response.json({ ok: false, error: 'Bad league' }, { status: 400 })
        try {
          const data = await dbNextHomeGames(league)
          return Response.json({ ok: true, data }, {
            headers: { 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=86400' },
          })
        } catch (e: any) {
          return Response.json({ ok: false, error: String(e?.message || e) }, { status: 500 })
        }
      },
    },
  },
})
