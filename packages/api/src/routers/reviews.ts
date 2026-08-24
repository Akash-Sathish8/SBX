import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { router, publicProcedure, protectedProcedure } from '../trpc/init';
import {
  listReviews,
  listReviewsByUser,
  createReview,
  deleteReview,
  getMyReviewVotes,
  isUserBanned,
  voteReview,
} from '@sbx/db';
import { publicReview } from './_public';

const scoped = z.object({ scope: z.string().min(1), targetId: z.string().min(1) });

/** The target's reviews with the caller's votes attached — shared by list/add/remove. */
async function listForTarget(scope: string, targetId: string, voter: string, uid?: string) {
  const [reviews, myVotes] = await Promise.all([
    listReviews(scope, targetId),
    getMyReviewVotes(voter, scope, targetId),
  ]);
  return reviews.map(r => publicReview(r, uid, myVotes));
}

export const reviewsRouter = router({
  list: publicProcedure
    .input(scoped)
    .query(({ ctx, input }) => listForTarget(input.scope, input.targetId, ctx.voter, ctx.user?.id)),

  /** The signed-in fan's own reviews, for their profile. */
  mine: protectedProcedure.query(async ({ ctx }) =>
    (await listReviewsByUser(ctx.user.id)).map(r => publicReview(r, ctx.user.id))
  ),

  myVotes: publicProcedure
    .input(scoped)
    .query(({ ctx, input }) => getMyReviewVotes(ctx.voter, input.scope, input.targetId)),

  add: protectedProcedure
    .input(
      scoped.extend({
        gameId: z.string().max(40).nullable().default(null),
        rating: z.number().int().min(1).max(5).nullable().default(null),
        body: z.string().min(1),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Suspended accounts keep their session but can't publish (see /admin).
      if (await isUserBanned(ctx.user.id))
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Your account is suspended.' });
      const author = ctx.user.username ?? ctx.user.email;
      await createReview(ctx.user.id, author, input.scope, input.targetId, input.gameId, input.rating, input.body);
      return listForTarget(input.scope, input.targetId, ctx.voter, ctx.user.id);
    }),

  remove: protectedProcedure
    .input(z.object({ id: z.string().min(1) }).merge(scoped))
    .mutation(async ({ ctx, input }) => {
      await deleteReview(ctx.user.id, input.id);
      return listForTarget(input.scope, input.targetId, ctx.voter, ctx.user.id);
    }),

  vote: publicProcedure
    .input(z.object({ reviewId: z.string().min(1), vote: z.union([z.literal(1), z.literal(-1), z.literal(0)]) }))
    .mutation(async ({ ctx, input }) => {
      const counts = await voteReview(ctx.voter, input.reviewId, input.vote);
      if (!counts) throw new TRPCError({ code: 'NOT_FOUND', message: 'Not found.' });
      // Echo the caller's own vote back — the REST route did, and the UI needs
      // it to paint the pressed state without a refetch.
      return { ...counts, myVote: input.vote };
    }),
});
