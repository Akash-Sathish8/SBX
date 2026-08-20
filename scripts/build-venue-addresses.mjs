// Build public/data/venue-addresses.json: street address for every venue with
// a PRECISE point in public/data/venue-coords.json (Nominatim reverse geocode
// of the exact stadium coordinate). Powers the 📍 address line + copy button
// in the VenueMap caption. Deliberately a SIBLING of build-venue-coords.mjs,
// not part of it — the coords script's incremental "kept" path skips network
// for already-precise venues, which would silently skip the reverse lookup for
// nearly every venue on a rerun.
//
// Ladder per venue:
//   1. MANUAL_OVERRIDES (hand-checked; always wins)
//   2. the existing artifact (INCREMENTAL — reruns only attempt venues without
//      an address; `rm public/data/venue-addresses.json` forces a full rebuild)
//   3. Nominatim /reverse at zoom 18, sanity-gated: the returned city/borough
//      or state must match the venue's D1 record, else no address (the hero
//      already shows city/state — a missing line beats a wrong one).
// Venues with precise:false coords are skipped (their point IS the city).
//
// Usage: node scripts/build-venue-addresses.mjs   (or npm run maps:addresses)
// First full run ≈ 10 min (Nominatim 1 req/s); reruns are seconds.
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs'
import { execSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// Scripts live at <repo>/scripts but still read this app's data/, public/,
// .wrangler/ and .cache/ — ROOT stays pointed at apps/web on purpose.
const ROOT = path.join(REPO, 'apps', 'web')
const COORDS = path.join(ROOT, 'public', 'data', 'venue-coords.json')
const OUT = path.join(ROOT, 'public', 'data', 'venue-addresses.json')
const DB_DIR = path.join(ROOT, '.wrangler', 'state', 'v3', 'd1', 'miniflare-D1DatabaseObject')

// Same live-sqlite picker as build-venue-coords.mjs (skip metadata/empty files,
// require a venues table, newest mtime wins).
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
  return cands[0].f
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const UA = 'sbx-venue-addresses/1.0 (snapback sbx build script; akakash.sathish@gmail.com)'

// Hand-checked fixes for reverse-geocode misses (neighboring parcel, service
// road, …). A value of null force-suppresses the address line.
const MANUAL_OVERRIDES = {
  '208': '1 E 161st St, Bronx, NY 10451', // Yankee Stadium — reverse hit River Ave (east side of the building)
  '3798': '1265 Lombardi Ave, Green Bay, WI 54304', // Lambeau Field — reverse hit Valley View Rd
}

// US state name → USPS code, for composing "Bronx, NY 10451" when D1 stores the
// full state name and for matching Nominatim's ISO3166-2-lvl4.
const STATE_CODES = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO',
  connecticut: 'CT', delaware: 'DE', 'district of columbia': 'DC', florida: 'FL', georgia: 'GA',
  hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY',
  louisiana: 'LA', maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN',
  mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV',
  'new hampshire': 'NH', 'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY',
  'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK', oregon: 'OR',
  pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC', 'south dakota': 'SD',
  tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT', virginia: 'VA', washington: 'WA',
  'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY',
}
const norm = (s) => String(s ?? '').trim().toLowerCase()
// D1 state is a mix of full names and USPS codes; normalize both to a code.
const stateCode = (s) => {
  const n = norm(s)
  if (!n) return null
  if (n.length === 2) return n.toUpperCase()
  return STATE_CODES[n] ?? null
}

