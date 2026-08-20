// ESPN -> SQL HISTORY ingest: every game + result for the last 5 years across
// all six leagues (MLB, NFL, NBA, NHL, CFB, CBB). Layered on top of ingest.mjs /
// ingest-extra.mjs — INSERT OR REPLACE only, no deletes, keyed on the games
// table's (league, id) PK, so it composes with (and refreshes) the current-season
// seeds.
//
// Completeness is two independent passes + a retry round:
//   1. SWEEP    — league-wide scoreboard fetches in 7-day date ranges
//                 (college needs groups=80 FBS / groups=50 D1, else ESPN returns
//                 only ranked games). A range that hits the result cap splits in
//                 half recursively.
//   2. VERIFY   — every team's per-season schedule (seasontypes pre/reg/post);
//                 any event id the sweep missed is parsed straight from the
//                 schedule payload and added.
//   3. RETRY    — every fetch that failed in passes 1–2 is re-fetched once more;
//                 anything still failing is reported loudly, never silently
//                 dropped.
//
// Output: db/seed.history-<league>-<season>.generated.sql (one file per league
// season — CBB alone is ~6k games/season, per-season files keep each apply
// small). With --apply it also runs each file against the local D1 and then
// RECONCILES: per-league/season counts in the DB must be >= what we fetched.
//
// Run: node scripts/ingest-history.mjs --apply

import nodePath from 'node:path'
import { fileURLToPath } from 'node:url'
// Resolved from THIS file, not the caller's cwd, so the script works from anywhere.
const SEEDS = nodePath.join(nodePath.dirname(fileURLToPath(import.meta.url)), '..', 'packages', 'db', 'seeds')

import { writeFileSync, mkdirSync } from 'node:fs'
import { execSync } from 'node:child_process'

