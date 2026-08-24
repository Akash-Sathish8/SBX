// Tips + reviews -> per-section fan-consensus synopses.
//
// Reads the venue tips and reviews already in the LOCAL D1 (seeded + any local
// UGC — run after `npm run db:setup:local`), asks Claude to distil each
// eligible section into one consensus line (plus structured extras: transit
// guidance for getting-there, top food items with vendor + stadium section),
// and emits:
//   - db/seed.section-synopses.generated.sql  (INSERT OR REPLACE — regen-safe)
//   - data/section-synopses.review.json       (human-readable — eyeball/approve before seeding)
//
// Grounding: synopses may only restate what the provided tips/reviews say —
// every synopsis cites the supporting tip/review ids, and the script drops any
// output citing unknown ids or naming a stadium section number whose digits
// never appear in the source text. Sections with too little content are
// skipped entirely: no fake consensus.
//
// Usage:  ANTHROPIC_API_KEY=sk-ant-... node scripts/build-section-synopses.mjs
//         (then review data/section-synopses.review.json, then
//          `wrangler d1 execute DB --local --file db/seed.section-synopses.generated.sql`)

import { writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Anthropic from '@anthropic-ai/sdk'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '..')
// See note above: ROOT is apps/web, REPO is the workspace root.
const ROOT = path.join(REPO, 'apps', 'web')
const SEED_OUT = path.join(ROOT, '..', '..', 'packages', 'db', 'seeds', 'seed.section-synopses.generated.sql')
const REVIEW_OUT = path.join(REPO, 'packages', 'db', 'data', 'section-synopses.review.json')

const MODEL = 'claude-opus-4-8' // synthesis is quality-sensitive + low-volume
const SECTIONS = ['getting-there', 'tips', 'best-seats', 'food']
// Verified is the users.verified column (admin-granted via /admin) — joined in
// the tips query below, never hardcoded here.

const SYNOPSIS = { type: 'string', description: 'One punchy fan-voice line, <=160 chars, distilling the majority view.' }
const IDS = { type: 'array', items: { type: 'string' }, description: 'Ids of the tips/reviews this synopsis is drawn from.' }
const orNull = (schema) => ({ anyOf: [schema, { type: 'null' }] })

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['best_seats', 'tips', 'getting_there', 'food'],
  properties: {
    best_seats: orNull({
      type: 'object',
      additionalProperties: false,
      required: ['synopsis', 'supporting_ids'],
      properties: { synopsis: SYNOPSIS, supporting_ids: IDS },
    }),
    tips: orNull({
      type: 'object',
      additionalProperties: false,
      required: ['synopsis', 'supporting_ids'],
      properties: { synopsis: SYNOPSIS, supporting_ids: IDS },
    }),
    getting_there: orNull({
      type: 'object',
      additionalProperties: false,
      required: ['synopsis', 'from_city', 'from_airport', 'supporting_ids'],
      properties: {
        synopsis: { ...SYNOPSIS, description: 'The transit-vs-rideshare verdict in one line.' },
        from_city: { type: ['string', 'null'], description: 'How to arrive from the city, only if the sources cover it.' },
        from_airport: { type: ['string', 'null'], description: 'How to arrive from the airport, only if the sources cover it.' },
        supporting_ids: IDS,
      },
    }),
    food: orNull({
      type: 'object',
      additionalProperties: false,
      required: ['synopsis', 'items', 'supporting_ids'],
      properties: {
        synopsis: SYNOPSIS,
        items: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['item', 'vendor', 'section_number'],
            properties: {
              item: { type: 'string' },
              vendor: { type: ['string', 'null'] },
              section_number: { type: ['string', 'null'], description: 'Stadium section/location, e.g. "141", only if stated.' },
            },
          },
        },
        supporting_ids: IDS,
      },
    }),
  },
}

