import { z } from 'zod';
import { router, protectedProcedure } from '../trpc/init';
import { listChecklistItems, upsertChecklistItems, deleteChecklistItem } from '@sbx/db';

// A fan's personal lists: the curated bucket list of events and their own
// custom entries, in one table. `id` is the bucket_list_events catalog slug
// for kind='bucket' and a client-generated id for kind='custom'.
const itemInput = z.object({
  id: z.string().min(1).max(120),
  kind: z.enum(['bucket', 'custom']),
  // Custom items carry their own label; bucket labels live in the
  // bucket_list_events catalog, so this table never stores or trusts them.
  label: z.string().max(120).nullish(),
  sport: z.string().max(60).nullish(),
  done: z.boolean(),
  ts: z.number(),
});

export const checklistRouter = router({
  list: protectedProcedure.query(({ ctx }) => listChecklistItems(ctx.user.id)),

  // Upsert-all, so the same procedure serves a single toggle and the whole
  // local list pushed up at sign-in.
  save: protectedProcedure.input(z.object({ items: z.array(itemInput).max(500) })).mutation(async ({ ctx, input }) => {
    await upsertChecklistItems(ctx.user.id, input.items as never);
    return listChecklistItems(ctx.user.id);
  }),

  remove: protectedProcedure.input(z.object({ id: z.string().min(1) })).mutation(async ({ ctx, input }) => {
    await deleteChecklistItem(ctx.user.id, input.id);
    return listChecklistItems(ctx.user.id);
  }),
});
