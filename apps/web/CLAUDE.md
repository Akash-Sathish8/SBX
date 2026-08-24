# SBX (intern-sbx)

TanStack Start + React 19 on Cloudflare Workers, D1 (SQLite) as the system of
record. Deployed at sbx.snapbacksports.com. See AGENTS.md for skill loading.

## UI: use shadcn/ui
shadcn is our design component library. All components are vendored in
`src/components/ui/` (add more with `npx shadcn@latest add <name> -y`).
- Build new UI from shadcn primitives (Dialog, Button, Input, Select, Sheet, …),
  not hand-rolled elements. Reference conversions: `src/components/auth/AuthModal.tsx`,
  `src/components/ShareCardModal.tsx`.
- Theme tokens live in `src/styles/tailwind.css`, mapped to the Snapback palette
  (`bg-brand`, `text-ink`, `font-display`, punch shadows). The Button has a custom
  `brand` variant for the yellow CTA.
- Mid-migration gotcha: legacy per-route CSS (`src/pages/*.css`) is UNLAYERED and
  beats Tailwind utilities on conflict. Bare element selectors there are guarded
  with `:where(:not([data-slot]))` so they skip shadcn portals — keep that pattern
  if touching legacy sheets, and visually check new surfaces on legacy routes.
- Legacy pages adopt shadcn as each converts to Tailwind (page CSS file deleted).

## API: tRPC in packages/api — there is no REST
The API is a tRPC router in `packages/api` (`@sbx/api`), mounted at
`/api/trpc/$`. The 28 REST routes under `src/routes/api/` were DELETED on
2026-08-19; only two survive, both because tRPC structurally cannot serve them:
`/api/basemap` (206 Partial Content + Range headers over binary R2) and
`/api/auth/$` (Better Auth owns the subtree).

- Procedures live in `packages/api/src/routers/*.ts` and stay thin — real work
  belongs in `queries.ts`.
- Auth stays in THIS app: the mount calls `getUserFromRequest()` and injects
  `user` + `voter` into context. `packages/api` never imports Better Auth.
- A procedure returns a value, not a Response, so the anon-vote `sbx_anon`
  cookie is written via `ctx.resHeaders`. Don't lose that.
- Cache-Control is declared per procedure with `.meta({ cache })` and applied by
  `responseMeta`. A BATCH is cacheable only if every path in it is, at the
  tightest s-maxage — otherwise no-store. That is what stops a private query
  poisoning the venues cache.
- The ranked-experience dataset lives in `packages/api/src/data/` (JSON + the
  CSV it is generated from) and is served by the `experiences.list` procedure.
  It used to be a static file under `public/` that was ALSO injected into tRPC
  context — one copy, one way to read it now.
