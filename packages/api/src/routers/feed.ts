import { z } from 'zod';
import { router, protectedProcedure } from '../trpc/init';
import { listFollowingFeed } from '@sbx/db';

export const feedRouter = router({
  following: protectedProcedure
    .input(
      z
        .object({
          limit: z.number().int().min(1).max(100).optional(),
          before: z.string().optional(),
        })
        .optional()
    )
    .query(async ({ ctx, input }) => {
      const limit = input?.limit ?? 30;
      const items = await listFollowingFeed(ctx.user.id, { limit, before: input?.before });
      // Keyset cursor: a full page means there may be more behind it.
      const nextCursor = items.length === limit ? (items[items.length - 1]?.createdAt ?? null) : null;
      return { items, nextCursor };
    }),
});
