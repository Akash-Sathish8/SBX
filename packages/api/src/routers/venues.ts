import { z } from 'zod';
import { router, publicProcedure } from '../trpc/init';
import {
  listVenues,
  getVenue,
  listVenueAmenities,
  getVenueFacts,
  getVenueFanStats,
  listVenueFanStats,
  listSectionSynopses,
  listExpertNotes,
} from '@sbx/db';
import { isLeague } from '../lib/sports';

const SLOW = 'public, s-maxage=3600, stale-while-revalidate=86400';
const league = z.string().refine(isLeague, 'league must be a known league').optional();

export const venuesRouter = router({
  list: publicProcedure
    .meta({ cache: SLOW })
    .input(z.object({ league }).optional())
    .query(({ input }) => listVenues(input?.league as never)),

  byId: publicProcedure
    .meta({ cache: SLOW })
    .input(z.object({ id: z.string().min(1) }))
    .query(({ input }) => getVenue(input.id)),

  amenities: publicProcedure
    .meta({ cache: SLOW })
    .input(z.object({ venueId: z.string().min(1) }))
    .query(async ({ input }) => {
      const [amenities, facts] = await Promise.all([listVenueAmenities(input.venueId), getVenueFacts(input.venueId)]);
      return { amenities, ...facts };
    }),

  // Live fan aggregate — deliberately uncached so a fan's own just-submitted
  // score shows on the venue page immediately.
  fanStats: publicProcedure
    .input(
      z
        .object({ venueId: z.string().optional(), venue: z.string().optional() })
        .refine(v => v.venueId || v.venue, 'venueId or venue is required')
    )
    .query(({ input }) => getVenueFanStats({ venueId: input.venueId || undefined, name: input.venue || undefined })),

  allFanStats: publicProcedure
    .meta({ cache: 'public, s-maxage=30, stale-while-revalidate=300' })
    .query(() => listVenueFanStats()),

  sectionSynopses: publicProcedure
    .input(z.object({ scope: z.string().min(1), targetId: z.string().min(1) }))
    .query(({ input }) => listSectionSynopses(input.scope, input.targetId)),

  expertNotes: publicProcedure
    .input(z.object({ scope: z.string().min(1), targetId: z.string().min(1) }))
    .query(({ input }) => listExpertNotes(input.scope, input.targetId)),
});
