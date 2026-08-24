import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { router, publicProcedure, protectedProcedure } from '../trpc/init';
import { listTips, createTip, deleteTip, getMyTipVotes, isUserBanned, voteTip } from '@sbx/db';
import { buildTipHeaders } from '../services/tipHeaders';
import { publicTip } from './_public';

const scoped = z.object({ scope: z.string().min(1), targetId: z.string().min(1) });

/** The target's tips with the caller's votes attached — shared by list/add/remove. */
async function listForTarget(scope: string, targetId: string, voter: string, uid?: string) {
  const [tips, myVotes] = await Promise.all([listTips(scope, targetId), getMyTipVotes(voter, scope, targetId)]);
  return tips.map(t => publicTip(t, uid, myVotes));
}

export const tipsRouter = router({
  list: publicProcedure
    .input(scoped)
    .query(({ ctx, input }) => listForTarget(input.scope, input.targetId, ctx.voter, ctx.user?.id)),

  // Voter identity is resolved by the app (signed-in id, or anon:<id> from the
  // sbx_anon cookie) so signed-out fans still get one vote per device.
  myVotes: publicProcedure
    .input(scoped)
    .query(({ ctx, input }) => getMyTipVotes(ctx.voter, input.scope, input.targetId)),

  headers: publicProcedure
    .meta({ cache: 'public, s-maxage=3600, stale-while-revalidate=86400' })
    .input(z.object({ venueId: z.string().min(1) }))
    .query(({ input }) => buildTipHeaders(input.venueId)),

  add: protectedProcedure
    .input(
      scoped.extend({
        section: z.string().default(''),
        title: z.string().nullable().default(null),
        body: z.string().min(1),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Suspended accounts keep their session but can't publish (see /admin).
      if (await isUserBanned(ctx.user.id))
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Your account is suspended.' });
      const author = ctx.user.username ?? ctx.user.email;
      await createTip(ctx.user.id, author, input.scope, input.targetId, input.section, input.title, input.body);
      return listForTarget(input.scope, input.targetId, ctx.voter, ctx.user.id);
    }),

  remove: protectedProcedure
    .input(z.object({ id: z.string().min(1) }).merge(scoped))
    .mutation(async ({ ctx, input }) => {
      await deleteTip(ctx.user.id, input.id);
      return listForTarget(input.scope, input.targetId, ctx.voter, ctx.user.id);
    }),

  vote: publicProcedure
    .input(z.object({ tipId: z.string().min(1), vote: z.union([z.literal(1), z.literal(-1), z.literal(0)]) }))
    .mutation(async ({ ctx, input }) => {
      const counts = await voteTip(ctx.voter, input.tipId, input.vote);
      if (!counts) throw new TRPCError({ code: 'NOT_FOUND', message: 'Not found.' });
      // Echo the caller's own vote back — the REST route did, and the UI needs
      // it to paint the pressed state without a refetch.
      return { ...counts, myVote: input.vote };
    }),
});
