// Build public/data/venue-coords.json: precise stadium lat/lng for every pro
// venue (+ the team-less event/historic venues), geocoded ONCE via Nominatim
// (OSM, no key, 1 req/s policy). Powers the venue-page map pin. Each result is
// sanity-gated against the venue's CITY centroid (public/data/city-coords.json)
// — a hit more than 25 mi out falls back to the centroid with precise:false so
// a bad geocode can never place a pin in the wrong metro. Re-run after ingests:
//   node scripts/build-venue-coords.mjs   (or npm run maps:coords)
import { readFileSync, writeFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'public', 'data', 'venue-coords.json')
const CITY_COORDS = path.join(ROOT, 'public', 'data', 'city-coords.json')
const DB_DIR = path.join(ROOT, '.wrangler', 'state', 'v3', 'd1', 'miniflare-D1DatabaseObject')

// Same direct-sqlite pattern as scripts/build-city-coords.mjs.
const dbFile = execSync(`ls ${DB_DIR}/*.sqlite | grep -v metadata | head -1`).toString().trim()
const rows = JSON.parse(
  execSync(
    `sqlite3 -json "${dbFile}" "SELECT DISTINCT v.id, v.name, v.city, v.state FROM venues v JOIN venue_teams vt ON vt.venue_id=v.id WHERE vt.league IN ('mlb','nfl','nba','nhl') UNION SELECT v.id, v.name, v.city, v.state FROM venues v WHERE NOT EXISTS (SELECT 1 FROM venue_teams vt WHERE vt.venue_id=v.id)"`,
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

// Known geocoder misses — renamed/sponsor-churned stadiums. Checked by hand.
const MANUAL_OVERRIDES = {
  // 'venueId': { lat: 0, lng: 0 },
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const UA = 'sbx-venue-coords/1.0 (snapback sbx build script; akakash.sathish@gmail.com)'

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

const out = {}
let precise = 0
let fellBack = 0
let missed = 0

for (const v of rows) {
  const anchor = centroids[cityKey(v.city, v.state)] ?? null
  if (MANUAL_OVERRIDES[v.id]) {
    out[v.id] = { ...MANUAL_OVERRIDES[v.id], precise: true }
    precise++
    continue
  }
  const hit = await geocode(v.name, v.city, v.state)
  await sleep(1100) // Nominatim policy: max 1 req/s
  if (hit && (!anchor || miles(hit, anchor) <= 25)) {
    out[v.id] = { ...hit, precise: true }
    precise++
  } else if (anchor) {
    out[v.id] = { lat: anchor.lat, lng: anchor.lng, precise: false }
    fellBack++
    console.log(`~ centroid fallback: ${v.name} (${v.city}, ${v.state})${hit ? ' — geocode was too far' : ' — no geocode hit'}`)
  } else {
    missed++
    console.log(`✗ no coords: ${v.name} (${v.city}, ${v.state})`)
  }
}

writeFileSync(OUT, JSON.stringify(out))
console.log(`\nwrote ${OUT}`)
console.log(`${rows.length} venues → ${precise} precise · ${fellBack} centroid fallback · ${missed} missing`)
