// Unified Drizzle schema — the single source of truth for the whole D1 (SQLite)
// database. `drizzle-kit generate` reads this to author migrations, Better Auth
// reads the auth tables through it, and every app query runs against it. It
// faithfully reproduces db/schema.sql (which it replaces); column names/types,
// primary keys, and indexes match so the existing db/seed.*.generated.sql files
// still apply cleanly.
//
// Relations for the relational query builder live in ./relations.ts.
import { sql } from 'drizzle-orm';
import { sqliteTable, text, integer, real, primaryKey, index, uniqueIndex, customType } from 'drizzle-orm/sqlite-core';

// Every timestamp Better Auth owns is a JS Date on the app side but an ISO-8601
// TEXT column in the DB (lexicographic order == chronological, so SQL-side
// "expires_at > now" comparisons stay correct). This bridges the two. App-owned
// tables keep their created_at/updated_at as plain text — the app already reads
// and writes them as ISO strings.
const isoDate = customType<{ data: Date; driverData: string }>({
  dataType: () => 'text',
  toDriver: (value: Date) => value.toISOString(),
  fromDriver: (value: string) => new Date(value),
});

// ---------------------------------------------------------------------------
// Reference tables (ESPN ingest → system of record)
// ---------------------------------------------------------------------------
export const leagues = sqliteTable('leagues', {
  key: text('key').primaryKey(), // 'mlb' | 'nfl' | 'nba' | 'college-football' | ...
  label: text('label').notNull(),
  sport: text('sport').notNull(),
  espnPath: text('espn_path').notNull(),
});

export const teams = sqliteTable(
  'teams',
  {
    league: text('league').notNull(),
    id: text('id').notNull(),
    abbr: text('abbr'),
    location: text('location'),
    name: text('name'),
    displayName: text('display_name'),
    color: text('color'),
    altColor: text('alt_color'),
    logo: text('logo'),
  },
  t => ({
    pk: primaryKey({ columns: [t.league, t.id] }),
  })
);

export const venues = sqliteTable('venues', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  city: text('city'),
  state: text('state'),
  zip: text('zip'),
  surface: text('surface'),
  indoor: integer('indoor'), // 0/1/NULL
  image: text('image'),
});

// Snapback's expert-rated experiences — the "Snapback Score" rankings. Was a
// static experiences.json bundled into @sbx/api; moved here so the venue link
// is a real foreign key instead of two hand-maintained name->id dictionaries
// duplicated across web and mobile.
//
// venue_id is nullable on purpose: experiences at places Snapback doesn't track
// (Churchill Downs, road courses, golf) have no venue page to open. The honest
// gap is now a NULL rather than a lookup that silently misses.
// The curated bucket list — the once-in-a-lifetime events a fan ticks off.
// Was a hardcoded array in the mobile app; here so the catalog can be edited
// without shipping a build, the same reasoning that moved `experiences`.
//
// Only the CATALOG lives here. Which events a given fan has ticked is per-user
// state and belongs with the rest of their lists, not in this table.
export const bucketListEvents = sqliteTable(
  'bucket_list_events',
  {
    // Slug of the label — stable, so rewording an event never orphans a tick
    // that was stored against it.
    id: text('id').primaryKey(),
    label: text('label').notNull(),
    sport: text('sport').notNull(),
    // Display order. Deliberately interleaved rather than grouped by sport, so
    // the list doesn't read as "America, then everyone else".
    sortOrder: integer('sort_order').notNull(),
    // Snapback's own rank for this event where it has rated one — provenance
    // for whoever curates the list, not rendered.
    snapbackRank: integer('snapback_rank'),
    // Same contract as experiences.visibility: 'public' | 'hidden', enforced in
    // the query so hiding an event is a column flip rather than a delete.
    visibility: text('visibility').notNull().default('public'),
  },
  t => ({
    byOrder: index('idx_bucket_list_events_order').on(t.sortOrder),
    byVisibility: index('idx_bucket_list_events_visibility').on(t.visibility),
  })
);