async function reverseGeocode(lat, lng) {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${lat}&lon=${lng}`
  const res = await fetch(url, { headers: { 'User-Agent': UA } })
  if (!res.ok) return null
  return await res.json().catch(() => null)
}

// Compose "1 E 161st St, Bronx, NY 10451" from Nominatim addressdetails. No
// road → no address (a bare city line adds nothing over the hero badge).
function compose(addr, dbCity, dbState) {
  if (!addr?.road) return null
  const line1 = [addr.house_number, addr.road].filter(Boolean).join(' ')
  const locality = addr.borough || addr.city || addr.town || addr.village || addr.municipality || dbCity
  const code = stateCode(addr['ISO3166-2-lvl4']?.replace(/^US-/, '') ?? addr.state) ?? stateCode(dbState)
  const tail = [code, addr.postcode].filter(Boolean).join(' ')
  return [line1, locality, tail].filter(Boolean).join(', ')
}

// Sanity gate: Nominatim's parcel must be in the venue's city (any locality
// field matches) OR at least the right state. Boroughs/suburbs make exact city
// equality too strict (Yankee Stadium: D1 "Bronx" vs city "New York").
function matchesDb(addr, dbCity, dbState) {
  const city = norm(dbCity)
  const localities = [addr.city, addr.town, addr.village, addr.borough, addr.suburb, addr.municipality, addr.county].map(norm).filter(Boolean)
  const cityOk = !!city && localities.some((l) => l.includes(city) || city.includes(l))
  const code = stateCode(dbState)
  const gotCode = stateCode(addr['ISO3166-2-lvl4']?.replace(/^US-/, '') ?? addr.state)
  const stateOk = !!code && !!gotCode && code === gotCode
  return cityOk || stateOk
}

// ---- main ------------------------------------------------------------------
const coords = JSON.parse(readFileSync(COORDS, 'utf8'))
const dbFile = pickDb()
const venues = JSON.parse(
  execSync(`sqlite3 -json "${dbFile}" "SELECT id, name, city, state FROM venues ORDER BY id"`).toString() || '[]',
)

let existing = {}
try { existing = JSON.parse(readFileSync(OUT, 'utf8')) } catch { /* first run */ }

const out = {}
const counts = { manual: 0, kept: 0, new: 0, gated: 0, miss: 0, imprecise: 0 }
const checkpoint = () => writeFileSync(OUT, JSON.stringify(out))

let done = 0
for (const v of venues) {
  const c = coords[v.id]
  if (!c?.precise) { counts.imprecise++; continue } // city-centroid pin — no street address to name

  if (MANUAL_OVERRIDES[v.id] !== undefined) {
    if (MANUAL_OVERRIDES[v.id]) { out[v.id] = { address: MANUAL_OVERRIDES[v.id] }; counts.manual++ }
  } else if (existing[v.id]?.address) {
    out[v.id] = existing[v.id] // verbatim — zero network on reruns
    counts.kept++
  } else {
    const r = await reverseGeocode(c.lat, c.lng)
    await sleep(1100) // Nominatim policy: max 1 req/s
    const addr = r?.address
    if (!addr) {
      counts.miss++
      console.log(`✗ no reverse hit: ${v.name} (${v.city}, ${v.state})`)
    } else if (!matchesDb(addr, v.city, v.state)) {
      counts.gated++
      console.log(`~ gated (wrong city/state): ${v.name} — got "${compose(addr, v.city, v.state) ?? addr.road ?? '?'}"`)
    } else {
      const address = compose(addr, v.city, v.state)
      if (address) {
        out[v.id] = { address }
        counts.new++
        console.log(`✓ ${v.name} — ${address}`)
      } else {
        counts.miss++
        console.log(`✗ no road in reverse hit: ${v.name}`)
      }
    }
  }

  if (++done % 25 === 0) { checkpoint(); console.log(`  … ${done} attempted (checkpoint)`) }
}
checkpoint()

// ---- validation ------------------------------------------------------------
// Spot checks on famous buildings whose street is known. Soft-warn only for
// misses (an absent address degrades to today's caption), hard-fail only if a
// spot-check venue got a WRONG-looking address.
const SPOT = {
  '208': { name: 'Yankee Stadium', mustMatch: /161/ },
  '3798': { name: 'Lambeau Field', mustMatch: /lombardi/i },
}
let failed = false
for (const [id, s] of Object.entries(SPOT)) {
  const a = out[id]?.address
  if (!a) console.warn(`! spot check has no address: ${s.name} (acceptable, but consider a MANUAL_OVERRIDE)`)
  else if (!s.mustMatch.test(a)) { failed = true; console.error(`VALIDATION FAIL: ${s.name} address looks wrong: "${a}"`) }
  else console.log(`✓ spot: ${s.name} — ${a}`)
}

console.log(`\nwrote ${OUT}`)
console.log(`${venues.length} venues → ${counts.manual + counts.kept + counts.new} with address (${counts.kept} kept, ${counts.new} new) · ${counts.gated} gated · ${counts.miss} no hit · ${counts.imprecise} imprecise (skipped)`)
if (failed) process.exitCode = 1
