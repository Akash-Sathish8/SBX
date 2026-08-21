// Curated in-stadium amenity intel -> venue_amenities + venue_facts seed.
//
// Deterministic validator/emitter — no network, no LLM. The AI-assisted
// curation happens upstream, editing data/venue-amenities.source.json by hand
// (compiled from official team/venue A-Z guides and concourse-map pages; facts
// only, never scraped from licensed interactive embeds). This script validates
// that file against the local D1 venue list and emits:
//   - db/seed.venue-amenities.generated.sql  (DELETE-first per venue, so
//     curation removals are regen-safe — unlike synopses, amenity rows can
//     legitimately disappear between runs)
//   - data/venue-amenities.review.json       (per-venue rollup — eyeball before seeding)
//
// Source shape (keyed by ESPN venue id):
//   {
//     "15": {
//       "venueName": "Yankee Stadium",          // human check only, warns on mismatch
//       "asOf": "2026-07-21",                   // curation date -> created_at (keeps regen byte-identical)
//       "officialMapUrl": "https://...",
//       "levels": ["Field Level (100s)", ...],  // ordered inner -> outer; index+1 = level_rank
//       "amenities": [
//         { "type": "food", "name": "Lobel's", "level": "Field Level (100s)",
//           "section": "134", "note": "...", "sourceUrl": "https://..." },
//         { "type": "gate", "name": "Gate 4" }  // level/section optional -> list-only row
//       ]
//     }
//   }
//
// Usage:  node scripts/build-venue-amenities.mjs
//         (then review data/venue-amenities.review.json, then
//          `wrangler d1 execute DB --local --file db/seed.venue-amenities.generated.sql`)

import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '..')
// See note above: ROOT is apps/web, REPO is the workspace root.
const ROOT = path.join(REPO, 'apps', 'web')
const SOURCE = path.join(REPO, 'packages', 'db', 'data', 'venue-amenities.source.json')
const SEED_OUT = path.join(ROOT, '..', '..', 'packages', 'db', 'seeds', 'seed.venue-amenities.generated.sql')
const REVIEW_OUT = path.join(REPO, 'packages', 'db', 'data', 'venue-amenities.review.json')

const TYPES = new Set(['restroom', 'charging', 'food', 'drink', 'gate', 'guest-services', 'atm', 'first-aid', 'water', 'merch', 'other'])
// Diagram gate mirrored in src/components/StadiumAmenities.tsx: a venue draws
// the schematic only with >=2 distinct levels and >=5 placed (level+section) rows.
const DIAGRAM_MIN_LEVELS = 2
const DIAGRAM_MIN_PLACED = 5

// ---- local D1 access (same pattern as build-section-synopses.mjs) -----------

function d1(sql) {
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', sql], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
  const start = out.indexOf('[')
  const parsed = JSON.parse(out.slice(start))
  return parsed[0]?.results ?? []
}