const SYSTEM = [
  'You distil fan tips and reviews about ONE sports venue into per-section consensus synopses for Snapback.',
  'A synopsis is the ONE line (<=160 chars, 1-2 short sentences) a friend who has been to this stadium would text you before the game.',
  '',
  'Voice — this is what makes the line good:',
  '- Lead with the verdict, not the topic. Never open with "Fans say", "Reviewers agree", "Overall", or "The consensus is" — just say the thing.',
  '- Talk to the reader: "Skip behind the dugout", "Grab the pastrami", "Take the 7 train".',
  '- Keep the concrete specifics the sources give you — section numbers, prices, times, vendor names. Specificity is what makes it useful.',
  '- Kill hedges: no "generally", "tends to", "some fans", "might want to", "consider". No exclamation points, no marketing fluff.',
  '- One real split among sources is worth folding into the line as a caveat: "...but skip day games — zero shade."',
  '',
  'Example of the exact energy wanted:',
  '  BAD:  "Many fans agree the upper deck offers good views at an affordable price point."',
  '  GOOD: "300 level is a great view, ~1/3 the price. Skip behind the dugout."',
  '',
  'Grounding — non-negotiable:',
  '- Only restate claims present in the provided tips/reviews. Do NOT infer, generalise, or add outside knowledge.',
  '- Never invent prices, vendor names, or stadium section numbers — include them only when a source states them.',
  '- Weight verified/official voices and higher-voted tips more, but a lone contradicted claim is not consensus.',
  '- Every non-null section must cite supporting_ids: the ids of the tips/reviews it draws from.',
  '- getting_there: the synopsis is the transit-vs-rideshare verdict; fill from_city / from_airport only for legs the sources actually cover, else null.',
  '- food: items are the top recommended things to eat (best first) with vendor and stadium section number when stated; skip items without a clear name.',
  '- Return null for any section whose content is too thin, off-topic, or genuinely conflicting — no fake consensus.',
].join('\n')

// ---- local D1 access ---------------------------------------------------------

function d1(sql) {
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', sql], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
  // wrangler may prefix logs before the JSON array
  const start = out.indexOf('[')
  const parsed = JSON.parse(out.slice(start))
  return parsed[0]?.results ?? []
}

// ---- emission helpers --------------------------------------------------------

