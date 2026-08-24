// D1 data layer — the app reads games/teams/venues from SQL (system of record),
// not from ESPN per-request. ESPN is only the ingest source (scripts/ingest.mjs).
// All queries go through Drizzle (drizzle-orm/d1); the shared client + unified
// schema live in ./db/. Public function names/signatures are unchanged so the
// /api/* routes that import them keep working.
import {
  and,
  asc,
  avg,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { db } from './client';
import {
  games,
  teams,
  venues,
  venueTeams,
  experiences,
  bucketListEvents,
  conferences,
  conferenceTeams,
  user,
  userRankings,
  venueVisits,
  checklistItems,
  venuePlans,
  tips,
  tipVotes,
  tipHeaders,
  reviews,
  reviewVotes,
  expertNotes,
  sectionSynopses,
  venueAmenities,
  venueFacts,
  assistantUsage,
  follows,
  siteFeedback,
  giveawayEntries,
  adminActions,
} from '@sbx/db';
import type { Game, GameTeam, Venue, TeamInfo, League, Experience, BucketListEvent, ChecklistItem } from './types';
import { escapeLike } from './sql';

type GameRow = typeof games.$inferSelect;

function gameTeam(side: 'home' | 'away', g: GameRow): GameTeam {
  const p =
    side === 'home'
      ? {
          teamId: g.homeTeamId,
          abbr: g.homeAbbr,
          location: g.homeLocation,
          name: g.homeName,
          display: g.homeDisplay,
          color: g.homeColor,
          logo: g.homeLogo,
          score: g.homeScore,
          winner: g.homeWinner,
        }
      : {
          teamId: g.awayTeamId,
          abbr: g.awayAbbr,
          location: g.awayLocation,
          name: g.awayName,
          display: g.awayDisplay,
          color: g.awayColor,
          logo: g.awayLogo,
          score: g.awayScore,
          winner: g.awayWinner,
        };
  return {
    id: String(p.teamId ?? ''),
    abbr: p.abbr ?? '',
    location: p.location ?? '',
    name: p.name ?? '',
    displayName: p.display ?? '',
    shortName: p.abbr ?? '',
    color: p.color ?? undefined,
    altColor: undefined,
    logo: p.logo ?? undefined,
    score: p.score === null || p.score === undefined ? null : Number(p.score),
    homeAway: side,
    winner: !!p.winner,
  };
}

function toGame(g: GameRow): Game {
  return {
    id: String(g.id),
    league: g.league as League,
    date: g.date,
    name: g.name ?? '',
    shortName: g.shortName ?? '',
    state: (g.state ?? 'unknown') as Game['state'],
    detail: g.detail ?? '',
    completed: !!g.completed,
    venue: {
      id: g.venueId != null ? String(g.venueId) : undefined,
      name: g.venueName ?? undefined,
      city: g.venueCity ?? undefined,
      state: g.venueState ?? undefined,
    },
    home: gameTeam('home', g),
    away: gameTeam('away', g),
  };
}

export interface GamesQuery {
  league?: League;
  from?: string; // ISO date lower bound (inclusive)
  to?: string; // ISO date upper bound (inclusive)
  team?: string; // team abbr (home or away)
  venueId?: string; // games AT a venue (the venue log-picker's 5-year history)
  limit?: number;
  order?: 'asc' | 'desc';
}

/**
 * The expert-rated experience rankings, best-first.
 *
 * `visibility` gates every read: callers get public rows only unless they ask
 * for hidden ones too, so hiding an experience is a column flip rather than a
 * delete. Nothing in the app passes includeHidden today — it exists so a staff
 * surface can, without a second query path.
 */
/**
 * The curated bucket-list catalog, in display order.
 *
 * Same visibility contract as listExperiences: public rows only unless a
 * caller explicitly asks for hidden ones, so pulling an event is a column flip
 * rather than a delete.
 */
export async function listBucketListEvents(opts: { includeHidden?: boolean } = {}): Promise<BucketListEvent[]> {
  const rows = await db()
    .select()
    .from(bucketListEvents)
    .where(opts.includeHidden ? undefined : eq(bucketListEvents.visibility, 'public'))
    .orderBy(asc(bucketListEvents.sortOrder));
  return rows.map(r => ({ ...r, visibility: r.visibility as 'public' | 'hidden' }));
}

export async function listExperiences(opts: { includeHidden?: boolean } = {}): Promise<Experience[]> {
  const rows = await db()
    .select()
    .from(experiences)
    .where(opts.includeHidden ? undefined : eq(experiences.visibility, 'public'))
    .orderBy(asc(experiences.rank));
  return rows.map(r => ({ ...r, visibility: r.visibility as 'public' | 'hidden' }));
}

export async function listGames(opts: GamesQuery = {}): Promise<Game[]> {
  const conds: SQL[] = [];
  if (opts.league) conds.push(eq(games.league, opts.league));
  if (opts.from) conds.push(gte(games.date, opts.from));
  if (opts.to) conds.push(lte(games.date, opts.to));
  if (opts.team) conds.push(or(eq(games.homeAbbr, opts.team), eq(games.awayAbbr, opts.team))!);
  if (opts.venueId) conds.push(eq(games.venueId, opts.venueId));
  const rows = await db()
    .select()
    .from(games)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(opts.order === 'desc' ? desc(games.date) : asc(games.date))
    .limit(Math.min(opts.limit ?? 300, 2000));
  return rows.map(toGame);
}

export async function getGame(id: string, league?: League): Promise<Game | null> {
  const rows = await db()
    .select()
    .from(games)
    .where(league ? and(eq(games.id, id), eq(games.league, league)) : eq(games.id, id))
    .limit(1);
  return rows.length ? toGame(rows[0]) : null;
}

export async function listTeams(league?: League): Promise<TeamInfo[]> {
  const rows = await db()
    .select()
    .from(teams)
    .where(league ? eq(teams.league, league) : undefined)
    .orderBy(asc(teams.displayName));
  return rows.map(t => ({
    id: String(t.id),
    abbr: t.abbr ?? '',
    location: t.location ?? '',
    name: t.name ?? '',
    displayName: t.displayName ?? '',
    shortDisplayName: t.abbr ?? '',
    color: t.color ?? undefined,
    altColor: t.altColor ?? undefined,
    logo: t.logo ?? undefined,
    logoDark: undefined,
  }));
}

export async function listVenues(league?: League): Promise<Venue[]> {
  // LEFT JOINs: event venues (racetracks, golf courses, ...) have no tenant teams
  // but still need venue pages; a league filter still narrows to that league's home
  // grounds because WHERE vt.league drops team-less rows.
  const rows = await db()
    .select({
      id: venues.id,
      name: venues.name,
      city: venues.city,
      state: venues.state,
      zip: venues.zip,
      surface: venues.surface,
      indoor: venues.indoor,
      image: venues.image,
      tl: venueTeams.league,
      tid: teams.id,
      tabbr: teams.abbr,
      tdisplay: teams.displayName,
      tcolor: teams.color,
      tlogo: teams.logo,
      confName: conferences.name,
      confShort: conferences.shortName,
    })
    .from(venues)
    .leftJoin(venueTeams, eq(venueTeams.venueId, venues.id))
    .leftJoin(teams, and(eq(teams.league, venueTeams.league), eq(teams.id, venueTeams.teamId)))
    .leftJoin(
      conferenceTeams,
      and(eq(conferenceTeams.league, venueTeams.league), eq(conferenceTeams.teamId, venueTeams.teamId))
    )
    .leftJoin(
      conferences,
      and(eq(conferences.league, conferenceTeams.league), eq(conferences.id, conferenceTeams.conferenceId))
    )
    .where(league ? eq(venueTeams.league, league) : undefined)
    .orderBy(asc(venues.name));
  const byId = new Map<string, Venue>();
  for (const r of rows) {
    const id = String(r.id);
    let v = byId.get(id);
    if (!v) {
      v = {
        id,
        name: r.name,
        city: r.city ?? undefined,
        state: r.state ?? undefined,
        zip: r.zip ?? undefined,
        surface: (r.surface as 'grass' | 'turf') ?? undefined,
        indoor: r.indoor === null || r.indoor === undefined ? undefined : !!r.indoor,
        image: r.image ?? undefined,
        teams: [],
      };
      byId.set(id, v);
    }
    if (r.tl)
      v.teams.push({
        league: r.tl as League,
        id: String(r.tid),
        abbr: r.tabbr ?? '',
        displayName: r.tdisplay ?? '',
        color: r.tcolor ?? undefined,
        logo: r.tlogo ?? undefined,
        conference: r.confName ?? undefined,
        conferenceShort: r.confShort ?? undefined,
      });
  }
  return [...byId.values()];
}

// Single venue by id (reuses the listVenues join — teams + conference). Venue count
// is small and the assistant calls this once per request, so no separate query.
export async function getVenue(id: string): Promise<Venue | null> {
  const all = await listVenues();
  return all.find(v => v.id === id) ?? null;
}

// ---- free-text search candidates (/api/search). SQL only guarantees every token
// appears somewhere in the row's haystack (token-AND LIKE — this is what makes
// mid-word partials like "rigley" work); ranking happens in JS via lib/searchScore
// so it's unit-testable. Tables are small (≤~13k rows), so a full LIKE scan is
// single-digit ms — no FTS index needed. ----
function tokenConds(hay: SQL, tokens: string[]): SQL[] {
  return tokens.map(t => sql`${hay} LIKE ${`%${escapeLike(t)}%`} ESCAPE '\\'`);
}

export interface TeamSearchRow {
  league: League;
  id: string;
  abbr: string;
  displayName: string;
  location: string;
  logo?: string;
  color?: string;
  venueId?: string;
  venueName?: string;
}

export async function searchTeams(tokens: string[]): Promise<TeamSearchRow[]> {
  const hay = sql`lower(${teams.displayName} || ' ' || ${teams.location} || ' ' || ${teams.name} || ' ' || ${teams.abbr})`;
  const rows = await db()
    .select({
      league: teams.league,
      id: teams.id,
      abbr: teams.abbr,
      location: teams.location,
      displayName: teams.displayName,
      color: teams.color,
      logo: teams.logo,
      venueId: venues.id,
      venueName: venues.name,
    })
    .from(teams)
    .leftJoin(venueTeams, and(eq(venueTeams.league, teams.league), eq(venueTeams.teamId, teams.id)))
    .leftJoin(venues, eq(venues.id, venueTeams.venueId))
    .where(and(...tokenConds(hay, tokens)))
    .limit(40);
  const seen = new Map<string, TeamSearchRow>();
  for (const r of rows) {
    const key = `${r.league}:${r.id}`;
    if (seen.has(key)) continue; // a team in several venue rows — keep the first
    seen.set(key, {
      league: r.league as League,
      id: String(r.id),
      abbr: r.abbr ?? '',
      displayName: r.displayName ?? '',
      location: r.location ?? '',
      logo: r.logo ?? undefined,
      color: r.color ?? undefined,
      venueId: r.venueId != null ? String(r.venueId) : undefined,
      venueName: r.venueName ?? undefined,
    });
  }
  return [...seen.values()];
}

export interface VenueSearchRow {
  id: string;
  name: string;
  city?: string;
  state?: string;
  image?: string;
  teams: { league: League; abbr: string; displayName: string }[];
}

// Tenant team names are part of the haystack so "cubs" finds Wrigley Field.
export async function searchVenues(tokens: string[]): Promise<VenueSearchRow[]> {
  const hay = sql`lower(${venues.name} || ' ' || coalesce(${venues.city},'') || ' ' || coalesce(${venues.state},'') || ' ' || coalesce(${teams.displayName},''))`;
  const rows = await db()
    .select({
      id: venues.id,
      name: venues.name,
      city: venues.city,
      state: venues.state,
      image: venues.image,
      tl: teams.league,
      tabbr: teams.abbr,
      tdisplay: teams.displayName,
    })
    .from(venues)
    .leftJoin(venueTeams, eq(venueTeams.venueId, venues.id))
    .leftJoin(teams, and(eq(teams.league, venueTeams.league), eq(teams.id, venueTeams.teamId)))
    .where(and(...tokenConds(hay, tokens)))
    .limit(60);
  const byId = new Map<string, VenueSearchRow>();
  for (const r of rows) {
    const id = String(r.id);
    let v = byId.get(id);
    if (!v) {
      v = {
        id,
        name: r.name,
        city: r.city ?? undefined,
        state: r.state ?? undefined,
        image: r.image ?? undefined,
        teams: [],
      };
      byId.set(id, v);
    }
    if (r.tl && v.teams.length < 3)
      v.teams.push({ league: r.tl as League, abbr: r.tabbr ?? '', displayName: r.tdisplay ?? '' });
  }
  return [...byId.values()];
}

export interface GameSearchRow {
  league: League;
  id: string;
  name: string;
  shortName: string;
  date: string;
  state: string;
  venueName?: string;
  venueCity?: string;
}

// Two candidate pools keep results relevant without scanning the whole table into
// JS: nearest upcoming games plus a short tail of recent ones.
export async function searchGames(tokens: string[], todayIso: string): Promise<GameSearchRow[]> {
  const hay = sql`lower(${games.name} || ' ' || ${games.shortName} || ' ' || coalesce(${games.venueName},'') || ' ' || coalesce(${games.venueCity},''))`;
  const conds = tokenConds(hay, tokens);
  const cols = {
    league: games.league,
    id: games.id,
    name: games.name,
    shortName: games.shortName,
    date: games.date,
    state: games.state,
    venueName: games.venueName,
    venueCity: games.venueCity,
  };
  const [up, past] = await Promise.all([
    db()
      .select(cols)
      .from(games)
      .where(and(...conds, gte(games.date, todayIso)))
      .orderBy(asc(games.date))
      .limit(25),
    db()
      .select(cols)
      .from(games)
      .where(and(...conds, lt(games.date, todayIso)))
      .orderBy(desc(games.date))
      .limit(15),
  ]);
  const row = (r: (typeof up)[number]): GameSearchRow => ({
    league: r.league as League,
    id: String(r.id),
    name: r.name ?? '',
    shortName: r.shortName ?? '',
    date: r.date,
    state: r.state ?? 'unknown',
    venueName: r.venueName ?? undefined,
    venueCity: r.venueCity ?? undefined,
  });
  return [...up.map(row), ...past.map(row)];
}

// ---- user rankings (the personal "make your rankings" list; mirrors MyRank in
// rank.tsx). The `unique` pillar maps to the `unique_` column (SQL keyword). ----
export interface UserRanking {
  gameId: string;
  league: League;
  away: string;
  home: string;
  awayLogo?: string;
  homeLogo?: string;
  date: string;
  venue: string;
  venueId?: string;
  city?: string;
  fans: number;
  food: number;
  unique: number;
  stadium: number;
  score: number;
  ts: number;
}

// Server-verified composite: the fan score is always the mean of the four pillars,
// rounded to 1 decimal — never trust the client-sent `score`.
const rankScore = (r: { fans: number; food: number; unique: number; stadium: number }) =>
  Math.round(((r.fans + r.food + r.unique + r.stadium) / 4) * 10) / 10;

function toUserRanking(r: typeof userRankings.$inferSelect): UserRanking {
  return {
    gameId: String(r.gameId),
    league: r.league as League,
    away: r.away,
    home: r.home,
    awayLogo: r.awayLogo ?? undefined,
    homeLogo: r.homeLogo ?? undefined,
    date: r.date,
    venue: r.venue,
    venueId: r.venueId ?? undefined,
    city: r.city ?? undefined,
    fans: Number(r.fans),
    food: Number(r.food),
    unique: Number(r.unique_),
    stadium: Number(r.stadium),
    score: Number(r.score),
    ts: Number(r.ts),
  };
}

// order: 'score' (leaderboard, the default the API + venue page rely on) or
// 'recent' (reverse-chron by date attended — the Letterboxd diary feed).
export async function listUserRankings(userId: string, order: 'score' | 'recent' = 'score'): Promise<UserRanking[]> {
  const rows = await db()
    .select()
    .from(userRankings)
    .where(eq(userRankings.userId, userId))
    .orderBy(...(order === 'recent' ? [desc(userRankings.date), desc(userRankings.ts)] : [desc(userRankings.score)]));
  return rows.map(toUserRanking);
}

// Upsert-all: serves both the post-login bulk sync (whole list) and incremental
// single-game writes. Atomic via D1 batch (same idiom as cron.ts).
export async function upsertUserRankings(userId: string, ranks: UserRanking[]): Promise<void> {
  if (!ranks.length) return;
  const now = new Date().toISOString();
  const stmts = ranks.map(r => {
    const score = rankScore(r); // ignore client score; recompute from the pillars
    return db()
      .insert(userRankings)
      .values({
        userId,
        gameId: r.gameId,
        league: r.league,
        away: r.away,
        home: r.home,
        awayLogo: r.awayLogo ?? null,
        homeLogo: r.homeLogo ?? null,
        date: r.date,
        venue: r.venue,
        venueId: r.venueId ?? null,
        city: r.city ?? null,
        fans: r.fans,
        food: r.food,
        unique_: r.unique,
        stadium: r.stadium,
        score,
        ts: r.ts,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [userRankings.userId, userRankings.gameId],
        set: {
          league: r.league,
          away: r.away,
          home: r.home,
          awayLogo: r.awayLogo ?? null,
          homeLogo: r.homeLogo ?? null,
          date: r.date,
          venue: r.venue,
          venueId: r.venueId ?? null,
          city: r.city ?? null,
          fans: r.fans,
          food: r.food,
          unique_: r.unique,
          stadium: r.stadium,
          score,
          ts: r.ts,
          updatedAt: now,
        },
      });
  });
  await db().batch(stmts as [(typeof stmts)[number], ...(typeof stmts)[number][]]);
}

export async function deleteUserRanking(userId: string, gameId: string): Promise<void> {
  await db()
    .delete(userRankings)
    .where(and(eq(userRankings.userId, userId), eq(userRankings.gameId, gameId)));
}

// ---- Stadium checklist. venue_visits holds MANUAL "I've been here" marks; the
// diary side of "visited" (stadiums from logged games) is computed from
// user_rankings at read time so the two never drift. ----
export interface VenueVisit {
  venueId: string;
  ts: number;
}

export async function listChecklistItems(userId: string): Promise<ChecklistItem[]> {
  const rows = await db().select().from(checklistItems).where(eq(checklistItems.userId, userId));
  return rows.map(r => ({
    id: r.id,
    kind: r.kind as 'bucket' | 'custom',
    label: r.label,
    sport: r.sport,
    done: Boolean(r.done),
    ts: Number(r.ts),
  }));
}

// Upsert-all: serves both the post-sign-in merge (whole local list) and single
// toggles. Newer ts wins on conflict, so the same item edited on two devices
// settles on the later edit rather than whichever synced last.
export async function upsertChecklistItems(userId: string, items: ChecklistItem[]): Promise<void> {
  if (!items.length) return;
  const now = new Date().toISOString();
  const stmts = items.map(i =>
    db()
      .insert(checklistItems)
      .values({
        userId,
        id: i.id,
        kind: i.kind,
        label: i.label ?? null,
        sport: i.sport ?? null,
        done: i.done ? 1 : 0,
        ts: i.ts,
        createdAt: now,
      })
      .onConflictDoUpdate({
        target: [checklistItems.userId, checklistItems.id],
        set: { done: i.done ? 1 : 0, label: i.label ?? null, sport: i.sport ?? null, ts: i.ts },
      })
  );
  await db().batch(stmts as [(typeof stmts)[number], ...(typeof stmts)[number][]]);
}

export async function deleteChecklistItem(userId: string, id: string): Promise<void> {
  await db()
    .delete(checklistItems)
    .where(and(eq(checklistItems.userId, userId), eq(checklistItems.id, id)));
}

export async function listVisits(userId: string): Promise<VenueVisit[]> {
  const rows = await db()
    .select({ venueId: venueVisits.venueId, ts: venueVisits.ts })
    .from(venueVisits)
    .where(eq(venueVisits.userId, userId));
  return rows.map(r => ({ venueId: String(r.venueId), ts: Number(r.ts) }));
}

// Upsert-all: serves both the post-login bulk merge (whole local list) and
// incremental single-stadium toggles. Newer ts wins on conflict (cross-device).
export async function upsertVisits(userId: string, visits: VenueVisit[]): Promise<void> {
  if (!visits.length) return;
  const now = new Date().toISOString();
  const stmts = visits.map(v =>
    db()
      .insert(venueVisits)
      .values({ userId, venueId: v.venueId, ts: v.ts, createdAt: now })
      .onConflictDoUpdate({ target: [venueVisits.userId, venueVisits.venueId], set: { ts: v.ts } })
  );
  await db().batch(stmts as [(typeof stmts)[number], ...(typeof stmts)[number][]]);
}

export async function deleteVisit(userId: string, venueId: string): Promise<void> {
  await db()
    .delete(venueVisits)
    .where(and(eq(venueVisits.userId, userId), eq(venueVisits.venueId, venueId)));
}

// Venue ids the user has logged games at — the locked, diary-derived checks on
// the checklist. New rankings carry venue_id; legacy rows only the venue name,
// so fold those onto their id via the same name join listVenueFanStats uses.
export async function listDiaryVenueIds(userId: string): Promise<string[]> {
  const vidExpr = sql<string | null>`coalesce(${userRankings.venueId}, ${venues.id})`;
  const rows = await db()
    .selectDistinct({ vid: sql<string | null>`${vidExpr}`.as('vid') })
    .from(userRankings)
    .leftJoin(venues, eq(venues.name, userRankings.venue))
    .where(eq(userRankings.userId, userId));
  return rows.flatMap(r => (r.vid ? [String(r.vid)] : []));
}

// ---- saved venue guides ("plans") — PRIVATE per-user, multiple named guides
// per venue. `items` is stored as JSON text; the API sanitizes writes, and the
// read-side parse below is defensive so one bad row can never crash a page. ----
export interface VenuePlanItem {
  id: string;
  section: string;
  text: string;
  sourceId?: string;
  by?: string;
}
export interface VenuePlan {
  id: string;
  userId: string; // internal — the API strips it before responding
  venueId: string;
  name: string;
  items: VenuePlanItem[];
  createdAt: string;
  updatedAt: string;
}

function parsePlanItems(raw: string): VenuePlanItem[] {
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter((it: unknown): it is VenuePlanItem => {
      if (!it || typeof it !== 'object') return false;
      const o = it as Record<string, unknown>;
      return typeof o.id === 'string' && typeof o.section === 'string' && typeof o.text === 'string';
    });
  } catch {
    return [];
  }
}

