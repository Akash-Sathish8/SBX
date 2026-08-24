// The /admin data manager. Every procedure here is adminProcedure (server-side
// role check) except `me`, which any signed-in user may call so the web app can
// decide whether to render the admin shell at all. NO procedure in this file
// may declare .meta({ cache }) — the no-store default is the cache guarantee.
//
// Every mutation writes an admin_actions row via audit() — the Activity tab is
// the accountability trail for a multi-admin team.
import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { router, protectedProcedure, adminProcedure } from '../trpc/init';
import {
  getAdminTip,
  listAllTips,
  updateTipAsAdmin,
  setTipVisibility,
  deleteTipById,
  createTip,
  getVenue,
  listAllReviews,
  setReviewVisibility,
  deleteReviewById,
  searchUsers,
  setUserRole,
  setUserVerified,
  setUserBanned,
  getUserRole,
  listExperiences,
  updateExperienceVisibility,
  listBucketListEvents,
  updateBucketListEventVisibility,
  getAdminOverview,
  listSiteFeedback,
  resolveSiteFeedback,
  createAdminAction,
  listAdminActions,
  OFFICIAL_USER_ID,
} from '@sbx/db';

// Mirror of the section catalogs in apps/web/src/components/WhatToKnow.tsx
// (VENUE_SECTIONS / EVENT_SECTIONS). Recategorizing must stay within the
// sections the tip's scope can render, or the tip silently disappears.
const VENUE_SECTION_KEYS = ['getting-there', 'tips', 'best-seats', 'food', 'before', 'atmosphere'] as const;
const EVENT_SECTION_KEYS = ['getting-there', 'tips', 'best-seats', 'before'] as const;

const visibility = z.enum(['public', 'hidden']);
const id = z.object({ id: z.string().min(1) });
const paging = z.object({
  limit: z.number().int().min(1).max(100).default(50),
  offset: z.number().int().min(0).default(0),
});
const contentFilters = paging.extend({
  scope: z.enum(['venue', 'event']).optional(),
  venueId: z.string().min(1).optional(),
  visibility: visibility.optional(),
  q: z.string().trim().min(1).optional(),
});

const notFound = () => new TRPCError({ code: 'NOT_FOUND', message: 'Not found.' });
const excerpt = (s: string | null | undefined, n = 60) => {
  const t = (s ?? '').trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
};

/** Append-only trail. Awaited so Workers can't cancel the write mid-response. */
const audit = (
  adminId: string,
  action: string,
  targetKind?: string,
  targetId?: string,
  detail?: string
): Promise<void> => createAdminAction({ adminId, action, targetKind, targetId, detail });

