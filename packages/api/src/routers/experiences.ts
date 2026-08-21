import { router, publicProcedure } from '../trpc/init';
import { listExperiences } from '@sbx/db';

/**
 * The ranked-experience dataset. Was a static experiences.json bundled into
 * this package; now the D1 `experiences` table, so each row carries a real
 * venue_id instead of clients rebuilding that link from name-matching
 * dictionaries duplicated across web and mobile.
 *
 * Only `visibility = 'public'` rows are returned — listExperiences enforces it.
 *
 * The envelope ({ count, sports, experiences }) is kept byte-compatible with
 * the old JSON payload: the rankings page renders `sports` directly as its
 * filter options, so it has to stay a sorted list led by "All Sports".
 */
export const experiencesRouter = router({
  list: publicProcedure
    // Shorter than the old day-long TTL — this is editable data now, and a
    // visibility flip should take effect in minutes rather than tomorrow.
    .meta({ cache: 'public, s-maxage=300, stale-while-revalidate=3600' })
    .query(async () => {
      const experiences = await listExperiences();
      const sports = [...new Set(experiences.map(e => e.sport).filter((s): s is string => !!s))].sort((a, b) =>
        a.localeCompare(b)
      );
      return { count: experiences.length, sports: ['All Sports', ...sports], experiences };
    }),
});
