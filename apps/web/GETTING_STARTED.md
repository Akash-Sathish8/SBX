# Getting started

SBX is Snapback's sports-experience site, live at **sbx.snapbacksports.com**.

Stack: **TanStack Start** (React 19, SSR) on **Cloudflare Workers** · **D1**
(SQLite) via **Drizzle ORM** · **Better Auth** · Tailwind v4 + shadcn/ui ·
MapLibre + Protomaps venue maps (R2) · Claude-powered assistant.

## Prerequisites

- **Node 22+** and npm.
- For deploys only: access to the Snapback Cloudflare account (the
  `snapbacksports.com` zone lives there). Local dev needs **no** Cloudflare
  account — wrangler simulates D1 and R2 on disk.

## 1. Install

```bash
npm install
```

## 2. Local secrets — `.dev.vars`

Create `.dev.vars` at the repo root (gitignored, auto-loaded by the Cloudflare
vite plugin):

```ini
AUTH_SECRET=any-long-random-string      # e.g. `openssl rand -base64 32`
BETTER_AUTH_URL=http://localhost:3000

# Optional — features degrade gracefully until set:
GOOGLE_CLIENT_ID=…                      # Google sign-in button reports "not configured" without these
GOOGLE_CLIENT_SECRET=…
ANTHROPIC_API_KEY=sk-ant-…              # AI assistant returns 503 without it
```

Only the first two are needed to run the site.

> ⚠️ **Dev must run on port 3000.** Better Auth only trusts the
> `BETTER_AUTH_URL` origin — if something else holds 3000 and Vite hops to
> 3001, every sign-in/up call 403s with `INVALID_ORIGIN`. Free the port
> instead of changing the URL.

## 3. Database

```bash
npm run db:setup:local
```

Applies the Drizzle migrations (`drizzle/*.sql`) and loads the **checked-in**
seed SQL from `db/*.generated.sql` (venues, games, reviews, tips, expert
notes, stadium amenities) into wrangler's local D1.

- The schema source of truth is `src/server/db/schema.ts` (Drizzle). To change
  it: edit the schema → `npm run db:generate` → `npm run db:migrate:local`.
  Never hand-write SQL or edit `drizzle/*.sql`.
- To refresh schedule/venue data from ESPN: `npm run db:ingest`, then re-run
  `npm run db:setup:local`.
- Multi-season history: `npm run db:ingest:history` emits
  `db/seed.history-*.generated.sql` — those files are **gitignored** (they're
  large and regenerable), so they only exist where you generated them. The
  seed commands apply them automatically when present.
- ⚠️ Avoid `npm run db:seed:generate` unless you're working on the generators:
  three of them (`snapback-tips`, `jack`, `crew-citifield`) are stale and still
  emit a dropped `password_hash` column. The checked-in `db/*.generated.sql`
  files are current — use those.
- Stadium amenity intel: curate `data/venue-amenities.source.json` (facts from
  official venue A-Z guides), then `node ../../scripts/build-venue-amenities.mjs`
  validates it and regenerates `db/seed.venue-amenities.generated.sql` +
  a review rollup. Venue street addresses come from
  `npm run maps:addresses` → `public/data/venue-addresses.json` (ships with a
  normal deploy, no D1 step).

## 4. Map tiles (optional for local dev)

Venue pages render a Protomaps basemap served from R2. Without tiles the page
falls back to a caption-only location line — everything else works fine.

