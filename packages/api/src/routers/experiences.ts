import { router, publicProcedure } from '../trpc/init';
import { EXPERIENCES } from '../data/experiences';

/**
 * The ranked-experience dataset. Used to be a static file under
 * apps/web/public served over HTTP and separately injected into tRPC context;
 * now there is one copy, typed, with a single way to read it.
 */
export const experiencesRouter = router({
  list: publicProcedure
    .meta({ cache: 'public, s-maxage=86400, stale-while-revalidate=604800' })
    .query(() => EXPERIENCES),
});
