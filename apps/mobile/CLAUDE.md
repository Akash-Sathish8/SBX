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
Anton/Barlow via expo-google-fonts. Bundle id `com.snapback.experiences`,
scheme `sbx` (the scheme is deliberately still `sbx` — better-auth's expo
redirects are keyed to it, so renaming it would break sign-in). Venues-focus split (2026-08): the Stadiums tab is the EVERY VENUE
explore page (↔ web src/routes/venues.tsx — dark hero + search, league tally
chips incl. CFB/CBB, conference sub-filter, sorts Top rated / Near you / A–Z;
expert scores via experienceMatch, geo via src/lib/geo.ts + expo-location);
deliberately NOT a checklist surface. The personal punch-checklist lives at
/checklist, reached from You (quick-links row, profile chips, ProfileStats
bars).

## Conventions
- **Styling is Tailwind, via NativeWind.** Every component styles with
  `className`; 52 of the 53 .tsx files do (the exception is `app/_layout.tsx`,
  which is pure navigation config). Compose with `cn()` from `src/lib/cn.ts`
  (clsx + tailwind-merge) whenever a caller's classes must beat a component's
  defaults — NativeWind resolves conflicts by CSS source order, NOT by
  className string order, so `text-[20px]` does not reliably beat a built-in
  `text-[22px]` without twMerge.
- **What stays a style prop** (~29 sites, each commented): values computed at
  runtime — a `size`/`color` prop, a safe-area inset, a measured width, a
  percentage bar fill, a data-derived hex. Static styles that a class cannot
  express live in a `StyleSheet.create` at the top of the file, never inline.
  Three recurring cases: `lineHeight` (NativeWind's `leading-*` compiles to a
  UNITLESS multiple of the font size, so a fixed pixel leading has no class —
  **do not reach for `leading-*` to pin one**), `textAlignVertical` (RN-only),
  and react-native-svg / FlashList / GestureHandlerRootView, which are not
  NativeWind interop targets. expo-image IS wrapped — import `Image` from
  `src/theme/styled.ts` to get `className` on it.
