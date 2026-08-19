import { z } from 'zod'
import { router, protectedProcedure } from '../trpc/init'
import { listUserRankings, upsertUserRankings, deleteUserRanking } from '@sbx/db'

/** Mirrors UserRanking. `score` is re-derived server-side and never trusted. */
const rankingInput = z.object({
  gameId: z.string().min(1),
  league: z.string(),
  away: z.string(),
  home: z.string(),
  awayLogo: z.string().optional(),
  homeLogo: z.string().optional(),
  date: z.string(),
  venue: z.string(),
  venueId: z.string().optional(),
  city: z.string().optional(),
  fans: z.number(),
  food: z.number(),
  unique: z.number(),
  stadium: z.number(),
  score: z.number(),
  ts: z.number(),
})

export const rankingsRouter = router({
  list: protectedProcedure
    .input(z.object({ order: z.enum(['score', 'recent']).default('score') }).optional())
    .query(({ ctx, input }) => listUserRankings(ctx.user.id, input?.order ?? 'score')),

  save: protectedProcedure
    .input(z.object({ rankings: z.array(rankingInput) }))
    .mutation(async ({ ctx, input }) => {
      await upsertUserRankings(ctx.user.id, input.rankings as never)
      return listUserRankings(ctx.user.id)
    }),

  remove: protectedProcedure
    .input(z.object({ gameId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      await deleteUserRanking(ctx.user.id, input.gameId)
      return listUserRankings(ctx.user.id)
    }),
})
