import { useQuery, useQueryClient } from '@tanstack/react-query';
import { trpcClient } from './trpc';
import type { AssistantTurn, Game, League, UserRanking } from './types';

const MIN = 60_000;
const HOUR = 60 * MIN;

export function useGames(
  params: {
    league?: League;
    from?: string;
    to?: string;
    venueId?: string;
    team?: string;
    limit?: number;
    order?: 'asc' | 'desc';
  },
  // keepPrevious: hold the last window's rows while a WIDER one loads, so a
  // paginating list (the log funnel's GamePicker) doesn't blank out mid-scroll.
  opts?: { enabled?: boolean; keepPrevious?: boolean }
) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v != null) qs.set(k, String(v));
  return useQuery({
    queryKey: ['games', qs.toString()],
    queryFn: () => trpcClient.games.list.query(params),
    enabled: opts?.enabled ?? true,
    placeholderData: opts?.keepPrevious ? prevData => prevData : undefined,
    staleTime: 2 * MIN,
  });
}

export function useGame(id: string | undefined, league: League | undefined) {
  return useQuery({
    queryKey: ['game', id, league],
    queryFn: async () => {
      return trpcClient.games.byId.query({ id: id!, league });
    },
    enabled: Boolean(id && league),
    staleTime: 2 * MIN,
  });
}

// Shared so a one-off queryClient.fetchQuery hits the same cache entry as the
// hook (the rank flow needs this list once, at save time, without subscribing).
export const venuesQuery = (league?: League) => ({
  queryKey: ['venues', league ?? 'all'],
  queryFn: () => trpcClient.venues.list.query({ league }),
  staleTime: 24 * HOUR,
});

export function useVenues(league?: League, opts?: { enabled?: boolean }) {
  return useQuery({
    ...venuesQuery(league),
    enabled: opts?.enabled ?? true,
  });
}

export function useVenue(id: string | undefined) {
  const venues = useVenues();
  return { ...venues, venue: id ? venues.data?.find(v => v.id === id) : undefined };
}

export function useTeams(league?: League, opts?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['teams', league ?? 'all'],
    queryFn: () => trpcClient.teams.list.query({ league }),
    enabled: opts?.enabled ?? true,
    staleTime: 24 * HOUR,
  });
}

export function useTeamRecords(league: League | undefined) {
  return useQuery({
    queryKey: ['team-records', league],
    queryFn: () => trpcClient.teams.records.query({ league: league! }),
    enabled: Boolean(league),
    staleTime: 5 * MIN,
  });
}

export function useNextGames(league: League | undefined) {
  return useQuery({
    queryKey: ['next-games', league],
    queryFn: () => trpcClient.games.nextHome.query({ league: league! }),
    enabled: Boolean(league),
    staleTime: 30 * MIN,
  });
}

export function useFanScores() {
  return useQuery({
    queryKey: ['fan-scores'],
    queryFn: () => trpcClient.venues.allFanStats.query(),
    staleTime: 5 * MIN,
  });
}

// Fan-average pillar scores for a venue. Pass both id and name when you have
// them (the games API doesn't carry venue ids; the server matches legacy rows
// by name). staleTime 0 mirrors the web's no-store fetch — a fan's just-saved
// score must show in the benchmarks immediately.
export function useVenueStats(venueId: string | undefined, venueName?: string) {
  return useQuery({
    queryKey: ['venue-stats', venueId ?? '', venueName ?? ''],
    queryFn: () => trpcClient.venues.fanStats.query({ venueId, venue: venueName }),
    enabled: Boolean(venueId || venueName),
    staleTime: 0,
  });
}

// Snapback's editorial expert notes for a venue/game (curated from
// transcripts) — read-only, empty for most targets.
export function useExpertNotes(scope: 'venue' | 'event', targetId: string | undefined) {
  return useQuery({
    queryKey: ['expert-notes', scope, targetId ?? ''],
    queryFn: () => trpcClient.venues.expertNotes.query({ scope, targetId: targetId! }),
    enabled: Boolean(targetId),
    staleTime: HOUR,
  });
}