const tipsAdminRouter = router({
  list: adminProcedure
    .input(contentFilters.extend({ section: z.string().min(1).optional() }))
    .query(({ input }) => listAllTips(input)),

  /** Editorial: post a tip AS the official Snapback account, no seed script needed. */
  create: adminProcedure
    .input(
      z.object({
        venueId: z.string().min(1),
        section: z.enum(VENUE_SECTION_KEYS),
        title: z.string().trim().min(1).nullable().default(null),
        body: z.string().trim().min(1),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const venue = await getVenue(input.venueId);
      if (!venue) throw new TRPCError({ code: 'BAD_REQUEST', message: 'No venue with that id.' });
      const tipId = await createTip(
        OFFICIAL_USER_ID,
        'Snapback', // matches the seeded official account's author snapshot
        'venue',
        input.venueId,
        input.section,
        input.title,
        input.body
      );
      const created = await getAdminTip(tipId);
      if (!created) throw notFound();
      await audit(ctx.user.id, 'tip.create', 'tip', tipId, `${venue.name} · ${input.section}: ${excerpt(input.body)}`);
      return created;
    }),

  update: adminProcedure
    .input(
      id
        .extend({
          section: z.string().min(1).optional(),
          title: z.string().trim().min(1).nullable().optional(), // null clears the headline
          body: z.string().trim().min(1).optional(),
        })
        .refine(i => i.section !== undefined || i.title !== undefined || i.body !== undefined, {
          message: 'Nothing to update.',
        })
    )
    .mutation(async ({ ctx, input }) => {
      const tip = await getAdminTip(input.id);
      if (!tip) throw notFound();
      if (input.section !== undefined) {
        const allowed: readonly string[] = tip.scope === 'event' ? EVENT_SECTION_KEYS : VENUE_SECTION_KEYS;
        if (!allowed.includes(input.section))
          throw new TRPCError({ code: 'BAD_REQUEST', message: `Not a section a ${tip.scope} tip can render in.` });
      }
      const updated = await updateTipAsAdmin(input.id, {
        section: input.section,
        title: input.title,
        body: input.body,
      });
      if (!updated) throw notFound();
      const changed = [
        input.section !== undefined && input.section !== tip.section ? `section ${tip.section}→${input.section}` : null,
        input.title !== undefined ? 'title' : null,
        input.body !== undefined ? 'body' : null,
      ]
        .filter(Boolean)
        .join(', ');
      await audit(
        ctx.user.id,
        'tip.update',
        'tip',
        input.id,
        `${tip.author} @ ${tip.venueName ?? tip.targetId} — ${changed}`
      );
      return updated;
    }),

  setVisibility: adminProcedure.input(id.extend({ visibility })).mutation(async ({ ctx, input }) => {
    const updated = await setTipVisibility(input.id, input.visibility);
    if (!updated) throw notFound();
    await audit(
      ctx.user.id,
      input.visibility === 'hidden' ? 'tip.hide' : 'tip.unhide',
      'tip',
      input.id,
      `${updated.author} @ ${updated.venueName ?? updated.targetId}: ${excerpt(updated.body)}`
    );
    return updated;
  }),

  delete: adminProcedure.input(id).mutation(async ({ ctx, input }) => {
    const tip = await getAdminTip(input.id);
    if (!tip) throw notFound();
    await deleteTipById(input.id);
    await audit(
      ctx.user.id,
      'tip.delete',
      'tip',
      input.id,
      `${tip.author} @ ${tip.venueName ?? tip.targetId}: ${excerpt(tip.body)}`
    );
    return { id: input.id };
  }),
});

const reviewsAdminRouter = router({
  list: adminProcedure.input(contentFilters).query(({ input }) => listAllReviews(input)),

  setVisibility: adminProcedure.input(id.extend({ visibility })).mutation(async ({ ctx, input }) => {
    const updated = await setReviewVisibility(input.id, input.visibility);
    if (!updated) throw notFound();
    await audit(
      ctx.user.id,
      input.visibility === 'hidden' ? 'review.hide' : 'review.unhide',
      'review',
      input.id,
      `${updated.author} @ ${updated.venueName ?? updated.targetId}: ${excerpt(updated.body)}`
    );
    return updated;
  }),

  delete: adminProcedure.input(id).mutation(async ({ ctx, input }) => {
    await deleteReviewById(input.id);
    await audit(ctx.user.id, 'review.delete', 'review', input.id);
    return { id: input.id };
  }),
});

const usersAdminRouter = router({
  search: adminProcedure
    .input(paging.extend({ q: z.string().trim().default(''), limit: z.number().int().min(1).max(100).default(25) }))
    .query(({ input }) => searchUsers(input.q, input.limit, input.offset)),

  setRole: adminProcedure.input(id.extend({ role: z.enum(['user', 'admin']) })).mutation(async ({ ctx, input }) => {
    // No self-demotion: the last admin locking themselves out of /admin is a
    // wrangler-shell recovery, not a UI flow.
    if (input.id === ctx.user.id)
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'You cannot change your own role.' });
    const updated = await setUserRole(input.id, input.role);
    if (!updated) throw notFound();
    await audit(ctx.user.id, 'user.setRole', 'user', input.id, `${updated.username ?? updated.email} → ${input.role}`);
    return updated;
  }),

  setVerified: adminProcedure.input(id.extend({ verified: z.boolean() })).mutation(async ({ ctx, input }) => {
    const updated = await setUserVerified(input.id, input.verified);
    if (!updated) throw notFound();
    await audit(
      ctx.user.id,
      input.verified ? 'user.verify' : 'user.unverify',
      'user',
      input.id,
      updated.username ?? updated.email
    );
    return updated;
  }),

  setBanned: adminProcedure.input(id.extend({ banned: z.boolean() })).mutation(async ({ ctx, input }) => {
    if (input.id === ctx.user.id) throw new TRPCError({ code: 'BAD_REQUEST', message: 'You cannot ban yourself.' });
    const updated = await setUserBanned(input.id, input.banned);
    if (!updated) throw notFound();
    await audit(
      ctx.user.id,
      input.banned ? 'user.ban' : 'user.unban',
      'user',
      input.id,
      updated.username ?? updated.email
    );
    return updated;
  }),
});

const experiencesAdminRouter = router({
  list: adminProcedure.query(() => listExperiences({ includeHidden: true })),

  setVisibility: adminProcedure.input(id.extend({ visibility })).mutation(async ({ ctx, input }) => {
    const updated = await updateExperienceVisibility(input.id, input.visibility);
    if (!updated) throw notFound();
    await audit(
      ctx.user.id,
      input.visibility === 'hidden' ? 'experience.hide' : 'experience.unhide',
      'experience',
      input.id,
      updated.name
    );
    return updated;
  }),
});

const bucketListAdminRouter = router({
  list: adminProcedure.query(() => listBucketListEvents({ includeHidden: true })),

  setVisibility: adminProcedure.input(id.extend({ visibility })).mutation(async ({ ctx, input }) => {
    const updated = await updateBucketListEventVisibility(input.id, input.visibility);
    if (!updated) throw notFound();
    await audit(
      ctx.user.id,
      input.visibility === 'hidden' ? 'bucket.hide' : 'bucket.unhide',
      'bucket',
      input.id,
      updated.label
    );
    return updated;
  }),
});

const feedbackAdminRouter = router({
  list: adminProcedure
    .input(paging.extend({ openOnly: z.boolean().default(false) }))
    .query(({ input }) => listSiteFeedback(input)),

  resolve: adminProcedure.input(id.extend({ resolved: z.boolean() })).mutation(async ({ ctx, input }) => {
    const updated = await resolveSiteFeedback(input.id, input.resolved);
    if (!updated) throw notFound();
    await audit(
      ctx.user.id,
      input.resolved ? 'feedback.resolve' : 'feedback.reopen',
      'feedback',
      input.id,
      excerpt(updated.body)
    );
    return updated;
  }),
});

const activityAdminRouter = router({
  list: adminProcedure.input(paging).query(({ input }) => listAdminActions(input)),
});

export const adminRouter = router({
  /** UI guard only — real enforcement is adminProcedure on every path below. */
  me: protectedProcedure.query(async ({ ctx }) => ({ admin: (await getUserRole(ctx.user.id)) === 'admin' })),

  /** The Overview tab: content/user counts with a 7-day recency window. */
  overview: adminProcedure.query(() => {
    const since = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
    return getAdminOverview(since);
  }),

  tips: tipsAdminRouter,
  reviews: reviewsAdminRouter,
  users: usersAdminRouter,
  experiences: experiencesAdminRouter,
  bucketList: bucketListAdminRouter,
  feedback: feedbackAdminRouter,
  activity: activityAdminRouter,
});
