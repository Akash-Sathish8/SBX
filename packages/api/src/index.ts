import { router, createCallerFactory } from './trpc/init';
import { createResponseMeta } from './trpc/responseMeta';
import { venuesRouter } from './routers/venues';
import { teamsRouter } from './routers/teams';
import { gamesRouter } from './routers/games';
import { searchRouter } from './routers/search';
import { tipsRouter } from './routers/tips';
import { reviewsRouter } from './routers/reviews';
import { rankingsRouter } from './routers/rankings';
import { visitsRouter } from './routers/visits';
import { profileRouter } from './routers/profile';
import { feedRouter } from './routers/feed';
import { venuePlansRouter } from './routers/venuePlans';
import { miscRouter } from './routers/misc';
import { experiencesRouter } from './routers/experiences';
import { bucketListRouter } from './routers/bucketList';
import { checklistRouter } from './routers/checklist';
import { adminRouter } from './routers/admin';

export const appRouter = router({
  venues: venuesRouter,
  teams: teamsRouter,
  games: gamesRouter,
  search: searchRouter,
  tips: tipsRouter,
  reviews: reviewsRouter,
  rankings: rankingsRouter,
  visits: visitsRouter,
  profile: profileRouter,
  feed: feedRouter,
  venuePlans: venuePlansRouter,
  misc: miscRouter,
  experiences: experiencesRouter,
  bucketList: bucketListRouter,
  checklist: checklistRouter,
  admin: adminRouter,
});

/**
 * The contract. Both apps import THIS TYPE ONLY — apps/mobile keeps @sbx/api in
 * devDependencies and uses `import type`, so none of the server code above can
 * reach a phone.
 */
export type AppRouter = typeof appRouter;

export const responseMeta = createResponseMeta(appRouter);
export const createCaller = createCallerFactory(appRouter);

export type { Context, AuthUser } from './trpc/context';
// experiences.json is now only a SEED input (scripts/seed-experiences.mjs) —
// the runtime type is the D1 row.
export type { Experience } from '@sbx/db';
export type ExperiencesPayload = { count: number; sports: string[]; experiences: import('@sbx/db').Experience[] };