// Expert experience ratings — a small static file (~38 KB) whose envelope is
// { count, sports, experiences }, not { ok, data }.
// The curated bucket-list catalog. Lives in D1 so the list can be edited
// without shipping a build; the fan's ticks are separate, local state.
export function useBucketListEvents() {
  return useQuery({
    queryKey: ['bucket-list-events'],
    queryFn: () => trpcClient.bucketList.list.query(),
    staleTime: HOUR,
  });
}

export function useExperiences() {
  return useQuery({
    queryKey: ['experiences'],
    queryFn: async () => {
      const json = await trpcClient.experiences.list.query();
      return Array.isArray(json.experiences) ? json.experiences : [];
    },
    staleTime: 24 * HOUR,
  });
}

export function useSearch(q: string) {
  const query = q.trim();
  return useQuery({
    queryKey: ['search', query.toLowerCase()],
    // /api/search was deleted when the backend moved to tRPC; this called it
    // until now, so every search 404'd.
    queryFn: () => trpcClient.search.query.query({ q: query, limit: 6 }),
    enabled: query.length >= 2,
    staleTime: 2 * MIN,
    placeholderData: prev => prev,
  });
}

// Live score for an in-progress game — polls every 2 minutes while the screen
// is focused (matches the server's 2-minute ingest cron).
export function useMatchScore(game: Game | undefined) {
  const enabled = Boolean(game && game.state === 'in');
  return useQuery({
    queryKey: ['match-score', game?.id],
    queryFn: () =>
      trpcClient.games.matchScore.query({
        league: game!.league as never,
        date: game!.date.slice(0, 10),
        home: game!.home.abbr,
        away: game!.away.abbr,
      }),
    enabled,
    refetchInterval: enabled ? 2 * MIN : false,
    staleTime: 45_000,
  });
}

export function useTips(scope: 'venue' | 'event', targetId: string | undefined) {
  return useQuery({
    queryKey: ['tips', scope, targetId],
    queryFn: () => trpcClient.tips.list.query({ scope, targetId: targetId! }),
    enabled: Boolean(targetId),
  });
}

// Fan-consensus synopses per What-to-know section — derived editorial,
// rebuilt offline, so an hour of staleness is fine. retry 1: the endpoint
// 500s on prod until the synopses migration/seed lands, and WhatToKnow's
// section auto-open waits for this query to settle (web treats any failure
// as "no synopses" the same way).
export function useSectionSynopses(scope: 'venue' | 'event', targetId: string | undefined) {
  return useQuery({
    queryKey: ['section-synopses', scope, targetId],
    queryFn: () => trpcClient.venues.sectionSynopses.query({ scope, targetId: targetId! }),
    enabled: Boolean(targetId),
    staleTime: HOUR,
    retry: 1,
  });
}

export function useReviews(scope: 'venue' | 'event', targetId: string | undefined) {
  return useQuery({
    queryKey: ['reviews', scope, targetId],
    queryFn: () => trpcClient.reviews.list.query({ scope, targetId: targetId! }),
    enabled: Boolean(targetId),
  });
}

export function useVenueAmenities(venueId: string | undefined) {
  return useQuery({
    queryKey: ['venue-amenities', venueId],
    queryFn: () => trpcClient.venues.amenities.query({ venueId: venueId! }),
    enabled: Boolean(venueId),
    staleTime: HOUR,
  });
}

export function useServerRankings(enabled: boolean) {
  return useQuery({
    queryKey: ['rankings'],
    queryFn: () => trpcClient.rankings.list.query(),
    enabled,
  });
}

export function useVisits(enabled: boolean) {
  return useQuery({
    queryKey: ['visits'],
    queryFn: () => trpcClient.visits.list.query(),
    enabled,
  });
}

