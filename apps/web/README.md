# intern-sbx

Turborepo monorepo for SBX, using Bun workspaces.

```
apps/web      TanStack Start + React 19 on Cloudflare Workers / D1  (arcade-demo-tanstack)
apps/mobile   Expo SDK 54 / React Native iOS app                    (mobile)
packages/     shared packages (empty for now)
```

## Setup

```bash
bun install
```

## Tasks

Run from the repo root — Turborepo fans each task out across every workspace
that defines it, in dependency order, and caches the results.

```bash
bun run dev          # vite dev (web) + expo start (mobile), both persistent
bun run build        # vite build
bun run test         # vitest run
bun run lint         # expo lint
bun run check-types  # tsc --noEmit in each app
```

Scope to one app with `--filter`:

```bash
bunx turbo run dev --filter=mobile
bunx turbo run build --filter=arcade-demo-tanstack
```

App-specific scripts (`db:*`, `maps:*`, `ios`, `android`, …) still live in each
app's `package.json` — run them from that directory, or via
`bunx turbo run <script> --filter=<pkg>`.

Task pipeline is defined in `turbo.json`. Cache artifacts live in `.turbo/`
(gitignored).
