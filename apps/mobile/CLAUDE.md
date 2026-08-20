# SBX App (mobile/)

**"SBX App"** is the native iOS build of SBX — a full Expo/React Native
rewrite that consumes the deployed web backend. "SBX" / "the site" refers to
the TanStack Start web app at `apps/web`; that build is untouched by work
here. This is a Bun workspace in the repo-root Turborepo (own package.json and
tsconfig; the lockfile is the root `bun.lock`). `ios/` is generated — never edit
or commit it.

## Stack
Expo SDK 57 / RN 0.86 / React 19.2.3 · expo-router 57
(Upgraded 54 -> 57 on 2026-08-19. The old SDK 54 pin existed because App Store
Expo Go "topped out at SDK 54" — no longer true, Expo Go now ships iOS clients
for 55/56/57. The upgrade was FORCED by Xcode 27: it removes Simulator.app in
favour of DeviceHub.app, and the Device Hub fix (expo/expo#46757) shipped only
in @expo/cli 56+ — it was never backported to 54 or 55, so on SDK 54 every
`expo start --ios` dies with "Can't determine id of Simulator app". Keep
expo >= 57.0.9: earlier 57 builds carry a Hermes V1 memory regression that hits
react-native-worklets / reanimated, both of which we use.
better-auth is still pinned exact at 1.6.23: 1.6.27 breaks plugin type inference.)
· expo-router (file routes in `src/app/`:
tabs Explore/Log/Stadiums/You + stack game/venue/team/rankings/feed/u/checklist,
sign-in modal) · NativeWind 5 (preview) + Tailwind v4 · TanStack Query 5 · FlashList 2 · lucide-react-native ·
Anton/Barlow via expo-google-fonts. Bundle id `com.snapbacksports.sbx`, scheme
`sbx`. Venues-focus split (2026-08): the Stadiums tab is the EVERY VENUE
explore page (↔ web src/routes/venues.tsx — dark hero + search, league tally
chips incl. CFB/CBB, conference sub-filter, sorts Top rated / Near you / A–Z;
expert scores via experienceMatch, geo via src/lib/geo.ts + expo-location);
deliberately NOT a checklist surface. The personal punch-checklist lives at
/checklist, reached from You (quick-links row, profile chips, ProfileStats
bars).

## Conventions
- **Tokens:** `src/theme/tokens.ts` is the TS source (mirrored in the `@theme`
  block of `src/global.css`; both transcribe the web's `src/styles.css` @theme
  — keep all three in sync). There is no tailwind.config.js: Tailwind v4 is
  CSS-first. The one deliberate divergence from web is fonts — RN needs the
  exact loaded face name per weight, so there is a family token per Barlow
  weight (`--font-sans-bold: 'Barlow_700Bold'`) instead of web's single stack. Punch shadows come from `src/theme/shadows.ts`
  (New-Arch `boxShadow`, hard offset — never soften to blur).
- **Primitives first:** build UI from `src/components/ui/` (Button with
  brand/punch variants, TicketCard, StubEdge, Display/Eyebrow, Pill…) before
  hand-rolling. NativeWind is wired and verified working, but NO component uses
  `className` yet — all 53 files style with objects. That is why the exported
  CSS bundle is 0B; it is not a broken pipeline.
- **Data comes from tRPC**, not REST. `src/api/trpc.ts` holds the client;
  `src/api/queries.ts` wraps it in TanStack Query hooks. `src/api/types.ts` is
  now 52 lines of types INFERRED from the router (it was 351 hand-written lines
  that drifted silently) — never hand-write a response type again.
  `@sbx/api` is a **devDependency** and must only ever be imported with
  `import type`. Dropping that keyword pulls Drizzle, the Anthropic SDK and
  `cloudflare:workers` into the Metro bundle.
- **Every fetched path is absolutized** through `absUrl()`/`cardImg()` in
  `src/api/config.ts` — the tRPC URL, `/data/*`, AND `/img/*`. Never a bare
  relative fetch.
- **Auth:** `@better-auth/expo` client (SecureStore); `apiFetch` attaches the
  session cookie explicitly — never rely on the implicit iOS cookie jar.
  Voting/writes require sign-in (the web's anon cookie is not carried over).
- **Local models:** `src/lib/myRankings.ts` / `myVisits.ts` keep the web's
  storage-key semantics (`sbx:my-rankings:v1`); signed-in writes mirror to
  `/api/rankings` / `/api/visits`, push-then-adopt sync on sign-in.
- API response types live in `src/api/types.ts`, mirrored from the web
  handlers (header comments point at each source of truth).
- **Share cards:** `src/components/share/` — scaffold.tsx is the ticket
  language (web share cards ÷ 3: 360×640 pt, captured at 1080×1920).
  ShareCardSheet shows the LIVE card scaled to fit and snapshots it with
  react-native-view-shot on Share press → expo-sharing (no copy/download
  buttons — the iOS sheet covers those). New cards: build on StoryFrame/
  Ticket/Perforation/StubFoot, keep web hex values from `SC`, trigger from
  the screen with `{sharing ? <ShareCardSheet>…</ShareCardSheet> : null}`.

## Run
This app is a Bun workspace in the repo-root Turborepo. From the repo root,
`bun dev:mobile` starts Metro; `bun dev:web` runs the web backend on :3000.

**The root `bunfig.toml` pins `linker = "hoisted"` — do not remove it.** Bun
defaults to an isolated `.bun` store in workspaces, and Metro cannot traverse
it: transitive deps (react-native-css, babel plugins) fail to resolve and the
bundle dies.

Both apps share ONE Tailwind v4 and ONE React (19.2.3, the version Expo SDK 57
sanctions in bundledNativeModules) — keep them aligned, or expo-doctor's
duplicate-native-module check fails. The root `overrides` pins
`lightningcss@1.30.1`; without it NativeWind v5 dies on `src/global.css` with
"failed to deserialize; expected an object-like struct named Specifier".
Verify after any dependency change with `npx expo-doctor` (expect 21/21).

- Simulator: `npx expo run:ios` (Metro must stay running for dev builds)
- Akash's iPhone: `npx expo run:ios --device`, Xcode Signing → Personal Team
  (free Apple ID, 7-day expiry, re-run weekly)
- Typecheck: `npx tsc --noEmit`
- Dev against local backend: `EXPO_PUBLIC_API_URL=http://<lan-ip>:3000` in
  `.env.local`

## Gates
- In-app sign-in needs the web repo's auth.ts expo() plugin DEPLOYED (403
  INVALID_ORIGIN otherwise). Deploys require the Snapback prod Cloudflare
  account — this machine's wrangler login is Akash's personal account.
- v1 deferrals: MapLibre (Apple Maps deep link instead), assistant chat,
  Google OAuth, agenda/venue-plan builders, amenities SVG bowl diagram
  (flat list shipped), review-card photos. Shipped since: all three consumer
  share cards, venue-page depth (expert notes / amenities list / field
  photos + lightbox / add-a-tip), profile editing (/edit-profile modal,
  PATCH /api/profile — invalidate ['profile'], never adopt the partial
  echo; avatar = 128px JPEG data URL ≤50k chars).
- Native-module rebuild gate (dev builds; Expo Go unaffected):
  react-native-view-shot, expo-sharing, expo-location, expo-image-picker,
  expo-image-manipulator — re-run `npx expo run:ios` after pulling.
