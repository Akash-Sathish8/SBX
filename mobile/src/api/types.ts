// API response shapes, mirrored from the web server's handlers.
// Sources of truth in the web repo:
//   League            ↔ src/lib/sports.ts
//   Game/GameTeam     ↔ src/routes/api/games.ts
//   UserRanking       ↔ src/lib/myRankings.ts (MyRank) + src/routes/api/rankings.ts
//   PublicTip/Review  ↔ src/routes/api/tips.ts / reviews.ts
//   OwnProfile        ↔ src/routes/api/profile.ts
// All endpoints wrap responses as { ok: true, data } | { ok: false, error }
// (profile endpoints use `profile`, feed uses `items`).

export type League = 'nfl' | 'nba' | 'mlb' | 'nhl' | 'college-football' | 'college-basketball'

export const PRO_LEAGUES: League[] = ['mlb', 'nfl', 'nba', 'nhl']
export const RANKABLE_LEAGUES: League[] = [...PRO_LEAGUES, 'college-football', 'college-basketball']

export const LEAGUE_LABEL: Record<League, string> = {
  nfl: 'NFL',
  nba: 'NBA',
  mlb: 'MLB',
  nhl: 'NHL',
  'college-football': 'CFB',
  'college-basketball': 'CBB',
}

export interface GameTeam {
  id: string
  abbr: string
  location: string
  name: string
  displayName: string
  shortName: string
  color?: string
  altColor?: string
  logo?: string
  score: number | null
  homeAway: 'home' | 'away'
  winner: boolean
}

export interface Game {
  id: string
  league: League
  date: string
  name: string
  shortName: string
  state: 'pre' | 'in' | 'post' | 'unknown'
  detail: string
  completed: boolean
  venue: { id?: string; name?: string; city?: string; state?: string }
  home: GameTeam
  away: GameTeam
}

export interface Venue {
  id: string
  name: string
  city?: string
  state?: string
  zip?: string
  surface?: 'grass' | 'turf'
  indoor?: boolean
  image?: string
  teams: {
    league: League
    id: string
    abbr: string
    displayName: string
    logo?: string
    conference?: string
    conferenceShort?: string
  }[]
}

export interface TeamInfo {
  id: string
  abbr: string
  location: string
  name: string
  displayName: string
  shortDisplayName: string
  color?: string
  altColor?: string
  logo?: string
}

export interface SearchTeam {
  league: League
  id: string
  abbr: string
  displayName: string
  location: string
  logo?: string
  color?: string
  venueId?: string
  venueName?: string
}

export interface SearchVenue {
  id: string
  name: string
  city?: string
  state?: string
  image?: string
  teams: { league: League; abbr: string; displayName: string }[]
}

export interface SearchGame {
  league: League
  id: string
  name: string
  shortName: string
  date: string
  state: string
  venueName?: string
  venueCity?: string
}

// Expert-rated experience (one row of /data/experiences.json — envelope is
// { count, sports, experiences }, not { ok, data }). ↔ web src/lib/experiences.ts
export interface Experience {
  rank: number
  name: string
  location: string
  sport: string
  fans: number
  food: number
  unique: number
  stadium: number
  final: number
  image?: string
}

export interface SearchExperience {
  rank: number
  name: string
  location: string
  sport: string
  final: number
  image?: string
}

export interface SearchData {
  teams: SearchTeam[]
  venues: SearchVenue[]
  games: SearchGame[]
  experiences: SearchExperience[]
}

export type FanScoreMap = Record<string, { score: number; count: number }>

export interface VenueFanStats {
  count: number
  fans: number
  food: number
  unique: number
  stadium: number
  score: number
}

export interface TeamRecord {
  w: number
  l: number
  t: number
  rank: number
  teams: number
}

export interface NextGame {
  date: string
  shortName: string
}

export interface MatchScore {
  home: { name: string; abbr?: string; score: number | null }
  away: { name: string; abbr?: string; score: number | null }
  status: 'pre' | 'in' | 'post' | 'unknown'
  detail: string
  completed: boolean
}

// One logged/ranked game — identical to the web's MyRank shape so the two
// clients stay interchangeable through /api/rankings.
export interface UserRanking {
  gameId: string
  league: League
  away: string
  home: string
  awayLogo?: string
  homeLogo?: string
  date: string
  venue: string
  venueId?: string
  city?: string
  fans: number
  food: number
  unique: number
  stadium: number
  score: number
  ts: number
}

export interface VenueVisit {
  venueId: string
  ts: number
}

export interface VisitsData {
  manual: VenueVisit[]
  diary: string[]
}

export interface PublicTip {
  id: string
  scope: string
  targetId: string
  section: string
  title: string | null
  author: string
  avatar?: string | null
  body: string
  createdAt: string
  up: number
  down: number
  myVote: number
  mine: boolean
  official: boolean
  verified: boolean
}

// ↔ web src/routes/api/section-synopses.ts — fan-consensus synopsis for one
// What-to-know section, derived editorial built offline from tips + reviews.
// `extra` carries section-specific structure: transit legs for getting-there,
// top food items for food.
export interface SectionSynopsis {
  section: string
  body: string
  extra: {
    fromCity?: string | null
    fromAirport?: string | null
    items?: { item: string; vendor: string | null; sectionNumber: string | null }[]
  } | null
}

export interface PublicReview {
  id: string
  scope: string
  targetId: string
  gameId?: string
  rating?: number
  author: string
  avatar?: string | null
  body: string
  createdAt: string
  up: number
  down: number
  myVote: 0 | 1 | -1
  mine: boolean
  official: boolean
  verified: boolean
}

export interface ExpertNote {
  id: string
  scope: string
  targetId: string
  section: string
  body: string
  sourceUrl?: string
  sourceQuote?: string
  createdAt: string
}

export interface VenueAmenity {
  id: string
  type: string
  name: string | null
  level: string | null
  levelRank: number | null
  section: string | null
  note: string | null
  sourceUrl: string | null
}

export interface VenueAmenitiesData {
  officialMapUrl: string | null
  amenities: VenueAmenity[]
}

export type StadiumCounts = Record<string, { visited: number; total: number }>

export interface OwnProfile {
  username: string
  email: string
  displayName: string | null
  bio: string | null
  avatar: string | null
  favorites: string[]
  createdAt: string | null
  alertsOptIn: boolean
  followers: number
  following: number
  stadiums: StadiumCounts
}

// A saved venue guide — PRIVATE, own profile only.
// ↔ src/components/profile/types.ts (ProfilePlan) + src/routes/api/venue-plans.ts
export interface ProfilePlan {
  id: string
  venueId: string
  name: string
  items: { id: string; section: string; text: string; sourceId?: string; by?: string }[]
  createdAt: string
  updatedAt: string
}

export interface PublicProfileData {
  username: string
  displayName: string | null
  bio: string | null
  avatar: string | null
  createdAt: string | null
  favorites: string[]
  rankings: UserRanking[]
  reviews: PublicReview[]
  followers: number
  following: number
  stadiums: StadiumCounts
  isFollowing: boolean
  mine: boolean
}

export interface FeedItem {
  kind: 'ranking' | 'review'
  userId: string
  author: string | null
  authorName: string | null
  avatar: string | null
  createdAt: string
  ranking?: UserRanking
  review?: PublicReview
}

export interface FeedPage {
  items: FeedItem[]
  nextCursor: string | null
}

export interface AssistantTurn {
  role: 'user' | 'assistant'
  content: string
}
