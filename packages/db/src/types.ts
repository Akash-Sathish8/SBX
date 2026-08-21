// Domain shapes the query layer returns. They live here, in the data package,
// because these ARE the database's output contract — packages/api's espn.ts
// re-exports them so the ESPN client and every existing import keep working.

/** Where a game sits in its lifecycle, as stored on the row. */
export type StatusState = 'pre' | 'in' | 'post' | 'unknown';

/** The leagues SBX covers. */
export type League = 'nfl' | 'nba' | 'mlb' | 'nhl' | 'college-football' | 'college-basketball';

export interface GameTeam {
  id: string;
  abbr: string;
  location: string; // 'Philadelphia'
  name: string; // 'Phillies'
  displayName: string; // 'Philadelphia Phillies'
  shortName: string; // 'PHI'
  color?: string;
  altColor?: string;
  logo?: string; // ESPN-provided absolute URL
  score: number | null;
  homeAway: 'home' | 'away';
  winner: boolean;
}

export interface GameVenue {
  id?: string;
  name?: string;
  city?: string;
  state?: string;
}

export interface Game {
  id: string;
  league: League;
  date: string; // ISO timestamp
  name: string; // 'Miami Marlins at Philadelphia Phillies'
  shortName: string; // 'MIA @ PHI'
  state: StatusState;
  detail: string; // 'Final', 'Top 5th', '7:05 PM', …
  completed: boolean;
  venue: GameVenue;
  home: GameTeam;
  away: GameTeam;
}

export interface TeamInfo {
  id: string;
  abbr: string;
  location: string;
  name: string;
  displayName: string;
  shortDisplayName: string;
  color?: string;
  altColor?: string;
  logo?: string; // primary light-bg mark
  logoDark?: string; // dark-bg variant
}

export interface VenueTeam {
  league: League;
  id: string;
  abbr: string;
  displayName: string;
  color?: string; // team primary, '#rrggbb' — venue hero accent when there's no photo
  logo?: string;
  conference?: string; // college only: the team's conference for this sport
  conferenceShort?: string;
}

/** One curated bucket-list event (the catalog, not a fan's ticks). */
export interface BucketListEvent {
  id: string;
  label: string;
  sport: string;
  sortOrder: number;
  snapbackRank?: number | null;
  visibility: 'public' | 'hidden';
}

/** One row of a fan's personal lists — the curated bucket list or their own. */
export interface ChecklistItem {
  id: string;
  kind: 'bucket' | 'custom';
  /** Custom items carry their own label; bucket labels live in the catalog. */
  label?: string | null;
  sport?: string | null;
  done: boolean;
  ts: number;
}

/** One expert-rated Snapback experience (the `experiences` table). */
export interface Experience {
  id: string;
  rank: number;
  name: string;
  location: string;
  sport: string;
  fans: number;
  food: number;
  unique: number;
  stadium: number;
  final: number;
  image?: string | null;
  /** The venue it happened at. Null for places Snapback doesn't track. */
  venueId?: string | null;
  visibility: 'public' | 'hidden';
}

export interface Venue {
  id: string;
  name: string;
  city?: string;
  state?: string;
  zip?: string;
  surface?: 'grass' | 'turf'; // ESPN `grass` boolean → label
  indoor?: boolean;
  image?: string; // real ESPN venue photo
  teams: VenueTeam[]; // home tenants — usually one, more for shared buildings
}