export function useProfile(enabled: boolean) {
  return useQuery({
    queryKey: ['profile'],
    queryFn: () => trpcClient.profile.me.query(),
    enabled,
  });
}

// The signed-in fan's own written reviews (profile Reviews section).
export function useMyReviews(enabled: boolean) {
  return useQuery({
    queryKey: ['my-reviews'],
    queryFn: () => trpcClient.reviews.mine.query(),
    enabled,
  });
}

// Saved venue guides — private, own profile only.
export function useVenuePlans(enabled: boolean) {
  return useQuery({
    queryKey: ['venue-plans'],
    queryFn: () => trpcClient.venuePlans.list.query(),
    enabled,
  });
}

export function usePublicProfile(username: string | undefined) {
  return useQuery({
    queryKey: ['u', username?.toLowerCase()],
    queryFn: () => trpcClient.profile.byUsername.query({ username: username! }),
    enabled: Boolean(username),
  });
}

export function useFeed(enabled: boolean) {
  return useQuery({
    queryKey: ['feed'],
    queryFn: () => trpcClient.feed.following.query({ limit: 30 }),
    enabled,
  });
}

// ---- mutations (plain functions; callers invalidate via useInvalidate) ----

export function putRankings(rankings: UserRanking[]) {
  return trpcClient.rankings.save.mutate({ rankings });
}

export function deleteRanking(gameId: string) {
  return trpcClient.rankings.remove.mutate({ gameId });
}

export function putVisits(visits: { venueId: string; ts: number }[]) {
  return trpcClient.visits.save.mutate({ visits });
}

export function deleteVisit(venueId: string) {
  return trpcClient.visits.remove.mutate({ venueId });
}

// DELETE returns the refreshed list, which callers adopt (web convention).
export function deleteVenuePlan(id: string) {
  return trpcClient.venuePlans.remove.mutate({ id });
}

export function postReview(body: { scope: string; targetId: string; gameId?: string; body: string; rating?: number }) {
  return trpcClient.reviews.add.mutate(body as never);
}

// PATCH /api/profile — all keys optional. NOTE: the PATCH echo omits
// followers/following/stadiums, so callers must invalidate ['profile']
// rather than adopting the response (or the You-page stats blank out).
export function patchProfile(patch: {
  displayName?: string;
  bio?: string;
  avatar?: string | null;
  favorites?: string[];
}) {
  return trpcClient.profile.update.mutate(patch);
}

export function postTip(body: { scope: string; targetId: string; section: string; title: string; body: string }) {
  return trpcClient.tips.add.mutate(body as never);
}

// DELETE returns the refreshed tip list (owner-only) — callers adopt it into
// the ['tips', scope, targetId] cache, same as postTip.
export function deleteTip(id: string, scope: string, targetId: string) {
  return trpcClient.tips.remove.mutate({ id, scope, targetId });
}

export function voteTip(tipId: string, vote: 1 | -1 | 0) {
  return trpcClient.tips.vote.mutate({ tipId, vote });
}

export function voteReview(reviewId: string, vote: 1 | -1 | 0) {
  return trpcClient.reviews.vote.mutate({ reviewId, vote });
}

export function follow(username: string) {
  return trpcClient.profile.follow.mutate({ username });
}

export function unfollow(username: string) {
  return trpcClient.profile.unfollow.mutate({ username });
}

export function postFeedback(body: { body: string; venueId?: string; path?: string }) {
  return trpcClient.misc.feedback.mutate(body as never);
}

export function askAssistant(body: { scope: string; targetId?: string; messages: AssistantTurn[] }) {
  return trpcClient.misc.assistant.mutate(body as never);
}

export function useInvalidate() {
  const qc = useQueryClient();
  return (...keys: string[]) => Promise.all(keys.map(k => qc.invalidateQueries({ queryKey: [k] })));
}