export const experiences = sqliteTable(
  'experiences',
  {
    // Slug of the experience name — stable across re-rankings, unlike `rank`.
    id: text('id').primaryKey(),
    rank: integer('rank').notNull(),
    name: text('name').notNull(),
    location: text('location').notNull(),
    sport: text('sport').notNull(),
    // The four pillars and their composite, same scale as the app's ratings.
    // Every row carries all five — verified across the 166 seeded rows — so
    // they are NOT NULL rather than optional-everywhere at the call sites.
    fans: real('fans').notNull(),
    food: real('food').notNull(),
    unique: real('unique').notNull(),
    stadium: real('stadium').notNull(),
    final: real('final').notNull(),
    // Genuinely sparse: 93 of 166 rows have a photo.
    image: text('image'),
    // Deliberately NOT a declared REFERENCES constraint. games, user_rankings and
    // site_feedback all declare .references(() => venues.id) in this file, but the
    // live tables never got those FKs; adding a fourth referencing table makes
    // drizzle-kit reconcile the lot, emitting a DROP+copy+RENAME of games (13k+
    // rows) and user_rankings (user data) in this migration. Not worth that risk
    // here. Integrity is held by the seed generator instead — all 166 rows are
    // verified to resolve — and NULL stays meaningful: no venue page exists.
    venueId: text('venue_id'),
    // 'public' = users can see it; 'hidden' = staff-only, excluded from every
    // read path unless a caller explicitly opts in. Text rather than a boolean
    // so a future state (e.g. 'draft') doesn't need another migration.
    visibility: text('visibility').notNull().default('public'),
  },
  t => ({
    byRank: index('idx_experiences_rank').on(t.rank),
    byVenue: index('idx_experiences_venue').on(t.venueId),
    // Every list read filters on this, so it carries its own index.
    byVisibility: index('idx_experiences_visibility').on(t.visibility),
  })
);

export const venueTeams = sqliteTable(
  'venue_teams',
  {
    venueId: text('venue_id').notNull(),
    league: text('league').notNull(),
    teamId: text('team_id').notNull(),
  },
  t => ({
    pk: primaryKey({ columns: [t.venueId, t.league, t.teamId] }),
    byVenue: index('idx_venue_teams_venue').on(t.venueId),
  })
);

export const games = sqliteTable(
  'games',
  {
    league: text('league').notNull(),
    id: text('id').notNull(),
    date: text('date').notNull(), // ISO timestamp
    season: integer('season'),
    seasonType: integer('season_type'), // 1=pre 2=regular 3=post
    state: text('state'), // 'pre' | 'in' | 'post'
    detail: text('detail'),
    completed: integer('completed'), // 0/1
    name: text('name'),
    shortName: text('short_name'),
    // Deliberately NOT a declared REFERENCES constraint. games, user_rankings and
    // site_feedback all declare .references(() => venues.id) in this file, but the
    // live tables never got those FKs; adding a fourth referencing table makes
    // drizzle-kit reconcile the lot, emitting a DROP+copy+RENAME of games (13k+
    // rows) and user_rankings (user data) in this migration. Not worth that risk
    // here. Integrity is held by the seed generator instead — all 166 rows are
    // verified to resolve — and NULL stays meaningful: no venue page exists.
    venueId: text('venue_id'),
    venueName: text('venue_name'),
    venueCity: text('venue_city'),
    venueState: text('venue_state'),
    homeTeamId: text('home_team_id'),
    homeAbbr: text('home_abbr'),
    homeLocation: text('home_location'),
    homeName: text('home_name'),
    homeDisplay: text('home_display'),
    homeColor: text('home_color'),
    homeLogo: text('home_logo'),
    homeScore: integer('home_score'),
    homeWinner: integer('home_winner'),
    awayTeamId: text('away_team_id'),
    awayAbbr: text('away_abbr'),
    awayLocation: text('away_location'),
    awayName: text('away_name'),
    awayDisplay: text('away_display'),
    awayColor: text('away_color'),
    awayLogo: text('away_logo'),
    awayScore: integer('away_score'),
    awayWinner: integer('away_winner'),
    updatedAt: text('updated_at'),
  },
  t => ({
    pk: primaryKey({ columns: [t.league, t.id] }),
    byDate: index('idx_games_date').on(t.date),
    byLeagueDate: index('idx_games_league_date').on(t.league, t.date),
    byState: index('idx_games_state').on(t.state),
    byVenue: index('idx_games_venue').on(t.venueId),
    byHomeTeam: index('idx_games_home_team').on(t.league, t.homeTeamId),
  })
);