type VenuePlanRow = typeof venuePlans.$inferSelect;
const toVenuePlan = (r: VenuePlanRow): VenuePlan => ({
  id: String(r.id),
  userId: String(r.userId),
  venueId: String(r.venueId),
  name: r.name,
  items: parsePlanItems(r.items),
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
});

export async function listVenuePlans(userId: string, venueId?: string): Promise<VenuePlan[]> {
  const where = venueId
    ? and(eq(venuePlans.userId, userId), eq(venuePlans.venueId, venueId))
    : eq(venuePlans.userId, userId);
  const rows = await db().select().from(venuePlans).where(where).orderBy(desc(venuePlans.updatedAt));
  return rows.map(toVenuePlan);
}

export async function getVenuePlan(userId: string, id: string): Promise<VenuePlan | null> {
  const rows = await db()
    .select()
    .from(venuePlans)
    .where(and(eq(venuePlans.id, id), eq(venuePlans.userId, userId)))
    .limit(1);
  return rows.length ? toVenuePlan(rows[0]) : null;
}

export async function createVenuePlan(
  userId: string,
  venueId: string,
  name: string,
  items: VenuePlanItem[]
): Promise<VenuePlan> {
  const now = new Date().toISOString();
  const row = {
    id: crypto.randomUUID(),
    userId,
    venueId,
    name,
    items: JSON.stringify(items),
    createdAt: now,
    updatedAt: now,
  };
  await db().insert(venuePlans).values(row);
  return toVenuePlan(row);
}

