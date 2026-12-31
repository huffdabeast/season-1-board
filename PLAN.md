# Season 1 — iOS app plan

Goal: rebuild the Season 1 health board as a native-feeling iOS app that keeps every
feature and all data, **without paying for the $99 Apple Developer Program**.

## Decision: Expo (React Native + TypeScript), runnable in stock Expo Go

- This machine is Linux with no Xcode, so any native build must run in Expo's cloud (EAS).
  The free path avoids native builds entirely: the app runs inside the **stock Expo Go app**
  from the App Store, and the same code exports to an installable **PWA**.
- **SDK 58** (`expo@~58.1.5`, React Native 0.88, React 19.3). On 2026-12-31 the Expo
  versions API lists SDK 58 as the newest stable SDK (59 is beta). The App Store build of Expo Go
  runs only the newest stable SDK, so SDK 58 is the SDK it supports. When Expo ships SDK 59
  stable and Expo Go updates, run `npx expo install expo@^59 --fix` in `mobile/`.
- Only modules bundled in Expo Go are used: `react-native-svg`, `expo-secure-store`,
  `expo-clipboard`, `expo-haptics`, `@react-native-async-storage/async-storage`,
  `react-native-safe-area-context`, `expo-status-bar`, `expo-font` + `@expo-google-fonts/*`.
  No custom native code, no config plugins that require a dev client.
- Why not Capacitor: the current app is one HTML file, so a wrapper would be quick, but a wrapper still
  needs Xcode or a paid account to install, and it cannot run in Expo Go. Apple can also reject a
  thin web wrapper under App Store guideline 4.2 (minimum functionality). Expo gives
  real native UI, free installs through Expo Go, and a PWA from the same code.

## What is reused

| Piece | Reuse |
|---|---|
| Cloudflare Worker `src/worker.js` + KV `BOARD` | **Unchanged.** The app calls the same `GET/PUT /api/state`. CORS is already `*`. |
| Data shape | Identical (below). Old web app and new app can be used at the same time. |
| Scoring logic | Ported 1:1 from `public/index.html` to `mobile/src/logic/board.ts` (pure, typed). A parity test runs the **original inline JS** next to the port on random boards and checks that both give the same results. |
| Sync code (`x-board-key`) | Same code. Paste the code from the web app's Settings into the app. |
| Visual language | Same palette (dark paper, lime/orange/red), IBM Plex Sans/Mono. |

### Data shape (KV key `state`, unchanged)

```ts
{
  days: { [isoDate: "YYYY-MM-DD"]: {
    hits: { exercise, sleep, alcohol, protein, work, curfew, snacks, sweets, veggies, outdoor: boolean },
    rest: boolean, skip: boolean, holiday: boolean,
    bonus: { stretch: boolean, parents: 0..30, sister: 0..30, wife: 0..30 }
  }},
  fundHolder: string,                 // <= 80 chars
  friends: [{ name, contact }] x 3    // <= 80 / 120 chars
}
```
KV also holds `write-key`, which the Worker sets on the first PUT. The app never reads it.