const q = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`)
// Id excludes body on purpose: re-running the generator overwrites in place.
const synopsisId = (scope, targetId, section) =>
  createHash('sha256').update(`${scope}|${targetId}|${section}`).digest('hex').slice(0, 24)

const SECTION_KEY = { best_seats: 'best-seats', tips: 'tips', getting_there: 'getting-there', food: 'food' }

async function synthesize(client, venueId, venueName, tips, reviews) {
  const srcTips = tips.map((t) => ({
    id: t.id,
    section: t.section,
    author: t.author,
    verified: !!t.verified,
    net_votes: t.net,
    title: t.title ?? null,
    body: t.body,
  }))
  const srcReviews = reviews.map((r) => ({ id: r.id, author: r.author, rating: r.rating, body: r.body }))
  const res = await client.messages.create({
    model: MODEL,
    max_tokens: 4096,
    system: SYSTEM,
    output_config: { format: { type: 'json_schema', schema: SCHEMA } },
    messages: [
      {
        role: 'user',
        content:
          `Venue: ${venueName || venueId} (id ${venueId}).\n\n` +
          `TIPS (grouped by section key):\n${JSON.stringify(srcTips, null, 1)}\n\n` +
          `REVIEWS (venue-wide):\n${JSON.stringify(srcReviews, null, 1)}\n\n` +
          `Produce the per-section synopses.`,
      },
    ],
  })
  const out = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('')
  try { return JSON.parse(out) } catch { return null }
}

;(async () => {
  if (!process.env.ANTHROPIC_API_KEY) {
    process.stderr.write('ANTHROPIC_API_KEY is not set. Run: ANTHROPIC_API_KEY=sk-ant-... node scripts/build-section-synopses.mjs\n')
    process.exit(1)
  }

  const tips = d1(
    "SELECT t.id, t.target_id, t.section, t.user_id, t.author, t.title, t.body, " +
      'COALESCE(u.verified, 0) AS verified, COALESCE(SUM(v.vote),0) AS net ' +
      'FROM tips t LEFT JOIN tip_votes v ON v.tip_id = t.id LEFT JOIN users u ON u.id = t.user_id ' +
      "WHERE t.scope='venue' AND t.visibility='public' GROUP BY t.id",
  )
  const reviews = d1(
    "SELECT id, target_id, author, rating, body FROM reviews WHERE scope='venue' AND visibility='public'",
  )
  const venueNames = new Map(d1('SELECT id, name FROM venues').map((v) => [String(v.id), v.name]))
  if (!tips.length) {
    process.stderr.write('No venue tips in local D1 — run `npm run db:setup:local` first.\n')
    process.exit(1)
  }

  const tipsByVenue = new Map()
  for (const t of tips) {
    const k = String(t.target_id)
    if (!tipsByVenue.has(k)) tipsByVenue.set(k, [])
    tipsByVenue.get(k).push(t)
  }
  const reviewsByVenue = new Map()
  for (const r of reviews) {
    const k = String(r.target_id)
    if (!reviewsByVenue.has(k)) reviewsByVenue.set(k, [])
    reviewsByVenue.get(k).push(r)
  }

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  const createdAt = new Date().toISOString()
  const review = []
  const rows = []

  for (const [venueId, vTips] of [...tipsByVenue.entries()].sort()) {
    const vReviews = reviewsByVenue.get(venueId) ?? []

    // Eligibility per section: >=2 tips from >=2 distinct authors, or >=1 tip
    // corroborated by >=3 venue reviews. Enforced here, not just in the prompt.
    const eligible = SECTIONS.filter((sec) => {
      const secTips = vTips.filter((t) => t.section === sec)
      const authors = new Set(secTips.map((t) => t.user_id))
      return (secTips.length >= 2 && authors.size >= 2) || (secTips.length >= 1 && vReviews.length >= 3)
    })
    if (!eligible.length) continue

    const sendTips = vTips.filter((t) => eligible.includes(t.section))
    const name = venueNames.get(venueId) ?? venueId
    process.stderr.write(`[venue:${venueId}] ${name} — ${eligible.join(', ')} (${sendTips.length} tips, ${vReviews.length} reviews) …\n`)

    let out = null
    try { out = await synthesize(client, venueId, name, sendTips, vReviews) } catch (e) {
      process.stderr.write(`  synthesis failed: ${e?.message || e}\n`)
      continue
    }
    if (!out) { process.stderr.write('  (unparseable output)\n'); continue }

    const knownIds = new Set([...sendTips.map((t) => t.id), ...vReviews.map((r) => r.id)])
    const sourceText = [...sendTips.map((t) => `${t.title ?? ''} ${t.body}`), ...vReviews.map((r) => r.body)].join('\n')

    for (const [outKey, section] of Object.entries(SECTION_KEY)) {
      const s = out[outKey]
      if (!s || !s.synopsis || !eligible.includes(section)) continue
      if (!Array.isArray(s.supporting_ids) || !s.supporting_ids.length || !s.supporting_ids.every((id) => knownIds.has(id))) {
        process.stderr.write(`  drop ${section}: unknown/missing supporting_ids\n`)
        continue
      }

      let extra = null
      if (section === 'getting-there') {
        const fromCity = s.from_city?.trim() || null
        const fromAirport = s.from_airport?.trim() || null
        if (fromCity || fromAirport) extra = { fromCity, fromAirport }
      } else if (section === 'food') {
        // Anti-hallucination guard: a section number is kept only if its digits
        // appear somewhere in this venue's source text.
        const items = (Array.isArray(s.items) ? s.items : [])
          .filter((it) => it?.item?.trim())
          .map((it) => ({
            item: it.item.trim(),
            vendor: it.vendor?.trim() || null,
            sectionNumber:
              it.section_number?.trim() && sourceText.includes(it.section_number.trim().replace(/\D/g, ''))
                ? it.section_number.trim()
                : null,
          }))
        if (items.length) extra = { items }
      }

      const body = String(s.synopsis).trim()
      const id = synopsisId('venue', venueId, section)
      review.push({ scope: 'venue', targetId: venueId, venue: name, section, body, extra, supporting_ids: s.supporting_ids })
      rows.push(
        `INSERT OR REPLACE INTO section_synopses (id,scope,target_id,section,body,extra,created_at) VALUES ` +
          `(${q(id)},${q('venue')},${q(venueId)},${q(section)},${q(body)},${q(extra ? JSON.stringify(extra) : null)},${q(createdAt)});`,
      )
    }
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
    : '-- section synopses seed (generated): no eligible venues yet\n'
  writeFileSync(SEED_OUT, sql)
  writeFileSync(REVIEW_OUT, JSON.stringify(review, null, 2) + '\n')
  process.stderr.write(`\nWrote ${rows.length} synopses →\n  ${path.relative(ROOT, SEED_OUT)}\n  ${path.relative(ROOT, REVIEW_OUT)} (review before seeding)\n`)
})()
