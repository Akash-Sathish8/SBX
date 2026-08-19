import { z } from 'zod'
import { TRPCError } from '@trpc/server'
import { router, publicProcedure, protectedProcedure } from '../trpc/init'
import {
  getProfileFields, updateProfile, getFollowCounts, getVisitedCounts,
  getPublicProfile, isFollowing, followUser, unfollowUser, findUserByUsername,
} from '@sbx/db'
import { publicReview } from './_public'

async function resolveTarget(username: string, selfId: string) {
  const target = await findUserByUsername(username)
  if (!target) throw new TRPCError({ code: 'NOT_FOUND', message: 'No such fan.' })
  if (target.id === selfId) throw new TRPCError({ code: 'BAD_REQUEST', message: "You can't follow yourself." })
  return target
}

export const profileRouter = router({
  me: protectedProcedure.query(async ({ ctx }) => {
    const [fields, counts, stadiums] = await Promise.all([
      getProfileFields(ctx.user.id),
      getFollowCounts(ctx.user.id),
      getVisitedCounts(ctx.user.id),
    ])
    return { username: ctx.user.username, email: ctx.user.email, ...fields, ...counts, stadiums }
  }),

  update: protectedProcedure
    .input(z.object({
      displayName: z.string().nullable().optional(),
      bio: z.string().nullable().optional(),
      avatar: z.string().nullable().optional(),
      favorites: z.array(z.string()).optional(),
      alertsOptIn: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      await updateProfile(ctx.user.id, input)
      return getProfileFields(ctx.user.id)
    }),

  /**
   * Public, by-username profile. Anyone can read it; the session is optional and
   * only decides isFollowing/mine. Email is never returned — getPublicProfile
   * does not select it. Follow counts come off the profile row, not a second query.
   */
  byUsername: publicProcedure
    .input(z.object({ username: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const profile = await getPublicProfile(input.username)
      if (!profile) throw new TRPCError({ code: 'NOT_FOUND', message: 'Not found' })

      const viewerId = ctx.user?.id
      const mine = !!viewerId && viewerId === profile.userId
      const [viewerFollows, stadiums] = await Promise.all([
        viewerId && !mine ? isFollowing(viewerId, profile.userId) : Promise.resolve(false),
        getVisitedCounts(profile.userId),
      ])

      return {
        username: profile.username,
        displayName: profile.displayName,
        bio: profile.bio,
        avatar: profile.avatar,
        createdAt: profile.createdAt,
        favorites: profile.favorites,
        rankings: profile.rankings,
        reviews: profile.reviews.map((r) => publicReview(r, viewerId)),
        followers: profile.followers,
        following: profile.following,
        stadiums,
        isFollowing: viewerFollows,
        mine,
      }
    }),

  follow: protectedProcedure
    .input(z.object({ username: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const target = await resolveTarget(input.username, ctx.user.id)
      await followUser(ctx.user.id, target.id)
      const { followers } = await getFollowCounts(target.id)
      return { isFollowing: true, followers }
    }),

  unfollow: protectedProcedure
    .input(z.object({ username: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const target = await resolveTarget(input.username, ctx.user.id)
      await unfollowUser(ctx.user.id, target.id)
      const { followers } = await getFollowCounts(target.id)
      return { isFollowing: false, followers }
    }),
})