- **There is no `getJSON('/api/...')` any more.** `lib/dataCache.ts` still
  memoises, but through `cachedQuery(key, fn)` / `freshQuery(key, fn)` wrapping
  the typed client. `getJSON` survives only for genuine static assets under
  `public/data/` (venue-coords, games/*.json).

## Data: use Drizzle for D1 — it all lives in packages/db
`@sbx/db` owns the entire database: tables in `src/schema.ts` (snake_case
columns, ISO-text dates via the `isoDate` customType), relations in
`src/relations.ts`, the lazy client in `src/client.ts`, **the queries in
`src/queries.ts`**, the domain shapes those queries return (`src/types.ts`), the
drizzle-kit config, the `drizzle/` migrations, `data/` (seed inputs) and
`seeds/` (generated SQL). Use the relational query builder
(`db().query.x.findMany({ with })`) where it fits. Never hand-write raw SQL.

**Query naming is verb-first, no `db` prefix:** `list*` for collections,
`get*` for one record or a scalar/map, `create*` / `update*` / `upsert*` /
`delete*` for writes, `count*`, `search*`, plus domain verbs (`voteTip`,
`followUser`, `isFollowing`, `hasGiveawayEntry`). Keep new queries on that
pattern.

**Import the leaf subpath for values, not the barrel.** `@sbx/db` re-exports
`client.ts`, which imports `cloudflare:workers` — pulling the barrel into a
non-Worker context (vitest, Metro) breaks it. Use `@sbx/db/sql`,
`@sbx/db/types`, `@sbx/db/queries` for value imports; `import type` from the
barrel is fine because it is erased.

Migrations are clean-slate and Drizzle-owned: edit the schema, then
`bun run db:generate` (from apps/web this delegates into packages/db) and
`bun run db:migrate:local` / `:remote` (`wrangler d1 migrations apply`).
wrangler.jsonc points `migrations_dir` at `../../packages/db/drizzle`, so
d1 commands must still be run from apps/web. There is no `db/schema.sql`.
`bun run db:setup:local` = migrate + ingest + seed.

Seed GENERATORS live in the repo-root `scripts/` folder, read their inputs from
`packages/db/data/` and WRITE into `packages/db/seeds/`. They still read THIS
app's `public/`,
`.wrangler/` and `.cache/`, so each one sets `ROOT` to `apps/web` and `REPO` to
the workspace root — every path resolves from the script's own location, not the
caller's cwd, so they run from anywhere. The `db:*`/`maps:*` entries in this
app's package.json invoke them as `node ../../scripts/x.mjs` (they must stay
here: wrangler needs apps/web as its cwd for the D1 binding). They still emit
raw `INSERT OR REPLACE` SQL; that's expected, they don't query the live DB
(exception: `build-section-synopses.mjs` reads local D1 directly and joins
`users.verified`). The snapback-tips/jack/rangers generators emit
`verified = 1` for their author accounts — keep that column if you touch a
users INSERT, or re-seeding silently strips the badge.

**Seed SQL must never contain `BEGIN TRANSACTION`/`COMMIT` or `PRAGMA
foreign_keys`.** `wrangler d1 execute --remote` REJECTS both — it wraps the file
in its own transaction (and rolls back on failure), so an explicit one is an
error. Local SQLite accepts them, so a bad seed passes `db:seed:local` and only
blows up against prod. Emit `PRAGMA defer_foreign_keys = true;` and bare rows,
as `build-expert-notes.mjs` does. `build-section-synopses` and
`build-venue-amenities` had the bad form and were fixed 2026-08-20.

**`bun run db:seed:remote` IS DESTRUCTIVE — do not point it at prod.** It runs
all eleven seeds, and `seed.snapback-tips` opens with an unscoped
`DELETE FROM tips;` while `seed.generated` does `DELETE FROM venues/games/teams/
venue_teams/conferences`. Remote carries real user-generated content (2026-08-20:
444 tips vs 355 in the local seed, i.e. ~89 fan-submitted; plus 90 users, 60
reviews, 24 rankings). Seeding prod wipes it. To add NEW content remotely,
cherry-pick the specific file:
`wrangler d1 execute DB --remote --file ../../packages/db/seeds/<one>.sql`,
after checking what it DELETEs.

## Admin
`/admin` is the staff data manager (Overview / Tips / Reviews / Feedback /
Users / Curated / Activity tabs).
Access is `users.role = 'admin'` — an app-only column Better Auth ignores —
checked by `adminProcedure` in `packages/api/src/trpc/init.ts` (DB lookup per
admin call, FORBIDDEN otherwise). The page's own role check (`admin.me`) is UX
only; every procedure re-checks server-side. Rules:
- Admin procedures must NEVER declare `.meta({ cache })` — the no-store default
  in responseMeta is the cache guarantee for admin data.
- Verified badges are `users.verified`, granted from /admin (the old hardcoded
  VERIFIED_USER_IDS set is gone). Tips/reviews carry `visibility`
  ('public'|'hidden'); every public read filters it, hidden content is
  unvotable, and hiding is the reversible alternative to delete.
- Every admin mutation writes an `admin_actions` row (the Activity tab) via the
  router's audit() helper — keep that when adding admin procedures.
- `users.banned` suspends publishing: tips.add/reviews.add check
  `isUserBanned()` and refuse with FORBIDDEN; sessions and existing content are
  untouched. `admin.tips.create` posts editorial tips as `snapback-official`.
  `site_feedback.resolved_at` powers the Feedback inbox (misc.feedback is the
  submit side).
- Bootstrap/recovery is SQL, not UI: `bunx wrangler d1 execute DB --local|--remote
  --command "UPDATE users SET role = 'admin' WHERE email = '<email>'"` (from
  apps/web — d1 commands fail from anywhere else).
- Remote deploy order for the admin migration: migrate remote → `UPDATE users
  SET verified = 1 WHERE id IN ('snapback-official','jack-settleman',
  'texas-rangers')` → deploy the worker. Deploying first blanks the badges.

## Auth
Better Auth (email/password via username plugin + Google OAuth), following the
TanStack Start docs layout: instance in `src/lib/auth.ts` (exported as `auth`, a
lazy Proxy over a per-request singleton because Workers `env` isn't safe at module
load; `tanstackStartCookies()` is the LAST plugin), server helpers in
`src/lib/auth.functions.ts` (`getSession`/`ensureSession` serverFns + the
request-based `getUserFromRequest()` that `/api/*` handlers call), client in
`src/lib/auth-client.ts`. Mounted at `/api/auth/$`. Passwords are PBKDF2 via a
custom hasher in `src/server/password.ts` (Workers CPU budget — don't switch to
the scrypt default).

**better-auth is pinned EXACT `1.6.23`** (and `@better-auth/expo`), matching
apps/mobile. The old `^1.6.23` resolved to 1.7.1, whose account model wants an
`issuer` column our schema doesn't have — every email/password sign-up 500'd
with "field issuer does not exist". If that error returns, check `bun.lock` for
a `web/better-auth` override and stale copies under
`apps/web/node_modules/better-auth` (bun's hoisted linker leaves them behind;
rm -rf + reinstall).

**Local dev auth needs `.dev.vars`.** wrangler.jsonc pins `BETTER_AUTH_URL` to
prod, so localhost sign-in/sign-up fails INVALID_ORIGIN until
`apps/web/.dev.vars` (gitignored) sets `BETTER_AUTH_URL=http://localhost:3000`.
