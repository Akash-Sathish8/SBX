import { z } from 'zod';
import { router, publicProcedure } from '../trpc/init';
import { searchAll, SEARCH_TYPES, type SearchType } from '../services/search';

export const searchRouter = router({
  query: publicProcedure
    .meta({ cache: 'public, s-maxage=120, stale-while-revalidate=600' })
    .input(
      z.object({
        q: z.string().trim().min(2, 'q must be at least 2 characters'),
        limit: z.number().int().min(1).max(20).default(5),
        types: z.array(z.enum(SEARCH_TYPES)).nonempty().optional(),
      })
    )
    .query(({ input }) =>
      searchAll({
        q: input.q,
        limit: input.limit,
        types: new Set<SearchType>(input.types ?? SEARCH_TYPES),
      })
    ),
});
