import { z } from 'zod';
import { router, publicProcedure } from '../trpc/init';
import { listGames, getGame, getNextHomeGames } from '@sbx/db';
import { getMatchScore } from '../lib/espn';
import { isLeague } from '../lib/sports';
import type { League } from '../lib/sports';

const leagueOpt = z.string().refine(isLeague, 'league must be a known league').optional();

export const gamesRouter = router({
  list: publicProcedure
    .meta({ cache: 'public, s-maxage=20, stale-while-revalidate=60' })
    .input(
      z
        .object({
          league: leagueOpt,
          from: z.string().optional(),
          to: z.string().optional(),
          team: z.string().optional(),
          venueId: z.string().optional(),
          limit: z.number().int().positive().optional(),
          // listGames caps rows (2000) and defaults to ascending, so a limited
          // window silently drops its NEWEST games. Callers paginating recent
          // history pass 'desc' to make the cap bite the oldest instead.
          order: z.enum(['asc', 'desc']).optional(),
        })
        .optional()
    )
    .query(({ input }) =>
      listGames({
        league: input?.league as League | undefined,
        from: input?.from,
        to: input?.to,
        team: input?.team,
        venueId: input?.venueId,
        limit: input?.limit,
        order: input?.order,
      })
    ),

  byId: publicProcedure
    .meta({ cache: 'public, s-maxage=20, stale-while-revalidate=60' })
    .input(z.object({ id: z.string().min(1), league: leagueOpt }))
    .query(({ input }) => getGame(input.id, input.league as League | undefined)),

  nextHome: publicProcedure
    .meta({ cache: 'public, s-maxage=1800, stale-while-revalidate=86400' })
    .input(z.object({ league: z.string().refine(isLeague, 'league must be a known league') }))
    .query(({ input }) => getNextHomeGames(input.league as League)),

  matchScore: publicProcedure
    .meta({ cache: 'public, s-maxage=45, stale-while-revalidate=60' })
    .input(
      z.object({
        league: z.string().refine(isLeague, 'league must be a known league'),
        date: z.string().min(1),
        home: z.string().min(1),
        away: z.string().min(1),
      })
    )
    .query(({ input }) => getMatchScore(input.league as never, input.date, input.home, input.away)),
});
