# scripts/

Offline tooling for SBX: ESPN ingest, seed generators, map/tile prep.

Every script resolves paths **from its own file location**, never the caller's
cwd, so they can be run from anywhere:

- `REPO` — the workspace root
- `ROOT` — `apps/web`, because these scripts read that app's `data/`, `public/`,
  `.wrangler/` and `.cache/`
- seeds are written to `packages/db/seeds/`

They are invoked through `apps/web`'s `db:*` / `maps:*` package scripts as
`node ../../scripts/<name>.mjs`. Those entries stay in `apps/web` because the
wrangler `d1 execute` / `r2 object` commands chained after them need that
directory as their cwd to pick up the D1 and R2 bindings.

Seed output is `*.generated.sql` and regenerable. Some generators embed a
timestamp, so re-running produces different bytes with identical meaning.