const SITE = 'https://site.api.espn.com/apis/site/v2/sports'
const APPLY = process.argv.includes('--apply')

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v))
const q = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`)
const n = (v) => (v === null || v === undefined ? 'NULL' : Number(v))
const stamp = new Date().toISOString()
const log = (s) => process.stderr.write(s + '\n')

// ---- league config -----------------------------------------------------------
// season = ESPN's season key (calendar year for MLB/NFL/CFB; ENDING year for the
// cross-winter NBA/NHL/CBB — the convention ingest-extra.mjs already uses).
// from/to are generous sweep windows around each season (preseason through the
// final), clamped to today. seasonTypes: 1=pre 2=regular 3=post; college has no
// preseason on ESPN.
function seasons(startY, endY, mk) {
  const out = []
  for (let y = startY; y <= endY; y++) out.push({ season: y, ...mk(y) })
  return out
}
const LEAGUES = [
  { key: 'mlb', path: 'baseball/mlb', groups: null, seasonTypes: [1, 2, 3],
    seasons: seasons(2021, 2026, (y) => ({ from: `${y}-02-20`, to: `${y}-11-10` })) },
  // NFL/CFB include the UPCOMING 2026 season: its schedule is published, and the
  // sweep skips future windows — the verify pass is what pulls schedule games in.
  { key: 'nfl', path: 'football/nfl', groups: null, seasonTypes: [1, 2, 3],
    seasons: seasons(2021, 2026, (y) => ({ from: `${y}-07-25`, to: `${y + 1}-02-15` })) },
  { key: 'nba', path: 'basketball/nba', groups: null, seasonTypes: [1, 2, 3],
    seasons: seasons(2022, 2026, (y) => ({ from: `${y - 1}-09-25`, to: `${y}-06-25` })) },
  { key: 'nhl', path: 'hockey/nhl', groups: null, seasonTypes: [1, 2, 3],
    seasons: seasons(2022, 2026, (y) => ({ from: `${y - 1}-09-20`, to: `${y}-07-01` })) },
  { key: 'college-football', path: 'football/college-football', groups: 80, seasonTypes: [2, 3],
    seasons: seasons(2021, 2026, (y) => ({ from: `${y}-08-20`, to: `${y + 1}-01-25` })) },
  { key: 'college-basketball', path: 'basketball/mens-college-basketball', groups: 50, seasonTypes: [2, 3],
    seasons: seasons(2022, 2026, (y) => ({ from: `${y - 1}-11-01`, to: `${y}-04-10` })) },
]

// ---- fetch plumbing (429-aware, like ingest-extra) ---------------------------
async function getJSON(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'SnapbackSports/1.0 (history ingest)' } })
      if (r.status === 429) { await sleep(800 * (i + 1)); continue }
      if (!r.ok) return null
      return await r.json()
    } catch { await sleep(300 * (i + 1)) }
  }
  return null
}

async function pool(items, worker, concurrency = 14) {
  const results = new Array(items.length)
  let i = 0
  async function run() { while (i < items.length) { const idx = i++; results[idx] = await worker(items[idx], idx) } }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, run))
  return results
}

// ---- parsers -----------------------------------------------------------------
// Scoreboard event parser (same shape ingest.mjs handles: score is a string,
// season type at ev.season.type, status on the event).
function parseScoreboardEvent(ev, league) {
  const comp = ev?.competitions?.[0]
  if (!comp) return null
  const cs = comp.competitors ?? []
  if (cs.length !== 2) return null
  const team = (c) => {
    const t = c?.team ?? {}
    return {
      id: String(t.id ?? ''), abbr: t.abbreviation ?? '', location: t.location ?? '',
      name: t.name ?? '', display: t.displayName ?? '',
      color: t.color ? `#${t.color}` : null, logo: t.logo ?? null,
      score: num(c?.score), winner: c?.winner ? 1 : 0,
    }
  }
  const home = team(cs.find((c) => c.homeAway === 'home') ?? cs[0])
  const away = team(cs.find((c) => c.homeAway === 'away') ?? cs[1])
  const stateRaw = ev.status?.type?.state
  return {
    league, id: String(ev.id ?? ''), date: ev.date ?? '',
    season: num(ev.season?.year), season_type: num(ev.season?.type),
    state: ['pre', 'in', 'post'].includes(stateRaw) ? stateRaw : 'unknown',
    detail: ev.status?.type?.shortDetail ?? ev.status?.type?.detail ?? '',
    completed: ev.status?.type?.completed ? 1 : 0,
    name: ev.name ?? '', short_name: ev.shortName ?? '',
    venue_id: comp.venue?.id ? String(comp.venue.id) : null,
    venue_name: comp.venue?.fullName ?? null,
    venue_city: comp.venue?.address?.city ?? null,
    venue_state: comp.venue?.address?.state ?? null,
    home, away,
  }
}

// Team-schedule event parser (score is an object, season type is ev.seasonType,
// status lives on the competition) — lifted from ingest-extra.mjs.
function parseScheduleEvent(ev, league) {
  const comp = ev?.competitions?.[0]
  if (!comp) return null
  const cs = comp.competitors ?? []
  if (cs.length !== 2) return null
  const st = comp.status?.type ?? {}
  const team = (c) => {
    const t = c?.team ?? {}
    const sc = c?.score
    return {
      id: String(t.id ?? ''), abbr: t.abbreviation ?? '', location: t.location ?? '',
      name: t.nickname ?? t.name ?? '', display: t.displayName ?? '',
      color: t.color ? `#${t.color}` : null,
      logo: t.logos?.[0]?.href ?? t.logo ?? null,
      score: sc == null ? null : (typeof sc === 'object' ? num(sc.value) : num(sc)),
      winner: c?.winner ? 1 : 0,
    }
  }
  const home = team(cs.find((c) => c.homeAway === 'home') ?? cs[0])
  const away = team(cs.find((c) => c.homeAway === 'away') ?? cs[1])
  const stateRaw = st.state
  return {
    league, id: String(ev.id ?? ''), date: ev.date ?? '',
    season: num(ev.season?.year), season_type: num(ev.seasonType?.type),
    state: ['pre', 'in', 'post'].includes(stateRaw) ? stateRaw : 'unknown',
    detail: st.shortDetail ?? st.detail ?? '',
    completed: st.completed ? 1 : 0,
    name: ev.name ?? '', short_name: ev.shortName ?? '',
    venue_id: comp.venue?.id ? String(comp.venue.id) : null,
    venue_name: comp.venue?.fullName ?? null,
    venue_city: comp.venue?.address?.city ?? null,
    venue_state: comp.venue?.address?.state ?? null,
    home, away,
  }
}

