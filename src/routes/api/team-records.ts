import { createFileRoute } from '@tanstack/react-router'
import { dbTeamRecords } from '../../server/queries'
import { isLeague } from '../../lib/sports'

// GET /api/team-records?league=mlb -> { season, records: { [teamId]:
// { w, l, t, rank, teams } } } — W-L(-T) from completed regular-season games
// in the league's latest season, ranked by win %. Short cache: the score cron
// completes games every 2 minutes on game days.
export const Route = createFileRoute('/api/team-records')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const league = new URL(request.url).searchParams.get('league')
        if (!isLeague(league)) return Response.json({ ok: false, error: 'Bad league' }, { status: 400 })
        try {
          const data = await dbTeamRecords(league)
          return Response.json({ ok: true, data }, {
            headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600' },
          })
        } catch (e: any) {
          return Response.json({ ok: false, error: String(e?.message || e) }, { status: 500 })
        }
      },
    },
  },
})
