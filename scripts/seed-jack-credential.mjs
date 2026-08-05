// Mint a Better Auth credential row for the seeded jack-settleman account so
// Jack can actually sign in (the seed user is author-only, no password). The
// password comes from the JACK_PASSWORD env var and the PBKDF2 output goes to
// stdout — nothing secret is ever committed. Hash format must stay in lockstep
// with src/server/password.ts ("pbkdf2$<iters>$<saltB64>$<hashB64>", 100k
// iterations, SHA-256, 32-byte key).
//
// Runbook (needs wrangler auth on the CF account that owns the REMOTE sbx-db):
//   JACK_PASSWORD='<password>' node scripts/seed-jack-credential.mjs > /tmp/jack-credential.sql
//   npx wrangler d1 execute sbx-db --remote --file /tmp/jack-credential.sql
// Then verify by signing in as JackSettleman (or jack@snapbacksports.com).
// No deploy required — this is data-only.
import { randomBytes, pbkdf2Sync } from 'node:crypto'

const PBKDF2_ITER = 100_000 // matches src/server/password.ts

const password = process.env.JACK_PASSWORD
if (!password) {
  console.error('Set JACK_PASSWORD — usage: JACK_PASSWORD=... node scripts/seed-jack-credential.mjs')
  process.exit(1)
}

const salt = randomBytes(16)
const hash = pbkdf2Sync(password, salt, PBKDF2_ITER, 32, 'sha256')
const stored = `pbkdf2$${PBKDF2_ITER}$${salt.toString('base64')}$${hash.toString('base64')}`

const ts = new Date().toISOString()
const q = (s) => `'${String(s).replace(/'/g, "''")}'`
console.log(
  'INSERT OR REPLACE INTO account (id, user_id, account_id, provider_id, password, created_at, updated_at) VALUES ' +
    `('jack-settleman-credential', 'jack-settleman', 'jack-settleman', 'credential', ${q(stored)}, ${q(ts)}, ${q(ts)});`,
)