export const conferences = sqliteTable(
  'conferences',
  {
    league: text('league').notNull(),
    id: text('id').notNull(),
    name: text('name').notNull(),
    shortName: text('short_name'),
    sort: integer('sort'),
  },
  t => ({
    pk: primaryKey({ columns: [t.league, t.id] }),
  })
);

export const conferenceTeams = sqliteTable(
  'conference_teams',
  {
    league: text('league').notNull(),
    conferenceId: text('conference_id').notNull(),
    teamId: text('team_id').notNull(),
  },
  t => ({
    pk: primaryKey({ columns: [t.league, t.conferenceId, t.teamId] }),
    byConf: index('idx_conf_teams').on(t.league, t.conferenceId),
  })
);

// ---------------------------------------------------------------------------
// Auth tables — Better Auth owns users/session/account/verification. Property
// names ARE the Better Auth field names (id, email, name, image, emailVerified,
// createdAt, updatedAt, username, displayUsername); the column strings map them
// onto our snake_case schema. `users` also carries app-only profile columns
// (bio, favorites) that Better Auth ignores.
// ---------------------------------------------------------------------------
export const user = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull(),
    // Better Auth's required `name` is our profile display_name — signup passes the
    // username as the initial name; the profile editor PATCHes the same column.
    name: text('display_name'),
    image: text('avatar'), // 'data:image/...', 'preset:N', or NULL — Google's picture URL is deliberately not written here
    emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
    createdAt: isoDate('created_at').notNull(),
    updatedAt: isoDate('updated_at').notNull(),
    // username plugin: normalized (lowercase) unique handle + case-preserved display.
    username: text('username'),
    displayUsername: text('display_username'),
    // App-only profile columns (Better Auth never touches these).
    bio: text('bio'),
    favorites: text('favorites'), // JSON array of up to 4 favorite venue ids
    // 'user' | 'admin' — checked by adminProcedure only, never read into the
    // session. Text (not boolean) so a future 'moderator' needs no migration.
    role: text('role').notNull().default('user'),
    // Verified voice (team/creator accounts). Replaces the old hardcoded
    // VERIFIED_USER_IDS set; granted from /admin. Distinct from emailVerified.
    verified: integer('verified', { mode: 'boolean' }).notNull().default(false),
    // Suspended from /admin: banned accounts keep their session but content
    // writes (tips.add, reviews.add) are refused. Content stays until an admin
    // hides/deletes it separately.
    banned: integer('banned', { mode: 'boolean' }).notNull().default(false),
    // Stadium-checklist alert opt-in: "email me when there's a game at a stadium
    // I'm missing". Consent only — no sender is wired yet (future ping loop).
    alertsOptIn: integer('alerts_opt_in', { mode: 'boolean' }).notNull().default(false),
  },
  t => ({
    emailUniq: uniqueIndex('idx_users_email').on(t.email),
    // Case-insensitive uniqueness backstop ("CoolGuy" vs "coolguy"). NULLs stay
    // distinct in SQLite, so OAuth users without a handle don't collide.
    usernameUniq: uniqueIndex('idx_users_username').on(sql`${t.username} COLLATE NOCASE`),
  })
);

