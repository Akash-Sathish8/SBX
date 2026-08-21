import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { router, protectedProcedure } from '../trpc/init';
import { listVenuePlans, getVenuePlan, createVenuePlan, updateVenuePlan, deleteVenuePlan } from '@sbx/db';

const planItem = z.object({
  id: z.string(),
  section: z.string(),
  text: z.string(),
  sourceId: z.string().optional(),
  by: z.string().optional(),
});

export const venuePlansRouter = router({
  list: protectedProcedure
    .input(z.object({ venueId: z.string().optional() }).optional())
    .query(({ ctx, input }) => listVenuePlans(ctx.user.id, input?.venueId)),

  get: protectedProcedure.input(z.object({ id: z.string().min(1) })).query(async ({ ctx, input }) => {
    const plan = await getVenuePlan(ctx.user.id, input.id);
    if (!plan) throw new TRPCError({ code: 'NOT_FOUND', message: 'Plan not found.' });
    return plan;
  }),

  create: protectedProcedure
    .input(
      z.object({
        venueId: z.string().min(1),
        name: z.string().min(1).max(80),
        items: z.array(planItem).default([]),
      })
    )
    .mutation(({ ctx, input }) => createVenuePlan(ctx.user.id, input.venueId, input.name, input.items as never)),

  update: protectedProcedure
    .input(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1).max(80).optional(),
        items: z.array(planItem).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const plan = await updateVenuePlan(ctx.user.id, input.id, { name: input.name, items: input.items as never });
      if (!plan) throw new TRPCError({ code: 'NOT_FOUND', message: 'Plan not found.' });
      return plan;
    }),

  remove: protectedProcedure.input(z.object({ id: z.string().min(1) })).mutation(async ({ ctx, input }) => {
    await deleteVenuePlan(ctx.user.id, input.id);
    return { id: input.id };
  }),
});
