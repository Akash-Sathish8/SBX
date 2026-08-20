import { z } from 'zod';
import { router, publicProcedure } from '../trpc/init';
import { listTeams, getTeamRecords, listConferences } from '@sbx/db';
import { isLeague } from '../lib/sports';
import type { League } from '../lib/sports';

const leagueRequired = z.string().refine(isLeague, 'league must be a known league');

export const teamsRouter = router({
  list: publicProcedure
    .meta({ cache: 'public, s-maxage=21600, stale-while-revalidate=86400' })
    .input(z.object({ league: leagueRequired.optional() }).optional())
    .query(({ input }) => listTeams(input?.league as League | undefined)),

  records: publicProcedure
    .meta({ cache: 'public, s-maxage=300, stale-while-revalidate=3600' })
    .input(z.object({ league: leagueRequired }))
    .query(({ input }) => getTeamRecords(input.league as League)),

  conferences: publicProcedure
    .meta({ cache: 'public, s-maxage=86400, stale-while-revalidate=604800' })
    .input(z.object({ league: leagueRequired }))
    .query(({ input }) => listConferences(input.league as League)),
});
