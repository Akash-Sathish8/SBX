import { createFileRoute } from '@tanstack/react-router'
import { getUserFromRequest } from '@/lib/auth.functions'
import { dbListVenuePlans, dbGetVenuePlan, dbCreateVenuePlan, dbUpdateVenuePlan, dbDeleteVenuePlan, type VenuePlan, type VenuePlanItem } from '../../server/queries'

const noStore = { 'Cache-Control': 'no-store' }
const isSlug = (s: any) => typeof s === 'string' && /^[a-z0-9:_-]{1,40}$/i.test(s)
// The builder's section keys — items in unknown sections are dropped, not saved.
const SECTION_KEYS = new Set(['get', 'before', 'seats', 'eat', 'moves', 'after'])
const ITEM_TEXT_MAX = 120 // mirrors the builder's clip() cap
const MAX_ITEMS = 30
const MAX_PAYLOAD = 20_000 // serialized-items ceiling; well past any real guide

const err = (error: string, status: number) => Response.json({ ok: false, error }, { status, headers: noStore })

// Guides are PRIVATE — the response only ever goes to their owner, but strip
// the internal userId anyway (same hygiene as tips/reviews).
function publicPlan(p: VenuePlan) {
  return { id: p.id, venueId: p.venueId, name: p.name, items: p.items, createdAt: p.createdAt, updatedAt: p.updatedAt }
}

const cleanName = (raw: any): string | null => {
  const name = String(raw ?? '').replace(/\s+/g, ' ').trim()
  return name.length >= 1 && name.length <= 60 ? name : null
}

// Defensive per-entry sanitize of user-supplied JSON: bad sections and empty
// texts are dropped; oversized lists/payloads are rejected outright (no silent
// truncation of whole guides).
function sanitizeItems(raw: any): VenuePlanItem[] | 'too-many' | null {
  if (!Array.isArray(raw)) return null
  if (raw.length > MAX_ITEMS) return 'too-many'
  const items: VenuePlanItem[] = []
  for (const it of raw) {
    if (!it || typeof it !== 'object') continue
    if (typeof it.section !== 'string' || !SECTION_KEYS.has(it.section)) continue
    const text = String(it.text ?? '').replace(/\s+/g, ' ').trim().slice(0, ITEM_TEXT_MAX)
    if (!text) continue
    const id = typeof it.id === 'string' && it.id.length > 0 && it.id.length <= 64 ? it.id : crypto.randomUUID()
    const out: VenuePlanItem = { id, section: it.section, text }
    if (typeof it.sourceId === 'string' && it.sourceId && it.sourceId.length <= 64) out.sourceId = it.sourceId
    if (typeof it.by === 'string' && it.by && it.by.length <= 60) out.by = it.by
    items.push(out)
  }
  if (JSON.stringify(items).length > MAX_PAYLOAD) return null
  return items
}

// All methods are auth-gated — saved guides are private, reads included.
// GET ?id= → one guide (owner-scoped) | GET [?venueId=] → the caller's list.
// POST {venueId, name, items} → create. PUT {id, name?, items?} → update own.
// DELETE ?id= → remove own, returns the refreshed list (client adopts it).
export const Route = createFileRoute('/api/venue-plans')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const user = await getUserFromRequest(request)
        if (!user) return err('Not signed in', 401)
        const url = new URL(request.url)
        const id = url.searchParams.get('id')
        if (id) {
          const plan = await dbGetVenuePlan(user.id, id)
          return plan ? Response.json({ ok: true, data: publicPlan(plan) }, { headers: noStore }) : err('Not found', 404)
        }
        const venueId = url.searchParams.get('venueId') || undefined
        const plans = await dbListVenuePlans(user.id, venueId)
        return Response.json({ ok: true, data: plans.map(publicPlan) }, { headers: noStore })
      },
      POST: async ({ request }) => {
        const user = await getUserFromRequest(request)
        if (!user) return err('Not signed in', 401)
        let body: any
        try { body = await request.json() } catch { return err('Invalid request.', 400) }
        if (!isSlug(body?.venueId)) return err('Bad request.', 400)
        const name = cleanName(body?.name)
        if (!name) return err('Name must be 1–60 characters.', 400)
        const items = sanitizeItems(body?.items)
        if (items === 'too-many') return err(`Too many items (max ${MAX_ITEMS}).`, 400)
        if (!items || items.length === 0) return err('Add at least one item.', 400)
        const plan = await dbCreateVenuePlan(user.id, body.venueId, name, items)
        return Response.json({ ok: true, data: publicPlan(plan) }, { headers: noStore })
      },
      PUT: async ({ request }) => {
        const user = await getUserFromRequest(request)
        if (!user) return err('Not signed in', 401)
        let body: any
        try { body = await request.json() } catch { return err('Invalid request.', 400) }
        const id = typeof body?.id === 'string' ? body.id : ''
        if (!id) return err('Bad request.', 400)
        const patch: { name?: string; items?: VenuePlanItem[] } = {}
        if (body?.name !== undefined) {
          const name = cleanName(body.name)
          if (!name) return err('Name must be 1–60 characters.', 400)
          patch.name = name
        }
        if (body?.items !== undefined) {
          const items = sanitizeItems(body.items)
          if (items === 'too-many') return err(`Too many items (max ${MAX_ITEMS}).`, 400)
          if (!items || items.length === 0) return err('Add at least one item.', 400)
          patch.items = items
        }
        const plan = await dbUpdateVenuePlan(user.id, id, patch)
        return plan ? Response.json({ ok: true, data: publicPlan(plan) }, { headers: noStore }) : err('Not found', 404)
      },
      DELETE: async ({ request }) => {
        const user = await getUserFromRequest(request)
        if (!user) return err('Not signed in', 401)
        const id = new URL(request.url).searchParams.get('id')
        if (id) await dbDeleteVenuePlan(user.id, id)
        const plans = await dbListVenuePlans(user.id)
        return Response.json({ ok: true, data: plans.map(publicPlan) }, { headers: noStore })
      },
    },
  },
})
