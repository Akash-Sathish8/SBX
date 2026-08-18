import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiData, apiFetch } from './client'
import type {
  AssistantTurn,
  Experience,
  ExpertNote,
  FanScoreMap,
  FeedPage,
  Game,
  League,
  MatchScore,
  NextGame,
  OwnProfile,
  ProfilePlan,
  PublicProfileData,
  PublicReview,
  PublicTip,
  SearchData,
  SectionSynopsis,
  TeamInfo,
  TeamRecord,
  UserRanking,
  Venue,
  VenueAmenitiesData,
  VenueFanStats,
  VisitsData,
} from './types'

const MIN = 60_000
const HOUR = 60 * MIN

export function useGames(params: { league?: League; from?: string; to?: string; venueId?: string; team?: string; limit?: number }) {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v != null) qs.set(k, String(v))
  return useQuery({
    queryKey: ['games', qs.toString()],
    queryFn: () => apiData<Game[]>(`/api/games?${qs}`),
    staleTime: 2 * MIN,
  })
}

export function useGame(id: string | undefined, league: League | undefined) {
  return useQuery({
    queryKey: ['game', id, league],
    queryFn: async () => {
      const games = await apiData<Game[]>(`/api/games?id=${encodeURIComponent(id!)}&league=${league}`)
      return games[0] ?? null
    },
    enabled: Boolean(id && league),
    staleTime: 2 * MIN,
  })
}

export function useVenues(league?: League) {
  return useQuery({
    queryKey: ['venues', league ?? 'all'],
    queryFn: () => apiData<Venue[]>(`/api/venues${league ? `?league=${league}` : ''}`),
    staleTime: 24 * HOUR,
  })
}

export function useVenue(id: string | undefined) {
  const venues = useVenues()
  return { ...venues, venue: id ? venues.data?.find((v) => v.id === id) : undefined }
}

export function useTeams(league?: League) {
  return useQuery({
    queryKey: ['teams', league ?? 'all'],
    queryFn: () => apiData<TeamInfo[]>(`/api/teams${league ? `?league=${league}` : ''}`),
    staleTime: 24 * HOUR,
  })
}

export function useTeamRecords(league: League | undefined) {
  return useQuery({
    queryKey: ['team-records', league],
    queryFn: () => apiData<{ season: number | null; records: Record<string, TeamRecord> }>(`/api/team-records?league=${league}`),
    enabled: Boolean(league),
    staleTime: 5 * MIN,
  })
}

export function useNextGames(league: League | undefined) {
  return useQuery({
    queryKey: ['next-games', league],
    queryFn: () => apiData<Record<string, NextGame>>(`/api/next-games?league=${league}`),
    enabled: Boolean(league),
    staleTime: 30 * MIN,
  })
}

export function useFanScores() {
  return useQuery({
    queryKey: ['fan-scores'],
    queryFn: () => apiData<FanScoreMap>('/api/fan-scores'),
    staleTime: 5 * MIN,
  })
}

// Fan-average pillar scores for a venue. Pass both id and name when you have
// them (the games API doesn't carry venue ids; the server matches legacy rows
// by name). staleTime 0 mirrors the web's no-store fetch — a fan's just-saved
// score must show in the benchmarks immediately.
export function useVenueStats(venueId: string | undefined, venueName?: string) {
  const qs = [
    venueId ? `venueId=${encodeURIComponent(venueId)}` : '',
    venueName ? `venue=${encodeURIComponent(venueName)}` : '',
  ].filter(Boolean).join('&')
  return useQuery({
    queryKey: ['venue-stats', venueId ?? '', venueName ?? ''],
    queryFn: () => apiData<VenueFanStats>(`/api/venue-stats?${qs}`),
    enabled: Boolean(venueId || venueName),
    staleTime: 0,
  })
}

// Snapback's editorial expert notes for a venue/game (curated from
// transcripts) — read-only, empty for most targets.
export function useExpertNotes(scope: 'venue' | 'event', targetId: string | undefined) {
  return useQuery({
    queryKey: ['expert-notes', scope, targetId ?? ''],
    queryFn: () =>
      apiData<ExpertNote[]>(`/api/expert-notes?scope=${scope}&targetId=${encodeURIComponent(targetId!)}`),
    enabled: Boolean(targetId),
    staleTime: HOUR,
  })
}