export const session = sqliteTable(
  'session',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id),
    token: text('token').notNull(),
    expiresAt: isoDate('expires_at').notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: isoDate('created_at').notNull(),
    updatedAt: isoDate('updated_at').notNull(),
  },
  t => ({
    tokenUniq: uniqueIndex('idx_session_token').on(t.token),
    byUser: index('idx_session_user').on(t.userId),
  })
);

export const account = sqliteTable(
  'account',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id),
    accountId: text('account_id').notNull(), // provider's user id; equals user.id for 'credential'
    providerId: text('provider_id').notNull(), // 'credential' | 'google'
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: isoDate('access_token_expires_at'),
    refreshTokenExpiresAt: isoDate('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'), // pbkdf2 hash for 'credential' accounts (see password.ts)
    createdAt: isoDate('created_at').notNull(),
    updatedAt: isoDate('updated_at').notNull(),
  },
  t => ({
    byUser: index('idx_account_user').on(t.userId),
    byProvider: index('idx_account_provider').on(t.providerId, t.accountId),
  })
);

export const verification = sqliteTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: isoDate('expires_at').notNull(),
    createdAt: isoDate('created_at').notNull(),
    updatedAt: isoDate('updated_at').notNull(),
  },
  t => ({
    byIdentifier: index('idx_verification_identifier').on(t.identifier),
  })
);

// ---------------------------------------------------------------------------
// UGC tables
// ---------------------------------------------------------------------------
export const userRankings = sqliteTable(
  'user_rankings',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id),
    gameId: text('game_id').notNull(),
    league: text('league').notNull(),
    away: text('away').notNull(),
    home: text('home').notNull(),
    awayLogo: text('away_logo'),
    homeLogo: text('home_logo'),
    date: text('date').notNull(),
    venue: text('venue').notNull(),
    // Deliberately NOT a declared REFERENCES constraint. games, user_rankings and
    // site_feedback all declare .references(() => venues.id) in this file, but the
    // live tables never got those FKs; adding a fourth referencing table makes
    // drizzle-kit reconcile the lot, emitting a DROP+copy+RENAME of games (13k+
    // rows) and user_rankings (user data) in this migration. Not worth that risk
    // here. Integrity is held by the seed generator instead — all 166 rows are
    // verified to resolve — and NULL stays meaningful: no venue page exists.
    venueId: text('venue_id'), // the game's venue id — fan scores aggregate by this (name is the legacy fallback)
    city: text('city'),
    fans: real('fans').notNull(),
    food: real('food').notNull(),
    unique_: real('unique_').notNull(), // `unique` is a SQL keyword
    stadium: real('stadium').notNull(),
    score: real('score').notNull(),
    ts: integer('ts').notNull(), // ms — merge tie-break
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  t => ({
    pk: primaryKey({ columns: [t.userId, t.gameId] }),
    byUser: index('idx_user_rankings_user').on(t.userId),
    byVenueId: index('idx_user_rankings_venue_id').on(t.venueId),
    byVenue: index('idx_user_rankings_venue').on(t.venue),
  })
);

export const tips = sqliteTable(
  'tips',
  {
    id: text('id').primaryKey(),
    scope: text('scope').notNull(), // 'venue' | 'event'
    targetId: text('target_id').notNull(), // venue id, or 'league:gameId'
    section: text('section').notNull(),
    title: text('title'), // short headline ("7 train to the stadium") — NULLABLE: legacy tips predate it; the API requires it for new tips
    userId: text('user_id')
      .notNull()
      .references(() => user.id),
    author: text('author').notNull(),
    body: text('body').notNull(),
    createdAt: text('created_at').notNull(),
    // 'public' | 'hidden' — same contract as experiences.visibility. Hidden
    // tips vanish from every public read but keep their votes/header rows.
    visibility: text('visibility').notNull().default('public'),
    updatedAt: text('updated_at'), // NULL = never admin-edited
  },
  t => ({
    byTarget: index('idx_tips_target').on(t.scope, t.targetId),
    byCreated: index('idx_tips_created').on(t.createdAt), // /admin lists all tips newest-first
  })
);