Local storage on device: board copy in AsyncStorage (`season1-p3`, same key name as the web
app's localStorage). Sync code in **expo-secure-store** (iOS Keychain) on native; on web
(PWA) secure-store is unavailable, so it falls back to `localStorage` (`season1-write-key`, the
same key the web app uses, so a PWA on the same origin shares the code).

### Safety change vs. the web app (intentional)
The web app makes a random sync code on first load and PUTs right away, so a new device
**claims the board** if no owner exists. The iOS app **never makes or sends a code by itself.**
It starts view-only. Editing starts only after Ricky pastes his existing sync code and taps
"Enable editing". That tap sends one PUT to check the code, which is the same claim flow the web app uses.

**No blind overwrites** (`mobile/src/sync.ts`): the app never PUTs a board it hasn't reconciled with
the server. "Enable editing" loads the live board first. If that load fails, nothing is sent and the
code is not saved. Otherwise the server copy is kept, and only device-only data is merged in with the
web app's `mergeState`. A cached viewer copy never overrides newer edits made elsewhere. The button is
disabled until the first load finishes and while a check is running. An owner device that was offline
at launch also loads and merges before its first save. Remaining limit: the Worker has no version check,
so two devices saving in the same second can still race (same as the web app).

## Screens

Bottom tab bar (3 tabs) with safe-area handling and haptics on toggles:

1. **Today**: bank total `/ 2240`, progress bar with bank notch, status line, day header
   with prev/next, 10 core habits (weekday) / 9 (weekend or holiday) with live weights
   (orange = inflated after misses), bonuses (stretch toggle, parents/sister/wife counters),
   Rest day / Holiday / Skip token, skip tokens left.
2. **Period**: daily score chart (bars + running total line + 2240 bank line; tap a bar
   to jump to that day), legend, 28-day calendar (hit / mid / miss / skip / future / today).
3. **Crew**: Ping crew message (Copy, iOS Share sheet, one-tap Email per friend with an
   email address), Settings (sync code paste/claim, copy own code, fund holder, 3 friends).

View-only mode (no sync code): read-only UI and polling every 5 s while the app is open (same as `?watch=1`).
PWA also shows an **Add to Home Screen** banner (iOS Safari: Share → Add to Home Screen
instructions; Chrome/Android: native install prompt). It hides when already installed.

## Free install options and their limits

| Option | Cost | Needs | Limits |
|---|---|---|---|
| **Expo Go** (primary) | $0 | Expo Go app from App Store; this repo's dev server running | Phone must reach the dev server: same Wi-Fi (`npx expo start`), or `npx expo start --tunnel` from anywhere (needs `@expo/ngrok`, installed on first use). App stops working when the server stops, unless you publish an EAS Update (free Expo account; Expo Go can open updates by URL). No home-screen icon of its own. |
| **PWA** (second) | $0 | Any static host (HTTPS) | Opens from its own home-screen icon and runs without a server. iOS PWAs have no push by default, and Safari may clear storage after weeks unused (the board is on the server, so only the local copy and sync code are lost, so keep the code saved). |
| **Free Apple ID sideload** | $0 | A Mac with Xcode (or AltStore/SideStore + AltServer on a PC/Mac), plus a native build (`npx expo prebuild` + Xcode) | Signing **expires after 7 days** (re-sign weekly; AltStore can auto-refresh over Wi-Fi), max 3 sideloaded apps, no TestFlight. Not doable from this Linux box. |
| TestFlight / App Store (optional, later) | $99/yr | Apple Developer Program + Expo account | `eas.json` is ready; see below. |

### Running in Expo Go
```bash
cd mobile
npm install
npx expo start            # same Wi-Fi: scan the QR with the iPhone camera
npx expo start --tunnel   # phone on cellular / different network
```

### Hosting the PWA (not deployed by this PR)
```bash
cd mobile
npx expo export --platform web      # -> mobile/dist (static files)
```
Any of these works:
- **Cloudflare Pages** (same account, free): `npx wrangler pages deploy dist --project-name season-1-app`.
- **Same Worker as a sub-path**: copy `dist/` into `public/app/` and set `experiments.baseUrl`
  to `/app` in `app.json`. Then no CORS is needed, but it touches the live deploy, so do it on purpose.
- GitHub Pages / Netlify / Vercel: upload `dist/` (set `baseUrl` if served from a sub-path).

CORS: the Worker already returns `access-control-allow-origin: *` and allows
`content-type, x-board-key` on PUT preflight, so a PWA on any origin can read and write.
Must be HTTPS for iOS install and service worker. The API base is
`EXPO_PUBLIC_API_URL` (default `https://season-1.circular-knight.workers.dev`).

## What needs Ricky

**Now (free path):**
- Install **Expo Go** from the App Store.
- Run `npx expo start` (or `--tunnel`) on a computer, or host the PWA and add it to the home screen.
- Copy the **sync code** from the current web app (Settings → Copy sync code) and paste it in
  the app's Crew tab → Enable editing. Without it the app is view-only.
- Optional: a free Expo account, only if you want `eas update` so Expo Go works without a dev server running.

**Later (optional, paid):**
- Apple Developer Program ($99/yr), Expo account, `eas login`.
- Final **bundle ID**: currently `com.huffdabeast.season1` (**provisional**, so change it before the first
  EAS build; it cannot be changed after App Store Connect registration).
- Final app name (currently "Season 1") and icon (the current one is a simple generated mark in
  `mobile/assets/`).
- No backend secrets are needed. The sync code lives only on devices. Nothing secret is committed.

`eas.json` profiles: `development` (dev client, internal), `preview` (internal ad-hoc),
`production` (store, auto-increment build number). Not run; they need `eas login` and the paid account.

## Open questions

1. **Periods after Period 3.** Period 3 ran Oct 26 – Nov 22, 2026 and is over (today is
   Dec 31, 2026). Like the web app, the new app opens on the period's first day (Oct 26) and you can browse all 28 days.
   Old data is kept as is. Is there a Period 4? The period config is one object in
   `mobile/src/logic/config.ts` (`START`, `DAYS`, `BANK`, `MAX`, storage key). A new period
   should get a new config, and the old KV state should be archived the same way as
   `archive/period*-state-*.json`, not overwritten. Note that the live board's `days` is currently
   empty `{}`, so nothing was logged on the server for Period 3.
2. Should the PWA be hosted on the same Worker (sub-path) or on a separate Pages project?
3. Board owner reset: if the KV `write-key` is ever cleared, the first device to PUT becomes the owner.
   The app only PUTs after a user pastes a code. Keep this behavior?
4. Weekend detection: the web app finds the weekday by formatting local noon in LA time, which
   can be off by one day on devices far from US time zones. The app works it out from
   the ISO date, which gives the same results in PT and is correct everywhere.