const q = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`)
// Id excludes note/sourceUrl on purpose: editing those overwrites in place.
const amenityId = (venueId, type, level, section, name) =>
  createHash('sha256').update([venueId, type, level ?? '', section ?? '', name ?? ''].join('|')).digest('hex').slice(0, 24)

const errors = []
const warnings = []

let source
try {
  source = JSON.parse(readFileSync(SOURCE, 'utf8'))
} catch (e) {
  process.stderr.write(`Cannot read ${path.relative(ROOT, SOURCE)}: ${e?.message || e}\n`)
  process.exit(1)
}

const venueNames = new Map(d1('SELECT id, name FROM venues').map((v) => [String(v.id), v.name]))

const rows = []
const review = []

for (const venueId of Object.keys(source).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) {
  const entry = source[venueId]
  const label = `[venue:${venueId}] ${entry?.venueName ?? ''}`

  if (!venueNames.has(venueId)) {
    errors.push(`${label} — unknown venue id (not in local D1; run npm run db:setup:local?)`)
    continue
  }
  const dbName = venueNames.get(venueId)
  if (entry.venueName && entry.venueName !== dbName) {
    warnings.push(`${label} — venueName "${entry.venueName}" != D1 "${dbName}" (id mix-up?)`)
  }
  if (!entry.asOf || !/^\d{4}-\d{2}-\d{2}$/.test(entry.asOf)) {
    errors.push(`${label} — missing/invalid asOf (curation date, "YYYY-MM-DD")`)
    continue
  }
  const createdAt = `${entry.asOf}T00:00:00.000Z`
  const levels = Array.isArray(entry.levels) ? entry.levels : []
  const levelRank = new Map(levels.map((l, i) => [l, i + 1]))
  const amenities = Array.isArray(entry.amenities) ? entry.amenities : []

  const seen = new Map() // id -> first row, for dupe collapse
  const venueRows = []
  const counts = { byType: {}, byLevel: {} }
  let placed = 0
  let sectionless = 0

  for (const a of amenities) {
    if (!a || !TYPES.has(a.type)) {
      errors.push(`${label} — bad type ${JSON.stringify(a?.type)} (allowed: ${[...TYPES].join(', ')})`)
      continue
    }
    if (a.level != null && !levelRank.has(a.level)) {
      errors.push(`${label} — level "${a.level}" not in declared levels [${levels.join(' | ')}]`)
      continue
    }
    if (a.section != null && String(a.section).length > 12) {
      errors.push(`${label} — section "${a.section}" longer than 12 chars (use the nearest section label, not a description)`)
      continue
    }
    const section = a.section != null ? String(a.section).trim() : null
    const id = amenityId(venueId, a.type, a.level ?? null, section, a.name ?? null)
    if (seen.has(id)) {
      warnings.push(`${label} — duplicate ${a.type}/${a.level ?? '-'}/${section ?? '-'}/${a.name ?? '-'} collapsed`)
      continue
    }
    const row = {
      id,
      type: a.type,
      name: a.name?.trim() || null,
      level: a.level ?? null,
      levelRank: a.level != null ? levelRank.get(a.level) : null,
      section,
      note: a.note?.trim() || null,
      sourceUrl: a.sourceUrl?.trim() || null,
    }
    seen.set(id, row)
    venueRows.push(row)
    counts.byType[row.type] = (counts.byType[row.type] ?? 0) + 1
    if (row.level) counts.byLevel[row.level] = (counts.byLevel[row.level] ?? 0) + 1
    if (row.level && row.section) placed += 1
    else sectionless += 1
  }

  const officialMapUrl = entry.officialMapUrl?.trim() || null
  if (officialMapUrl && !venueRows.length) {
    warnings.push(`${label} — officialMapUrl but zero amenities (intended?)`)
  }

  rows.push(`DELETE FROM venue_amenities WHERE venue_id=${q(venueId)};`)
  rows.push(`DELETE FROM venue_facts WHERE venue_id=${q(venueId)};`)
  for (const r of venueRows) {
    rows.push(
      `INSERT OR REPLACE INTO venue_amenities (id,venue_id,type,name,level,level_rank,section,note,source_url,created_at) VALUES ` +
        `(${q(r.id)},${q(venueId)},${q(r.type)},${q(r.name)},${q(r.level)},${r.levelRank ?? 'NULL'},${q(r.section)},${q(r.note)},${q(r.sourceUrl)},${q(createdAt)});`,
    )
  }
  if (officialMapUrl) {
    rows.push(`INSERT OR REPLACE INTO venue_facts (venue_id,official_map_url,created_at) VALUES (${q(venueId)},${q(officialMapUrl)},${q(createdAt)});`)
  }

  review.push({
    venueId,
    venueName: dbName,
    asOf: entry.asOf,
    officialMapUrl,
    total: venueRows.length,
    byType: counts.byType,
    byLevel: counts.byLevel,
    diagram: Object.keys(counts.byLevel).length >= DIAGRAM_MIN_LEVELS && placed >= DIAGRAM_MIN_PLACED,
    flags: {
      placed,
      listOnly: sectionless,
      thin: venueRows.length > 0 && !(Object.keys(counts.byLevel).length >= DIAGRAM_MIN_LEVELS && placed >= DIAGRAM_MIN_PLACED),
    },
  })
}

for (const w of warnings) process.stderr.write(`warn: ${w}\n`)
if (errors.length) {
  for (const e of errors) process.stderr.write(`ERROR: ${e}\n`)
  process.stderr.write(`\n${errors.length} error(s) — nothing written.\n`)
  process.exit(1)
}

// Always write the seed file (even empty) — the db:seed loops `|| exit 1` on a
// missing file.
const sql = rows.length
  // No BEGIN/COMMIT and no `PRAGMA foreign_keys`: D1's REMOTE executor rejects
  // both (`wrangler d1 execute --remote` wraps the file in its own transaction,
  // and rolls back on failure). Local SQLite accepts them, which is how this
  // silently worked for db:seed:local and broke only on prod. Match the other
  // generators — see build-expert-notes.mjs.
  ? ['PRAGMA defer_foreign_keys = true;', ...rows, ''].join('\n')
  : '-- venue amenities seed (generated): no curated venues yet\n'
writeFileSync(SEED_OUT, sql)
writeFileSync(REVIEW_OUT, JSON.stringify(review, null, 2) + '\n')
const nAmenities = review.reduce((s, v) => s + v.total, 0)
process.stderr.write(
  `\nWrote ${nAmenities} amenities across ${review.length} venues (${review.filter((v) => v.diagram).length} with diagram) →\n` +
    `  ${path.relative(ROOT, SEED_OUT)}\n  ${path.relative(ROOT, REVIEW_OUT)} (review before seeding)\n`,
)