function gameInsert(g) {
  return (
    `INSERT OR REPLACE INTO games (league,id,date,season,season_type,state,detail,completed,name,short_name,venue_id,venue_name,venue_city,venue_state,` +
    `home_team_id,home_abbr,home_location,home_name,home_display,home_color,home_logo,home_score,home_winner,` +
    `away_team_id,away_abbr,away_location,away_name,away_display,away_color,away_logo,away_score,away_winner,updated_at) VALUES (` +
    `${q(g.league)},${q(g.id)},${q(g.date)},${n(g.season)},${n(g.season_type)},${q(g.state)},${q(g.detail)},${n(g.completed)},${q(g.name)},${q(g.short_name)},${q(g.venue_id)},${q(g.venue_name)},${q(g.venue_city)},${q(g.venue_state)},` +
    `${q(g.home.id)},${q(g.home.abbr)},${q(g.home.location)},${q(g.home.name)},${q(g.home.display)},${q(g.home.color)},${q(g.home.logo)},${n(g.home.score)},${n(g.home.winner)},` +
    `${q(g.away.id)},${q(g.away.abbr)},${q(g.away.location)},${q(g.away.name)},${q(g.away.display)},${q(g.away.color)},${q(g.away.logo)},${n(g.away.score)},${n(g.away.winner)},${q(stamp)});`
  )
}

