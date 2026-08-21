// Response types, INFERRED from the tRPC router in packages/api.
//
// This file used to be 351 lines of hand-written interfaces kept in sync with
// the web handlers by comment. They drifted silently, because nothing failed
// when they did. Now every alias below is derived from the server's actual
// return type — change a procedure and the mismatch surfaces at compile time.
import type { RouterOutputs } from './trpc';

// Mirrors the server's League union in packages/api/src/lib/sports.ts.
export type League = 'mlb' | 'nfl' | 'nba' | 'nhl' | 'college-football' | 'college-basketball';

// Display constants. Kept LOCAL rather than imported from @sbx/api: that package
// is a devDependency (types only), and importing a value from it would pull it
// into the Metro bundle as a real runtime dependency. Labels mirror SPORTS[].label.
export const LEAGUE_LABEL: Record<League, string> = {
  mlb: 'MLB',
  nfl: 'NFL',
  nba: 'NBA',
  nhl: 'NHL',
  'college-football': 'CFB',
  'college-basketball': 'CBB',
};

/** Stable display order across filter rails and tabs — MLB leads (hero sport). */
export const PRO_LEAGUES: League[] = ['mlb', 'nfl', 'nba', 'nhl'];
export const COLLEGE_LEAGUES: League[] = ['college-football', 'college-basketball'];
export const RANKABLE_LEAGUES: League[] = [...PRO_LEAGUES, ...COLLEGE_LEAGUES];

// --- games / venues / teams ---
export type Game = RouterOutputs['games']['list'][number];
export type GameTeam = Game['home'];
export type Venue = RouterOutputs['venues']['list'][number];
export type TeamInfo = RouterOutputs['teams']['list'][number];
export type TeamRecord = RouterOutputs['teams']['records']['records'][string];
export type NextGame = RouterOutputs['games']['nextHome'][string];
export type MatchScore = RouterOutputs['games']['matchScore'];

// --- search ---
export type SearchData = RouterOutputs['search']['query'];
export type SearchTeam = SearchData['teams'][number];
export type SearchVenue = SearchData['venues'][number];
export type SearchGame = SearchData['games'][number];
export type SearchExperience = SearchData['experiences'][number];

/** The ranked-experience dataset, served by the `experiences.list` procedure. */
export type Experience = RouterOutputs['experiences']['list']['experiences'][number];
/** One curated bucket-list event, from the D1 catalog. */
export type BucketListEvent = RouterOutputs['bucketList']['list'][number];
export type ExperiencesPayload = RouterOutputs['experiences']['list'];

// --- venue detail ---
export type FanScoreMap = RouterOutputs['venues']['allFanStats'];
export type VenueFanStats = RouterOutputs['venues']['fanStats'];
export type VenueAmenitiesData = RouterOutputs['venues']['amenities'];
export type VenueAmenity = VenueAmenitiesData['amenities'][number];
export type SectionSynopsis = RouterOutputs['venues']['sectionSynopses'][number];
export type ExpertNote = RouterOutputs['venues']['expertNotes'][number];

// --- authored content ---
export type PublicTip = RouterOutputs['tips']['list'][number];
export type PublicReview = RouterOutputs['reviews']['list'][number];

// --- the signed-in fan ---
export type UserRanking = RouterOutputs['rankings']['list'][number];
export type VisitsData = RouterOutputs['visits']['list'];
export type VenueVisit = VisitsData['manual'][number];
export type OwnProfile = RouterOutputs['profile']['me'];
export type StadiumCounts = OwnProfile['stadiums'];
export type PublicProfileData = RouterOutputs['profile']['byUsername'];
export type ProfilePlan = RouterOutputs['venuePlans']['list'][number];

// --- feed / assistant ---
export type FeedPage = RouterOutputs['feed']['following'];
export type FeedItem = FeedPage['items'][number];
export type AssistantTurn = { role: 'user' | 'assistant'; content: string };