export const tipVotes = sqliteTable(
  'tip_votes',
  {
    tipId: text('tip_id')
      .notNull()
      .references(() => tips.id),
    userId: text('user_id').notNull(), // user id, or 'anon:<device-id>'
    vote: integer('vote').notNull(), // 1 = up, -1 = down
    createdAt: text('created_at').notNull(),
  },
  t => ({
    pk: primaryKey({ columns: [t.tipId, t.userId] }),
    byTip: index('idx_tip_votes_tip').on(t.tipId),
  })
);

// Claude-written one-line headers for UNTITLED tips (guide-builder quick-picks).
// Write-once cache filled by src/server/tipHeaders.ts: each tip is sent to the
// model exactly once, then reused forever. header='' means the model judged the
// tip spam/no-content — kept so the tip isn't re-sent on every request.
export const tipHeaders = sqliteTable('tip_headers', {
  tipId: text('tip_id')
    .primaryKey()
    .references(() => tips.id),
  header: text('header').notNull(), // '' = skipped by the model, don't retry
  createdAt: text('created_at').notNull(),
});

export const reviews = sqliteTable(
  'reviews',
  {
    id: text('id').primaryKey(),
    scope: text('scope').notNull(),
    targetId: text('target_id').notNull(),
    gameId: text('game_id'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id),
    author: text('author').notNull(),
    rating: integer('rating'), // optional overall 1-10
    body: text('body').notNull(),
    createdAt: text('created_at').notNull(),
    // 'public' | 'hidden' — see tips.visibility.
    visibility: text('visibility').notNull().default('public'),
  },
  t => ({
    byTarget: index('idx_reviews_target').on(t.scope, t.targetId),
    byCreated: index('idx_reviews_created').on(t.createdAt), // /admin lists all reviews newest-first
  })
);

export const reviewVotes = sqliteTable(
  'review_votes',
  {
    reviewId: text('review_id')
      .notNull()
      .references(() => reviews.id),
    userId: text('user_id').notNull(),
    vote: integer('vote').notNull(),
    createdAt: text('created_at').notNull(),
  },
  t => ({
    pk: primaryKey({ columns: [t.reviewId, t.userId] }),
    byReview: index('idx_review_votes_review').on(t.reviewId),
  })
);

// Snapback editorial notes — NOT user UGC (deliberately no users FK).
export const expertNotes = sqliteTable(
  'expert_notes',
  {
    id: text('id').primaryKey(), // deterministic hash of target+section+body
    scope: text('scope').notNull(),
    targetId: text('target_id').notNull(),
    section: text('section').notNull(),
    body: text('body').notNull(),
    sourceUrl: text('source_url'),
    sourceQuote: text('source_quote'),
    createdAt: text('created_at').notNull(),
  },
  t => ({
    byTarget: index('idx_expert_notes_target').on(t.scope, t.targetId),
  })
);

// Per-section fan-consensus synopses — derived editorial content distilled from
// tips + reviews by scripts/build-section-synopses.mjs (offline, human-reviewed
// before seeding). One row per (scope, target, section); deliberately no users
// FK. `extra` holds section-specific JSON: getting-there {fromCity, fromAirport},
// food {items: [{item, vendor, sectionNumber}]}.
export const sectionSynopses = sqliteTable(
  'section_synopses',
  {
    id: text('id').primaryKey(), // deterministic hash of scope|target|section (NOT body — regen upserts in place)
    scope: text('scope').notNull(),
    targetId: text('target_id').notNull(),
    section: text('section').notNull(),
    body: text('body').notNull(),
    extra: text('extra'), // JSON string or NULL
    createdAt: text('created_at').notNull(),
  },
  t => ({
    byTarget: uniqueIndex('uq_section_synopses_target').on(t.scope, t.targetId, t.section),
  })
);