// Expert experience ratings — a small static file (~38 KB) whose envelope is
// { count, sports, experiences }, not { ok, data }.
export function useExperiences() {
  return useQuery({
    queryKey: ['experiences'],
    queryFn: async () => {
      const json = await apiFetch<{ experiences: Experience[] }>('/data/experiences.json')
      return Array.isArray(json.experiences) ? json.experiences : []
    },
    staleTime: 24 * HOUR,
  })
}

export function useSearch(q: string) {
  const query = q.trim()
  return useQuery({
    queryKey: ['search', query.toLowerCase()],
    queryFn: async () => {
      const json = await apiFetch<{ ok: true; q: string; data: SearchData }>(
        `/api/search?q=${encodeURIComponent(query)}&limit=6`,
      )
      return json.data
    },
    enabled: query.length >= 2,
    staleTime: 2 * MIN,
    placeholderData: (prev) => prev,
  })
}

// Live score for an in-progress game — polls every 2 minutes while the screen
// is focused (matches the server's 2-minute ingest cron).
export function useMatchScore(game: Game | undefined) {
  const enabled = Boolean(game && game.state === 'in')
  return useQuery({
    queryKey: ['match-score', game?.id],
    queryFn: () => {
      const qs = new URLSearchParams({
        league: game!.league,
        date: game!.date.slice(0, 10),
        home: game!.home.abbr,
        away: game!.away.abbr,
      })
      return apiData<MatchScore | null>(`/api/match-score?${qs}`)
    },
    enabled,
    refetchInterval: enabled ? 2 * MIN : false,
    staleTime: 45_000,
  })
}

export function useTips(scope: 'venue' | 'event', targetId: string | undefined) {
  return useQuery({
    queryKey: ['tips', scope, targetId],
    queryFn: () => apiData<PublicTip[]>(`/api/tips?scope=${scope}&targetId=${encodeURIComponent(targetId!)}`),
    enabled: Boolean(targetId),
  })
}

// Fan-consensus synopses per What-to-know section — derived editorial,
// rebuilt offline, so an hour of staleness is fine. retry 1: the endpoint
// 500s on prod until the synopses migration/seed lands, and WhatToKnow's
// section auto-open waits for this query to settle (web treats any failure
// as "no synopses" the same way).
export function useSectionSynopses(scope: 'venue' | 'event', targetId: string | undefined) {
  return useQuery({
    queryKey: ['section-synopses', scope, targetId],
    queryFn: () =>
      apiData<SectionSynopsis[]>(`/api/section-synopses?scope=${scope}&targetId=${encodeURIComponent(targetId!)}`),
    enabled: Boolean(targetId),
    staleTime: HOUR,
    retry: 1,
  })
}

export function useReviews(scope: 'venue' | 'event', targetId: string | undefined) {
  return useQuery({
    queryKey: ['reviews', scope, targetId],
    queryFn: () => apiData<PublicReview[]>(`/api/reviews?scope=${scope}&targetId=${encodeURIComponent(targetId!)}`),
    enabled: Boolean(targetId),
  })
}

export function useVenueAmenities(venueId: string | undefined) {
  return useQuery({
    queryKey: ['venue-amenities', venueId],
    queryFn: () => apiData<VenueAmenitiesData>(`/api/venue-amenities?venueId=${encodeURIComponent(venueId!)}`),
    enabled: Boolean(venueId),
    staleTime: HOUR,
  })
}

export function useServerRankings(enabled: boolean) {
  return useQuery({
    queryKey: ['rankings'],
    queryFn: () => apiData<UserRanking[]>('/api/rankings'),
    enabled,
  })
}

export function useVisits(enabled: boolean) {
  return useQuery({
    queryKey: ['visits'],
    queryFn: () => apiData<VisitsData>('/api/visits'),
    enabled,
  })
}

export function useProfile(enabled: boolean) {
  return useQuery({
    queryKey: ['profile'],
    queryFn: async () => {
      const json = await apiFetch<{ ok: true; profile: OwnProfile }>('/api/profile')
      return json.profile
    },
    enabled,
  })
}

// The signed-in fan's own written reviews (profile Reviews section).
export function useMyReviews(enabled: boolean) {
  return useQuery({
    queryKey: ['my-reviews'],
    queryFn: () => apiData<PublicReview[]>('/api/reviews?by=mine'),
    enabled,
  })
}

// Saved venue guides — private, own profile only.
export function useVenuePlans(enabled: boolean) {
  return useQuery({
    queryKey: ['venue-plans'],
    queryFn: () => apiData<ProfilePlan[]>('/api/venue-plans'),
    enabled,
  })
}