- **Tokens:** the `@theme` block of `src/global.css` is the source of truth;
  `src/theme/tokens.ts` mirrors it for the places a class cannot reach (props
  that take a colour — lucide icons, ActivityIndicator, placeholderTextColor,
  SVG fills — and react-navigation's option objects). Both transcribe the web's
  `src/styles.css` @theme; keep all three in sync. There is no
  tailwind.config.js: Tailwind v4 is CSS-first.
  - **Fonts are `--font-body*`, never `--font-sans*`.** RN needs the exact
    loaded face per weight, so there is a family token per Barlow weight. They
    are NOT called `--font-sans` because `nativewind/theme` ships an unlayered
    `:root { @media ios { --font-sans: System } }` emitted AFTER our @theme
    layer, and react-native-css flattens layers and resolves in source order —
    so `font-sans` silently compiles to the iOS system face.
  - **`metro.config.js` sets `inlineRem: 16`.** react-native-css defaults rem
    to 14, which knocks Tailwind's scales off-grid (`gap-2.5` → 8.75px). At 16
    the spacing scale is the 4px grid the design is drawn on: `p-4` = 16px.
  - Punch shadows are `shadow-punch` / `shadow-punch-lg` / `shadow-punch-brand`
    (`--shadow-*` tokens; New-Arch `boxShadow`, hard offset — never soften to
    blur). Share cards keep their own `sc-*` colour namespace: those hexes must
    match the web export pixel-for-pixel and are deliberately not app chrome.
- **Primitives first:** build UI from `src/components/ui/` (Button with
  brand/punch variants, TicketCard, StubEdge, Display/Eyebrow, Pill…) before
  hand-rolling. They take `className` (and `textClassName` on Button), not
  `style`; `Display`/`Eyebrow` take size and colour as classes rather than
  props.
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
Verify after any dependency change with `npx expo-doctor`. As of 2026-08-20 it
reports 20/21 — the dependency-validation check fails on 9 SDK-57 packages
that have drifted a patch behind (expo 57.0.14 vs 57.0.15, expo-router,
expo-constants, the image/location/sharing set). Pre-existing drift, not a
broken project; `npx expo install --check` fixes it when someone wants to.

- Simulator: `npx expo run:ios` (Metro must stay running for dev builds)
- Physical device: `npx expo run:ios --device`, Xcode Signing → **`Snapback
  Sports, LLC (V5X5XKZZ3B)`**, never a Personal Team. The paid team means no
  7-day expiry (no weekly re-run) AND it stops Xcode squatting the App ID under
  a personal Apple ID — which is exactly how `com.snapbacksports.sbx` was lost
  (see EAS below). The device must be registered: `eas device:create`.
- Typecheck: `npx tsc --noEmit`
- Dev against local backend: `EXPO_PUBLIC_API_URL=http://<lan-ip>:3000` in
  `.env.local`

## EAS
Linked to **@snapback-sports/snapback-experiences** (project id
`1336f2b6-fb4c-418c-802e-3ebffa069eac`, created 2026-08-20). The binding is
`owner` + `slug` in app.json; `extra.eas.projectId` is written by `eas init` —
never hand-edit it. Whoever runs a build needs a role on the snapback-sports
Expo org (alexlane@snapbacksports.com is Admin); `npx eas-cli@latest whoami`
lists your accounts.

`eas.json` profiles:
- `development` — dev client, internal distribution (matches the device flow above)
- `simulator` — extends development, builds an iOS simulator binary
- `preview` — internal-distribution release build
- `production` — store build, `autoIncrement` on

`cli.appVersionSource: "remote"` means **EAS owns the build number** — bump the
user-facing `version` in app.json and let EAS increment; never hand-edit build
numbers (`eas build:version:get` to read them).

Monorepo: run eas commands from `apps/mobile`. eas-cli archives from the
workspace root it finds via the root `bun.lock`, which is what lets
`packages/api` + `packages/db` resolve on the builder and carries the root
`bunfig.toml` linker pin along. The first cloud build is the thing to watch —
nothing here has been built on EAS yet.

**The bundle id is `com.snapback.experiences` as of 2026-08-20. The company
prefix is `com.snapback.`, NOT `com.snapbacksports.`** — see the team's other
identifiers, `com.snapback.sportstrivia` and `com.snapback.sportstrivia.dev`.
This app originally shipped an off-convention `com.snapbacksports.sbx`, and both
it and `com.snapbacksports.experiences` are registered to some OTHER Apple team,
so V5X5XKZZ3B is refused them ("An App ID with Identifier ... is not
available"). Apple App IDs are globally unique and cannot be transferred between
teams — the holder has to delete it, and if that holder is a free Personal Team
only Apple Developer Support can. Do not burn more time trying to reclaim
`com.snapbacksports.*`; it was never the right namespace. Nothing had shipped to
either store, so the rename cost nothing.

**Therefore: never run `expo run:ios --device` under a Personal Team again.**
Doing so before/instead of an EAS build re-squats whatever id is in app.json
under a personal Apple ID and lands you right back here. In Xcode Signing pick
`Snapback Sports, LLC (V5X5XKZZ3B)`, not a personal team. `name` is still "SBX"
— only the identifiers changed.

`submit.production` is an empty stub — the first `eas submit -p ios` prompts for
the Apple ID and App Store Connect app, and needs a paid Apple Developer
account on the Snapback team.

## Gates
- In-app sign-in needs the web repo's auth.ts expo() plugin DEPLOYED (403
  INVALID_ORIGIN otherwise). Deploys require the Snapback prod Cloudflare
  account — this machine's wrangler IS logged into it as
  alexlane@snapbacksports.com (Snapback Sports - Cloudflare Account,
  a386c378bec007dbda61de5b7a793948), verified 2026-08-20. The older note
  claiming it was Akash's personal account is wrong.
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