// In-stadium amenity intel — curated editorial, seeded offline by
// scripts/build-venue-amenities.mjs from data/venue-amenities.source.json.
// Companion table on purpose: the ingest scripts rewrite `venues` rows with
// INSERT OR REPLACE, so curated columns added there would be silently NULLed
// on the next `npm run db:ingest`. Never move these fields onto `venues`.
// level/section are stored as published by the venue ("Field Level (100s)",
// "134"); level_rank orders concourses inner→outer for the schematic diagram —
// rows without level_rank+section still render in the flat list.
export const venueAmenities = sqliteTable(
  'venue_amenities',
  {
    id: text('id').primaryKey(), // deterministic hash of venueId|type|level|section|name — regen upserts in place
    venueId: text('venue_id').notNull(), // ESPN venue id; no FK, same as tips.targetId
    type: text('type').notNull(), // 'restroom'|'charging'|'food'|'drink'|'gate'|'guest-services'|'atm'|'first-aid'|'water'|'merch'|'other'
    name: text('name'), // vendor/gate name ("Shake Shack", "Gate 4"); NULL for generic
    level: text('level'),
    levelRank: integer('level_rank'), // 1 = innermost ring; NULL = list-only
    section: text('section'),
    note: text('note'),
    sourceUrl: text('source_url'),
    createdAt: text('created_at').notNull(),
  },
  t => ({
    byVenue: index('idx_venue_amenities_venue').on(t.venueId),
  })
);

// One row of curated per-venue facts (official map link, …). Same
// companion-table rationale as venue_amenities: never put these on `venues`.
export const venueFacts = sqliteTable('venue_facts', {
  venueId: text('venue_id').primaryKey(),
  officialMapUrl: text('official_map_url'),
  createdAt: text('created_at').notNull(),
});

export const assistantUsage = sqliteTable(
  'assistant_usage',
  {
    userId: text('user_id').notNull(),
    bucket: text('bucket').notNull(), // ISO hour, e.g. '2026-06-21T18'
    count: integer('count').notNull().default(0),
  },
  t => ({
    pk: primaryKey({ columns: [t.userId, t.bucket] }),
  })
);

// Both personal lists in one table: the curated bucket list of events and the
// fan's own custom entries. One table because they behave identically — a row
// is "this item is on my list", `done` is whether it's ticked — and because a
// single sync path is less to keep correct than two.
//
// `id` is the bucket_list_events slug for kind='bucket' (so the catalog's
// labels stay the source of truth and a reworded label never orphans a tick),
// and a client-generated id for kind='custom', which carries its own label.
export const checklistItems = sqliteTable(
  'checklist_items',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id),
    id: text('id').notNull(),
    kind: text('kind').notNull(), // 'bucket' | 'custom'
    label: text('label'), // custom only — bucket labels live in bucket_list_events
    sport: text('sport'), // custom only
    done: integer('done').notNull().default(0), // 0/1
    ts: integer('ts').notNull(), // ms — merge tie-break, mirrors venue_visits.ts
    createdAt: text('created_at').notNull(),
  },
  t => ({
    pk: primaryKey({ columns: [t.userId, t.id] }),
    byUser: index('idx_checklist_items_user').on(t.userId),
  })
);

// Stadium checklist — MANUAL "I've been here" marks only. Diary-derived visits
// (stadiums the user logged games at) are computed at read time from
// user_rankings and never duplicated here, so un-logging a game un-checks its
// stadium automatically. Visits are league-agnostic by design: checking MSG
// marks it for both the NBA and NHL lists.
export const venueVisits = sqliteTable(
  'venue_visits',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id),
    venueId: text('venue_id').notNull(),
    ts: integer('ts').notNull(), // ms — merge tie-break, mirrors user_rankings.ts
    createdAt: text('created_at').notNull(),
  },
  t => ({
    pk: primaryKey({ columns: [t.userId, t.venueId] }),
    byUser: index('idx_venue_visits_user').on(t.userId),
  })
);