export function usePublicProfile(username: string | undefined) {
  return useQuery({
    queryKey: ['u', username?.toLowerCase()],
    queryFn: async () => {
      const json = await apiFetch<{ ok: true; profile: PublicProfileData }>(
        `/api/u/${encodeURIComponent(username!)}`,
      )
      return json.profile
    },
    enabled: Boolean(username),
  })
}

export function useFeed(enabled: boolean) {
  return useQuery({
    queryKey: ['feed'],
    queryFn: () => apiFetch<{ ok: true } & FeedPage>('/api/feed?limit=30'),
    enabled,
  })
}

// ---- mutations (plain functions; callers invalidate via useInvalidate) ----

export function putRankings(rankings: UserRanking[]) {
  return apiData<UserRanking[]>('/api/rankings', { method: 'PUT', body: JSON.stringify({ rankings }) })
}

export function deleteRanking(gameId: string) {
  return apiData<UserRanking[]>(`/api/rankings?gameId=${encodeURIComponent(gameId)}`, { method: 'DELETE' })
}

export function putVisits(visits: { venueId: string; ts: number }[]) {
  return apiData<VisitsData>('/api/visits', { method: 'PUT', body: JSON.stringify({ visits }) })
}

export function deleteVisit(venueId: string) {
  return apiData<VisitsData>(`/api/visits?venueId=${encodeURIComponent(venueId)}`, { method: 'DELETE' })
}

// DELETE returns the refreshed list, which callers adopt (web convention).
export function deleteVenuePlan(id: string) {
  return apiData<ProfilePlan[]>(`/api/venue-plans?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export function postReview(body: { scope: string; targetId: string; gameId?: string; body: string; rating?: number }) {
  return apiData<PublicReview[]>('/api/reviews', { method: 'POST', body: JSON.stringify(body) })
}

// PATCH /api/profile — all keys optional. NOTE: the PATCH echo omits
// followers/following/stadiums, so callers must invalidate ['profile']
// rather than adopting the response (or the You-page stats blank out).
export function patchProfile(patch: {
  displayName?: string
  bio?: string
  avatar?: string | null
  favorites?: string[]
}) {
  return apiFetch<{ ok: true }>('/api/profile', { method: 'PATCH', body: JSON.stringify(patch) })
}

export function postTip(body: { scope: string; targetId: string; section: string; title: string; body: string }) {
  return apiData<PublicTip[]>('/api/tips', { method: 'POST', body: JSON.stringify(body) })
}

// DELETE returns the refreshed tip list (owner-only) — callers adopt it into
// the ['tips', scope, targetId] cache, same as postTip.
export function deleteTip(id: string, scope: string, targetId: string) {
  return apiData<PublicTip[]>(
    `/api/tips?id=${encodeURIComponent(id)}&scope=${scope}&targetId=${encodeURIComponent(targetId)}`,
    { method: 'DELETE' },
  )
}

export function voteTip(tipId: string, vote: 1 | -1 | 0) {
  return apiData<{ up: number; down: number; myVote: number }>('/api/tip-votes', {
    method: 'POST',
    body: JSON.stringify({ tipId, vote }),
  })
}

export function voteReview(reviewId: string, vote: 1 | -1 | 0) {
  return apiData<{ up: number; down: number; myVote: number }>('/api/review-votes', {
    method: 'POST',
    body: JSON.stringify({ reviewId, vote }),
  })
}

export function follow(username: string) {
  return apiFetch<{ ok: true; isFollowing: boolean; followers: number }>('/api/follow', {
    method: 'POST',
    body: JSON.stringify({ username }),
  })
}

export function unfollow(username: string) {
  return apiFetch<{ ok: true; isFollowing: boolean; followers: number }>(
    `/api/follow?username=${encodeURIComponent(username)}`,
    { method: 'DELETE' },
  )
}

export function postFeedback(body: { body: string; venueId?: string; path?: string }) {
  return apiFetch<{ ok: true }>('/api/feedback', { method: 'POST', body: JSON.stringify(body) })
}

export function askAssistant(body: { scope: string; targetId?: string; messages: AssistantTurn[] }) {
  return apiFetch<{ ok: true; reply: string }>('/api/assistant', { method: 'POST', body: JSON.stringify(body) })
}

export function useInvalidate() {
  const qc = useQueryClient()
  return (...keys: string[]) => Promise.all(keys.map((k) => qc.invalidateQueries({ queryKey: [k] })))
}