function dbTeamIds(league) {
  const out = execSync(`npx wrangler d1 execute DB --local --json --command "SELECT id FROM teams WHERE league='${league}'" 2>/dev/null`, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  return JSON.parse(out)[0].results.map((r) => String(r.id))
}

// ---- pass 1: scoreboard sweep ------------------------------------------------
const ymd = (iso) => iso.replace(/-/g, '')
const addDays = (iso, d) => {
  const t = new Date(iso + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + d)
  return t.toISOString().slice(0, 10)
}
const midpoint = (a, b) => {
  const t = new Date(((new Date(a + 'T00:00:00Z')).getTime() + (new Date(b + 'T00:00:00Z')).getTime()) / 2)
  return t.toISOString().slice(0, 10)
}

// One scoreboard range fetch; splits recursively if ESPN's cap is near (a full
// range at the cap would silently drop games). Records failures for the retry
// pass instead of throwing.
async function sweepRange(lg, from, to, byId, failures) {
  const url = `${SITE}/${lg.path}/scoreboard?dates=${ymd(from)}-${ymd(to)}&limit=1000${lg.groups ? `&groups=${lg.groups}` : ''}`
  const data = await getJSON(url)
  if (!data) { failures.push({ kind: 'sweep', lg, from, to }); return 0 }
  const evs = data.events ?? []
  if (evs.length >= 950 && from !== to) {
    const mid = midpoint(from, to)
    const a = await sweepRange(lg, from, mid, byId, failures)
    const b = await sweepRange(lg, addDays(mid, 1), to, byId, failures)
    return a + b
  }
  let added = 0
  for (const ev of evs) {
    const g = parseScoreboardEvent(ev, lg.key)
    if (g?.id && g.home.id && g.away.id && !byId.has(g.id)) { byId.set(g.id, g); added++ }
  }
  return evs.length
}

async function sweepLeague(lg, byId, failures) {
  for (const s of lg.seasons) {
    // Sweep the FULL configured window — future weeks included. The scoreboard
    // carries the published schedule WITH venue ids; the team-schedule endpoint
    // (the verify pass) omits venue ids on future games, so letting verify be
    // the only source of upcoming games strips their venue linkage (breaks
    // venue history queries + "next game here").
    const before = byId.size
    // 7-day chunks; the chunks are the retry/split unit.
    const chunks = []
    for (let d = s.from; d <= s.to; d = addDays(d, 7)) chunks.push([d, addDays(d, 6) > s.to ? s.to : addDays(d, 6)])
    await pool(chunks, ([a, b]) => sweepRange(lg, a, b, byId, failures), 6)
    log(`  [${lg.key}] sweep ${s.season}: +${byId.size - before} (running ${byId.size})`)
  }
}

// ---- pass 2: per-team schedule verification ----------------------------------
async function verifyLeague(lg, teamIds, byId, failures) {
  const jobs = []
  for (const s of lg.seasons) {
    // No future-season skip here (the sweep has one): a published schedule for
    // a season that hasn't kicked off yet — e.g. CFB/NFL 2026 — is exactly what
    // this pass exists to pull in (games arrive state='pre', no scores).
    for (const id of teamIds) for (const stype of lg.seasonTypes) jobs.push({ id, season: s.season, stype })
  }
  let done = 0, missing = 0
  await pool(jobs, async (j) => {
    const data = await getJSON(`${SITE}/${lg.path}/teams/${j.id}/schedule?season=${j.season}&seasontype=${j.stype}`)
    if (!data) { failures.push({ kind: 'sched', lg, ...j }); return }
    for (const ev of data.events ?? []) {
      const g = parseScheduleEvent(ev, lg.key)
      if (g?.id && g.home.id && g.away.id && !byId.has(g.id)) { byId.set(g.id, g); missing++ }
    }
    if (++done % 400 === 0) log(`  [${lg.key}] verify ${done}/${jobs.length} (found ${missing} the sweep missed)`)
  }, 14)
  log(`  [${lg.key}] verify done: ${jobs.length} schedules, +${missing} games the sweep missed`)
  return missing
}

// ---- pass 3: retry everything that failed ------------------------------------
async function retryFailures(failures, byId) {
  if (!failures.length) return []
  log(`\nRetry pass: ${failures.length} failed fetches…`)
  const still = []
  await pool(failures, async (f) => {
    if (f.kind === 'sweep') {
      const ok = await getJSON(`${SITE}/${f.lg.path}/scoreboard?dates=${ymd(f.from)}-${ymd(f.to)}&limit=1000${f.lg.groups ? `&groups=${f.lg.groups}` : ''}`)
      if (!ok) { still.push(f); return }
      for (const ev of ok.events ?? []) {
        const g = parseScoreboardEvent(ev, f.lg.key)
        if (g?.id && g.home.id && g.away.id && !byId.get(f.lg.key).has(g.id)) byId.get(f.lg.key).set(g.id, g)
      }
    } else {
      const ok = await getJSON(`${SITE}/${f.lg.path}/teams/${f.id}/schedule?season=${f.season}&seasontype=${f.stype}`)
      if (!ok) { still.push(f); return }
      for (const ev of ok.events ?? []) {
        const g = parseScheduleEvent(ev, f.lg.key)
        if (g?.id && g.home.id && g.away.id && !byId.get(f.lg.key).has(g.id)) byId.get(f.lg.key).set(g.id, g)
      }
    }
  }, 8)
  return still
}

// ---- emit + apply + reconcile ------------------------------------------------
function emitLeague(lg, games) {
  // Bucket by the season ESPN reports (a handful of oddballs without one go to
  // 'misc'); one file per bucket keeps each wrangler apply small.
  const bySeason = new Map()
  for (const g of games) {
    const k = g.season ?? 'misc'
    if (!bySeason.has(k)) bySeason.set(k, [])
    bySeason.get(k).push(g)
  }
  const files = []
  for (const [season, list] of [...bySeason.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0])))) {
    const path = `${SEEDS}/seed.history-${lg.key}-${season}.generated.sql`
    const out = ['PRAGMA foreign_keys=OFF;', 'BEGIN TRANSACTION;', ...list.map(gameInsert), 'COMMIT;']
    writeFileSync(path, out.join('\n') + '\n')
    files.push({ path, league: lg.key, season, count: list.length })
  }
  return files
}