// Saved venue guides ("plans") — PRIVATE to their owner; the public-profile API
// never selects them. Multiple named guides per venue are allowed (no unique
// constraint on user+venue). `items` is a JSON array of
// {id, section, text, sourceId?, by?} — schema-less in the DB, so the API's
// sanitizer is the only write gate and reads must parse defensively.
export const venuePlans = sqliteTable(
  'venue_plans',
  {
    id: text('id').primaryKey(), // crypto.randomUUID()
    userId: text('user_id')
      .notNull()
      .references(() => user.id),
    venueId: text('venue_id').notNull(),
    name: text('name').notNull(), // 1-60, trimmed
    items: text('items').notNull(), // JSON: Array<{id, section, text, sourceId?, by?}>
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  t => ({
    byUser: index('idx_venue_plans_user').on(t.userId),
  })
);

export const follows = sqliteTable(
  'follows',
  {
    followerId: text('follower_id')
      .notNull()
      .references(() => user.id),
    followeeId: text('followee_id')
      .notNull()
      .references(() => user.id),
    createdAt: text('created_at').notNull(),
  },
  t => ({
    pk: primaryKey({ columns: [t.followerId, t.followeeId] }),
    byFollowee: index('idx_follows_followee').on(t.followeeId),
  })
);

// Private website feedback from the ?intel=1 fan-audience prompt. Team-only:
// there is deliberately NO public read path (no GET on /api/feedback) — read
// via wrangler d1 execute.
export const siteFeedback = sqliteTable(
  'site_feedback',
  {
    id: text('id').primaryKey(), // crypto.randomUUID()
    userId: text('user_id')
      .notNull()
      .references(() => user.id),
    // Deliberately NOT a declared REFERENCES constraint. games, user_rankings and
    // site_feedback all declare .references(() => venues.id) in this file, but the
    // live tables never got those FKs; adding a fourth referencing table makes
    // drizzle-kit reconcile the lot, emitting a DROP+copy+RENAME of games (13k+
    // rows) and user_rankings (user data) in this migration. Not worth that risk
    // here. Integrity is held by the seed generator instead — all 166 rows are
    // verified to resolve — and NULL stays meaningful: no venue page exists.
    venueId: text('venue_id'), // venue page the prompt was on
    path: text('path'), // pathname+search at submit time
    body: text('body').notNull(), // 1-1000, API-validated
    createdAt: text('created_at').notNull(),
    // Set from /admin when the team has acted on it; NULL = still open.
    resolvedAt: text('resolved_at'),
  },
  t => ({
    byUser: index('idx_site_feedback_user').on(t.userId),
  })
);

// Append-only trail of /admin actions (who hid/edited/deleted/granted what,
// when). Written by the admin router's audit() helper; read by the Activity
// tab. Never joined into public paths.
export const adminActions = sqliteTable(
  'admin_actions',
  {
    id: text('id').primaryKey(), // crypto.randomUUID()
    adminId: text('admin_id').notNull(), // users.id of the acting admin (no FK: survives account deletion)
    action: text('action').notNull(), // e.g. 'tip.hide', 'user.setRole'
    targetKind: text('target_kind'), // 'tip' | 'review' | 'user' | 'experience' | 'bucket' | 'feedback'
    targetId: text('target_id'),
    detail: text('detail'), // human-readable summary (author, new value, excerpt)
    createdAt: text('created_at').notNull(),
  },
  t => ({
    byCreated: index('idx_admin_actions_created').on(t.createdAt),
  })
);

// Ticket-giveaway entries (first-pitch campaign). One row per fan — the PK IS
// the "one entry per fan" rule. Team-only: no public read path; winners drawn
// via wrangler d1 execute (ORDER BY RANDOM() LIMIT 25).
export const giveawayEntries = sqliteTable('giveaway_entries', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id),
  source: text('source').notNull(), // 'tip' | 'feedback'
  venueId: text('venue_id'), // venue page they entered from
  createdAt: text('created_at').notNull(),
});
