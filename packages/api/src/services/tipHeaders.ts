// Build-a-guide tip headers (guide builder ONLY — no other surface calls this).
// Untitled fan tips land on the venue-plan builder as raw 500-char bodies that
// get hard-clipped to 120 chars; this distils each one into a one-line header
// via Claude so the quick-pick chips and share card read like plan lines.
// Titled tips are skipped — the author's own headline wins (builder behavior).
//
// Runs in the Cloudflare Workers runtime: the key is read per-request from the
// `cloudflare:workers` env (NOT process.env), same as assistant.ts. Set it with
// `npx wrangler secret put ANTHROPIC_API_KEY` (and in .dev.vars locally).

import { env } from 'cloudflare:workers';
import Anthropic from '@anthropic-ai/sdk';
import { listTips, getTipHeaders, saveTipHeaders } from '@sbx/db';

// One-shot mechanical distillation; /api/tip-headers edge-caches per venue so
// call volume stays tiny.
const MODEL = 'claude-opus-4-8';
const MAX_TIPS = 60;
const LINE_MAX = 120; // the builder's item cap — anything longer is a bad header anyway

const SYSTEM = [
  'You distil fan tips about a sports venue into one-line headers, one per tip.',
  '',
  'Rules:',
  '- One line per tip, max 12 words',
  '- Lead with the fact, not the topic',
  '- Keep specific details: section numbers, prices, vendor names',
  '- No em dashes, no ellipses, no exclamation points',
  '- No hedges: no "generally", "tends to", "might", "some fans"',
  '- Strip filler words: "I found that", "worth noting", "make sure to"',
  '- If a tip is spam or has no useful content, skip it (omit its id from the output)',
  '',
  'Voice:',
  '- Write like a friend texting you before the game',
  '- Statement of fact, not a recommendation or review',
  '- BAD: "Many fans enjoy the views from the 100 level seating area"',
  '- BAD: "Section 105 offers an excellent behind-the-plate perspective"',
  '- GOOD: "Section 105 best view behind the plate"',
  '- GOOD: "Skip the Maine lobster roll at 109, $37 and bad"',
].join('\n');

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['headers'],
  properties: {
    headers: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'line'],
        properties: {
          id: { type: 'string', description: 'The id of the tip this header is for.' },
          line: { type: 'string', description: 'The one-line header, max 12 words.' },
        },
      },
    },
  },
};

// tip id -> header line. Headers are generated ONCE per tip and persisted in
// the tip_headers table; the model only ever sees tips that don't have a saved
// row yet (new tips since the last run). Tips the model skips as spam are saved
// as '' so they aren't re-sent forever. {} when there's nothing to distil;
// throws on model failure with nothing saved yet (the route turns that into a
// no-store miss instead of pinning an empty map in the edge cache).
export async function buildTipHeaders(venueId: string): Promise<Record<string, string>> {
  const tips = (await listTips('venue', venueId)).filter(t => !t.title).slice(0, MAX_TIPS);
  if (!tips.length) return {};

  const saved = await getTipHeaders(tips.map(t => t.id));
  const missing = tips.filter(t => !(t.id in saved));

  if (missing.length) {
    const apiKey = (env as any).ANTHROPIC_API_KEY as string | undefined;
    if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not set');

    // Construct per-request (env isn't reliably populated at module-eval time in Workers).
    const client = new Anthropic({ apiKey });
    const res = await client.messages.create({
      model: MODEL,
      max_tokens: 4096,
      thinking: { type: 'disabled' }, // mechanical rewrite over short inputs — no need to think
      system: SYSTEM,
      output_config: { format: { type: 'json_schema', schema: SCHEMA } },
      messages: [
        {
          role: 'user',
          content:
            'Tips (JSON, each with its section key):\n' +
            JSON.stringify(
              missing.map(t => ({ id: t.id, section: t.section, tip: t.body })),
              null,
              1
            ) +
            '\n\nWrite the one-line header for each tip.',
        },
      ],
    });
    const text = res.content
      .filter(b => b.type === 'text')
      .map((b: any) => b.text)
      .join('');
    const parsed = JSON.parse(text);

    // Grounding guard: only accept headers for ids we actually sent.
    const known = new Set(missing.map(t => t.id));
    const fresh: Record<string, string> = {};
    for (const h of parsed?.headers ?? []) {
      const line = String(h?.line ?? '')
        .replace(/\s+/g, ' ')
        .trim();
      if (known.has(h?.id) && line && line.length <= LINE_MAX) fresh[h.id] = line;
    }
    // Persist everything we asked about: generated lines as-is, model-skipped
    // tips as '' so the next request doesn't send them again.
    await saveTipHeaders(missing.map(t => ({ tipId: t.id, header: fresh[t.id] ?? '' })));
    Object.assign(saved, fresh);
  }

  // '' rows are skip-markers, not headers — drop them from the response.
  const out: Record<string, string> = {};
  for (const [id, line] of Object.entries(saved)) if (line) out[id] = line;
  return out;
}
