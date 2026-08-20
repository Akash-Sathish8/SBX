import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { router, protectedProcedure } from '../trpc/init';
import {
  createSiteFeedback,
  countRecentSiteFeedback,
  createGiveawayEntry,
  hasGiveawayEntry,
  countRecentTips,
  bumpAssistantRate,
} from '@sbx/db';
import { runAssistant } from '../services/assistant';

const DAY_MS = 24 * 60 * 60 * 1000;
const isSlug = (s: string) => /^[a-z0-9-]+$/i.test(s);

export const miscRouter = router({
  feedback: protectedProcedure
    .input(
      z.object({
        body: z.string().trim().min(1).max(4000),
        venueId: z.string().refine(isSlug).nullable().default(null),
        path: z.string().startsWith('/').max(200).nullable().default(null),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const since = new Date(Date.now() - DAY_MS).toISOString();
      const recent = await countRecentSiteFeedback(ctx.user.id, since);
      if (recent >= 10)
        throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'Thanks — that is plenty of feedback for today.' });
      await createSiteFeedback(ctx.user.id, input.body, input.venueId, input.path);
      return { submitted: true };
    }),

  giveawayStatus: protectedProcedure.query(({ ctx }) => hasGiveawayEntry(ctx.user.id)),

  giveawayEnter: protectedProcedure
    .input(
      z.object({
        source: z.string().min(1).max(60),
        venueId: z.string().refine(isSlug).nullable().default(null),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (await hasGiveawayEntry(ctx.user.id)) return { entered: true, already: true };
      await createGiveawayEntry(ctx.user.id, input.source, input.venueId);
      return { entered: true, already: false };
    }),

  recentTipCount: protectedProcedure
    .input(z.object({ sinceIso: z.string() }))
    .query(({ ctx, input }) => countRecentTips(ctx.user.id, input.sinceIso)),

  assistant: protectedProcedure
    .input(
      z.object({
        scope: z.enum(['venue', 'event', 'general']),
        targetId: z.string().optional(),
        messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string() })),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const bucket = new Date().toISOString().slice(0, 13);
      const used = await bumpAssistantRate(ctx.user.id, bucket);
      if (used > 30)
        throw new TRPCError({
          code: 'TOO_MANY_REQUESTS',
          message: 'You have hit the hourly limit — try again shortly.',
        });
      const result = await runAssistant(input.scope, input.targetId, input.messages as never);
      if (!result.ok) {
        throw new TRPCError({
          code: result.status === 404 ? 'NOT_FOUND' : 'INTERNAL_SERVER_ERROR',
          message: result.error,
        });
      }
      return result;
    }),
});
