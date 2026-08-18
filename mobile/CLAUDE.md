# SBX App (mobile/)

**"SBX App"** is the native iOS build of SBX — a full Expo/React Native
rewrite that consumes the deployed web backend. "SBX" / "the site" refers to
the TanStack Start web app one directory up; that build is untouched by work
here. This is a self-contained npm project (own package.json/lockfile/tsconfig,
NOT an npm workspace). `ios/` is generated — never edit or commit it.

## Stack
Expo SDK 54 / RN 0.81 / React 19.1 · expo-router
(Downgraded from SDK 57 — snapshot on the `mobile-sdk57` branch — so the app
runs in the App Store build of Expo Go, which tops out at SDK 54; Expo ships
SDK 55+ Expo Go only via `eas go`/TestFlight, which needs a paid Apple team.
better-auth is pinned exact at 1.6.23: 1.6.27 breaks plugin type inference.)
· expo-router (file routes in `src/app/`:
tabs Explore/Log/Stadiums/You + stack game/venue/team/rankings/feed/u/checklist,
sign-in modal) · TanStack Query 5 · FlashList 2 · lucide-react-native ·
Anton/Barlow via expo-google-fonts. Bundle id `com.snapbacksports.sbx`, scheme
`sbx`. Venues-focus split (2026-08): the Stadiums tab is the EVERY VENUE
explore page (↔ web src/routes/venues.tsx — dark hero + search, league tally
chips incl. CFB/CBB, conference sub-filter, sorts Top rated / Near you / A–Z;
expert scores via experienceMatch, geo via src/lib/geo.ts + expo-location);
deliberately NOT a checklist surface. The personal punch-checklist lives at
/checklist, reached from You (quick-links row, profile chips, ProfileStats
bars).

## Conventions
- **Tokens:** `src/theme/tokens.ts` is the TS source (mirrored in
  tailwind.config.js; both transcribe the web's `src/styles.css` @theme —
  keep all three in sync). Punch shadows come from `src/theme/shadows.ts`
  (New-Arch `boxShadow`, hard offset — never soften to blur).
- **Primitives first:** build UI from `src/components/ui/` (Button with
  brand/punch variants, TicketCard, StubEdge, Display/Eyebrow, Pill…) before
  hand-rolling. NativeWind is wired but components currently use style objects.
- **Every fetched path is absolutized** through `absUrl()`/`cardImg()` in
  `src/api/config.ts` — `/api/*`, `/data/*`, AND `/img/*`. Never a bare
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
