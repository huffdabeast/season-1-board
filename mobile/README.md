# Season 1 — iOS app (Expo)

The Season 1 health board rebuilt with Expo SDK 58 (React Native + TypeScript).
It runs in the **stock Expo Go app** (no $99 Apple account) and exports as an installable **PWA**.
Both use the existing Cloudflare Worker board (`../src/worker.js`) unchanged. See `../PLAN.md` for the
plan, the free install options, and open questions.

## Run on your iPhone (free, Expo Go)

```bash
cd mobile
npm install
npm start               # same Wi-Fi: scan the QR code with the iPhone camera, which opens Expo Go
npm run start:tunnel    # phone on a different network
```

The app is **view-only** until you paste your sync code. Copy it from the web board
(Settings → Copy sync code), then in the app go to **Crew → Paste sync code → Enable editing on this device**.
The code is stored in the iOS Keychain (expo-secure-store).

## PWA (free, home-screen icon, no server running)

```bash
npm run export:web      # -> dist/ (static). Host it on any HTTPS static host; see PLAN.md
```
On iPhone, open the hosted URL in Safari, then Share → **Add to Home Screen**. The app shows these steps itself.

## Checks

```bash
npm run typecheck       # tsc
npm run lint            # expo lint
npm test                # node --test: parity with original web logic, mutations, API vs real Worker code
npm run export:ios      # Hermes iOS bundle
npm run export:web      # PWA build
```

Tests never touch the live board. `scripts/mock-board-server.mjs` runs the real Worker with an
in-memory KV: `node scripts/mock-board-server.mjs 8787 seed.json some-code`, then run the app with
`EXPO_PUBLIC_API_URL=http://<lan-ip>:8787 npm start`.

## Layout

- `src/logic/config.ts`: period constants (Period 3), habits, weights, bonuses
- `src/logic/board.ts`: scoring/merge/mutations ported 1:1 from `public/index.html` (pure functions) and `buildView()`
- `src/api.ts`: `GET/PUT /api/state` (`EXPO_PUBLIC_API_URL`, default is the live Worker)
- `src/useBoard.ts`: boot, merge, debounced sync, view-only polling, claim/forget sync code
- `src/screens/*`: Today, Period (chart + calendar), Crew (ping + settings)
- `public/`: PWA template, manifest, icons, service worker (the service worker never caches `/api/*`)
- `app.json` / `eas.json`: iOS config; bundle ID `com.huffdabeast.season1` is **provisional**

## Later: TestFlight / App Store (optional, needs the $99 Apple Developer Program)

```bash
npm i -g eas-cli && eas login
eas build --platform ios --profile preview      # or production
eas submit --platform ios
```
