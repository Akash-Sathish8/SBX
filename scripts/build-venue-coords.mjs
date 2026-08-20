// Build public/data/venue-coords.json: precise stadium lat/lng for EVERY venue
// in D1 (pro + college + team-less event/historic — 632 as of the 5-year game
// backfill). Powers the venue-page map pin. Geocoder ladder per venue:
//   1. MANUAL_OVERRIDES (hand-checked; always wins)
//   2. the existing artifact, when precise and sane — INCREMENTAL: reruns only
//      re-attempt missing/imprecise venues, so a top-up costs minutes, not an
//      hour. `rm public/data/venue-coords.json` forces a full rebuild.
//   3. Nominatim (OSM, no key, 1 req/s policy)
//   4. Wikipedia article coordinates (college arenas nearly all have them)
//   5. the venue's CITY centroid (public/data/city-coords.json) with
//      precise:false — a pin in the right metro beats no map, never a wrong one.
// Every accepted hit is sanity-gated to ≤25 mi from the city centroid, and the
// run ends with a validation pass (632/632 coverage, bounds, spot checks) that
// exits nonzero on any hole. Re-run after ingests:
//   node scripts/build-venue-coords.mjs   (or npm run maps:coords)
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs'
import { execSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// Scripts live at <repo>/scripts but still read this app's data/, public/,
// .wrangler/ and .cache/ — ROOT stays pointed at apps/web on purpose.
const ROOT = path.join(REPO, 'apps', 'web')
const OUT = path.join(ROOT, 'public', 'data', 'venue-coords.json')
const CITY_COORDS = path.join(ROOT, 'public', 'data', 'city-coords.json')
const DB_DIR = path.join(ROOT, '.wrangler', 'state', 'v3', 'd1', 'miniflare-D1DatabaseObject')

// Pick the live D1 sqlite. The old `ls *.sqlite | grep -v metadata | head -1`
// had two landmines on real machines: miniflare can leave a 0-byte file
// literally named `*.sqlite` (sorts first → sqlite3 crashes), and a stale
// second DB from an earlier session can sort before the current one (→ silently
// reads 133 venues, dropping every college venue). So: skip metadata/empty
// files, require a `venues` table, take the most-recently-modified.
function pickDb() {
  const cands = readdirSync(DB_DIR)
    .filter((f) => f.endsWith('.sqlite') && !f.startsWith('metadata') && f !== '*.sqlite')
    .map((f) => path.join(DB_DIR, f))
    .filter((f) => { try { return statSync(f).size > 0 } catch { return false } })
    .filter((f) => {
      try { return execSync(`sqlite3 "${f}" "SELECT 1 FROM sqlite_master WHERE type='table' AND name='venues' LIMIT 1"`).toString().trim() === '1' } catch { return false }
    })
    .map((f) => ({ f, mtime: statSync(f).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime)
  if (!cands.length) throw new Error(`no D1 sqlite with a venues table in ${DB_DIR} — run 'npm run db:setup:local' first`)
  const chosen = cands[0].f
  const n = execSync(`sqlite3 "${chosen}" "SELECT COUNT(*) FROM venues"`).toString().trim()
  console.log(`DB: ${path.basename(chosen)} (${n} venues)`)
  return chosen
}

// Same direct-sqlite pattern as scripts/build-city-coords.mjs. Every venue, with
// a school hint (first tenant's location; college leagues sort first so shared
// buildings hint the school, which disambiguates wiki searches), a college-only
// school name (present ⟺ the venue has a college tenant → gets a 🎓 campus
// marker), and its leagues (for the report; NULL = event venue).
const dbFile = pickDb()
const rows = JSON.parse(
  execSync(
    `sqlite3 -json "${dbFile}" "SELECT v.id, v.name, v.city, v.state, (SELECT t.location FROM venue_teams vt JOIN teams t ON t.league = vt.league AND t.id = vt.team_id WHERE vt.venue_id = v.id ORDER BY vt.league LIMIT 1) AS school, (SELECT t.location FROM venue_teams vt JOIN teams t ON t.league = vt.league AND t.id = vt.team_id WHERE vt.venue_id = v.id AND vt.league IN ('college-football','college-basketball') ORDER BY vt.league, CAST(vt.team_id AS INTEGER) LIMIT 1) AS college_school, (SELECT GROUP_CONCAT(DISTINCT vt2.league) FROM venue_teams vt2 WHERE vt2.venue_id = v.id) AS leagues FROM venues v ORDER BY v.id"`,
  ).toString() || '[]',
)

// Keying MUST match src/lib/geo.ts cityKey().
const cityKey = (city, state) => `${(city || '').trim().toLowerCase()}|${(state || '').trim().toLowerCase()}`
const centroids = JSON.parse(readFileSync(CITY_COORDS, 'utf8'))

// Great-circle miles (same math as src/lib/geo.ts haversineMiles).
const rad = (d) => (d * Math.PI) / 180
function miles(a, b) {
  const R = 3958.8
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

// Known geocoder misses — renamed/sponsor-churned stadiums, or wiki picks that
// passed the 25-mi gate but hit the WRONG building (audited via the logged
// article titles). Checked by hand.
const MANUAL_OVERRIDES = {
  '1915': { lat: 37.7327, lng: -84.2882 }, // Baptist Health Arena — EKU, Richmond KY (wiki matched Rupp Arena, 23.7 mi off)
  '2062': { lat: 40.8898, lng: -73.9029 }, // Draddy Gymnasium — Manhattan College, Riverdale NY (wiki matched MSG)
  'ev-chicago-street-course': { lat: 41.8686, lng: -87.619 }, // Grant Park circuit (wiki matched Jackson Park)
}

// Hand-fixes for the 🎓 campus point (parallel to MANUAL_OVERRIDES). A value of
// `null` force-suppresses the marker (e.g. the arena IS the campus landmark, or
// the geocoder can only find a wrong satellite campus). Keyed by venue id.
const CAMPUS_OVERRIDES = {}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const UA = 'sbx-venue-coords/1.0 (snapback sbx build script; akakash.sathish@gmail.com)'

// Plausible-continent gate: anything outside North America (incl. Hawaii) is a
// geocoder hallucination, not a Snapback venue.
const inBounds = (p) => p && p.lat >= 15 && p.lat <= 60 && p.lng >= -170 && p.lng <= -50
// The basemap extract bbox (package.json maps:extract) — a precise coord outside
// it renders a pin on a blank map, so warn.
const inTiles = (p) => p.lat >= 18 && p.lat <= 55 && p.lng >= -160 && p.lng <= -60

// Nominatim free-text search; parentheticals like "Legion Field (AL)" confuse
// it, so query the clean name.
async function geocode(name, city, state) {
  const q = [name.replace(/\s*\(.*\)\s*$/, ''), city, state].filter(Boolean).join(', ')
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`
  const res = await fetch(url, { headers: { 'User-Agent': UA } })
  if (!res.ok) return null
  const j = await res.json().catch(() => null)
  const hit = Array.isArray(j) && j[0]
  if (!hit?.lat || !hit?.lon) return null
  return { lat: Math.round(Number(hit.lat) * 1e4) / 1e4, lng: Math.round(Number(hit.lon) * 1e4) / 1e4 }
}

// ---- Wikipedia coordinate fallback (ported from scripts/ingest.mjs wikiGet /
// cleanVenueName — same UA + 429-backoff etiquette). ----
const cleanVenueName = (s) => String(s ?? '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/[–—]/g, '-').trim()

async function wikiGet(url) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA } })
      if (r.ok) return await r.json()
      if (r.status === 429) { await sleep(900 * (i + 1)); continue }
      return null
    } catch { await sleep(400 * (i + 1)) }
  }
  return null
}

// Top search hits WITH their primary earth coordinates, one request.
async function wikiCoordCandidates(query) {
  if (!query) return []
  const url = `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*` +
    `&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=3&prop=coordinates&colimit=1`
  const d = await wikiGet(url)
  return Object.values(d?.query?.pages || {})
    .sort((a, b) => (a.index || 9) - (b.index || 9)) // search-rank order
    .map((p) => ({ title: p.title, c: (p.coordinates || [])[0] }))
    .filter((x) => x.c && x.c.globe === 'earth' && Number.isFinite(x.c.lat) && Number.isFinite(x.c.lon))
    .map((x) => ({ title: x.title, lat: Math.round(x.c.lat * 1e4) / 1e4, lng: Math.round(x.c.lon * 1e4) / 1e4 }))
}

// Nominatim search that returns the OSM feature TYPE alongside coords, so the
// campus ladder can insist on a `university` feature. ("North Carolina campus"
// otherwise matches a random `secondary` road 10 mi off — verified.)
async function geocodeTyped(q) {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`
  const res = await fetch(url, { headers: { 'User-Agent': UA } })
  if (!res.ok) return null
  const j = await res.json().catch(() => null)
  const hit = Array.isArray(j) && j[0]
  if (!hit?.lat || !hit?.lon) return null
  return { lat: Math.round(Number(hit.lat) * 1e4) / 1e4, lng: Math.round(Number(hit.lon) * 1e4) / 1e4, type: hit.type }
}

// Campus point for a college venue's 🎓 marker. `location` from ESPN is the
// school's short name ("North Carolina", "Kansas"), so query the university
// explicitly and REQUIRE a `university` feature (the reliable signal); the
// school's Wikipedia article coords are the fallback. Gated ≤25 mi from the
// city anchor; the ≥0.8-mi-from-venue redundancy gate is applied by the caller.
// Returns {lat,lng} or null.
async function geocodeCampus(school, city, state, anchor) {
  const gate = (p) => p && inBounds(p) && (!anchor || miles(p, anchor) <= 25)
  for (const q of [`University of ${school}, ${city}, ${state}`, `${school} University, ${city}, ${state}`]) {
    const hit = await geocodeTyped(q)
    await sleep(1100) // Nominatim 1 req/s
    if (hit?.type === 'university' && gate(hit)) return { hit: { lat: hit.lat, lng: hit.lng }, via: `nominatim "${q.split(',')[0]}"` }
  }
  const cands = await wikiCoordCandidates(`${school} university ${city}`)
  await sleep(150)
  const w = cands.find(gate)
  if (w) return { hit: { lat: w.lat, lng: w.lng }, via: `wiki "${w.title}"` }
  return { hit: null, via: null }
}

// Anchor for the 25-mile gate: the city centroid, or — for the handful of small
// college towns Open-Meteo missed (Clinton SC, Riverdale NY, …) — a one-off
// Nominatim geocode of the city itself, memoized per city.
const cityAnchorCache = new Map()
async function cityAnchor(city, state) {
  const key = cityKey(city, state)
  if (centroids[key]) return centroids[key]
  if (cityAnchorCache.has(key)) return cityAnchorCache.get(key)
  const hit = city ? await geocode('', city, state) : null
  await sleep(1100)
  const a = inBounds(hit) ? hit : null
  cityAnchorCache.set(key, a)
  console.log(a ? `+ city anchor via Nominatim: ${city}, ${state}` : `✗ no city anchor: ${city}, ${state}`)
  return a
}

// ---- main ------------------------------------------------------------------
let existing = {}
try { existing = JSON.parse(readFileSync(OUT, 'utf8')) } catch { /* first run */ }

const out = {}
const src = {} // venueId -> 'manual' | 'kept' | 'nominatim' | 'wiki' | 'fallback'
const anchors = {} // venueId -> anchor used (for validation re-check)
const counts = { manual: 0, kept: 0, nominatim: 0, wiki: 0, fallback: 0, missed: 0 }
const campusCounts = { new: 0, kept: 0, suppressed: 0, none: 0 } // 🎓 marker resolution
const checkpoint = () => writeFileSync(OUT, JSON.stringify(out))

let done = 0
for (const v of rows) {
  const anchor = await cityAnchor(v.city, v.state)
  anchors[v.id] = anchor
  const gate = (p) => inBounds(p) && (!anchor || miles(p, anchor) <= 25)

  const settle = (kind, entry, note) => {
    out[v.id] = entry
    src[v.id] = kind
    counts[kind]++
    if (note) console.log(note)
  }

  if (MANUAL_OVERRIDES[v.id]) {
    settle('manual', { ...MANUAL_OVERRIDES[v.id], precise: true })
  } else if (existing[v.id]?.precise === true && gate(existing[v.id])) {
    settle('kept', existing[v.id]) // verbatim — zero network, keeps reruns fast
  } else {
    const hit = await geocode(v.name, v.city, v.state)
    await sleep(1100) // Nominatim policy: max 1 req/s
    if (hit && gate(hit)) {
      settle('nominatim', { ...hit, precise: true })
    } else {
      // Wikipedia ladder: name + school hint first, then the bare name.
      const clean = cleanVenueName(v.name)
      let wikiHit = null
      for (const q of [`${clean} ${v.school ?? v.city ?? ''}`.trim(), clean]) {
        const cands = await wikiCoordCandidates(q)
        await sleep(150)
        wikiHit = cands.find(gate) ?? null
        if (wikiHit) break
      }
      if (wikiHit) {
        settle('wiki', { lat: wikiHit.lat, lng: wikiHit.lng, precise: true },
          `✓ wiki: ${v.name} ← "${wikiHit.title}"${anchor ? ` (${miles(wikiHit, anchor).toFixed(1)} mi from anchor)` : ''}`)
      } else if (anchor) {
        settle('fallback', { lat: anchor.lat, lng: anchor.lng, precise: false },
          `~ centroid fallback: ${v.name} (${v.city}, ${v.state})${hit ? ' — geocode was too far' : ' — no geocode hit'}`)
      } else {
        counts.missed++
        console.log(`✗ no coords: ${v.name} (${v.city}, ${v.state})`)
      }
    }
  }

  // 🎓 Campus marker — college venues only. Incremental: a prior entry that
  // already has a `campus` key (point OR null sentinel) is reused network-free,
  // so re-runs don't re-hit Nominatim for the ~500 college venues. Both gates
  // still apply: ≤25 mi from the city anchor (in geocodeCampus) and ≥0.8 mi from
  // the venue's final point (here) — a campus that's basically the arena itself
  // is redundant on the map.
  const venuePt = out[v.id]
  if (v.college_school && venuePt) {
    const school = v.college_school.trim()
    let campus, via
    if (CAMPUS_OVERRIDES[v.id] !== undefined) {
      campus = CAMPUS_OVERRIDES[v.id]; via = 'override'
    } else if (existing[v.id] && 'campus' in existing[v.id]) {
      campus = existing[v.id].campus ?? null; via = 'kept'
    } else {
      const r = await geocodeCampus(school, v.city, v.state, anchor)
      campus = r.hit; via = r.via
    }
    if (campus && miles(campus, venuePt) < 0.8) { campus = null; via = via + ' → suppressed (<0.8mi)' }
    out[v.id] = { ...venuePt, campus }
    if (campus) {
      campusCounts[via === 'kept' ? 'kept' : 'new']++
      console.log(`🎓 ${v.name} ← ${school} (${miles(campus, venuePt).toFixed(1)} mi, ${via})`)
    } else if (via && via.includes('suppressed')) {
      campusCounts.suppressed++
    } else {
      campusCounts.none++
    }
  }

  if (++done % 25 === 0) { checkpoint(); console.log(`  … ${done}/${rows.length} (checkpoint)`) }
}
checkpoint()

// ---- validation ------------------------------------------------------------
// Hard-fail spot checks: famous buildings whose true location is known.
const SPOT = {
  '1056': { name: 'Rose Bowl', lat: 34.161, lng: -118.168 },
  '3558': { name: 'Michigan Stadium', lat: 42.266, lng: -83.749 },
  '1914': { name: 'Cameron Indoor Stadium', lat: 35.997, lng: -78.942 },
  '540': { name: 'Stan Sheriff Center', lat: 21.294, lng: -157.817 },
}

let failed = false
const fail = (msg) => { failed = true; console.error('VALIDATION FAIL: ' + msg) }

const noEntry = rows.filter((v) => !out[v.id])
if (noEntry.length) fail(`${noEntry.length} venues with NO entry: ${noEntry.slice(0, 8).map((v) => `${v.id} ${v.name}`).join(' · ')}`)
for (const v of rows) {
  const e = out[v.id]
  if (!e) continue
  if (!inBounds(e)) fail(`out of bounds: ${v.id} ${v.name} (${e.lat}, ${e.lng})`)
  else if (anchors[v.id] && miles(e, anchors[v.id]) > 25) fail(`>25mi from anchor: ${v.id} ${v.name}`)
  if (inBounds(e) && !inTiles(e)) console.warn(`! outside tile bbox (blank basemap): ${v.id} ${v.name} (${e.lat}, ${e.lng})`)
}
for (const [id, s] of Object.entries(SPOT)) {
  const e = out[id]
  if (!e) fail(`spot check missing: ${s.name}`)
  else if (!e.precise) fail(`spot check imprecise: ${s.name}`)
  else if (miles(e, s) > 2.5) fail(`spot check off by ${miles(e, s).toFixed(1)} mi: ${s.name} got (${e.lat}, ${e.lng})`)
  else console.log(`✓ spot: ${s.name} (${miles(e, s).toFixed(2)} mi)`)
}

// Per-league table (a CBB+CFB building counts in both rows; no tenants = event).
const table = {}
for (const v of rows) {
  const kind = src[v.id] ?? 'missed'
  for (const lg of (v.leagues ? v.leagues.split(',') : ['event'])) {
    ;(table[lg] ??= { precise: 0, wiki: 0, fallback: 0, missed: 0 })
    table[lg][kind === 'wiki' ? 'wiki' : kind === 'fallback' ? 'fallback' : kind === 'missed' ? 'missed' : 'precise']++
  }
}
console.log('\nleague               precise  wiki  fallback  missed')
for (const [lg, t] of Object.entries(table).sort()) {
  console.log(`${lg.padEnd(20)} ${String(t.precise).padStart(7)} ${String(t.wiki).padStart(5)} ${String(t.fallback).padStart(9)} ${String(t.missed).padStart(7)}`)
}

console.log(`\nwrote ${OUT}`)
console.log(`${rows.length} venues → ${counts.manual + counts.kept + counts.nominatim} precise (${counts.kept} kept, ${counts.nominatim} new) · ${counts.wiki} wiki · ${counts.fallback} centroid fallback · ${counts.missed} missing`)
console.log(`🎓 campus: ${campusCounts.new} new · ${campusCounts.kept} kept · ${campusCounts.suppressed} suppressed (redundant) · ${campusCounts.none} none found`)
if (failed) process.exitCode = 1