To get the real map locally: download the
[pmtiles CLI](https://github.com/protomaps/go-pmtiles/releases) to
`.cache/pmtiles`, then:

```bash
npm run maps:extract        # cut a North-America pmtiles from the public Protomaps build
npm run maps:upload:local   # put it in wrangler's local R2 simulator
```

To push tiles to the **production** bucket, use `npm run maps:upload:remote`
(`scripts/upload-tiles-remote.mjs`, at the repo root). It goes through the pmtiles CLI's S3
multipart upload, not wrangler — `wrangler r2 object put` rejects files over
300 MiB and the extract is ~2.4 GiB. It authenticates with an R2 API token,
which wrangler's OAuth login can't create: in the Cloudflare dashboard go to
**R2 → Manage API Tokens → Create API Token**, scope it to **Object Read &
Write** on `sbx-tiles`, and paste the two keys it shows you into `.env.local`
(gitignored; the script also accepts them from the environment):

```bash
# .env.local
AWS_ACCESS_KEY_ID=<token access key id>
AWS_SECRET_ACCESS_KEY=<token secret access key>
```

Then `npm run maps:upload:remote`. Note `.env.local` is for dev-tooling
credentials only — Worker runtime secrets still belong in `.dev.vars`.

## 5. Run

```bash
npm run dev    # http://localhost:3000
npm test       # vitest
```

## Deploy

```bash
npm run deploy   # vite build + wrangler deploy → sbx.snapbacksports.com
```

`workers.dev` and per-version preview URLs stay enabled alongside the custom
domain. A cron trigger (every 2 min, `src/server/cron.ts`) refreshes live game
scores into D1 and deploys automatically with the worker.

> **Deploys ship code + static assets only — never data.** Merging a PR and
> deploying does not touch production D1. To get schema or seed data live, run
> the remote commands after merging: `npm run db:migrate:remote` and/or
> `npm run db:seed:remote` (the seed loop also applies any
> `db/seed.history-*.generated.sql` you've generated locally). Static files in
> `public/` (e.g. `public/data/*.json`) DO go live with a normal deploy.

The app is an installable PWA: `public/sw.js` registers on production builds
only and cache-firsts static assets. If you change anything under
`public/img/`, bump `CACHE_VERSION` in `sw.js` so installed clients refetch.

First-time / currently-outstanding gates:

1. **Remote migrations** — `npm run db:migrate:remote` (migrations `0001` and
   `0002` have only been applied locally so far).
2. **Remote seed** (fresh DB only) — `npm run db:seed:remote`.
3. **Secrets** — `wrangler secret put AUTH_SECRET` (and `GOOGLE_CLIENT_ID`,
   `GOOGLE_CLIENT_SECRET`, `ANTHROPIC_API_KEY` as they become available).
   `BETTER_AUTH_URL`'s production value is already set in `wrangler.jsonc` vars.
4. **R2 for the venue map** — R2 is currently **disabled** on the Cloudflare
   account (API error 10042). Enable it in the dashboard, then:
   `wrangler r2 bucket create sbx-tiles && npm run maps:upload:remote`.
   Until then venue pages show the graceful caption-only fallback — safe to
   deploy without it.

## Repo tour

```
src/routes/            file-based routes (index, game, venue, venues, rank, rankings,
                       stadiums, near, profile, api/*)
src/components/        app components; shadcn/ui primitives in components/ui/
src/server/db/         Drizzle schema (schema.ts), relations, lazy D1 client
src/server/queries.ts  all app DB queries (relational query builder)
src/server/assistant.ts AI assistant (Claude, grounded in D1 data)
src/lib/auth.ts        Better Auth instance (+ auth.functions.ts, auth-client.ts)
scripts/               ESPN ingest + offline seed generators → db/*.generated.sql
drizzle/               generated SQL migrations (drizzle-kit)
src/styles/            Tailwind theme tokens (Snapback palette)
src/pages/*.css        legacy per-route CSS (mid-migration to Tailwind)
```

## Gotchas

- **Legacy CSS is unlayered** and beats Tailwind utilities on conflict. Bare
  element selectors in `src/pages/*.css` are guarded with
  `:where(:not([data-slot]))` so they skip shadcn portals — keep that pattern,
  and visually check new surfaces on legacy routes.
- **Passwords are PBKDF2** via `src/server/password.ts` (Workers CPU budget).
  Don't switch Better Auth back to its scrypt default.
- **Google OAuth** needs redirect URIs registered in the Google Cloud console:
  `http://localhost:3000/api/auth/callback/google` and
  `https://sbx.snapbacksports.com/api/auth/callback/google`.
