import { z } from 'zod'
import { router, protectedProcedure } from '../trpc/init'
import { listVisits, upsertVisits, deleteVisit, listDiaryVenueIds } from '@sbx/db'

const visitInput = z.object({ venueId: z.string().min(1), ts: z.number() })

export const visitsRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const [manual, diary] = await Promise.all([listVisits(ctx.user.id), listDiaryVenueIds(ctx.user.id)])
    return { manual, diary }
  }),

  save: protectedProcedure
    .input(z.object({ visits: z.array(visitInput) }))
    .mutation(async ({ ctx, input }) => {
      await upsertVisits(ctx.user.id, input.visits as never)
      return listVisits(ctx.user.id)
    }),

  remove: protectedProcedure
    .input(z.object({ venueId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      await deleteVisit(ctx.user.id, input.venueId)
      return listVisits(ctx.user.id)
    }),
})