export async function updateVenuePlan(
  userId: string,
  id: string,
  patch: { name?: string; items?: VenuePlanItem[] }
): Promise<VenuePlan | null> {
  const set: Record<string, string> = { updatedAt: new Date().toISOString() };
  if (patch.name !== undefined) set.name = patch.name;
  if (patch.items !== undefined) set.items = JSON.stringify(patch.items);
  const rows = await db()
    .update(venuePlans)
    .set(set)
    .where(and(eq(venuePlans.id, id), eq(venuePlans.userId, userId)))
    .returning();
  return rows.length ? toVenuePlan(rows[0]) : null; // null = missing or not the caller's plan
}

export async function deleteVenuePlan(userId: string, id: string): Promise<void> {
  await db()
    .delete(venuePlans)
    .where(and(eq(venuePlans.id, id), eq(venuePlans.userId, userId)));
}

// Per-league checklist counts for profile chips: |(manual ∪ diary) ∩ league
// venues| against the league's venue total. Pro leagues only (the checklist's
// scope) — college's 500+ venues are deliberately not a checklist.
const PRO_LEAGUES: League[] = ['mlb', 'nfl', 'nba', 'nhl'];
export type StadiumCounts = Record<string, { visited: number; total: number }>;

export async function getVisitedCounts(userId: string): Promise<StadiumCounts> {
  const [links, manual, diary] = await Promise.all([
    db()
      .selectDistinct({ league: venueTeams.league, venueId: venueTeams.venueId })
      .from(venueTeams)
      .where(inArray(venueTeams.league, PRO_LEAGUES)),
    listVisits(userId),
    listDiaryVenueIds(userId),
  ]);
  const visited = new Set<string>([...manual.map(v => v.venueId), ...diary]);
  const out: StadiumCounts = Object.fromEntries(PRO_LEAGUES.map(l => [l, { visited: 0, total: 0 }]));
  const seen = new Set<string>(); // league|venue — selectDistinct already dedupes, belt+braces
  for (const r of links) {
    const key = `${r.league}|${r.venueId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const e = out[r.league];
    if (!e) continue;
    e.total++;
    if (visited.has(String(r.venueId))) e.visited++;
  }
  return out;
}

// ---- Team records: W-L(-T) computed straight from completed regular-season
// games in the league's LATEST season (no external standings feed; the same
// rows the live-score cron maintains). "Standings placement" is the honest
// version available from this data: rank by win % across the league — the DB
// has no pro division/conference membership to group by. ----
export interface TeamRecord {
  w: number;
  l: number;
  t: number;
  rank: number;
  teams: number;
}
export interface TeamRecordsPayload {
  season: number | null;
  records: Record<string, TeamRecord>;
}

export async function getTeamRecords(league: League): Promise<TeamRecordsPayload> {
  // Latest season WITH completed regular-season games — a bare max(season)
  // would pick a published-but-unplayed schedule (e.g. NFL/CFB 2026 in the
  // summer, all state='pre') and blank every record out.
  const seasonRow = await db()
    .select({ season: sql<number | null>`max(${games.season})` })
    .from(games)
    .where(and(eq(games.league, league), eq(games.seasonType, 2), eq(games.completed, 1)));
  const season = seasonRow[0]?.season ?? null;
  if (!season) return { season: null, records: {} };
  const rows = await db()
    .select({ home: games.homeTeamId, away: games.awayTeamId, hw: games.homeWinner, aw: games.awayWinner })
    .from(games)
    .where(and(eq(games.league, league), eq(games.season, season), eq(games.seasonType, 2), eq(games.completed, 1)));
  const acc: Record<string, { w: number; l: number; t: number }> = {};
  const bump = (id: string | null, k: 'w' | 'l' | 't') => {
    if (id) (acc[id] ??= { w: 0, l: 0, t: 0 })[k]++;
  };
  for (const g of rows) {
    if (g.hw === 1) {
      bump(g.home, 'w');
      bump(g.away, 'l');
    } else if (g.aw === 1) {
      bump(g.away, 'w');
      bump(g.home, 'l');
    } else if (g.hw === 0 && g.aw === 0) {
      bump(g.home, 't');
      bump(g.away, 't');
    } // NFL ties
    // winner flags missing entirely -> skip the row rather than guess
  }
  // Rank by win % (ties count half, the NFL convention); more wins breaks ties.
  const pct = (r: { w: number; l: number; t: number }) => {
    const n = r.w + r.l + r.t;
    return n ? (r.w + r.t / 2) / n : 0;
  };
  const ids = Object.keys(acc).sort((a, b) => pct(acc[b]!) - pct(acc[a]!) || acc[b]!.w - acc[a]!.w);
  const records: Record<string, TeamRecord> = {};
  ids.forEach((id, i) => {
    records[id] = { ...acc[id]!, rank: i + 1, teams: ids.length };
  });
  return { season, records };
}

// Next upcoming game per venue for a league — the "Plan this trip" hook on
// unvisited checklist cards. SQLite bare-column semantics: alongside min(date),
// short_name is taken from that same earliest row.
export interface NextGame {
  date: string;
  shortName: string;
}

export async function getNextHomeGames(league: League): Promise<Record<string, NextGame>> {
  const nowIso = new Date().toISOString();
  const rows = await db()
    .select({
      venueId: games.venueId,
      date: sql<string>`min(${games.date})`.as('date'),
      shortName: games.shortName,
    })
    .from(games)
    .where(and(eq(games.league, league), eq(games.state, 'pre'), gte(games.date, nowIso), isNotNull(games.venueId)))
    .groupBy(games.venueId);
  const out: Record<string, NextGame> = {};
  for (const r of rows) {
    if (!r.venueId) continue;
    out[String(r.venueId)] = { date: r.date, shortName: r.shortName ?? '' };
  }
  return out;
}

// ---- editable profile fields on the users row (bio + avatar + favorite venue
// ids). avatar is a small data: URL (128px webp), a 'preset:N' key, or NULL.
// favorites is a JSON array of up to 4 venue ids the user pinned. ----
export interface ProfileFields {
  displayName: string | null;
  bio: string | null;
  avatar: string | null;
  favorites: string[];
  createdAt: string | null;
  alertsOptIn: boolean;
}

function parseFavorites(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const a = JSON.parse(raw);
    return Array.isArray(a) ? a.filter(x => typeof x === 'string').slice(0, 4) : [];
  } catch {
    return [];
  }
}

export async function getProfileFields(userId: string): Promise<ProfileFields> {
  const rows = await db()
    .select({
      displayName: user.name,
      bio: user.bio,
      avatar: user.image,
      favorites: user.favorites,
      createdAt: user.createdAt,
      alertsOptIn: user.alertsOptIn,
    })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  const row = rows[0];
  return {
    displayName: row?.displayName ?? null,
    bio: row?.bio ?? null,
    avatar: row?.avatar ?? null,
    favorites: parseFavorites(row?.favorites),
    createdAt: row?.createdAt ? row.createdAt.toISOString() : null,
    alertsOptIn: !!row?.alertsOptIn,
  };
}

// Dynamic partial update — only the keys present in `f` are written. favorites is
// serialized to JSON (capped at 4). Caller validates sizes/shape before this.
export async function updateProfile(
  userId: string,
  f: {
    displayName?: string | null;
    bio?: string | null;
    avatar?: string | null;
    favorites?: string[];
    alertsOptIn?: boolean;
  }
): Promise<void> {
  const set: Partial<typeof user.$inferInsert> = {};
  if ('displayName' in f) set.name = f.displayName ?? null; // display_name column
  if ('bio' in f) set.bio = f.bio ?? null;
  if ('avatar' in f) set.image = f.avatar ?? null; // avatar column
  if ('favorites' in f) set.favorites = JSON.stringify((f.favorites ?? []).slice(0, 4));
  if ('alertsOptIn' in f) set.alertsOptIn = !!f.alertsOptIn;
  if (!Object.keys(set).length) return;
  await db().update(user).set(set).where(eq(user.id, userId));
}

// ---- Fan ranking for a venue: the average of EVERY signed-in fan's ranking of a
// game at that venue (user_rankings stores the venue name on each row, so no game
// join is needed). Real, cross-user data — `count` is 0 until fans rank here. ----
export interface VenueFanStats {
  count: number;
  fans: number;
  food: number;
  unique: number;
  stadium: number;
  score: number;
}
const r1 = (n: number | string | null | undefined) => Math.round(Number(n ?? 0) * 10) / 10;

// Aggregate a venue's fan ratings. New rows are keyed by `venue_id`; legacy rows
// only carry the venue name, so match on either (pass both the id and the venue's
// canonical name). Either may be omitted.
export async function getVenueFanStats(opts: { venueId?: string; name?: string }): Promise<VenueFanStats> {
  const conds = [
    opts.venueId ? eq(userRankings.venueId, opts.venueId) : undefined,
    opts.name ? eq(userRankings.venue, opts.name) : undefined,
  ].filter(Boolean) as SQL[];
  const empty: VenueFanStats = { count: 0, fans: 0, food: 0, unique: 0, stadium: 0, score: 0 };
  if (!conds.length) return empty;
  const rows = await db()
    .select({
      n: count(),
      fans: avg(userRankings.fans),
      food: avg(userRankings.food),
      uniq: avg(userRankings.unique_),
      stadium: avg(userRankings.stadium),
      score: avg(userRankings.score),
    })
    .from(userRankings)
    .where(conds.length === 1 ? conds[0] : or(...conds));
  const row = rows[0];
  return {
    count: Number(row?.n ?? 0),
    fans: r1(row?.fans),
    food: r1(row?.food),
    unique: r1(row?.uniq),
    stadium: r1(row?.stadium),
    score: r1(row?.score),
  };
}

// Every venue's fan score in one query — for listing cards (avoids an N+1 of
// per-venue calls). Folds legacy name-only rows onto their venue id via a name
// join, so a venue's ratings unify under its id regardless of how they were keyed.
export type FanScoreMap = Record<string, { score: number; count: number }>;
export async function listVenueFanStats(): Promise<FanScoreMap> {
  const vidExpr = sql<string | null>`coalesce(${userRankings.venueId}, ${venues.id})`;
  const rows = await db()
    .select({ vid: sql<string | null>`${vidExpr}`.as('vid'), n: count(), score: avg(userRankings.score) })
    .from(userRankings)
    .leftJoin(venues, eq(venues.name, userRankings.venue))
    .groupBy(vidExpr);
  const out: FanScoreMap = {};
  for (const r of rows) {
    if (!r.vid) continue; // no id and no name-match — can't attach to a venue card
    out[String(r.vid)] = { score: r1(r.score), count: Number(r.n ?? 0) };
  }
  return out;
}

// The official Snapback account. Tips authored by this user id are editorial,
// first-party content (e.g. seeded from Snapback's own videos) — the API flags
// them so the UI can show the logo + verified badge instead of a fan handle.
// The verified checkmark itself is users.verified (granted from /admin); this
// constant only marks the one editorial identity.
export const OFFICIAL_USER_ID = 'snapback-official';

// ---- crowdsourced tips (the "what to know" layer; src/components/WhatToKnow.tsx).
// `userId` is internal — the API strips it and exposes a `mine` flag instead. ----
export interface Tip {
  id: string;
  scope: string;
  targetId: string;
  section: string;
  title?: string | null; // short headline — null on legacy tips that predate the field
  author: string;
  avatar?: string | null; // author's avatar (joined from users) — used for verified voices
  verified: boolean; // author's users.verified flag (joined)
  body: string;
  createdAt: string;
  userId: string;
  up: number; // tip_votes aggregates (0 when the query doesn't join them)
  down: number;
}

type TipRow = typeof tips.$inferSelect;
function toTip(r: TipRow, avatar: string | null, verified: boolean, up: number, down: number): Tip {
  return {
    id: String(r.id),
    scope: r.scope,
    targetId: String(r.targetId),
    section: r.section,
    title: r.title ?? null,
    author: r.author,
    avatar: avatar ?? undefined,
    verified,
    body: r.body,
    createdAt: r.createdAt,
    userId: String(r.userId),
    up,
    down,
  };
}

const upCount = (votes: { vote: number }[]) => votes.reduce((n, v) => n + (v.vote === 1 ? 1 : 0), 0);
const downCount = (votes: { vote: number }[]) => votes.reduce((n, v) => n + (v.vote === -1 ? 1 : 0), 0);

export async function listTips(scope: string, targetId: string): Promise<Tip[]> {
  const rows = await db().query.tips.findMany({
    where: and(eq(tips.scope, scope), eq(tips.targetId, targetId), eq(tips.visibility, 'public')),
    orderBy: desc(tips.createdAt),
    with: { authorUser: { columns: { image: true, verified: true } }, votes: { columns: { vote: true } } },
  });
  return rows.map(r =>
    toTip(r, r.authorUser?.image ?? null, !!r.authorUser?.verified, upCount(r.votes), downCount(r.votes))
  );
}

/** Returns the new tip's id (the fan flow ignores it; /admin's create uses it). */
export async function createTip(
  userId: string,
  author: string,
  scope: string,
  targetId: string,
  section: string,
  title: string | null,
  body: string
): Promise<string> {
  const id = crypto.randomUUID();
  await db().insert(tips).values({
    id,
    scope,
    targetId,
    section,
    title,
    userId,
    author,
    body,
    createdAt: new Date().toISOString(),
  });
  return id;
}

// Children first: tip_votes and tip_headers FK-reference tips and D1 enforces
// foreign keys, so deleting the parent while a child row exists fails. Shared
// by the owner path (deleteTip) and the admin path (deleteTipById).
async function deleteTipCascade(id: string): Promise<void> {
  await db().delete(tipVotes).where(eq(tipVotes.tipId, id));
  await db().delete(tipHeaders).where(eq(tipHeaders.tipId, id));
  await db().delete(tips).where(eq(tips.id, id));
}

export async function deleteTip(userId: string, id: string): Promise<void> {
  // The ownership check up front keeps a non-owner from sweeping another's rows.
  const owned = await db()
    .select({ id: tips.id })
    .from(tips)
    .where(and(eq(tips.id, id), eq(tips.userId, userId)));
  if (!owned.length) return;
  await deleteTipCascade(id);
}

// ---- tip headers (Claude one-liners for the guide builder) -------------------

// Saved headers for a set of tips (tip id -> header; '' = model skipped it).
export async function getTipHeaders(tipIds: string[]): Promise<Record<string, string>> {
  if (!tipIds.length) return {};
  const rows = await db().select().from(tipHeaders).where(inArray(tipHeaders.tipId, tipIds));
  return Object.fromEntries(rows.map(r => [r.tipId, r.header]));
}

export async function saveTipHeaders(entries: Array<{ tipId: string; header: string }>): Promise<void> {
  if (!entries.length) return;
  const createdAt = new Date().toISOString();
  await db()
    .insert(tipHeaders)
    .values(entries.map(e => ({ ...e, createdAt })))
    .onConflictDoNothing(); // write-once: a concurrent request generating the same tip is fine
}

// The caller's own votes on a target's tips (tip id -> 1 | -1); `voter` is a user
// id or an 'anon:<device-id>' key — votes work signed-out.
export async function getMyTipVotes(voter: string, scope: string, targetId: string): Promise<Record<string, number>> {
  const rows = await db()
    .select({ tipId: tipVotes.tipId, vote: tipVotes.vote })
    .from(tipVotes)
    .innerJoin(tips, eq(tips.id, tipVotes.tipId))
    .where(
      and(eq(tipVotes.userId, voter), eq(tips.scope, scope), eq(tips.targetId, targetId), eq(tips.visibility, 'public'))
    );
  const out: Record<string, number> = {};
  for (const r of rows) out[String(r.tipId)] = Number(r.vote);
  return out;
}

// Cast/flip/clear a vote on a tip (vote 0 clears). Returns fresh counts, or null
// when the tip id doesn't exist.
export async function voteTip(
  voter: string,
  tipId: string,
  vote: 1 | -1 | 0
): Promise<{ up: number; down: number } | null> {
  // Hidden tips are unvotable — the id leaking (e.g. from a stale tab) must not
  // let counts move on moderated content.
  const exists = await db()
    .select({ id: tips.id })
    .from(tips)
    .where(and(eq(tips.id, tipId), eq(tips.visibility, 'public')))
    .limit(1);
  if (!exists.length) return null;
  if (vote === 0) {
    await db()
      .delete(tipVotes)
      .where(and(eq(tipVotes.tipId, tipId), eq(tipVotes.userId, voter)));
  } else {
    const nowIso = new Date().toISOString();
    await db()
      .insert(tipVotes)
      .values({ tipId, userId: voter, vote, createdAt: nowIso })
      .onConflictDoUpdate({ target: [tipVotes.tipId, tipVotes.userId], set: { vote, createdAt: nowIso } });
  }
  const agg = await db()
    .select({
      up: sql<number>`COALESCE(SUM(${tipVotes.vote} = 1), 0)`,
      down: sql<number>`COALESCE(SUM(${tipVotes.vote} = -1), 0)`,
    })
    .from(tipVotes)
    .where(eq(tipVotes.tipId, tipId));
  return { up: Number(agg[0]?.up ?? 0), down: Number(agg[0]?.down ?? 0) };
}

// ---- extensive gameday reviews (longer-form than a tip; `reviews` table). Same
// public/`mine` model as tips; an optional 1-10 rating + the game attended. ----
export interface Review {
  id: string;
  scope: string;
  targetId: string;
  gameId?: string;
  rating?: number;
  author: string;
  avatar?: string | null; // author's avatar (joined from users) — used for verified voices
  verified: boolean; // author's users.verified flag (joined)
  body: string;
  createdAt: string;
  userId: string;
  up: number; // review_votes aggregates (0 when the query doesn't join them)
  down: number;
}

type ReviewRow = typeof reviews.$inferSelect;
function toReview(r: ReviewRow, avatar: string | null, verified: boolean, up: number, down: number): Review {
  return {
    id: String(r.id),
    scope: r.scope,
    targetId: String(r.targetId),
    gameId: r.gameId != null ? String(r.gameId) : undefined,
    rating: r.rating != null ? Number(r.rating) : undefined,
    author: r.author,
    avatar: avatar ?? undefined,
    verified,
    body: r.body,
    createdAt: r.createdAt,
    userId: String(r.userId),
    up,
    down,
  };
}

export async function listReviews(scope: string, targetId: string): Promise<Review[]> {
  const rows = await db().query.reviews.findMany({
    where: and(eq(reviews.scope, scope), eq(reviews.targetId, targetId), eq(reviews.visibility, 'public')),
    with: { authorUser: { columns: { image: true, verified: true } }, votes: { columns: { vote: true } } },
  });
  const mapped = rows.map(r =>
    toReview(r, r.authorUser?.image ?? null, !!r.authorUser?.verified, upCount(r.votes), downCount(r.votes))
  );
  // Reddit-style ordering: net score (ups minus downs) first, then recency.
  mapped.sort(
    (a, b) => b.up - b.down - (a.up - a.down) || (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0)
  );
  return mapped;
}

// Every review a user has written (the "My reviews" block on their profile + the
// public profile). Reviews are normally fetched by target; this is the by-user path.
export async function listReviewsByUser(userId: string): Promise<Review[]> {
  const rows = await db().query.reviews.findMany({
    where: and(eq(reviews.userId, userId), eq(reviews.visibility, 'public')),
    orderBy: desc(reviews.createdAt),
    with: { authorUser: { columns: { verified: true } }, votes: { columns: { vote: true } } },
  });
  return rows.map(r => toReview(r, null, !!r.authorUser?.verified, upCount(r.votes), downCount(r.votes)));
}

export async function createReview(
  userId: string,
  author: string,
  scope: string,
  targetId: string,
  gameId: string | null,
  rating: number | null,
  body: string
): Promise<void> {
  await db().insert(reviews).values({
    id: crypto.randomUUID(),
    scope,
    targetId,
    gameId,
    userId,
    author,
    rating,
    body,
    createdAt: new Date().toISOString(),
  });
}

export async function deleteReview(userId: string, id: string): Promise<void> {
  // Ownership check first, then children first: review_votes FK-references
  // reviews (0000_init.sql) and D1 enforces foreign keys, so deleting the
  // parent while votes exist fails. (This used to delete the parent first,
  // which broke owner-deletes of any voted review.)
  const owned = await db()
    .select({ id: reviews.id })
    .from(reviews)
    .where(and(eq(reviews.id, id), eq(reviews.userId, userId)));
  if (!owned.length) return;
  await db().delete(reviewVotes).where(eq(reviewVotes.reviewId, id));
  await db()
    .delete(reviews)
    .where(and(eq(reviews.id, id), eq(reviews.userId, userId)));
}

// The caller's own votes on a target's reviews (review id -> 1 | -1), so the UI can
// highlight the arrow they already pressed. `voter` is a user id or an
// 'anon:<device-id>' key — votes work signed-out.
export async function getMyReviewVotes(
  voter: string,
  scope: string,
  targetId: string
): Promise<Record<string, number>> {
  const rows = await db()
    .select({ reviewId: reviewVotes.reviewId, vote: reviewVotes.vote })
    .from(reviewVotes)
    .innerJoin(reviews, eq(reviews.id, reviewVotes.reviewId))
    .where(
      and(
        eq(reviewVotes.userId, voter),
        eq(reviews.scope, scope),
        eq(reviews.targetId, targetId),
        eq(reviews.visibility, 'public')
      )
    );
  const out: Record<string, number> = {};
  for (const r of rows) out[String(r.reviewId)] = Number(r.vote);
  return out;
}

// Cast/flip/clear a vote (vote 0 clears). Returns the review's fresh counts, or
// null when the review id doesn't exist.
export async function voteReview(
  voter: string,
  reviewId: string,
  vote: 1 | -1 | 0
): Promise<{ up: number; down: number } | null> {
  // Hidden reviews are unvotable, same reasoning as voteTip.
  const exists = await db()
    .select({ id: reviews.id })
    .from(reviews)
    .where(and(eq(reviews.id, reviewId), eq(reviews.visibility, 'public')))
    .limit(1);
  if (!exists.length) return null;
  if (vote === 0) {
    await db()
      .delete(reviewVotes)
      .where(and(eq(reviewVotes.reviewId, reviewId), eq(reviewVotes.userId, voter)));
  } else {
    const nowIso = new Date().toISOString();
    await db()
      .insert(reviewVotes)
      .values({ reviewId, userId: voter, vote, createdAt: nowIso })
      .onConflictDoUpdate({ target: [reviewVotes.reviewId, reviewVotes.userId], set: { vote, createdAt: nowIso } });
  }
  const agg = await db()
    .select({
      up: sql<number>`COALESCE(SUM(${reviewVotes.vote} = 1), 0)`,
      down: sql<number>`COALESCE(SUM(${reviewVotes.vote} = -1), 0)`,
    })
    .from(reviewVotes)
    .where(eq(reviewVotes.reviewId, reviewId));
  return { up: Number(agg[0]?.up ?? 0), down: Number(agg[0]?.down ?? 0) };
}

// ---- college conferences + member schools (the /conferences page) ----
export interface ConferenceTeam {
  id: string;
  abbr: string;
  displayName: string;
  location: string;
  logo?: string;
}
export interface Conference {
  id: string;
  name: string;
  shortName?: string;
  teams: ConferenceTeam[];
}

export async function listConferences(league: League): Promise<Conference[]> {
  const rows = await db()
    .select({
      cid: conferences.id,
      cname: conferences.name,
      cshort: conferences.shortName,
      tid: teams.id,
      tabbr: teams.abbr,
      tdisplay: teams.displayName,
      tloc: teams.location,
      tlogo: teams.logo,
    })
    .from(conferences)
    .leftJoin(
      conferenceTeams,
      and(eq(conferenceTeams.league, conferences.league), eq(conferenceTeams.conferenceId, conferences.id))
    )
    .leftJoin(teams, and(eq(teams.league, conferences.league), eq(teams.id, conferenceTeams.teamId)))
    .where(eq(conferences.league, league))
    .orderBy(asc(conferences.sort), asc(conferences.name), asc(teams.displayName));
  const byId = new Map<string, Conference>();
  for (const r of rows) {
    const id = String(r.cid);
    let c = byId.get(id);
    if (!c) {
      c = { id, name: r.cname, shortName: r.cshort ?? undefined, teams: [] };
      byId.set(id, c);
    }
    if (r.tid)
      c.teams.push({
        id: String(r.tid),
        abbr: r.tabbr ?? '',
        displayName: r.tdisplay ?? '',
        location: r.tloc ?? '',
        logo: r.tlogo ?? undefined,
      });
  }
  return [...byId.values()];
}

// ---- Snapback editorial "expert notes" (expert_notes table). Curated, NOT user
// UGC — keyed by scope/target like tips so they render in the same WhatToKnow
// sections and ground the AI assistant. Each keeps a source url + verbatim quote. ----
export interface ExpertNote {
  id: string;
  scope: string;
  targetId: string;
  section: string;
  body: string;
  sourceUrl?: string;
  sourceQuote?: string;
  createdAt: string;
}

export async function listExpertNotes(scope: string, targetId: string): Promise<ExpertNote[]> {
  const rows = await db()
    .select()
    .from(expertNotes)
    .where(and(eq(expertNotes.scope, scope), eq(expertNotes.targetId, targetId)))
    .orderBy(asc(expertNotes.section), asc(expertNotes.createdAt));
  return rows.map(r => ({
    id: String(r.id),
    scope: r.scope,
    targetId: String(r.targetId),
    section: r.section,
    body: r.body,
    sourceUrl: r.sourceUrl ?? undefined,
    sourceQuote: r.sourceQuote ?? undefined,
    createdAt: r.createdAt,
  }));
}

// ---- Per-section fan-consensus synopses (section_synopses table). Derived
// editorial content distilled offline from tips + reviews
// (scripts/build-section-synopses.mjs) — one row per section, rendered above
// the tip list in WhatToKnow. `extra` carries section-specific structure. ----
export interface SectionSynopsis {
  section: string;
  body: string;
  extra: {
    fromCity?: string | null;
    fromAirport?: string | null;
    items?: { item: string; vendor: string | null; sectionNumber: string | null }[];
  } | null;
}

export async function listSectionSynopses(scope: string, targetId: string): Promise<SectionSynopsis[]> {
  const rows = await db()
    .select()
    .from(sectionSynopses)
    .where(and(eq(sectionSynopses.scope, scope), eq(sectionSynopses.targetId, targetId)))
    .orderBy(asc(sectionSynopses.section));
  return rows.map(r => {
    let extra: SectionSynopsis['extra'] = null;
    if (r.extra) {
      try {
        extra = JSON.parse(r.extra);
      } catch {
        extra = null;
      }
    }
    return { section: r.section, body: r.body, extra };
  });
}

// ---- In-stadium amenity intel (venue_amenities + venue_facts tables). Curated
// editorial seeded offline by scripts/build-venue-amenities.mjs — rendered as
// the StadiumAmenities band on the venue page. ----
export interface VenueAmenity {
  id: string;
  type: string;
  name: string | null;
  level: string | null;
  levelRank: number | null;
  section: string | null;
  note: string | null;
  sourceUrl: string | null;
}

export async function listVenueAmenities(venueId: string): Promise<VenueAmenity[]> {
  const rows = await db()
    .select()
    .from(venueAmenities)
    .where(eq(venueAmenities.venueId, venueId))
    .orderBy(asc(venueAmenities.levelRank), asc(venueAmenities.section), asc(venueAmenities.type));
  return rows.map(r => ({
    id: r.id,
    type: r.type,
    name: r.name,
    level: r.level,
    levelRank: r.levelRank,
    section: r.section,
    note: r.note,
    sourceUrl: r.sourceUrl,
  }));
}

export async function getVenueFacts(venueId: string): Promise<{ officialMapUrl: string | null }> {
  const rows = await db().select().from(venueFacts).where(eq(venueFacts.venueId, venueId)).limit(1);
  return { officialMapUrl: rows[0]?.officialMapUrl ?? null };
}

// ---- AI assistant rate-limit (assistant_usage table). Atomically bump the count
// for this user's current hour bucket and return the new total; the caller 429s
// once it exceeds the per-hour limit. One D1 round-trip; isolate-safe. ----
export async function bumpAssistantRate(userId: string, bucket: string): Promise<number> {
  const rows = await db()
    .insert(assistantUsage)
    .values({ userId, bucket, count: 1 })
    .onConflictDoUpdate({
      target: [assistantUsage.userId, assistantUsage.bucket],
      set: { count: sql`${assistantUsage.count} + 1` },
    })
    .returning({ count: assistantUsage.count });
  return Number(rows[0]?.count ?? 1);
}

// ---- social graph (follows) + public profile assembly. The Letterboxd-style
// public profile is reachable by username; it deliberately NEVER selects email. ----
export async function followUser(followerId: string, followeeId: string): Promise<void> {
  if (followerId === followeeId) return;
  await db()
    .insert(follows)
    .values({ followerId, followeeId, createdAt: new Date().toISOString() })
    .onConflictDoNothing();
}

export async function unfollowUser(followerId: string, followeeId: string): Promise<void> {
  await db()
    .delete(follows)
    .where(and(eq(follows.followerId, followerId), eq(follows.followeeId, followeeId)));
}

export async function isFollowing(followerId: string, followeeId: string): Promise<boolean> {
  const rows = await db()
    .select({ x: sql`1` })
    .from(follows)
    .where(and(eq(follows.followerId, followerId), eq(follows.followeeId, followeeId)))
    .limit(1);
  return rows.length > 0;
}

export async function getFollowCounts(userId: string): Promise<{ followers: number; following: number }> {
  const [followers, following] = await Promise.all([
    db().select({ n: count() }).from(follows).where(eq(follows.followeeId, userId)),
    db().select({ n: count() }).from(follows).where(eq(follows.followerId, userId)),
  ]);
  return { followers: Number(followers[0]?.n ?? 0), following: Number(following[0]?.n ?? 0) };
}

// ---- site feedback (private, from the ?intel=1 prompt) -----------------------

export async function createSiteFeedback(
  userId: string,
  body: string,
  venueId: string | null,
  path: string | null
): Promise<void> {
  await db()
    .insert(siteFeedback)
    .values({ id: crypto.randomUUID(), userId, venueId, path, body, createdAt: new Date().toISOString() });
}

// ISO strings compare lexicographically, so createdAt >= sinceIso is a clean
// rolling window; the caller turns this into a rate cap.
export async function countRecentSiteFeedback(userId: string, sinceIso: string): Promise<number> {
  const rows = await db()
    .select({ n: count() })
    .from(siteFeedback)
    .where(and(eq(siteFeedback.userId, userId), gte(siteFeedback.createdAt, sinceIso)));
  return Number(rows[0]?.n ?? 0);
}

// ---- giveaway entries (first-pitch campaign, via the ?gw=1 prompt) -----------

// Legitimacy window for /api/giveaway: the entry claim must follow a real
// contribution. ISO strings compare lexicographically.
export async function countRecentTips(userId: string, sinceIso: string): Promise<number> {
  const rows = await db()
    .select({ n: count() })
    .from(tips)
    // Hidden = moderated away; it doesn't count as a contribution.
    .where(and(eq(tips.userId, userId), eq(tips.visibility, 'public'), gte(tips.createdAt, sinceIso)));
  return Number(rows[0]?.n ?? 0);
}

export async function hasGiveawayEntry(userId: string): Promise<boolean> {
  const rows = await db()
    .select({ userId: giveawayEntries.userId })
    .from(giveawayEntries)
    .where(eq(giveawayEntries.userId, userId))
    .limit(1);
  return rows.length > 0;
}

export async function createGiveawayEntry(userId: string, source: string, venueId: string | null): Promise<void> {
  await db()
    .insert(giveawayEntries)
    .values({ userId, source, venueId, createdAt: new Date().toISOString() })
    .onConflictDoNothing(); // one entry per fan — a concurrent double-submit is fine
}

// Everything the public profile (/u/$username) renders. `userId` is internal — the
// API uses it to compute isFollowing/mine and then omits it. No email here.
export interface PublicProfile {
  userId: string;
  username: string;
  displayName: string | null;
  bio: string | null;
  avatar: string | null;
  createdAt: string | null;
  favorites: string[];
  rankings: UserRanking[];
  reviews: Review[];
  followers: number;
  following: number;
}

// One item in the following feed: a followee logging a game or writing a review.
// `createdAt` is the activity time (ISO) shared by both kinds, used to sort + page.
// `author` is the URL handle (username); `authorName` is the friendly display name.
export interface FeedItem {
  kind: 'ranking' | 'review';
  userId: string;
  author: string | null;
  authorName: string | null;
  avatar: string | null;
  createdAt: string;
  ranking?: UserRanking;
  review?: Review;
}

// Recent activity from everyone the user follows. Two filtered selects (rankings +
// reviews from the followee set) merged + sorted in JS — simpler than a UNION and
// fine at this scale. Keyset-paginated via `before` (the last item's createdAt),
// not OFFSET. Returns [] when the user follows nobody.
export async function listFollowingFeed(
  followerId: string,
  opts: { limit?: number; before?: string } = {}
): Promise<FeedItem[]> {
  const limit = Math.min(opts.limit ?? 20, 50);
  const fol = await db()
    .select({ followeeId: follows.followeeId })
    .from(follows)
    .where(eq(follows.followerId, followerId));
  const ids = fol.map(r => String(r.followeeId));
  if (!ids.length) return [];
  const before = opts.before;

  // `username` is stored normalized (lowercase); display_username keeps the casing
  // the fan typed — prefer it for display.
  const authorOf = (u: {
    username: string | null;
    displayUsername: string | null;
    name: string | null;
    image: string | null;
  }) => ({
    author: u.displayUsername ?? u.username ?? null,
    authorName: u.name ?? null,
    avatar: u.image ?? null,
  });
  const userCols = {
    columns: { username: true, displayUsername: true, name: true, image: true, verified: true },
  } as const;

  const [rk, rv] = await Promise.all([
    db().query.userRankings.findMany({
      where: and(inArray(userRankings.userId, ids), before ? lt(userRankings.createdAt, before) : undefined),
      orderBy: desc(userRankings.createdAt),
      limit,
      with: { user: userCols },
    }),
    db().query.reviews.findMany({
      where: and(
        inArray(reviews.userId, ids),
        eq(reviews.visibility, 'public'),
        before ? lt(reviews.createdAt, before) : undefined
      ),
      orderBy: desc(reviews.createdAt),
      limit,
      with: { authorUser: userCols, votes: { columns: { vote: true } } },
    }),
  ]);

  const items: FeedItem[] = [];
  for (const r of rk)
    items.push({
      kind: 'ranking',
      userId: String(r.userId),
      ...authorOf(r.user),
      createdAt: String(r.createdAt),
      ranking: toUserRanking(r),
    });
  for (const r of rv)
    items.push({
      kind: 'review',
      userId: String(r.userId),
      ...authorOf(r.authorUser),
      createdAt: String(r.createdAt),
      review: toReview(r, null, !!r.authorUser?.verified, upCount(r.votes), downCount(r.votes)),
    });
  items.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
  return items.slice(0, limit);
}

export async function getPublicProfile(username: string): Promise<PublicProfile | null> {
  const rows = await db()
    .select({
      id: user.id,
      username: user.username,
      displayUsername: user.displayUsername,
      displayName: user.name,
      bio: user.bio,
      avatar: user.image,
      favorites: user.favorites,
      createdAt: user.createdAt,
    })
    .from(user)
    .where(sql`${user.username} = ${username} COLLATE NOCASE`)
    .limit(1);
  const u = rows[0];
  const handle = u?.displayUsername ?? u?.username ?? null;
  if (!u || !handle) return null;
  const [rankings, reviews, counts] = await Promise.all([
    listUserRankings(String(u.id), 'recent'),
    listReviewsByUser(String(u.id)),
    getFollowCounts(String(u.id)),
  ]);
  return {
    userId: String(u.id),
    username: handle,
    displayName: u.displayName ?? null,
    bio: u.bio ?? null,
    avatar: u.avatar ?? null,
    createdAt: u.createdAt ? u.createdAt.toISOString() : null,
    favorites: parseFavorites(u.favorites),
    rankings,
    reviews,
    followers: counts.followers,
    following: counts.following,
  };
}

// Username -> id, case-insensitive. Lived in the web app's auth module, but it
// is a plain user-table lookup with no session involvement, so it belongs here
// alongside the other queries.
export async function findUserByUsername(username: string): Promise<{ id: string } | null> {
  const handle = String(username ?? '').trim();
  if (!handle) return null;
  const rows = await db()
    .select({ id: user.id })
    .from(user)
    .where(sql`${user.username} = ${handle} COLLATE NOCASE`)
    .limit(1);
  return rows[0] ?? null;
}

// ---------------------------------------------------------------------------
// Admin data manager (adminProcedure-only paths; the /admin page on the web
// app). These list across ALL targets — unlike the public per-target reads —
// and never filter hidden rows unless asked, since moderating hidden content
// is the point.
// ---------------------------------------------------------------------------

export type Visibility = 'public' | 'hidden';

export interface AdminTip {
  id: string;
  scope: string;
  targetId: string;
  venueName: string | null; // joined venue name when scope='venue'; null for event targets
  section: string;
  title: string | null;
  body: string;
  author: string;
  userId: string;
  visibility: Visibility;
  createdAt: string;
  updatedAt: string | null; // null = never admin-edited
  up: number;
  down: number;
}

export interface AdminListOpts {
  limit: number;
  offset: number;
  scope?: 'venue' | 'event';
  venueId?: string;
  section?: string;
  visibility?: Visibility;
  q?: string; // matches title/body/author (LIKE, case-insensitive)
}

// Vote aggregates as correlated subselects — the admin list is flat SELECT
// (needs the venues join for names), so the relational-builder `with` used by
// the public reads doesn't apply here.
const tipUpExpr = sql<number>`COALESCE((SELECT SUM(${tipVotes.vote} = 1) FROM ${tipVotes} WHERE ${tipVotes.tipId} = ${tips.id}), 0)`;
const tipDownExpr = sql<number>`COALESCE((SELECT SUM(${tipVotes.vote} = -1) FROM ${tipVotes} WHERE ${tipVotes.tipId} = ${tips.id}), 0)`;

const adminTipSelection = {
  id: tips.id,
  scope: tips.scope,
  targetId: tips.targetId,
  venueName: venues.name,
  section: tips.section,
  title: tips.title,
  body: tips.body,
  author: tips.author,
  userId: tips.userId,
  visibility: tips.visibility,
  createdAt: tips.createdAt,
  updatedAt: tips.updatedAt,
  up: tipUpExpr,
  down: tipDownExpr,
};

type AdminTipRow = Omit<AdminTip, 'visibility' | 'up' | 'down'> & { visibility: string; up: unknown; down: unknown };
function toAdminTip(r: AdminTipRow): AdminTip {
  return {
    ...r,
    id: String(r.id),
    targetId: String(r.targetId),
    userId: String(r.userId),
    visibility: r.visibility as Visibility,
    up: Number(r.up),
    down: Number(r.down),
  };
}

function tipFilters(opts: AdminListOpts): SQL[] {
  const conds: SQL[] = [];
  if (opts.scope) conds.push(eq(tips.scope, opts.scope));
  if (opts.venueId) conds.push(eq(tips.targetId, opts.venueId));
  if (opts.section) conds.push(eq(tips.section, opts.section));
  if (opts.visibility) conds.push(eq(tips.visibility, opts.visibility));
  if (opts.q) {
    const pat = `%${escapeLike(opts.q)}%`;
    conds.push(
      or(
        sql`${tips.title} LIKE ${pat} ESCAPE '\\'`,
        sql`${tips.body} LIKE ${pat} ESCAPE '\\'`,
        sql`${tips.author} LIKE ${pat} ESCAPE '\\'`
      )!
    );
  }
  return conds;
}

export async function listAllTips(opts: AdminListOpts): Promise<{ items: AdminTip[]; total: number }> {
  const conds = tipFilters(opts);
  const where = conds.length ? and(...conds) : undefined;
  const [rows, totals] = await Promise.all([
    db()
      .select(adminTipSelection)
      .from(tips)
      .leftJoin(venues, eq(venues.id, tips.targetId))
      .where(where)
      .orderBy(desc(tips.createdAt))
      .limit(opts.limit)
      .offset(opts.offset),
    db().select({ n: count() }).from(tips).where(where),
  ]);
  return { items: rows.map(toAdminTip), total: Number(totals[0]?.n ?? 0) };
}

export async function getAdminTip(id: string): Promise<AdminTip | null> {
  const rows = await db()
    .select(adminTipSelection)
    .from(tips)
    .leftJoin(venues, eq(venues.id, tips.targetId))
    .where(eq(tips.id, id))
    .limit(1);
  return rows[0] ? toAdminTip(rows[0]) : null;
}

export async function updateTipAsAdmin(
  id: string,
  fields: { section?: string; title?: string | null; body?: string }
): Promise<AdminTip | null> {
  const set: Partial<typeof tips.$inferInsert> = { updatedAt: new Date().toISOString() };
  if (fields.section !== undefined) set.section = fields.section;
  if (fields.title !== undefined) set.title = fields.title;
  if (fields.body !== undefined) set.body = fields.body;
  await db().update(tips).set(set).where(eq(tips.id, id));
  // tip_headers is a write-once cache of the OLD body's AI one-liner — drop it
  // so buildTipHeaders regenerates from the edited text on the next request.
  if (fields.body !== undefined) await db().delete(tipHeaders).where(eq(tipHeaders.tipId, id));
  return getAdminTip(id);
}

export async function setTipVisibility(id: string, visibility: Visibility): Promise<AdminTip | null> {
  await db().update(tips).set({ visibility }).where(eq(tips.id, id));
  return getAdminTip(id);
}

export async function deleteTipById(id: string): Promise<void> {
  await deleteTipCascade(id);
}

export interface AdminReview {
  id: string;
  scope: string;
  targetId: string;
  venueName: string | null;
  gameId: string | null;
  rating: number | null;
  body: string;
  author: string;
  userId: string;
  visibility: Visibility;
  createdAt: string;
  up: number;
  down: number;
}

const reviewUpExpr = sql<number>`COALESCE((SELECT SUM(${reviewVotes.vote} = 1) FROM ${reviewVotes} WHERE ${reviewVotes.reviewId} = ${reviews.id}), 0)`;
const reviewDownExpr = sql<number>`COALESCE((SELECT SUM(${reviewVotes.vote} = -1) FROM ${reviewVotes} WHERE ${reviewVotes.reviewId} = ${reviews.id}), 0)`;

const adminReviewSelection = {
  id: reviews.id,
  scope: reviews.scope,
  targetId: reviews.targetId,
  venueName: venues.name,
  gameId: reviews.gameId,
  rating: reviews.rating,
  body: reviews.body,
  author: reviews.author,
  userId: reviews.userId,
  visibility: reviews.visibility,
  createdAt: reviews.createdAt,
  up: reviewUpExpr,
  down: reviewDownExpr,
};

type AdminReviewRow = Omit<AdminReview, 'visibility' | 'up' | 'down'> & {
  visibility: string;
  up: unknown;
  down: unknown;
};
function toAdminReview(r: AdminReviewRow): AdminReview {
  return {
    id: String(r.id),
    scope: r.scope,
    targetId: String(r.targetId),
    venueName: r.venueName ?? null,
    gameId: r.gameId != null ? String(r.gameId) : null,
    rating: r.rating != null ? Number(r.rating) : null,
    body: r.body,
    author: r.author,
    userId: String(r.userId),
    visibility: r.visibility as Visibility,
    createdAt: r.createdAt,
    up: Number(r.up),
    down: Number(r.down),
  };
}

function reviewFilters(opts: AdminListOpts): SQL[] {
  const conds: SQL[] = [];
  if (opts.scope) conds.push(eq(reviews.scope, opts.scope));
  if (opts.venueId) conds.push(eq(reviews.targetId, opts.venueId));
  if (opts.visibility) conds.push(eq(reviews.visibility, opts.visibility));
  if (opts.q) {
    const pat = `%${escapeLike(opts.q)}%`;
    conds.push(or(sql`${reviews.body} LIKE ${pat} ESCAPE '\\'`, sql`${reviews.author} LIKE ${pat} ESCAPE '\\'`)!);
  }
  return conds;
}

export async function listAllReviews(opts: AdminListOpts): Promise<{ items: AdminReview[]; total: number }> {
  const conds = reviewFilters(opts);
  const where = conds.length ? and(...conds) : undefined;
  const [rows, totals] = await Promise.all([
    db()
      .select(adminReviewSelection)
      .from(reviews)
      .leftJoin(venues, eq(venues.id, reviews.targetId))
      .where(where)
      .orderBy(desc(reviews.createdAt))
      .limit(opts.limit)
      .offset(opts.offset),
    db().select({ n: count() }).from(reviews).where(where),
  ]);
  return { items: rows.map(toAdminReview), total: Number(totals[0]?.n ?? 0) };
}

export async function getAdminReview(id: string): Promise<AdminReview | null> {
  const rows = await db()
    .select(adminReviewSelection)
    .from(reviews)
    .leftJoin(venues, eq(venues.id, reviews.targetId))
    .where(eq(reviews.id, id))
    .limit(1);
  return rows[0] ? toAdminReview(rows[0]) : null;
}

export async function setReviewVisibility(id: string, visibility: Visibility): Promise<AdminReview | null> {
  await db().update(reviews).set({ visibility }).where(eq(reviews.id, id));
  return getAdminReview(id);
}

export async function deleteReviewById(id: string): Promise<void> {
  // Children first, same reasoning as deleteTipCascade.
  await db().delete(reviewVotes).where(eq(reviewVotes.reviewId, id));
  await db().delete(reviews).where(eq(reviews.id, id));
}

// ---- admin: users ----------------------------------------------------------

export interface AdminUser {
  id: string;
  email: string;
  username: string | null; // case-preserved handle when set
  displayName: string | null;
  avatar: string | null;
  role: string;
  verified: boolean;
  banned: boolean;
  createdAt: string | null;
}

const adminUserSelection = {
  id: user.id,
  email: user.email,
  username: user.username,
  displayUsername: user.displayUsername,
  displayName: user.name,
  avatar: user.image,
  role: user.role,
  verified: user.verified,
  banned: user.banned,
  createdAt: user.createdAt,
};

type AdminUserRow = {
  id: string;
  email: string;
  username: string | null;
  displayUsername: string | null;
  displayName: string | null;
  avatar: string | null;
  role: string;
  verified: boolean;
  banned: boolean;
  createdAt: Date | null;
};
function toAdminUser(u: AdminUserRow): AdminUser {
  return {
    id: String(u.id),
    email: u.email,
    username: u.displayUsername ?? u.username ?? null,
    displayName: u.displayName ?? null,
    avatar: u.avatar ?? null,
    role: u.role,
    verified: !!u.verified,
    banned: !!u.banned,
    createdAt: u.createdAt ? u.createdAt.toISOString() : null,
  };
}

export async function searchUsers(
  q: string,
  limit: number,
  offset: number
): Promise<{ items: AdminUser[]; total: number }> {
  const pat = `%${escapeLike(q)}%`;
  const where = q
    ? or(
        sql`${user.username} LIKE ${pat} ESCAPE '\\'`,
        sql`${user.displayUsername} LIKE ${pat} ESCAPE '\\'`,
        sql`${user.email} LIKE ${pat} ESCAPE '\\'`,
        sql`${user.name} LIKE ${pat} ESCAPE '\\'`
      )
    : undefined;
  const [rows, totals] = await Promise.all([
    db().select(adminUserSelection).from(user).where(where).orderBy(desc(user.createdAt)).limit(limit).offset(offset),
    db().select({ n: count() }).from(user).where(where),
  ]);
  return { items: rows.map(toAdminUser), total: Number(totals[0]?.n ?? 0) };
}

export async function getAdminUser(id: string): Promise<AdminUser | null> {
  const rows = await db().select(adminUserSelection).from(user).where(eq(user.id, id)).limit(1);
  return rows[0] ? toAdminUser(rows[0]) : null;
}

export async function getUserRole(userId: string): Promise<string> {
  const rows = await db().select({ role: user.role }).from(user).where(eq(user.id, userId)).limit(1);
  return rows[0]?.role ?? 'user';
}

export async function setUserRole(id: string, role: 'user' | 'admin'): Promise<AdminUser | null> {
  await db().update(user).set({ role }).where(eq(user.id, id));
  return getAdminUser(id);
}

export async function setUserVerified(id: string, verified: boolean): Promise<AdminUser | null> {
  await db().update(user).set({ verified }).where(eq(user.id, id));
  return getAdminUser(id);
}

export async function setUserBanned(id: string, banned: boolean): Promise<AdminUser | null> {
  await db().update(user).set({ banned }).where(eq(user.id, id));
  return getAdminUser(id);
}

export async function isUserBanned(userId: string): Promise<boolean> {
  const rows = await db().select({ banned: user.banned }).from(user).where(eq(user.id, userId)).limit(1);
  return !!rows[0]?.banned;
}

// ---- admin: curated-content visibility -------------------------------------

export async function updateExperienceVisibility(id: string, visibility: Visibility): Promise<Experience | null> {
  const rows = await db().update(experiences).set({ visibility }).where(eq(experiences.id, id)).returning();
  const r = rows[0];
  return r ? { ...r, visibility: r.visibility as Visibility } : null;
}

export async function updateBucketListEventVisibility(
  id: string,
  visibility: Visibility
): Promise<BucketListEvent | null> {
  const rows = await db().update(bucketListEvents).set({ visibility }).where(eq(bucketListEvents.id, id)).returning();
  const r = rows[0];
  return r ? { ...r, visibility: r.visibility as Visibility } : null;
}

// ---- admin: overview dashboard ----------------------------------------------

export interface AdminOverview {
  tips: { total: number; hidden: number; recent: number };
  reviews: { total: number; hidden: number; recent: number };
  users: { total: number; recent: number; banned: number };
  feedbackOpen: number;
  topVenues: Array<{ venueId: string; venueName: string | null; tipCount: number }>;
}

/** Counts for the Overview tab. `sinceIso` bounds the "recent" buckets (last 7 days). */
export async function getAdminOverview(sinceIso: string): Promise<AdminOverview> {
  const one = async (q: Promise<Array<{ n: number }>>) => Number((await q)[0]?.n ?? 0);
  const [
    tipsTotal,
    tipsHidden,
    tipsRecent,
    reviewsTotal,
    reviewsHidden,
    reviewsRecent,
    usersTotal,
    usersRecent,
    usersBanned,
    feedbackOpen,
    topVenues,
  ] = await Promise.all([
    one(db().select({ n: count() }).from(tips)),
    one(db().select({ n: count() }).from(tips).where(eq(tips.visibility, 'hidden'))),
    one(db().select({ n: count() }).from(tips).where(gte(tips.createdAt, sinceIso))),
    one(db().select({ n: count() }).from(reviews)),
    one(db().select({ n: count() }).from(reviews).where(eq(reviews.visibility, 'hidden'))),
    one(db().select({ n: count() }).from(reviews).where(gte(reviews.createdAt, sinceIso))),
    one(db().select({ n: count() }).from(user)),
    one(
      db()
        .select({ n: count() })
        .from(user)
        .where(gte(user.createdAt, new Date(sinceIso)))
    ),
    one(db().select({ n: count() }).from(user).where(eq(user.banned, true))),
    one(db().select({ n: count() }).from(siteFeedback).where(isNull(siteFeedback.resolvedAt))),
    db()
      .select({ venueId: tips.targetId, venueName: venues.name, tipCount: count() })
      .from(tips)
      .leftJoin(venues, eq(venues.id, tips.targetId))
      .where(eq(tips.scope, 'venue'))
      .groupBy(tips.targetId)
      .orderBy(desc(count()))
      .limit(5),
  ]);
  return {
    tips: { total: tipsTotal, hidden: tipsHidden, recent: tipsRecent },
    reviews: { total: reviewsTotal, hidden: reviewsHidden, recent: reviewsRecent },
    users: { total: usersTotal, recent: usersRecent, banned: usersBanned },
    feedbackOpen,
    topVenues: topVenues.map(v => ({
      venueId: String(v.venueId),
      venueName: v.venueName ?? null,
      tipCount: Number(v.tipCount),
    })),
  };
}

// ---- admin: site feedback reader --------------------------------------------

export interface AdminFeedback {
  id: string;
  userId: string;
  username: string | null;
  email: string | null;
  venueId: string | null;
  venueName: string | null;
  path: string | null;
  body: string;
  createdAt: string;
  resolvedAt: string | null;
}

const adminFeedbackSelection = {
  id: siteFeedback.id,
  userId: siteFeedback.userId,
  username: user.displayUsername,
  email: user.email,
  venueId: siteFeedback.venueId,
  venueName: venues.name,
  path: siteFeedback.path,
  body: siteFeedback.body,
  createdAt: siteFeedback.createdAt,
  resolvedAt: siteFeedback.resolvedAt,
};

type AdminFeedbackRow = Omit<AdminFeedback, 'email'> & { email: string | null };
const toAdminFeedback = (r: AdminFeedbackRow): AdminFeedback => ({ ...r, id: String(r.id), userId: String(r.userId) });

export async function listSiteFeedback(opts: {
  limit: number;
  offset: number;
  openOnly?: boolean;
}): Promise<{ items: AdminFeedback[]; total: number }> {
  const where = opts.openOnly ? isNull(siteFeedback.resolvedAt) : undefined;
  const [rows, totals] = await Promise.all([
    db()
      .select(adminFeedbackSelection)
      .from(siteFeedback)
      .leftJoin(user, eq(user.id, siteFeedback.userId))
      .leftJoin(venues, eq(venues.id, siteFeedback.venueId))
      .where(where)
      .orderBy(desc(siteFeedback.createdAt))
      .limit(opts.limit)
      .offset(opts.offset),
    db().select({ n: count() }).from(siteFeedback).where(where),
  ]);
  return { items: rows.map(toAdminFeedback), total: Number(totals[0]?.n ?? 0) };
}

export async function resolveSiteFeedback(id: string, resolved: boolean): Promise<AdminFeedback | null> {
  await db()
    .update(siteFeedback)
    .set({ resolvedAt: resolved ? new Date().toISOString() : null })
    .where(eq(siteFeedback.id, id));
  const rows = await db()
    .select(adminFeedbackSelection)
    .from(siteFeedback)
    .leftJoin(user, eq(user.id, siteFeedback.userId))
    .leftJoin(venues, eq(venues.id, siteFeedback.venueId))
    .where(eq(siteFeedback.id, id))
    .limit(1);
  return rows[0] ? toAdminFeedback(rows[0]) : null;
}

// ---- admin: action audit log -------------------------------------------------

export interface AdminAction {
  id: string;
  adminId: string;
  adminName: string | null;
  action: string;
  targetKind: string | null;
  targetId: string | null;
  detail: string | null;
  createdAt: string;
}

export async function createAdminAction(entry: {
  adminId: string;
  action: string;
  targetKind?: string;
  targetId?: string;
  detail?: string;
}): Promise<void> {
  await db()
    .insert(adminActions)
    .values({
      id: crypto.randomUUID(),
      adminId: entry.adminId,
      action: entry.action,
      targetKind: entry.targetKind ?? null,
      targetId: entry.targetId ?? null,
      detail: entry.detail ?? null,
      createdAt: new Date().toISOString(),
    });
}

export async function listAdminActions(opts: {
  limit: number;
  offset: number;
}): Promise<{ items: AdminAction[]; total: number }> {
  const [rows, totals] = await Promise.all([
    db()
      .select({
        id: adminActions.id,
        adminId: adminActions.adminId,
        adminName: user.displayUsername,
        action: adminActions.action,
        targetKind: adminActions.targetKind,
        targetId: adminActions.targetId,
        detail: adminActions.detail,
        createdAt: adminActions.createdAt,
      })
      .from(adminActions)
      .leftJoin(user, eq(user.id, adminActions.adminId))
      .orderBy(desc(adminActions.createdAt))
      .limit(opts.limit)
      .offset(opts.offset),
    db().select({ n: count() }).from(adminActions),
  ]);
  return {
    items: rows.map(r => ({ ...r, id: String(r.id), adminId: String(r.adminId) })),
    total: Number(totals[0]?.n ?? 0),
  };
}
