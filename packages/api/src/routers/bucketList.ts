import { router, publicProcedure } from '../trpc/init';
import { listBucketListEvents } from '@sbx/db';

/**
 * The curated bucket-list catalog. Was a hardcoded array in the mobile app;
 * now a D1 table, so the list can be edited without shipping a build.
 *
 * Only `visibility = 'public'` rows are returned — listBucketListEvents
 * enforces it, so hiding an event is a column flip rather than a delete.
 *
 * The catalog only. Which events a fan has ticked is per-user state and lives
 * with the rest of their lists.
 */
export const bucketListRouter = router({
  list: publicProcedure
    // Editable data, so minutes rather than the day-long TTL a static asset
    // would get — a pulled event should disappear promptly.
    .meta({ cache: 'public, s-maxage=300, stale-while-revalidate=3600' })
    .query(() => listBucketListEvents()),
});