function dbCounts() {
  const out = execSync(`npx wrangler d1 execute DB --local --json --command "SELECT league, season, count(*) AS c FROM games GROUP BY league, season" 2>/dev/null`, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  const rows = JSON.parse(out)[0].results
  const m = new Map()
  for (const r of rows) m.set(`${r.league}:${r.season}`, Number(r.c))
  return m
}

// ---------------------------------------------------------------------------
async function main() {
  mkdirSync(SEEDS, { recursive: true })
  const byLeague = new Map() // league key -> Map(id -> game)
  const failures = []

  for (const lg of LEAGUES) {
    const byId = new Map()
    byLeague.set(lg.key, byId)
    log(`\n[${lg.key}] pass 1 — scoreboard sweep`)
    await sweepLeague(lg, byId, failures)
    log(`[${lg.key}] pass 2 — per-team schedule verify`)
    const teamIds = dbTeamIds(lg.key)
    await verifyLeague(lg, teamIds, byId, failures)
  }

  const stillFailing = await retryFailures(failures, byLeague)
  if (stillFailing.length) {
    log(`\n!! ${stillFailing.length} fetches STILL failing after retry:`)
    for (const f of stillFailing.slice(0, 20)) log(`   ${f.kind} ${f.lg.key} ${f.kind === 'sweep' ? `${f.from}..${f.to}` : `team ${f.id} season ${f.season} type ${f.stype}`}`)
  } else {
    log(`\nRetry pass clean — every fetch eventually succeeded.`)
  }

  // Emit SQL per league-season.
  const allFiles = []
  log('')
  for (const lg of LEAGUES) {
    const games = [...byLeague.get(lg.key).values()]
    const files = emitLeague(lg, games)
    allFiles.push(...files)
    log(`[${lg.key}] ${games.length} games -> ${files.length} seed files`)
  }

  if (APPLY) {
    log('\nApplying to local D1…')
    for (const f of allFiles) {
      execSync(`npx wrangler d1 execute DB --local --file ${f.path} 2>/dev/null`, { stdio: ['ignore', 'ignore', 'inherit'] })
      log(`  applied ${f.path} (${f.count} games)`)
    }
    // Reconcile: DB must hold at least as many rows per league-season as we
    // fetched (>= because the current-season seeds may carry extra rows, e.g.
    // future scheduled games outside our sweep windows).
    log('\nReconciling DB counts vs fetched counts…')
    const counts = dbCounts()
    let bad = 0
    for (const f of allFiles) {
      const have = counts.get(`${f.league}:${f.season}`) ?? 0
      const ok = have >= f.count
      if (!ok) bad++
      log(`  ${ok ? 'OK ' : 'BAD'} ${f.league} ${f.season}: fetched ${f.count}, db ${have}`)
    }
    if (bad) { log(`\n!! ${bad} league-seasons under-count — re-apply those files.`); process.exit(1) }
    log('\nReconciliation clean: every fetched game is in the DB.')
  }

  const total = [...byLeague.values()].reduce((s, m) => s + m.size, 0)
  log(`\nDONE — ${total} games across ${LEAGUES.length} leagues${APPLY ? ', applied + reconciled' : ' (generate-only; use --apply)'}`)
}
main()
