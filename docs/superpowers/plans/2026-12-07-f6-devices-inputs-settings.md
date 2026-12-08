# F6 Web App Devices, Inputs and Settings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/devices`, `/inputs` and `/settings` become §8.7, §8.8 and §8.9's pages: the Devices table grouped by room with one row open as `DeviceDetail` (live LED strip, latency sparkline, override, remove), the Inputs cards (Tempo, Pro DJ Link, Music Assistant, Home Assistant, Signals) with their down states, and the Settings form with its Backup card and restore dialog. Done when the three pages match `Devices.png`, `Inputs.png`, `State-Inputs-Down.png` and `Settings.png` on the mock, and §3.5's parity items (identify, the latency override, remove, find new lights, backup and restore) work against the real engine (§13.1, row M6). Parity needs engine M7 slice 1 only.

**Architecture:**
- **The contract, pending first.** Engine M7 is cut in two: slice 1 (the app's routes: light actions, settings, backup, `switchedOffBy`, two new `stats` fields) is built beside this plan, and slice 2 (signals and bindings) after it. Tasks 1 to 17 stand on hand-written pending types in `contract.ts` and on the mock. Task 18 moves slice 1's pending names onto the generated contract. Of F6 and slice 1, whichever lands second moves those names: if F6 lands first, slice 1's last task removes the pending names it serves. Slice 2 moves its own three (`Signal`, `SignalUse`, `/api/signals`) in the commit that serves them, whichever side of F6 it lands on, and changes nothing else of the web app's. A type test fails the build the moment the engine serves a pending name, so no move can be forgotten.
- **The mock.** `MockServer` answers every route of the contract, text bodies and file answers included. The hero's lights take the numbers `Devices.html` draws, checked against the render by a node test. One new scenario, `lights-out`, and one switch, `?served`, which makes the mock serve only what the real engine does after slice 1 (no music, no Home Assistant, no signals). The switch is the web app's: no engine build changes it. If slice 2 is on master when this branch merges master, Task 18 makes the switch serve slice 2's signals too.
- **Draw only what the server sends.** An absent key means the engine doesn't have the thing, and nothing is drawn for it; a null means it has it and it isn't set up. This is how one build serves the mock, the engine after slice 1, and every later slice without a flag.
- **Devices.** `devices-model.ts` is the pure part (groups, head facts, filter, status words, cells, the latency numbers). The page reads `GET /api/lights`, the live store's `lights`, `stats`, `running` and `attention`, and the URL (`/devices/{id}`, `?show=`). `DeviceDetail`'s strip is written from the frame store by its own writer, as the swatches are; the sparkline starts from `GET …/latency/history` and goes on with each `stats` message.
- **Inputs.** A card per input the server sends. The desktop Tempo card shares its pips, source chain and tap words with the chrome. The Signals card's values are written to the DOM by a writer on the live store, and the socket subscription is held only while the card is on screen.
- **Settings.** Every row saves itself with one `PUT` of one key and shows the server's answer: a "Saved" tick, a note when the value waits for a restart, or the server's sentence under the control. The Backup card downloads through an action and restores through a dialog that can show a refusal.

**Tech Stack:**
- Unchanged from F5: Vite 8, React 19, TypeScript 5.9 (strict), Tailwind CSS v4, Base UI, react-router 7, zustand 5, TanStack Query 5, MSW, Vitest (jsdom), Playwright with axe.
- No new dependencies. The file download is a `Blob` and a temporary `<a download>`; the restore reads the picked `File` as text.

**Spec:**
- `docs/superpowers/specs/2026-09-23-web-app-rebuild-design.md`:
  - §13.1, row M6: "Devices, Inputs, Settings (incl. backup/restore)". Done when they "Match references; all parity items in 3.5 work against the real backend".
  - §8.7 Devices, §8.8 Inputs, §8.9 Settings; §6.7's components (`DeviceRow`, `DeviceDetail`, `StatusCell`, `InputCard`, `SourceChain`, `DeckSlot`, `Spectrum`, `EntityTable`); §4.3's three route rows and its URL state; §9.1, §9.3 and §9.5 (states and attention); §10 Copy; §11.5 Tempo.
  - §12.3 "Light actions", "Settings" and "Backup and restore"; §12.4's channel table, commands, "Signals" and "Bindings"; §12.5 Mocks; §14; Appendix A.
- The renders, in the main checkout (`/home/anirudhlath/code/private/dj-ledfx/docs/design/web-app/reference/`): `Devices`, `Inputs`, `State-Inputs-Down` and `Settings` (each a `.png` and a `.html`). `State-Sheet` and `System` draw the shared vocabulary. `Phone-Tempo` is the phone's `/inputs`, built in F3. `Phone-Devices` and `Phone-Settings` are F9's (ruling 7).

**What exists** (master at `f28d27c`):
- `/devices`, `/devices/:deviceId` and `/settings` are placeholders (`web/src/app/routes.tsx:76-79`, "F6"). `/inputs` is `InputsPage` (`web/src/pages/inputs.tsx`): the phone's Tempo tab, and a placeholder on the desktop.
- `web/src/api/contract.ts` has the pending input types (`MusicInput`, `HomeAssistantInput`, `Signal`) and `PendingSchema` / `PendingPath`. `contract.test.ts` has the test that fails when the engine serves a pending name. `rest.ts` sends and reads JSON only.
- The live store keeps `stats` by light id (`web/src/api/live-store.ts`); only the stage's tooltip reads it. `LiveClient.subscribeSignals(names)` can't unsubscribe. `wantFx()` in `web/src/api/live.ts` is the model for a counted subscription.
- `web/src/chrome/`: `SourceChain`, `sourceStatuses()`, the pip writer (`usePips`), `useTempo()`, `useTapTempo()`, `usePreviewControl()`. `useServerName()` and `useSunset()` return a fixture (`HERO_CHROME`), "until F6". `web/src/live/phone-tempo.tsx` holds the tap pad's words, and `deck-slot.tsx` the solid `DeckSlot`.
- `web/src/lights/`: `LightSwatch` and `swatch-writer.ts`, one frame loop that sleeps on `frames.onNextFrame`. `web/src/stage/show.ts` has `LightState` and `lightState()`. Four places say "switched off elsewhere" (`lights/light-swatch.tsx:30`, `live/zone-detail.tsx:181`, `stage/tooltip.ts:55`, `zones/zone-view.ts:246`).
- `web/src/design/`: `Field`, `Switch`, `Slider`, `Segmented`, `Select`, `ConfirmDialog` (opened only by its own trigger), `Dialog` (needs a trigger), `Menu`, `Button`, `IconButton`, `Chip`, `Tag`, `ProgressBar` with `writeProgress()`, `Announcer` / `useAnnounce()`. `web/src/zones/use-throttled-value.ts` sends a dragged value at most once each 100 ms.
- `actions.ts` has `setPreviewOnly()` on the old `PUT /api/config` and `findLights()` on the old `POST /api/devices/scan`; `queries.integrations()` reads `/api/config`. §12.3 leaves `/config` to the old UI until F11.
- The mock (`web/src/api/mocks/`): 14 scenarios, `?still`, `?protocol=1` (`asEngineM1`), route groups `servedRoutes()`, `m2Routes()`, `m3Routes()` and `pendingRoutes()`. Its lights carry one latency per protocol, `sendFps` 0 or 60, no MAC and no firmware. `stats` goes out every second, under `?still` too.
- The engine today serves none of §12.3's light actions, `/api/settings`, `/api/backup` or `/api/signals`, and answers a socket action it doesn't know with `{ channel: 'error', id, detail: 'Unknown action: …' }`.

**Execution:** in a new worktree, `~/code/.worktrees/dj-ledfx/web-f6`, on branch `feature/web-f6-devices-inputs-settings`, from `origin/master` (Before Task 1), by subagent-driven development: a fresh implementer for each task, who sees only that task's text and this plan's Global Constraints, rulings and "Differences from the renders", then a reviewer.
- Tasks 1 to 17 run in order and leave a green gate on pending types and the mock. **The build stops after Task 17** to see whether engine M7 slice 1 is on master. With it there, Tasks 18 to 20 run. Without it the owner chooses: wait, or land F6 first on the pending names (the section after Task 17 says how). Task 20 opens the PR and never merges it.
- Every finding a review raises is fixed, Minor ones included.
- F6 has no real-light step. What to try on real lights is the owner's checklist, after both merges and a deploy.

**How to read the code.**
- Steps give each function's signature, each test's name and assertions, and the values the spec or a ruling pins. The bodies are the builder's.
- Three kinds of file are never written by hand: `web/src/api/generated/*` (`npm run api:types`), `web/src/design/live-numbers.ts` (`npm run design:numbers`), and the screenshot baselines under `web/e2e/*-snapshots/`, which Playwright records after a comparison by eye (Task 17).
- Tests name the demo home's lights, rooms and looks by their `home.json` and `looks.json` ids, and take a name from the fixtures (`lightOf(state, 'tube').name`, `lookName('goodnight')`, `roomName('living')`; `state` is what `seedRest()` or `buildScenario()` returns). No task types one.

---

## Global Constraints

Every task's requirements include this section. Quotes are the spec's or CLAUDE.md's own words.

**Source of truth**
- CLAUDE.md, "Web App Design": "The Claude Design handoff is the only source of design truth. Don't work from memory, a summary or an earlier conversation." "Behaviour, structure, data contract and copy: the web app spec. Look and layout: the reference renders." "Use `tokens.css`, `icons.ts`, `looks.json` and `home.json` as they are: import them, or copy them byte for byte with a test that fails when the copy differs. Never retype a token, colour, size, icon path or look description, and never restate design values in docs or in this file."
- "Before each web app task, re-read the spec sections and look at the renders that the task names." Each task's Step 1 names them. View each PNG once per task and write down what you see. "Each render's HTML sits beside its PNG … Where the app and a render differ, its markup settles what the picture can't: a font run, a colour, what a state leaves out."
- "The renders are not in git. They live in the main checkout." They are read there, read-only, and never copied into a worktree or a commit.
- A design value is a token utility first, a Tailwind spacing class second, a generated number (`LIVE_SPEC`, `LIVE_RENDER`) third. Only then is it an arbitrary value, with a comment naming the render it comes from. This plan gives no size, colour or spacing: they are read from the render the task names.
- Copy is the spec's (§8.7 to §8.9, §9, §10) and, where the spec has none, the render's own words, read from its HTML. Where this plan gives a sentence, a ruling wrote it because neither has one.
- Generated files are never edited by hand: `web/src/api/generated/schema.d.ts` and `openapi.json`, `web/src/design/live-numbers.ts`.

**Public repo**
- No LAN addresses, MAC addresses, real light or room names, SSIDs, AI model names, or the home's location, in code, tests, fixtures, commit messages or the PR. Use the handoff's demo data (`home.json`, `looks.json`) by its ids, `127.0.0.1`, and `test-lamp`.
- The renders print LAN-style addresses and a MAC for the demo home. They are never copied: the mock's addresses stay `fixtures.ts`' own, and its one MAC is ruling 30's.
- Commit messages carry no attribution trailer, and no address at all.

**Nothing real**
- Nothing in the build reaches a real light or the deployed engine. Mocks only: no dev server pointed at the real engine, no request to it, no `docker` command. Never start, stop or rebuild `dj-ledfx-app-1`, and never run the real engine. `--demo` is not lamp-safe.

**Tooling**
- uv only (`uv run …`, `uv sync --extra web`); npm in `web/`.
- TDD: each test is written first and seen to fail, for the reason the step names.
- **A task's gate:** `cd web && npx vitest run <the task's test files> && npx tsc -b && npm run lint`. Every task ends with it green.
- **The full gate** runs in Tasks 17, 18 and 20: `npm run api:check`, `npm test`, `npm run lint`, `npx tsc -b`, `npm run build`, then `npm run e2e` after the port check. Its baselines are measured in Before Task 1. Master's last full run was Vitest 1351 tests in 116 files, e2e 182 passed and 120 skipped, and a build of 302.0 KB of gzipped JS against §14's 400 KB.
- e2e uses fixed ports (4174 and 4175). Wait for them to be free before every run, with the loop in Before Task 1.

**Web app rules (CLAUDE.md, Code Style and Gotchas)**
- A `.tsx` file exports only components; hooks and helpers live in `.ts` files. The React Compiler lint rules apply.
- `cx()` joins classes and doesn't merge them: never pass two classes that set one property.
- A component never calls `fetch`, `api.*` or the socket. A control calls `actions.ts`, which writes the server's answer into the cache or the store and rejects with `ApiError`. A failure is said aloud with `failureText(action, error)` through `useAnnounce()`, or shown under its control where a ruling says so.
- One status region: the announcer's. No page adds a second `role="status"` (`hold.test.tsx` finds the announcer by that role).
- The live store is read a slice at a time (`useLive`, `useLiveShallow`, `useLiveBy`). §7.5's "No React state per frame": anything that moves many times a second (the LED strip, the pips, a signal's value) is written to the DOM by a writer, never through React state. A dragged value is sent through `useThrottledValue()`.
- §8.9: "Changes save on blur/toggle with an inline "Saved" tick; invalid values show inline errors, never toasts."
- §9.1: "Offline and switched-off lights keep their zone membership and rejoin by themselves. The app never turns a switched-off light on."

---

## Decisions already made

Each is a gap the spec or the handoff leaves that a builder could settle. The numbers are the planning notes' own, so they aren't in order: the three marked **[owner]** come first, because the pull request puts them in front of the owner. The owner checks the rest in review.

**For the owner**

- **7. On the phone, Devices and Settings are the desktop pages reflowed, and Inputs stays the Tempo tab.** **[owner]** The handoff draws `Phone-Devices` and `Phone-Settings`, and F6 doesn't build them. Below the phone breakpoint `/devices` is the same table inside a frame that scrolls sideways, and `/settings` is the same form in one column. Both are usable and pass axe at 320 and 390 px, and neither gets a phone screenshot baseline. `/inputs` on the phone stays F3's Tempo tab (`Phone-Tempo`). *Why:* §13.1 gives "phone layouts for every screen" to M9, the owner ruled the same for the Looks library (F5 ruling 1), and both phone renders lead into screens that don't exist yet: `Phone-Devices`' rows open F7's map, and `Phone-Settings` drills into pages no render draws. *Cost:* Looks, Devices and Settings are plain on the phone until F9.
- **9. Three controls the handoff draws are left out, because nothing draws what they open.** **[owner]** "+ Choose entities" (the Home Assistant card), "Token…" (Settings, the Home Assistant row) and the other choices of the Music Assistant card's group select. Each opens a picker or a dialog that no render and no spec section describes, and each belongs to an engine slice after this round. The group is printed as text where the select is drawn. *Why:* a button that opens something invented is worse than no button, and F3 decision 14 did the same with `retry`. *Cost:* until their slices, the entities, the token and the group are set in the engine's own configuration. On the real engine this round the two cards aren't drawn at all (ruling 8).
- **15. Location is three fields: Place, Latitude and Longitude.** **[owner]** `Settings.png` draws one field, "Place". §8.9 itself says "place + lat/lon", the engine needs the two numbers for the sun, and nothing turns a place name into coordinates: `PUT /home` takes `location { name, lat, lon, confirmed }`. Saving sets `confirmed`. *Why:* one field can't carry what the sun needs. *Cost:* the row is taller than the render's, and the coordinates are typed by hand.

**The rest**

- **1. The sparkline's 60 seconds are served.** `GET /lights/{id}/latency/history` gives the last 60 samples when a row opens, and the page goes on from there with each `stats` message's `measured_ms`. The line is the measured latency, so an override doesn't flatten it. A sample is null only while the light is offline: one that's switched off and still answers has samples. The engine keeps the history in memory, so after an engine start the answer is short or empty, and the line grows from whatever came. An engine without the route gets no sparkline. *Why:* a row is usually opened within a minute of loading, a reload and a second device show the same picture, and a `?still` baseline can't wait a minute.
- **2. Counts are the client's.** "19 lights, 412 LEDs" and each integration's light count come from `GET /lights` (`protocol`, `leds`, a PC's `parts`).
- **3. "Last scan" comes from `stats`:** its `last_scan_at`, and a scan's own `lastScanAt` the moment it answers. Nothing is drawn while it's absent or null, which on a fresh page is the first second.
- **4. "Last downloaded" is `SettingsRead.lastBackup`.** The download goes through an action (fetch, blob, save), so a failure is said aloud and the line moves when the file is saved.
- **5. A setting that waits for a restart says so, and nothing restarts.** While `pendingRestart` lists a row's key, the row shows "Saved · applies when the server next starts" beside the tick, in the quiet colour, for as long as the key is listed (a reload keeps it). Any other save shows "Saved" for 2 s. No restart button and no banner: §12.3, "The web app never restarts the engine."
- **6. A light a look switched off says which look.** With `switchedOffBy` set, the Devices status reads "Switched off by *Goodnight*" (quiet, never attention), the head counts those lights apart ("5 switched off by Goodnight"), and the open row adds: "Goodnight switched Candle 2 off. It usually comes back on when Goodnight is turned off or another look starts here." Live follows: the swatch's words, the zone detail's line and the stage tooltip say "switched off by Goodnight", and a zone card's note says it once per look ("Goodnight switched 5 lights off"), not once per light. The legend's entry names the state and stays. Two edges from the contract: no mark survives an engine start, so after one the light reads plain "Switched off elsewhere"; and a lamp the engine couldn't capture may stay off, which is why the sentence says "usually". A mark whose zone no longer runs reads "Switched off", with no "by" and no "elsewhere".
- **8. Draw only what the server sends.** An absent key (`inputs.music`, `settings.homeAssistant`, a `stats` message without `last_scan_at`, a light without `switchedOffBy`) means the engine doesn't have it: no card, no row, no line, no placeholder. A 404 from `/api/signals` or a light's history is the same answer, and isn't retried. A null means the engine has it and it isn't set up, and gets its "not set up" words. The mock's `?served` switch is how this is tested.
- **10. One-shot controls of later slices are built on pending paths.** "Retry now" (`POST /api/inputs/home-assistant/retry`) and "Reconnect" (`POST /api/inputs/music/reconnect`). "Open Music Assistant" is a link, drawn when the input has a `url`. "Check token" links to `/settings#inputs`. The mock answers them; the real engine draws neither card this round.
- **11. The server's name is the address bar's:** `location.hostname`. The mock build names its pretend server through `web/.env.mock`, so no baseline moves. The phone's "sun sets …" takes `inputs.sun.sunset`, and the clause is dropped when it's null.
- **12. No GUESSED tag in the Devices table.** §9.1 scopes it to "map lists".
- **13. An idle Pro DJ Link card is Inputs.png's**, four dashed slots, in the down state too, and the Tempo card keeps its nudge buttons and help text there. `State-Inputs-Down` draws a shorter card for each: two listed differences.
- **14. The override's help text.** "Auto measures the round trip as it sends. Set a value if the light lands early or late." For an estimated light: "Auto uses an estimate for this light. Set a value if it lands early or late." The render's "every 10 s" is left out: the engine measures as it sends.
- **16. Groups.** A light's group is its sub-zone where it has one, else its room, else "No room". Groups appear in the order their first light appears in `GET /lights`, which is the order `Devices.png` draws. A group's header names the looks of the running zones that list one of its lights (`RunningZone.lights`), two joined with "and"; with none it says only the count.
- **17. Idle and reconnecting.** `idle` reads "Idle · on" or "Idle · off" ("Idle" when `power` is unknown) and is counted in the head. `reconnecting` reads "Reconnecting", quiet.
- **18. "Needs attention"** shows the lights an attention item is about (`subject.type === 'light'`).
- **19. Nudge.** One press moves the beat a sixteenth of a beat: later for "slower", sooner for "faster" (`POST /api/inputs/tempo/nudge { delta }`, −1/16 and +1/16). The buttons are off when TAP is (a lock on Pro DJ Link or Music).
- **20. One scan route.** `POST /lights/scan` answers when the scan ends, about 10 s. The button is busy until then, with no progress and no timeout.
- **21. The open row is the URL** (`/devices/{id}`, Appendix A) and the filter is `?show=`, as F5 keeps `?cat=`. An id no light has opens nothing: the URL becomes `/devices` and the page says once "That light isn't here any more."
- **22. The mocks.** The hero's lights take `Devices.html`'s numbers. Settings, the interface list, a last scan and a last download ride every scenario. One new scenario, `lights-out`. One switch, `?served`, for the engine as it serves after slice 1. The switch is the web app's, never an engine build's: slice 2 moves its three contract names and the mock's `/api/signals` route, and leaves `?served` hiding signals. If slice 2 is on master when this branch merges master, Task 18 makes `?served` serve the tempo's, the sun's and the clock's signals, as the engine then does. If slice 2 lands later, that is a follow-up for the next web build.
- **23. "Can do" is composed.** The open row's paragraph is the built-in effects by name, then what the light gets in its running look and how often. The render's last clause is left out: nothing serves it.
- **24. Inputs' context line lists what's served:** "Tempo", then "music", "Home Assistant" and "the sun" for each input the server sends. On the real engine this round it reads "Tempo, the sun".
- **25. Each settings row saves itself** with one `PUT` of one key: a switch or a choice at once, a field on blur or Enter, the slider through `useThrottledValue()`. The answer goes into the cache. A refusal shows under the control in the server's words, and the field keeps what was typed. Home's rows go to `PUT /api/home`, the rest to `PUT /api/settings`.
- **26. The Signals card's values are written outside React**, by a writer on the live store, and the card holds its subscription only while it's on screen.
- **27. The More menu** is Details, Show in map (`/map/{id}`, F7's page), Remove light….
- **28. Restore is two steps.** Picking a file opens a dialog titled "Restore from a file" with the card's own sentence and the file's name; its button is "Restore". A refusal stays in the dialog, in the server's words. Success closes it and says "Restored from {file}.", plus "Some settings apply when the server next starts." when `pendingRestart` isn't empty. The restore sentence has a third the render doesn't, on the card and in the dialog: "Preview only stays as it is." It is §8.9's, added with §12.3's rule that a restore leaves preview only as it is here while every other setting takes the file's value: "replaces everything here" alone would promise too much.
- **29. A saved value the page doesn't offer** (a frame rate of 50, an interface that's gone) is shown as it is beside the choices, with none chosen.
- **30. The mock's one MAC is a documentation address.** `DeviceDetail` draws a "MAC · firmware" line, so the mock's `tube` gets `00:00:5E:00:53:01` (RFC 7042's documentation range) and firmware `3.90`. No other light gets either. The render's own MAC and addresses are never copied.
- **31. The LED strip draws at most 64 cells.** One cell per LED up to 64; a light with more (the demo PC has 150) draws 64, each the colour of the LED nearest its place, as a pill swatch samples its ten. *Why:* `Devices.png` draws 52 cells across the strip, and a cell narrower than a pixel is a picture of nothing.

---

## Review Focus

1. **A save the server refuses, or never answers** (a host that isn't one, an override of 900, the link down mid-save): the field keeps what was typed, the error under it is the server's sentence, nothing is announced as saved, and a later good save clears the error. Tests: Task 11 (`useSaver`, `SavingField`, the override), Task 15 (the Settings page).
2. **An engine that serves less than the mock** (no `music` or `homeAssistant`, `/api/signals` a 404, no `last_scan_at`, `measured_ms` or `switchedOffBy`, `lastBackup: null`, no history route): each page draws without the part, with no gap, no error state and no retry loop. Tests: Task 4 (the switch), Tasks 9 to 16 (each page under `served`), Task 18 (in the browser).
3. **A light that isn't there:** `/devices/{id}` for an id no light has, a row whose light is removed elsewhere while it's open, a `stats` entry for a light the page doesn't have, a light with no room. Tests: Task 8 (`deviceGroups`), Task 9 (the page), Task 10 (`useLatencySeries`).
4. **A restore file that isn't a backup, and the same file picked twice:** the refusal stays in the dialog in the server's words, nothing on the page changes, and picking the same file again opens the dialog again. Tests: Task 16.
5. **The link dropping while a card or a request is live:** the Signals card on screen through a reconnect holds one subscription and asks once at link-up; a second click during a scan or an identify sends nothing; a 409 on identify gives the button back. Tests: Task 2 (`wantSignals`), Task 9 (identify, the scan), Task 14 (the card).

---

## File Structure

Paths are under `web/` unless they start with `CLAUDE.md`. A test file sits beside its source and isn't listed.

| File | Task | Responsibility |
|---|---|---|
| `src/api/contract.ts` | 1, 3, 18 | The pending names (`Slice1Path`, `LaterPath`, `ScanResult`, `LatencyHistory`, `Settings`, `SettingsRead`, `Signal`, `SignalUse`, `switchedOffBy`); in Task 18 the slice 1 ones become generated aliases (slice 2's own build moves `Signal` and `SignalUse`) |
| `src/api/rest.ts` | 1, 5, 18 | The new `api.*` entries, a file download and a text upload beside the JSON path; the old `/config` and `/devices/scan` entries go |
| `src/api/ws-messages.ts`, `live-store.ts`, `live-client.ts`, `live.ts` | 2 | `measured_ms`, `last_scan_at`, `lastScanAt`; `subscribe_signals { on }` and its ack's `names`; `wantSignals()` |
| `src/api/mocks/mock-server.ts`, `handlers.ts`, `src/test/live.ts` | 3, 4, 18 | `m7Routes()`, `REFUSED` (the refusals' sentences, the engine's own), text and file answers, `stats` once under `?still`; `served` |
| `src/api/mocks/scenarios.ts`, `fixtures.ts` | 3, 4, 18 | The hero's numbers, settings and scans on every scenario, `lights-out`, the signal catalogue; `asServed()`, which keeps slice 2's signals from Task 18 on if slice 2 is on master |
| `src/api/mocks/renders.node.test.ts` | 3 | Create. The mock's render-derived data, checked against the renders |
| `src/api/mocks/choice.ts`, `browser.ts` | 4 | `?served` |
| `src/api/actions.ts`, `queries.ts`, `src/test/rest.ts`, `src/live/empty-home.tsx` | 5, 14 | The actions and queries the pages call; the empty home's scan moves to the new route |
| `src/lib/save-file.ts` | 5 | Create. A blob to the browser's downloads |
| `src/lights/scan-text.ts` | 5 | Create. What a scan found, in words |
| `.env.mock`, `src/env.d.ts`, `vite.config.ts` | 6 | Create the first two. The mock build's server name |
| `src/chrome/hooks.ts`, `src/chrome/state.ts`, `src/app/page-meta.ts`, `src/app/routes.tsx`, `src/shell/app-shell.tsx` | 6, 9, 12, 15 | `useServerName()`, `useSunset()`; the three routes and their handles |
| `src/lights/switched-off.ts`, `use-switched-off.ts` | 7 | Create. Who switched a light off, in words |
| `src/stage/show.ts`, `src/stage/tooltip.ts`, `src/stage/overlays/light-tooltip.tsx`, `src/lights/light-swatch.tsx`, `src/live/zone-detail.tsx`, `src/zones/zone-view.ts` | 7 | `LightState.switchedOffBy` and the four wordings |
| `src/devices/devices-model.ts` | 8 | Create. The Devices page's pure part |
| `src/devices/status-cell.tsx`, `device-row.tsx`, `devices-head.tsx`, `use-identify.ts`, `src/pages/devices.tsx` | 9 | Create. §6.7 `StatusCell` and `DeviceRow`, the head and filter, the page |
| `src/devices/device-detail.tsx`, `led-strip.tsx`, `strip-writer.ts`, `sparkline.tsx`, `use-latency-series.ts` | 9, 10 | Create. §6.7 `DeviceDetail`: the strip, Can do and the latency picture |
| `src/forms/use-saver.ts`, `saving-field.tsx`, `saved-note.tsx` | 11 | Create. How a control saves itself and what it says after; Settings uses them too |
| `src/devices/latency-override.tsx`, `remove-light.tsx` | 11 | Create. The override and Remove |
| `src/design/confirm-dialog.tsx`, `src/design/overlays.tsx` | 11, 16 | A `ConfirmDialog` and a `Dialog` that can be opened without their own trigger |
| `src/inputs/inputs-model.ts`, `input-card.tsx`, `tempo-card.tsx`, `prodjlink-card.tsx` | 12 | Create. §6.7 `InputCard`; the Tempo and Pro DJ Link cards |
| `src/chrome/sources.ts`, `src/live/phone-tempo.tsx`, `src/live/deck-slot.tsx`, `src/lib/format.ts`, `src/lib/use-now.ts` | 12 | `tapWords()` shared with the phone; the dashed empty slot; `formatDayMonth()`, `formatSetSpan()`, `formatAge()`; `useNow('second')` |
| `src/inputs/music-card.tsx`, `spectrum.tsx`, `home-assistant-card.tsx`, `entity-table.tsx` | 13 | Create. §6.7 `Spectrum` and `EntityTable`; the two cards and their down states |
| `src/inputs/signals-model.ts`, `signal-writer.ts`, `signals-card.tsx` | 14 | Create. The Signals card |
| `src/pages/inputs.tsx` | 12, 13, 14 | The desktop page and `InputsContext`; the phone stays `PhoneTempo` |
| `src/settings/settings-model.ts`, `settings-row.tsx`, `integration-row.tsx` | 15 | Create. What each row reads and sends |
| `src/design/switch.tsx` | 15 | `hideLabel`: a switch its row's title names |
| `src/settings/output-section.tsx`, `home-section.tsx`, `compass.tsx`, `inputs-section.tsx`, `lights-section.tsx`, `src/pages/settings.tsx` | 15 | Create. The four sections, the section nav, the page |
| `src/settings/backup-card.tsx`, `restore-dialog.tsx` | 16 | Create. The Backup card and the restore dialog |
| `e2e/devices.spec.ts`, `e2e/inputs.spec.ts`, `e2e/settings.spec.ts` | 17, 18 | Create. The screenshots, the flows in the browser, axe |
| `e2e/helpers.ts`, `e2e/shell.spec.ts`, `e2e/live.spec.ts` | 17 | `axeViolations()` shared; the three routes and their overlays in the shell's lists; one comment |
| `CLAUDE.md` | 19 | What F6 adds |

---

## Before Task 1

- [ ] **Step 1: Make the worktree**

```bash
git -C /home/anirudhlath/code/private/dj-ledfx fetch origin
git -C /home/anirudhlath/code/private/dj-ledfx worktree add -b feature/web-f6-devices-inputs-settings /home/anirudhlath/code/.worktrees/dj-ledfx/web-f6 origin/master
W=/home/anirudhlath/code/.worktrees/dj-ledfx/web-f6; cd "$W"
grep -q 'milestone="F6"' web/src/app/routes.tsx && echo "F6 isn't here"
git log --oneline -3
```

Expected: "F6 isn't here", and the log's newest commit is master's.

- [ ] **Step 2: Install, and check the pins**

```bash
uv sync --extra web
(cd web && npm ci)
(cd /home/anirudhlath/code/private/dj-ledfx/docs/design/web-app && sha256sum -c HANDOFF.sha256 2>/dev/null \
  | grep -E 'reference/(Devices|Inputs|Settings|State-Inputs-Down|State-Sheet|System|Phone-Tempo|Phone-Devices|Phone-Settings)\.(html|png): ' | grep -v ': OK$'; echo "renders checked")
```

Expected: "renders checked" with no line before it. A render that fails its pin stops the plan: tell the owner.

- [ ] **Step 3: Record the baselines**

```bash
(cd web && npm test 2>&1 | grep -E 'Test Files|Tests ' && npm run lint && npx tsc -b && echo "tsc ok" && npm run build 2>&1 | tail -1)
for i in $(seq 1 60); do [ "$(ss -ltn | grep -cE ':(4174|4175) ')" = 0 ] && break; sleep 10; done; ss -ltn | grep -cE ':(4174|4175) '
(cd web && npx playwright install chromium && npm run e2e 2>&1 | tail -3)
```

Expected: everything passes. Write down the Vitest counts, the build's `…/web/dist: no mocks, <n> KB of gzipped JS`, and the e2e counts, and compare them with the Global Constraints' numbers: a difference means master moved, and is written down, not fixed. The port check prints `0`.

---

### Task 1: The pending contract, and the REST client

**Files:**
- Modify: `web/src/api/contract.ts`, `web/src/api/contract.test.ts`, `web/src/api/rest.ts`, `web/src/api/rest.test.ts`

**Interfaces:**
- Consumes: `Schemas`, `Id`, `ApiPath`, `PendingPath`, `PendingSchema` (`contract.ts`); `apiPath()`, `request()`, `send()`, `url()`, `errorDetail()`, `ApiError`, the `light(id)` parameter helper (`rest.ts`).
- Produces (all exported from `contract.ts`): `Slice1Path`, `LaterPath`, `PendingPath`, `PendingSchema`, `PendingLight`, `PendingLightField`, `Light`, `LightUpdate`, `ScanResult`, `LatencyHistory`, `IntegrationSettings`, `Settings`, `PendingSettings`, `AllSettings`, `SettingsPatch`, `SettingsRead`.
- Produces (`rest.ts`): `BackupFile`, and on `api`: `identify`, `setLatencyOverride`, `removeLight`, `latencyHistory`, `scanLights`, `settings`, `saveSettings`, `backup`, `restore`, `reconnectMusic`, `retryHomeAssistant`.

- [ ] **Step 1: Read** §12.3's "Light actions", "Settings" and "Backup and restore". No render.

- [ ] **Step 2: Write the failing tests**

`contract.test.ts`: add `PendingLightField` to the forcing test, and one test of the shapes.

```ts
it('has no pending type the backend already serves', () => {
  // …the two lines that are there, then:
  expectTypeOf<Extract<PendingLightField, keyof components['schemas']['Light']>>().toEqualTypeOf<never>()
})

it("shapes slice 1's pending types as §12.3 does", () => {
  expectTypeOf<Light['switchedOffBy']>().toEqualTypeOf<Id | null | undefined>()
  expectTypeOf<LightUpdate>().toHaveProperty('switchedOffBy')
  expectTypeOf<SettingsRead['lastBackup']>().toEqualTypeOf<{ at: string; filename: string } | null>()
  expectTypeOf<SettingsRead['settings']['musicAssistant']>().toEqualTypeOf<IntegrationSettings | undefined>()
  expectTypeOf<SettingsPatch>().toExtend<{ output?: { fps?: number; previewOnly?: boolean; brightnessCap?: number } }>()
  expectTypeOf<LatencyHistory['samples']>().toEqualTypeOf<(number | null)[]>()
  expectTypeOf<Slice1Path | LaterPath>().toEqualTypeOf<PendingPath>()
})
```

`rest.test.ts`: ten rows in `CALLS`, and four tests under `describe('api')`.

```ts
{ name: 'identify', run: () => api.identify('tube'), method: 'POST', path: '/api/lights/tube/identify' },
{ name: 'setLatencyOverride', run: () => api.setLatencyOverride('tube', 70), method: 'PUT', path: '/api/lights/tube/latency', body: { overrideMs: 70 } },
{ name: 'setLatencyOverride to Auto', run: () => api.setLatencyOverride('tube', null), method: 'PUT', path: '/api/lights/tube/latency', body: { overrideMs: null } },
{ name: 'removeLight', run: () => api.removeLight('tube'), method: 'DELETE', path: '/api/lights/tube' },
{ name: 'latencyHistory', run: () => api.latencyHistory('tube'), method: 'GET', path: '/api/lights/tube/latency/history' },
{ name: 'scanLights', run: () => api.scanLights(), method: 'POST', path: '/api/lights/scan' },
{ name: 'settings', run: () => api.settings(), method: 'GET', path: '/api/settings' },
{ name: 'saveSettings', run: () => api.saveSettings({ output: { fps: 30 } }), method: 'PUT', path: '/api/settings', body: { output: { fps: 30 } } },
{ name: 'reconnectMusic', run: () => api.reconnectMusic(), method: 'POST', path: '/api/inputs/music/reconnect' },
{ name: 'retryHomeAssistant', run: () => api.retryHomeAssistant(), method: 'POST', path: '/api/inputs/home-assistant/retry' },
```

```ts
const file = (headers: Record<string, string>) => new Response('# a backup', { status: 200, headers: { 'Content-Type': 'application/toml', ...headers } })

it('downloads the backup as a file with the name the server gave it', async () => {
  fetchMock.mockResolvedValueOnce(file({ 'Content-Disposition': 'attachment; filename="dj-ledfx-backup-2026-09-14.toml"' }))
  const { blob, filename } = await api.backup()
  expect(filename).toBe('dj-ledfx-backup-2026-09-14.toml')
  expect(await blob.text()).toBe('# a backup')
  expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/backup$/)
})

it('names the file itself when the server sends no name', async () => {
  fetchMock.mockResolvedValueOnce(file({}))
  expect((await api.backup()).filename).toBe('dj-ledfx-backup.toml')
})

it("fails a refused download with the server's sentence", async () => {
  answer(503, { detail: 'The settings file is locked.' })
  await expect(api.backup()).rejects.toMatchObject({ status: 503, detail: 'The settings file is locked.' })
})

it("sends a restore as the file's own text, and reads the settings it answers", async () => {
  answer(200, { settings: {}, interfaces: [], pendingRestart: ['output.fps'], lastBackup: null })
  const read = await api.restore('# a backup\nfps = 60\n')
  const [, init] = fetchMock.mock.calls[0] as [URL, RequestInit]
  expect(init.method).toBe('POST')
  expect(new Headers(init.headers).get('Content-Type')).toBe('application/toml')
  expect(init.body).toBe('# a backup\nfps = 60\n')
  expect(read.pendingRestart).toEqual(['output.fps'])
})
```

In "waits as long as it takes for a start or a scan", add `api.scanLights()` beside `api.scanDevices()`: §12.3's scan answers when it ends.

- [ ] **Step 3: Run them to see them fail**

Run: `cd web && npx tsc -b; npx vitest run src/api/rest.test.ts`
Expected: `tsc` fails on the names `contract.ts` doesn't export yet (`PendingLightField`, `SettingsRead`, …); the REST tests fail with "api.identify is not a function" and its like.

- [ ] **Step 4: Add the pending types to `contract.ts`**

Under the existing "Pending" comment. `PendingSchema` and `PendingPath` are there today as `'Signal'` and `'/api/signals'`: they become these.

```ts
/** Engine M7 slice 1 serves these (§12.3). Task 18 deletes this type: the paths are generated by then. */
export type Slice1Path =
  | '/api/lights/{light_id}'
  | '/api/lights/{light_id}/identify'
  | '/api/lights/{light_id}/latency'
  | '/api/lights/{light_id}/latency/history'
  | '/api/lights/scan'
  | '/api/settings'
  | '/api/backup'
  | '/api/backup/restore'
/** Later slices serve these: signals (slice 2), and the two inputs' one-shot actions (ruling 10). */
export type LaterPath = '/api/signals' | '/api/inputs/music/reconnect' | '/api/inputs/home-assistant/retry'
export type PendingPath = Slice1Path | LaterPath
export type PendingSchema = 'ScanResult' | 'LatencyHistory' | 'IntegrationSettings' | 'Settings' | 'SettingsRead' | 'Signal' | 'SignalUse'

/** §12.3: the zone whose running look switched the light off; null or absent, switched off elsewhere. */
export interface PendingLight { switchedOffBy?: Id | null }
export type PendingLightField = keyof PendingLight
export type Light = Schemas['Light'] & PendingLight
export type LightUpdate = Pick<Light, 'id' | 'status' | 'statusSince' | 'ownEffect' | 'power' | 'colour' | 'switchedOffBy'>

export interface ScanResult { found: Id[]; back: Id[]; lastScanAt: string }
/** Oldest first, at most 60, the last one now; null where the light gave no answer. */
export interface LatencyHistory { everyS: number; samples: (number | null)[] }

export interface IntegrationSettings { enabled: boolean; address: string }
export interface Settings {
  output: { previewOnly: boolean; brightnessCap: number; fps: number }   // the cap is 0–1; fps is 30, 45, 60 or 90
  prodjlink: { interface: string }                                       // 'auto', or the name of one of `interfaces`
  lifx: IntegrationSettings
  govee: IntegrationSettings
  openrgb: IntegrationSettings
}
/** Blocks later slices add (§12.3). "A page draws no row for a block it isn't sent." */
export interface PendingSettings { musicAssistant: IntegrationSettings; homeAssistant: IntegrationSettings }
export type AllSettings = Settings & Partial<PendingSettings>
/** Any part of the settings: what PUT /settings takes. */
export type SettingsPatch = { [Block in keyof (Settings & PendingSettings)]?: Partial<(Settings & PendingSettings)[Block]> }
export interface SettingsRead {
  settings: AllSettings
  interfaces: { name: string; address: string }[]
  pendingRestart: string[]                               // dotted keys: 'output.fps'
  lastBackup: { at: string; filename: string } | null
}
```

`Light` and `LightUpdate` replace today's definitions of the same names. The existing `Signal` stays as it is until Task 3.

- [ ] **Step 5: Add the calls to `rest.ts`**

```ts
export interface BackupFile { blob: Blob; filename: string }

// on `api`:
identify: (id: Id) => Promise<{ durationS: number }>              // POST  /api/lights/{light_id}/identify
setLatencyOverride: (id: Id, overrideMs: number | null) => Promise<Light>   // PUT { overrideMs }
removeLight: (id: Id) => Promise<void>                            // DELETE /api/lights/{light_id}
latencyHistory: (id: Id) => Promise<LatencyHistory>
scanLights: () => Promise<ScanResult>                             // no timeout
settings: () => Promise<SettingsRead>
saveSettings: (patch: SettingsPatch) => Promise<SettingsRead>     // PUT /api/settings
backup: () => Promise<BackupFile>                                 // GET /api/backup
restore: (toml: string) => Promise<SettingsRead>                  // POST /api/backup/restore
reconnectMusic: () => Promise<void>
retryHomeAssistant: () => Promise<void>
```

- The JSON calls go through `request()` as their neighbours do.
- `backup()` and `restore()` are two small siblings of `send()`: the same `url()`, the same `ApiError(status, await errorDetail(response), path)` when `!response.ok`, status 0 when there is no answer, and no timeout. `backup()` reads `response.blob()` and takes the name from `Content-Disposition`'s `filename="…"`, or `'dj-ledfx-backup.toml'`. `restore()` sends the text as the body with `Content-Type: application/toml` and reads JSON.
- Leave `api.setPreviewOnly`, `api.scanDevices` and `api.config` alone: Task 5 moves their callers.

- [ ] **Step 6: Run the gate**

Run: `cd web && npx vitest run src/api/rest.test.ts src/api/contract.test.ts && npx tsc -b && npm run lint`
Expected: PASS, and `tsc` and lint clean.

- [ ] **Step 7: Commit**

```bash
git add web/src/api/contract.ts web/src/api/contract.test.ts web/src/api/rest.ts web/src/api/rest.test.ts
git commit -m "feat(web): pending types and REST calls for light actions, settings and backup"
```

---

### Task 2: The socket: two new stats fields, and a signals subscription that can be dropped

**Files:**
- Modify: `web/src/api/ws-messages.ts`, `web/src/api/live-store.ts`, `web/src/api/live-client.ts`, `web/src/api/live.ts`, and the test beside each (`ws-messages.test.ts`, `live-store.test.tsx`, `live-client.test.ts`, `live.test.ts`)

**Interfaces:**
- Consumes: `SignalValue` (`contract.ts`); `LiveClient.subscribeFx()` and `wantFx()` as the patterns to copy.
- Produces:
  - `LightStat.measured_ms?: number | null`; `StatsMessage.last_scan_at?: string | null`.
  - `LiveState.lastScanAt: string | null` (null at first), and `LiveState.signals: Record<string, SignalValue | null> | null`.
  - `SignalsMessage.values: Record<string, SignalValue | null>`.
  - `Command`'s signals entry becomes `{ action: 'subscribe_signals'; on: boolean; names?: string[] }`, and `AckMessage` gains `names?: string[]`: the signals ack lists the names it will send.
  - `LiveClient.subscribeSignals(on: boolean): void` (replaces `subscribeSignals(names)`).
  - `export function wantSignals(): () => void` (`live.ts`).

- [ ] **Step 1: Read** §12.4's channel table (`stats`, `signals`), its commands (`subscribe_signals`) and "Signals".

- [ ] **Step 2: Write the failing tests**

`live-store.test.tsx`:

```ts
it('keeps when the last scan ended, from a stats message that says', () => {
  applyMessage(store, { channel: 'stats', devices: [], lights: [], last_scan_at: '2026-09-23T19:02:00Z' })
  expect(store.getState().lastScanAt).toBe('2026-09-23T19:02:00Z')
})

it("leaves the last scan alone when a stats message doesn't carry it (an older engine)", () => {
  store.setState({ lastScanAt: '2026-09-23T19:02:00Z' })
  applyMessage(store, { channel: 'stats', devices: [], lights: [] })
  expect(store.getState().lastScanAt).toBe('2026-09-23T19:02:00Z')
})

it("keeps each light's measured latency beside the one in use", () => {
  applyMessage(store, { channel: 'stats', devices: [], lights: [{ id: 'neon', send_fps: 20, latency_ms: 70, dropped_pct: 0.7, measured_ms: 45 }] })
  expect(store.getState().stats?.neon).toMatchObject({ latency_ms: 70, measured_ms: 45 })
})
```

`ws-messages.test.ts`: `parseMessage` keeps `last_scan_at` and a light's `measured_ms`, and a `signals` message whose value is `null`.

`live-client.test.ts`, replacing the two `subscribe_signals` tests there:

```ts
it('asks for the signals once, and says when it lets go', () => {
  client.subscribeSignals(true)
  client.subscribeSignals(true)
  client.subscribeSignals(false)
  expect(signalCommands()).toEqual([
    expect.objectContaining({ action: 'subscribe_signals', on: true }),
    expect.objectContaining({ action: 'subscribe_signals', on: false }),
  ])
})

it('forgets the values when it lets go', () => { /* a signals message, then subscribeSignals(false): store.signals is null */ })

it('asks again once at link-up while the signals are wanted, and not at all once they are not (Review Focus 5)', () => {
  /* subscribeSignals(true); the socket drops and comes back: the new socket's commands hold exactly one subscribe_signals, on: true.
     subscribeSignals(false) before the drop: the new socket's hold none. */
})
```

`live.test.ts`, a `describe('wantSignals')` beside `wantFx`'s, with its five cases under the new name: two wants send one `on: true`; letting one go sends nothing and letting both go sends one `on: false`; letting go twice does nothing; a want from before `resetDataLayer()` sends nothing when let go; a want made before the client starts is asked for when it does.

- [ ] **Step 3: Run them to see them fail**

Run: `cd web && npx vitest run src/api/live-store.test.tsx src/api/ws-messages.test.ts src/api/live-client.test.ts src/api/live.test.ts`
Expected: FAIL. `lastScanAt` is undefined, `subscribeSignals(true)` sends `names`, and `wantSignals` isn't exported.

- [ ] **Step 4: Write it**

- `ws-messages.ts`: the two optional fields; `values` may hold `null`; the command's new shape; `names?: string[]` on `AckMessage`, which no page reads yet. If `PAYLOADS` lists a channel's keys, `stats` gains `last_scan_at`.
- `live-store.ts`: `lastScanAt: null` in the first state. In `applyMessage`'s `stats` case, `lastScanAt` is written only when `'last_scan_at' in message`.
- `live-client.ts`: `subscribeSignals(on)` is `subscribeFx(on)`'s twin: a private `signalsOn`, nothing sent when it doesn't change, `{ action: 'subscribe_signals', on }` when it does, `on: true` sent again at link-up while it's on, and `signals: null` written to the store when it goes off. `names` is never sent: the card shows every signal.
- `live.ts`: `wantSignals()` is `wantFx()`'s twin, with its own count and the same generation guard, reset where `fxWants` is.

- [ ] **Step 5: Run the gate**

Run: `cd web && npx vitest run src/api && npx tsc -b && npm run lint`
Expected: PASS. If `tsc` names another caller of `subscribeSignals(names)`, it becomes `subscribeSignals(true)`.

- [ ] **Step 6: Commit**

```bash
git add web/src/api
git commit -m "feat(web): stats carries the last scan and measured latency; signals can be unsubscribed"
```

---

### Task 3: The mock serves the contract

**Files:**
- Modify: `web/src/api/contract.ts`, `web/src/api/mocks/mock-server.ts`, `web/src/api/mocks/scenarios.ts`, `web/src/api/mocks/fixtures.ts`, `web/src/api/mocks/handlers.ts`, `web/src/test/live.ts`, and the tests `mock-server.test.ts`, `scenarios.test.ts`, `fixtures.test.ts`, `msw.test.ts`
- Create: `web/src/api/mocks/renders.node.test.ts`

**Interfaces:**
- Consumes: Task 1's types (`Slice1Path`, `LaterPath`, `AllSettings`, `SettingsRead`, `ScanResult`, `LatencyHistory`, `Light.switchedOffBy`); Task 2's `measured_ms`, `last_scan_at` and `subscribe_signals { on }`.
- Produces (`contract.ts`, the shapes only later slices serve, so the mock is their one server):
  - `export interface SignalUse { via: 'look' | 'binding' | 'evening'; zoneId: Id; lookId: Id | null; lookName: string }`
  - `export interface Signal { name: string; source: InputKind | 'clock'; value: SignalValue | null; range: [number, number] | null; unit?: string | null; decimals?: number | null; usedBy: SignalUse[] }` (replaces today's `Signal`). `unit` and `decimals` may be null as well as absent: the engine serves both keys on every signal, null where there is none (§12.4), and the generated type will read the same.
  - `MusicInput` gains `bpm: number | null` and `url: string | null`. `HomeAssistantEntity` gains `name: string`, `detail: string | null` and `usedBy: string | null`. `HomeAssistantInput` gains `tokenOk: boolean` and `stops: { name: string; effect: string }[]`.
- Produces (the mock):
  - `MockReply` gains `text?: string` and `headers?: Record<string, string>`. `handle(method, path, body?)` gets a request's text as `body` when the request isn't JSON. `handlers.ts` and `restOn()` pass both through.
  - `ScenarioState` gains `settings: AllSettings`, `runs: AllSettings` (what the engine started with), `interfaces: SettingsRead['interfaces']`, `lastBackup: SettingsRead['lastBackup']`, `lastScanAt: string | null`. `signals` is `Signal[]` in the new shape.
  - Exported from `scenarios.ts`: `DEVICE_NUMBERS: Record<Id, { latencyMs: number; sendFps: number; droppedPct: number }>`, `settingsRead(state): SettingsRead`, `latencyHistory(light: Light): LatencyHistory`, `MOCK_BACKUP_HEAD = '# dj-ledfx backup'`, and `'lights-out'` in `SCENARIOS`.
  - Also exported from `scenarios.ts`, where they are private today, for this plan's tests: `lightOf(state, id): Light`, `zoneOf(state, id): Zone`, `runningOf(state, zoneId): RunningZone` and `after(now: Date, ms: number): string` (an ISO time).
  - A route group `m7Routes()` over `Slice1Path`, and two routes more in `pendingRoutes()` over `LaterPath`.
  - `REFUSED`, exported from `mock-server.ts`: every sentence the mock refuses with, in one place. They are the engine plans' own sentences, word for word (no closing full stop, and a setting's starts with its key), so the pages are built against what the engine will say. All are slice 1's but the last two, which are slice 2's channel's:

```ts
export const REFUSED = {
  offline: (name: string) => `${name} is offline`,
  switchedOff: (name: string) => `${name} is switched off`,
  held: (name: string, zone: string) => `${name} is held by ${zone}, which isn't sending to it just now`,
  previewOnly: 'Preview only is on: nothing is sent to the lights',
  override: 'overrideMs must be between 0 and 500, or null for Auto',
  cap: 'output.brightnessCap must be between 0 and 1',
  fps: 'output.fps must be 30, 45, 60 or 90',
  interface: (names: readonly string[]) => `prodjlink.interface must be 'auto' or one of: ${names.join(', ')}`,
  ipv4: (key: 'lifx.address' | 'govee.address') => `${key} must be an IPv4 address`,
  hostPort: 'openrgb.address must be host or host:port, with a port from 1 to 65535',
  notABackup: "The file holds no home map, so it isn't a backup from this version",
  signalsOn: 'subscribe_signals takes on: true or false',
  signalsNames: 'subscribe_signals takes names: a list of signal names',
} as const
```

- [ ] **Step 1: Read** §12.3 ("Light actions", "Settings", "Backup and restore"), §12.4 ("Signals", the `stats` and `lights` rows) and §12.5. Open `Devices.html`, `Inputs.html`, `State-Inputs-Down.html` and `Settings.html` for the data the next steps name. Their addresses and MAC are never copied.

- [ ] **Step 2: Write the failing tests**

`renders.node.test.ts` (`// @vitest-environment node`; `handoff` from `@/test/handoff`; each case `it.runIf(handoff.read !== null)`). `rows(html)` is every `<tr>`'s text with tags stripped and white space collapsed; `text(html)` the whole page's.

```ts
it("has the numbers Devices.html draws in each light's row", () => {
  const drawn = rows(handoff.read!('reference/Devices.html'))
  for (const light of buildScenario('hero', HERO_NOW).lights) {
    const row = drawn.find((line) => line.includes(light.name))!
    const numbers = DEVICE_NUMBERS[light.id]
    if (numbers === undefined) { expect(row).not.toMatch(/\d ms/); continue }
    expect(row).toContain(`${numbers.latencyMs} ms`)
    expect(row).toContain(`${numbers.sendFps} fps`)
    expect(row).toContain(`${numbers.droppedPct.toFixed(1)}%`)
    expect(row.includes('SET')).toBe(light.latency.overrideMs != null)
    expect(row.includes('est.')).toBe(light.latency.estimated && light.latency.overrideMs == null)
  }
})

it("has Inputs.html's Home Assistant rows, and State-Inputs-Down.html's list of what stops", () => {
  // hero: every entity's name, id, state, detail and usedBy is in text(Inputs.html).
  // inputs-down: every stop's name and effect is in text(State-Inputs-Down.html).
})

it("has Settings.html's two hosts and its last download", () => {
  // hero settings.musicAssistant.address, settings.homeAssistant.address and lastBackup.filename are in text(Settings.html).
})
```

`scenarios.test.ts`:

```ts
it("gives the open row Devices.html's three latency numbers", () => {
  // latencyStats isn't written yet (Task 8): pin the samples. For the hero's tube: 60 of them, the last equal to
  // its measuredMs, four of them measuredMs + 15, the rest within 2 of measuredMs.
})
it('has no samples for an offline light, and samples for one that is only switched off', () => {
  // rope, offline: 60 nulls. candle2, switched off and still answering: 60 numbers, as any light's (§12.3).
})
it('carries settings, an interface, a last scan and a last download on every scenario', () => {
  for (const name of SCENARIOS) {
    const state = buildScenario(name, HERO_NOW)
    expect(settingsRead(state)).toMatchObject({ interfaces: [{ name: 'eth0', address: '127.0.0.1' }], pendingRestart: [] })
    expect(state.lastScanAt).toBe(after(HERO_NOW, -12 * 60_000))
    expect(state.lastBackup?.filename).toBe('dj-ledfx-backup-2026-09-14.toml')
  }
})
it("lights-out: the look on the whole home has switched its lights off, and the rest go on as the hero's", () => {
  const state = buildScenario('lights-out', HERO_NOW)
  const home = runningOf(state, HOME_ZONE)
  expect(home.lookId).toBe('goodnight')
  for (const id of home.lights) expect(lightOf(state, id)).toMatchObject({ status: 'switched-off', switchedOffBy: HOME_ZONE, power: false })
  expect(lightOf(state, 'candle2')).toMatchObject({ status: 'switched-off', switchedOffBy: null })
  expect(lightOf(state, 'tube').status).toBe('streaming')
})
it("shapes the hero's signals as §12.4 does", () => {
  // 11 signals, and each has both keys, unit and decimals, null or not, as the engine serves them (§12.4).
  // beat.phase: { source: 'tempo', range: [0, 1], unit: null, decimals: 2, usedBy: [{ via: 'look', zoneId: 'office', lookId: 'comets', lookName: lookName('comets') }] }.
  // sun.elevation: unit '°', decimals 1, range [-90, 90], used by homesunset on HOME_ZONE via 'look'. time.evening: source 'clock', via 'evening'.
  // doorbell and bedtime: source 'home-assistant', a string value, range null, unit null, decimals null, usedBy [].
})
```

`mock-server.test.ts`, a `describe('engine M7 slice 1')`. Each case builds the hero unless it says otherwise:

```ts
it('identifies a light for three seconds, and says why it can\'t', () => {
  // POST …/tube/identify: 202 { durationS: 3 }, and 202 again at once: a second identify while the light blinks changes nothing.
  // rope (offline): 409 REFUSED.offline(name). candle2: 409 REFUSED.switchedOff(name). With preview only on: 409 REFUSED.previewOnly.
  // problems, a light of the kitchen's crashed zone: 409 REFUSED.held(name, zoneOf(state, 'kitchen').name). An unknown id: 404 "No light 'nope'".
})
it('takes a latency override from 0 to 500, or Auto', () => {
  // PUT { overrideMs: 70 }: the Light, latency.overrideMs 70, measuredMs unchanged. null: back to Auto.
  // 501, -1, '70', {}: 422 REFUSED.override. The next stats message: latency_ms 70, measured_ms the measure.
})
it('forgets a removed light everywhere', () => {
  // DELETE …/rope: 204. GET /api/lights, every zone's lights, every running zone's lights and the attention list no longer hold it. Again: 404.
})
it('answers a scan when it ends, and moves the last scan', () => {
  // POST /api/lights/scan: { found: [], back: [], lastScanAt: the clock's now }. The next stats message's last_scan_at is the same.
})
it('saves any part of the settings, and names what waits for a restart', () => {
  // PUT { output: { fps: 30 } }: settings.output.fps 30, pendingRestart ['output.fps']. PUT { output: { fps: 60 } }: [] again.
  // PUT { output: { brightnessCap: 0.5 } } and { output: { previewOnly: true } }: saved, pendingRestart still [].
  // PUT { lifx: { enabled: false } }: only lifx.enabled changes, and pendingRestart is ['lifx.enabled'].
})
it('turns preview only on through the settings as /api/config does', () => {
  // PUT /api/settings { output: { previewOnly: true } }: GET /api/config's engine.preview_only is true, and the transport push says 'simulating'.
})
it('refuses a value out of bounds in one sentence', () => {
  // brightnessCap 1.2 → 422 REFUSED.cap.  fps 50 → REFUSED.fps.
  // prodjlink.interface 'nope' → REFUSED.interface(['eth0']) ('auto' and 'eth0' are taken).
  // lifx.address 'lamp' → REFUSED.ipv4('lifx.address').  openrgb.address 'host:99999' → REFUSED.hostPort.
  // A refused PUT changes nothing.
})
it('downloads a backup that a restore takes back', () => {
  // PUT fps 30; GET /api/backup: status 200, text starting MOCK_BACKUP_HEAD, headers['Content-Disposition'] naming
  // dj-ledfx-backup-<the clock's date>.toml; settingsRead().lastBackup is now that file.
  // PUT fps 90; POST /api/backup/restore with that text: the SettingsRead, fps 30 again.
  // Preview only, turned on after the download, is still on after the restore (§12.3: a restore leaves preview only as it is here).
})
it("refuses a file that isn't a backup", () => {
  // POST /api/backup/restore 'hello', or a JSON body: 400 REFUSED.notABackup. Nothing changes.
})
it('sends stats once to a session under still, with the last scan', () => {
  // still: after two seconds of ticks a session has had exactly one stats message, with last_scan_at and each light's measured_ms
  // (null for rope, which is offline; a number for candle2, which is only switched off).
  // Not still: one each second. Protocol 1: no measured_ms, no last_scan_at, no switchedOffBy in lights.
})
it('pushes who switched a light off', () => { /* lights-out: the lights push's entry for a whole-home light has switchedOffBy: HOME_ZONE; candle2's has null */ })
it("starts and stops the signals, in the engine's words", () => {
  // subscribe_signals { on: true }: the ack is { channel: 'ack', id, action: 'subscribe_signals', on: true, names }, names the catalogue's 11
  // in its order; then signals messages with those names. { on: false }: the ack's names is [], and no signals message follows.
  // { on: true, names: ['bpm', 'nope', 'beat.phase'] }: names is ['beat.phase', 'bpm'] (the catalogue's order, and 'nope' left out with no error),
  // and the messages carry those two alone. { on: true, names: ['nope'] }: an ack with names [], and no signals message.
  // { on: 'yes' }: { channel: 'error', id, detail: REFUSED.signalsOn }. { on: true, names: 'bpm' } and names: [1]: REFUSED.signalsNames.
  // { on: true, names: null } is no error: the ack's names is all 11, as with no names sent.
  // A refused command changes nothing: a session that was being sent the signals still is.
  // Under still: one message, then none.
})
it("brings an input back when it's asked to (ruling 10)", () => {
  // inputs-down: POST /api/inputs/home-assistant/retry → 204, the input is 'connected' again, its attention item is gone, inputs is pushed.
  // POST /api/inputs/music/reconnect likewise.
})
```

`msw.test.ts`: a `GET /api/backup` through MSW answers text with its `Content-Disposition`, and a `POST /api/backup/restore` with `Content-Type: application/toml` reaches the mock as text.

- [ ] **Step 3: Run them to see them fail**

Run: `cd web && npx vitest run src/api/mocks`
Expected: FAIL. `DEVICE_NUMBERS`, `settingsRead` and `lights-out` don't exist, and every new route is a 404.

- [ ] **Step 4: The data** (`contract.ts`, `fixtures.ts`, `scenarios.ts`)

- The contract shapes in Interfaces.
- **`DEVICE_NUMBERS`:** one entry per light whose row in `Devices.html` draws numbers, keyed by the `home.json` id of the light the row names: the Latency, Send rate and Dropped cells. The hero's lights take them: `latency.measuredMs`, `sendFps`, `droppedPct`. Three rows are special. The row marked SET is an override: its light's `overrideMs` is the cell's number and its `measuredMs` is 45. The row marked "est." keeps `estimated: true`; every other light is `estimated: false`, the PC included. The open row's light (`tube`) gets `mac: '00:00:5E:00:53:01'` and `firmware: '3.90'` (ruling 30); fix `fixtures.ts`' header comment, which says the mock has no MAC.
- **Every scenario** starts with: `settings` = `{ output: { previewOnly: <the scenario's flag>, brightnessCap: 0.9, fps: 60 }, prodjlink: { interface: 'eth0' }, lifx: { enabled: true, address: '255.255.255.255' }, govee: { enabled: true, address: '239.255.255.250' }, openrgb: { enabled: true, address: '127.0.0.1:6742' }, musicAssistant: { enabled: true, address: <Settings.html's> }, homeAssistant: { enabled: true, address: <Settings.html's> } }` (the three addresses are §12.3's own examples); `runs`, a copy of it; `interfaces: [{ name: 'eth0', address: '127.0.0.1' }]`; `lastScanAt: after(now, -12 * 60_000)`; `lastBackup: { at: after(now, -(9 * 24 + 4) * 3_600_000), filename: 'dj-ledfx-backup-' + <at's UTC date> + '.toml' }`.
- `settingsRead(state)`: the settings with `output.previewOnly` read from `state.previewOnly` (one flag, as today), `interfaces`, `lastBackup`, and `pendingRestart`: the dotted key of every leaf where `settings` differs from `runs`, in the settings' own key order, never `output.previewOnly` or `output.brightnessCap`.
- **The inputs:** the hero's Home Assistant entities take `name`, `detail` and `usedBy` from `Inputs.html`'s four rows, `tokenOk: true` and `stops: []`. `inputs-down`'s takes its two `stops` from `State-Inputs-Down.html`'s "What stops working". The hero's music takes `bpm` from the beat and `url: 'http://music.local:8095'`. Pro DJ Link's `interface` becomes `'127.0.0.1:50001'` in every scenario (it was `'0.0.0.0:50001'`), so the input listens on the interface the settings name; `mock-server.test.ts`'s "serves Pro DJ Link as engine M3 does" expects the new value.
- **The signals:** the same 11 names, in §12.4's shape. The six of slice 2 as §12.4 lists them (`beat.phase`, `bar.phase`: tempo, `[0, 1]`, 2 decimals; `bpm`: tempo, `[30, 300]`, 1; `sun.elevation`: sun, `[-90, 90]`, `°`, 1; `sun.azimuth`: sun, `[0, 360]`, `°`, 0; `time.evening`: clock, `[0, 1]`, 2). `loudness`, `spectrum.bass`, `onset.kick`: `music`, `[0, 1]`, 2. `doorbell`, `bedtime`: `home-assistant`, a string, `range: null`. Every entry carries both `unit` and `decimals`, as the engine serves them: `unit: null` on all but the sun's two, and `decimals: null` on `doorbell` and `bedtime`, whose values aren't numbers. So the pages meet a null before slice 2 lands. `usedBy` is built from the scenario's running zones, as the test says.
- **`lights-out`:** the hero, with `goodnight` running on `HOME_ZONE` in the home look's place since 25 minutes before now, and every light in that running zone's `lights` set to `{ status: 'switched-off', switchedOffBy: HOME_ZONE, power: false, statusSince: after(now, -5 * 60_000) }`.
- **`latencyHistory(light)`:** `{ everyS: 1, samples }`: 60 nulls for an offline light only. Every other light has samples, a switched-off one included, since the engine still reaches it:

```ts
// Oldest first. A slow wave around the measure, and a spike every 15 s: the tube's give Devices.html's now, avg and p95.
const sample = (i: number) => measuredMs + (i % 15 === 7 ? 15 : [0, 1, 2, 1][(59 - i) % 4])
```

- [ ] **Step 5: The routes** (`mock-server.ts`, `handlers.ts`, `src/test/live.ts`)

- `m7Routes()` is compiled over `Slice1Path` as `pendingRoutes()` is over `LaterPath`. Protocol 1 serves neither group. `/api/config` and `/api/devices/scan` stay where they are.
- Each route answers as its test says. An unknown light is a 404 `No light '{id}'` on all five light routes. A refusal's body is `{ detail }`, the sentence one of `REFUSED`'s.
- `PUT /api/settings` merges block by block, checks every key it was sent before it changes anything, and runs the code `PUT /api/config` runs for `engine.preview_only` when it's sent `output.previewOnly`.
- The backup's text is `MOCK_BACKUP_HEAD`, a new line, then `settings = '<the settings as JSON>'`. A restore takes a string whose first line is `MOCK_BACKUP_HEAD`, puts line 2's settings in the state's place, and answers `settingsRead(state)`.
- `statsMessage()`: `latency_ms` is `overrideMs ?? measuredMs ?? 0`, `measured_ms` is `measuredMs` and null for an offline light, and the message carries `last_scan_at`. Under `still`, a session is sent `stats` on the first tick after it connects and never again; without it, every `STATS_MS` as today.
- `lightUpdate()` carries `switchedOffBy` (null when the light has none).
- `subscribe_signals` answers in the words of slice 2's channel. An `on` that isn't a boolean gets `{ channel: 'error', id, detail: REFUSED.signalsOn }`, and a `names` that is sent and is neither null nor a list of strings gets `REFUSED.signalsNames`; neither changes the subscription. Otherwise the ack is `{ channel: 'ack', id, action: 'subscribe_signals', on, names }`, where `names` is what the session will be sent: the catalogue's names among those asked for, in the catalogue's order (all of them when `names` isn't sent, or is null), and `[]` with `on: false`. A name the catalogue doesn't list is left out, with no error. `session.signals` is that list, or null when off; `signals(now, names)` sends exactly those names, and a session whose list is empty is sent no `signals` message. Under `still` a session gets one `signals` message after it subscribes and none after, as the beat does.
- `handlers.ts` and `restOn()`: a request whose `Content-Type` isn't JSON reaches `handle()` as its text; a reply with `text` is answered as that text with its `headers`.

- [ ] **Step 6: Run the gate**

Run: `cd web && npx vitest run src/api && npx tsc -b && npm run lint`
Expected: PASS. Where `tsc` names another reader of the old `Signal` or of a scenario that now needs the new fields, give it the new shape. Then `npx vitest run src` once: the hero's lights changed their numbers, and a test elsewhere that typed an old one (50 ms, 60 fps) reads it from the scenario instead.

- [ ] **Step 7: Commit**

```bash
git add web/src/api web/src/test/live.ts
git commit -m "feat(web): the mock serves light actions, settings, backup and the new signal shape"
```

---

### Task 4: The mock as the engine serves after slice 1 (`?served`)

**Files:**
- Modify: `web/src/api/mocks/choice.ts`, `web/src/api/mocks/browser.ts`, `web/src/api/mocks/scenarios.ts`, `web/src/api/mocks/mock-server.ts`, and the tests `choice.test.ts`, `scenarios.test.ts`, `mock-server.test.ts`

**Interfaces:**
- Consumes: Task 3's `ScenarioState`, `m7Routes()`, `pendingRoutes()`; `onInternal(state)` and `asEngineM1(state)` in `scenarios.ts` as the pattern.
- Produces:
  - `MockChoice.served: boolean`, true when the URL has `?served` (`mockChoice()`).
  - `MockServerOptions.served?: boolean`, passed through by `browser.ts`.
  - `export function asServed(state: ScenarioState): ScenarioState` (`scenarios.ts`).
  - `ScenarioInputs`' `music` and `homeAssistant` become optional.

- [ ] **Step 1: Read** §12.5, and ruling 8. This switch is the engine after M7 slice 1: light actions, settings and backup, and no music, no Home Assistant and no signals. It is the web app's own (ruling 22): no engine build changes it.

- [ ] **Step 2: Write the failing tests**

```ts
// choice.test.ts
it('asks for the engine as served with ?served', () => {
  expect(mockChoice('?served', { mockBuild: true })?.served).toBe(true)
  expect(mockChoice('?scenario=hero', { mockBuild: true })?.served).toBe(false)
})

// scenarios.test.ts
it('asServed takes away what the engine does not serve yet', () => {
  for (const name of SCENARIOS) {
    const state = asServed(buildScenario(name, HERO_NOW))
    expect(state.inputs).not.toHaveProperty('music')
    expect(state.inputs).not.toHaveProperty('homeAssistant')
    expect(state.settings).not.toHaveProperty('musicAssistant')
    expect(state.settings).not.toHaveProperty('homeAssistant')
    expect(state.inputs.tempo.source).not.toBe('music')
    expect(state.attention.filter((item) => item.subject.type === 'input')).toEqual([])
    expect(state.signals).toEqual([])
  }
})
it("asServed keeps the lights, the zones, the sun and the settings' other blocks", () => { /* hero: lights, zones, running, inputs.sun, settings.output and settings.lifx are the hero's own */ })

// mock-server.test.ts
it('served: slice 1 answers, and the later slices are unknown (Review Focus 2)', () => {
  // new MockServer({ served: true }): GET /api/settings is 200 and its settings have no musicAssistant;
  // GET /api/signals, POST /api/inputs/music/reconnect and POST /api/inputs/home-assistant/retry are 404;
  // subscribe_signals is answered { channel: 'error', id, detail: 'Unknown action: subscribe_signals' } and no signals message follows;
  // GET /api/inputs has no music and no homeAssistant; stats still carries last_scan_at and measured_ms.
})
```

- [ ] **Step 3: Run them to see them fail**

Run: `cd web && npx vitest run src/api/mocks`
Expected: FAIL. `served` is undefined and `asServed` isn't exported.

- [ ] **Step 4: Write it**

- `asServed(state)`: deletes the two inputs and the two settings blocks (from `settings` and `runs`); where the tempo's source is the music, applies `onInternal()`; drops the attention items about an input; empties `signals`.
- `MockServer`: with `served`, the state is `asServed(state)`, `pendingRoutes()` isn't in the route list, and `subscribe_signals` gets the engine's own answer to an action it doesn't know.
- `served` and `protocol: 1` are never asked for together; `protocol: 1` wins if they are.

- [ ] **Step 5: Run the gate**

Run: `cd web && npx vitest run src/api && npx tsc -b && npm run lint`
Expected: PASS. Where `tsc` says a reader assumed `inputs.music` is always there, it's a test helper or the mock: guard it.

- [ ] **Step 6: Commit**

```bash
git add web/src/api/mocks
git commit -m "feat(web): ?served makes the mock serve what the engine does after M7 slice 1"
```

---

### Task 5: The actions and queries the pages call

**Files:**
- Create: `web/src/lib/save-file.ts`, `web/src/lights/scan-text.ts`, `web/src/lights/scan-text.test.ts`
- Modify: `web/src/api/actions.ts`, `web/src/api/queries.ts`, `web/src/api/rest.ts`, `web/src/test/rest.ts`, `web/src/live/empty-home.tsx`, and the tests `actions.test.ts`, `queries.test.ts`, `rest.test.ts`, `live/empty-home.test.tsx`, `live/preview-only.test.tsx`

**Interfaces:**
- Consumes: Task 1's `api.*` and types; Task 2's `LiveState.lastScanAt`; Task 3's `settingsRead(state)` and Task 3's Signal; `storeTempo()`, `queryClient`, `resync()`, `liveStore`, `count()` (`web/src/live/words.ts`).
- Produces (`actions.ts`):
  - `identifyLight(id: Id): Promise<number>`: the seconds the light blinks.
  - `setLatencyOverride(id: Id, overrideMs: number | null): Promise<void>`: writes the `Light` the server answers into `queries.lights()`'s cache.
  - `removeLight(id: Id): Promise<void>`: after the 204, invalidates `queries.lights()` and `queries.zones()` without waiting for them.
  - `findLights(): Promise<ScanResult>`: `api.scanLights()`, writes `lastScanAt` into the live store, then waits for the lights to be read again. It replaces today's `findLights(): Promise<number>`.
  - `export const NUDGE_BEATS = 1 / 16` and `nudgeTempo(direction: 'slower' | 'faster'): Promise<void>`: `api.nudge(-NUDGE_BEATS)` for slower, `api.nudge(NUDGE_BEATS)` for faster, then `storeTempo()`.
  - `saveSettings(patch: SettingsPatch): Promise<SettingsRead>` and `saveHome(part: HomeSettings): Promise<void>`: each writes the answer into its cache (`queries.settings()`, `queries.home()`).
  - `setPreviewOnly(on: boolean): Promise<void>` becomes `saveSettings({ output: { previewOnly: on } })`.
  - `downloadBackup(): Promise<string>`: `api.backup()`, `saveFile(blob, filename)`, invalidates `queries.settings()`, resolves with the filename.
  - `restoreBackup(file: File): Promise<SettingsRead>`: `api.restore(await file.text())`, writes the answer into `queries.settings()`'s cache, then `resync(queryClient)`.
  - `reconnectMusic(): Promise<void>`, `retryHomeAssistant(): Promise<void>`.
- Produces (`queries.ts`): `queries.settings()` (key `['settings']`); `queries.latencyHistory(id: Id)` (key `['latency-history', id]`, `staleTime: 0`, `gcTime: 0`, `retry: false`); `queries.signals()` gains `retry: false`; `queries.integrations()` reads the settings, with `integrationsOn(read: SettingsRead): string[]`; `export function notServed(error: unknown): boolean`, true for an `ApiError` whose status is 404.
- Produces: `saveFile(blob: Blob, filename: string): void` (`lib/save-file.ts`); `scanText(result: ScanResult): string` (`lights/scan-text.ts`); `seedRest()` also seeds `queries.settings()` with `settingsRead(state)`.
- Removes: `api.setPreviewOnly`, `api.scanDevices`, `api.config`, and their rows in `rest.test.ts`' `CALLS`.

- [ ] **Step 1: Read** §12.3 again for what each route answers, and §9.4's first run ("Find new lights").

- [ ] **Step 2: Write the failing tests**

`scan-text.test.ts`:

```ts
it.each([
  [{ found: [], back: [] }, 'Found no new lights.'],
  [{ found: ['a'], back: [] }, 'Found 1 new light.'],
  [{ found: ['a', 'b'], back: ['c'] }, 'Found 2 new lights. 1 light came back.'],
  [{ found: [], back: ['c', 'd'] }, 'Found no new lights. 2 lights came back.'],
])('%j reads %s', (result, words) => expect(scanText({ ...result, lastScanAt: '2026-09-23T19:02:00Z' })).toBe(words))
```

`actions.test.ts`, in the file's own style (the mock server behind `restOn()`, or its stubs of `api`):

```ts
it('identifyLight resolves with how long the light blinks', async () => { expect(await identifyLight('tube')).toBe(3) })
it("setLatencyOverride writes the server's light into the lights cache, and a refusal leaves the cache alone", async () => {
  // 70: the cached tube's latency.overrideMs is 70.  900: rejects with ApiError 422, and the cache still says 70.
})
it('removeLight reads the lights and the zones again', async () => { /* after it resolves both queries are invalidated; the refetched lights have no rope */ })
it('findLights scans on the new route, keeps when it ended, and reads the lights again', async () => {
  // resolves with { found: [], back: [], lastScanAt }; liveStore.getState().lastScanAt === lastScanAt; no request went to /api/devices/scan.
})
it('nudgeTempo moves a sixteenth of a beat, later for slower and sooner for faster', async () => { /* api.nudge got -1/16, then 1/16; the store's tempo is the answer */ })
it("saveSettings writes the server's answer into the settings cache", async () => { /* fps 30: the cache's settings.output.fps is 30 and its pendingRestart ['output.fps'] */ })
it('setPreviewOnly saves output.previewOnly through the settings', async () => { /* the PUT went to /api/settings, not /api/config */ })
it("saveHome writes the server's home into the home cache", async () => { /* { ceiling: 3 } */ })
it("downloadBackup saves the file under the server's name, then reads the settings again", async () => {
  // vi.mock('@/lib/save-file'): saveFile was called once with a Blob and 'dj-ledfx-backup-….toml'; the settings cache's lastBackup is that file.
})
it('downloadBackup saves nothing when the server refuses', async () => { /* rejects with the ApiError; saveFile wasn't called */ })
it("restoreBackup sends the file's text, keeps the settings it answers, and reads everything again", async () => {
  // new File([backupText], 'evening.toml'): resolves with the SettingsRead; the lights and looks queries are invalidated (resync).
})
it("restoreBackup rejects with the server's words for a file that isn't a backup, and reads nothing again", async () => { /* ApiError 400 */ })
```

`queries.test.ts`: `integrationsOn(settingsRead(state))` is the three names today's test expects, and loses one when its block's `enabled` is false; `notServed(new ApiError(404, 'Not Found', '/api/signals'))` is true, and false for a 500 and for a plain `Error`.

`live/empty-home.test.tsx` and `live/preview-only.test.tsx`: the requests they expect move to `POST /api/lights/scan` and `PUT /api/settings`; the first run's words become `scanText()`'s.

- [ ] **Step 3: Run them to see them fail**

Run: `cd web && npx vitest run src/api/actions.test.ts src/api/queries.test.ts src/lights/scan-text.test.ts src/live/empty-home.test.tsx src/live/preview-only.test.tsx`
Expected: FAIL. The new actions aren't exported, and the two old ones still call `/api/devices/scan` and `/api/config`.

- [ ] **Step 4: Write them**

- Each action is its Interfaces line. None catches: the caller says the failure.
- `saveFile()`: an object URL for the blob, a temporary `<a download={filename}>` clicked and removed, the URL revoked. It has no test of its own (jsdom has no object URLs); the actions' test mocks it and Task 17 downloads in a browser.
- `scanText()`: "Found no new lights." or `Found ${count(n, 'new light')}.`, then ` ${count(b, 'light')} came back.` when `back` isn't empty.
- `empty-home.tsx` says `scanText(await findLights())`.

- [ ] **Step 5: Run the gate**

Run: `cd web && npx vitest run src/api src/lights src/live && npx tsc -b && npm run lint`
Expected: PASS, with nothing left that calls `api.config`, `api.scanDevices` or `api.setPreviewOnly` (`grep -rn "api\.config\|scanDevices\|api\.setPreviewOnly" web/src` prints nothing).

- [ ] **Step 6: Commit**

```bash
git add web/src/api web/src/lib/save-file.ts web/src/lights web/src/live web/src/test/rest.ts
git commit -m "feat(web): actions for light actions, settings and backup; scans and preview only on the new routes"
```

---

### Task 6: The server's name and the sunset stop being fixtures

**Files:**
- Create: `web/.env.mock`, `web/src/env.d.ts`
- Modify: `web/vite.config.ts`, `web/src/chrome/hooks.ts`, `web/src/chrome/state.ts`, `web/src/app/page-meta.ts`, `web/src/app/routes.tsx`, `web/src/shell/app-shell.tsx`, and the tests `chrome/chrome.test.tsx`, `app/app.test.tsx`, `compose/composer.test.tsx`, `live/reconnecting.test.tsx`

**Interfaces:**
- Consumes: `LiveState.inputs` (`inputs.sun.sunset: string | null`); `formatTime()`, `formatDayTime()` (`web/src/lib/format.ts`).
- Produces: `useServerName(): string` (the build's `VITE_SERVER_NAME`, else `window.location.hostname`); `useSunset(): string | null`; `MetaContext.sunset: string | null`.

- [ ] **Step 1: Read** ruling 11, §4.1 (the rail's foot) and §4.2 (the phone's header line). `HERO_CHROME` stays: the `/system` specimen draws it.

- [ ] **Step 2: Write the failing tests**

```ts
// chrome/chrome.test.tsx
it("names the server by the page's own host", () => {
  expect(renderHook(() => useServerName()).result.current).toBe(window.location.hostname)
})
it('takes the name its build was given', () => {
  vi.stubEnv('VITE_SERVER_NAME', 'homeserver')
  expect(renderHook(() => useServerName()).result.current).toBe('homeserver')
})
it("reads the sunset from the sun input, and has none before the inputs arrive or when the sun's time is null", () => {
  expect(renderHook(() => useSunset()).result.current).toBeNull()
  const state = buildScenario('hero', HERO_NOW)
  act(() => seedLive('hero'))
  expect(renderHook(() => useSunset()).result.current).toBe(hhmm(state.inputs.sun.sunset!))
  // then the inputs with sun.sunset null: null.
})

// app/app.test.tsx
it("drops the phone's sunset clause when the sun's time isn't known", () => {
  // The Live handle's phoneContext({ now: HERO_NOW, sunset: null, previewOnly: false, lastFrame: null }) is formatDayTime(HERO_NOW), with no " · ".
})
```

`composer.test.tsx` and `reconnecting.test.tsx` name the server in what they expect: each stubs it first, `beforeEach(() => vi.stubEnv('VITE_SERVER_NAME', 'homeserver'))`.

- [ ] **Step 3: Run them to see them fail**

Run: `cd web && npx vitest run src/chrome/chrome.test.tsx src/app/app.test.tsx`
Expected: FAIL. `useServerName()` returns the fixture's name without the stub, and `useSunset()` returns the fixture's time with an empty store.

- [ ] **Step 4: Write it**

- `web/.env.mock` is one line, `VITE_SERVER_NAME=homeserver`. Vite reads it for `--mode mock` only, so the mock build's screenshots keep their server and a real build has none. It is tracked (`.gitignore` leaves out only `*.local`).
- `web/src/env.d.ts`: `interface ImportMetaEnv { readonly VITE_SERVER_NAME?: string }`.
- `vite.config.ts`: the `test` block gains `unstubEnvs: true`, beside `unstubGlobals`.
- `useServerName()` reads `import.meta.env.VITE_SERVER_NAME ?? window.location.hostname` when it's called, not at import.
- `useSunset()` is `useLive(({ inputs }) => inputs?.sun?.sunset ?? null)`, formatted with `formatTime()`.
- `MetaContext.sunset` is `string | null`, and the Live handle's `phoneContext` leaves out " · sun sets …" when it's null.
- Take out the three "until F6" comments (`chrome/hooks.ts`, `chrome/state.ts`).

- [ ] **Step 5: Run the gate**

Run: `cd web && npx vitest run src/chrome src/app src/shell src/compose src/live && npx tsc -b && npm run lint && grep -rn "homeserver" e2e | grep -v "snapshots"`
Expected: PASS. Every e2e line the grep prints is in a spec that opens the mock build (port 4174), where `.env.mock` still gives that name.

- [ ] **Step 6: Commit**

```bash
git add web/.env.mock web/src/env.d.ts web/vite.config.ts web/src
git commit -m "feat(web): the server's name is the page's host, and the sunset is the sun input's"
```

---

### Task 7: A light a look switched off says which look

**Files:**
- Create: `web/src/lights/switched-off.ts`, `web/src/lights/switched-off.test.ts`, `web/src/lights/use-switched-off.ts`
- Modify: `web/src/stage/show.ts`, `web/src/lights/light-swatch.tsx`, `web/src/live/zone-detail.tsx`, `web/src/stage/tooltip.ts`, `web/src/stage/overlays/light-tooltip.tsx`, `web/src/zones/zone-view.ts` and its callers, and the tests beside them (`show.test.ts`, `light-swatch.test.tsx`, `zone-detail.test.tsx`, `tooltip.test.ts`, `zone-view.test.ts`)

**Interfaces:**
- Consumes: `Light.switchedOffBy`, `LightUpdate.switchedOffBy` (Task 1); `RunningZone` (`zoneId`, `lookName`); the `lights-out` scenario and `runningOf()`, `lightOf()` (Task 3); `count()`.
- Produces:

```ts
// web/src/lights/switched-off.ts
/** What switched a light off: nothing dj-ledfx knows of, or a look, named while its zone still runs. */
export type SwitchedOff = { by: 'elsewhere' } | { by: 'look'; look: string | null }
export function switchedOff(zoneId: Id | null | undefined, running: readonly RunningZone[]): SwitchedOff
export function switchedOffWords(off: SwitchedOff): string
export function switchedOffSentence(lightName: string, off: SwitchedOff): string | null
// web/src/lights/use-switched-off.ts
export function useSwitchedOff(zoneId: Id | null): SwitchedOff      // switchedOff() over the live store's running zones
```

  - `LightState.switchedOffBy: Id | null` (`stage/show.ts`).
  - `colourLine(state, rgb, off?: SwitchedOff)` (`stage/tooltip.ts`); `shortLightsNote(lights, running)` and the zone card's note take the running zones (`zones/zone-view.ts`).

- [ ] **Step 1: Read** ruling 6, §9.1's "Switched off elsewhere" row and §12.3's `switchedOffBy` paragraph. View `State-Sheet.png` for the state's look, which doesn't change.

- [ ] **Step 2: Write the failing tests**

```ts
// switched-off.test.ts            const state = buildScenario('lights-out', HERO_NOW); const look = lookName('goodnight')
it('is elsewhere for a light with no mark', () => {
  expect(switchedOff(null, state.running)).toEqual({ by: 'elsewhere' })
  expect(switchedOff(undefined, state.running)).toEqual({ by: 'elsewhere' })
})
it('names the look running on the zone that switched it off', () => {
  expect(switchedOff(HOME_ZONE, state.running)).toEqual({ by: 'look', look })
})
it("still knows a look did it when that zone no longer runs", () => {
  expect(switchedOff(HOME_ZONE, [])).toEqual({ by: 'look', look: null })
})
it('says it in words', () => {
  expect(switchedOffWords({ by: 'elsewhere' })).toBe('Switched off elsewhere')
  expect(switchedOffWords({ by: 'look', look })).toBe(`Switched off by ${look}`)
  expect(switchedOffWords({ by: 'look', look: null })).toBe('Switched off')
})
it('says what happened and what happens next, only when it knows the look', () => {
  expect(switchedOffSentence('test-lamp', { by: 'look', look })).toBe(
    `${look} switched test-lamp off. It usually comes back on when ${look} is turned off or another look starts here.`,
  )
  expect(switchedOffSentence('test-lamp', { by: 'look', look: null })).toBeNull()
  expect(switchedOffSentence('test-lamp', { by: 'elsewhere' })).toBeNull()
})

// show.test.ts
it("takes switchedOffBy from the push when the push has it, else from the light, else null", () => {
  // light { switchedOffBy: 'home' }, no update → 'home'. The same light with an update { switchedOffBy: null } → null.
  // An update without the key (an older engine) over a light without it → null.
})
```

In the four wording tests, with `lights-out` seeded (`seedRest`, `seedLive`) and one of the whole-home zone's lights:
- `light-swatch.test.tsx`: its accessible name ends `, switched off by ${look}`; the hero's `candle2` still ends `, switched off elsewhere`.
- `zone-detail.test.tsx`: its line reads `Switched off by ${look}`, with no "· rejoins"; `candle2`'s still reads "Switched off elsewhere · rejoins".
- `tooltip.test.ts`: `colourLine(state, null, { by: 'look', look })` is `Switched off by ${look}`; without the third argument it is "Switched off elsewhere".
- `zone-view.test.ts`: the whole-home card's note says `${look} switched ${count(n, 'light')} off` once, long and short alike, where `n` is the zone's lights; one light alone reads `${look} switched ${name} off`; the living zone's note still names `candle2` as today.

- [ ] **Step 3: Run them to see them fail**

Run: `cd web && npx vitest run src/lights src/stage/show.test.ts src/stage/tooltip.test.ts src/live/zone-detail.test.tsx src/zones/zone-view.test.ts`
Expected: FAIL. `@/lights/switched-off` doesn't exist, and all four places say "elsewhere".

- [ ] **Step 4: Write it**

- `switchedOff()`: no id, `{ by: 'elsewhere' }`; else `{ by: 'look', look }` with the `lookName` of the running zone whose `zoneId` it is, or null.
- `lightState()`: `switchedOffBy` is the update's when the update has the key (`'switchedOffBy' in update`), else the light's, else null.
- `LightSwatch`: its words for `switched-off` are `switchedOffWords(useSwitchedOff(state.switchedOffBy))` with a small first letter.
- `zone-detail.tsx`'s `StateWords`: "Switched off elsewhere · rejoins" for `elsewhere`, else `switchedOffWords(off)`.
- `light-tooltip.tsx` passes `useSwitchedOff()`'s answer to `colourLine()`.
- `lightsNote()` takes the running zones. Lights switched off elsewhere read as today. The marked ones are said once per look, after them: `${look} switched ${light.name} off` for one light, `${look} switched ${count(n, 'light')} off` for more; with no look name, `${light.name} switched off` or `${count(n, 'light')} switched off`.
- `stage/overlays/legend.tsx` doesn't change: it names the state.

- [ ] **Step 5: Run the gate**

Run: `cd web && npx vitest run src/lights src/stage src/live src/zones && npx tsc -b && npm run lint`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add web/src/lights web/src/stage web/src/live web/src/zones
git commit -m "feat(web): a light a look switched off says which look"
```

---

### Task 8: Devices: the page's words and numbers

**Files:**
- Create: `web/src/devices/devices-model.ts`, `web/src/devices/devices-model.test.ts`

**Interfaces:**
- Consumes: `Light` (`latency { estimated, measuredMs, overrideMs }`, `sendFps`, `droppedPct`, `room`, `subZone`, `leds`, `protocol`, `capabilities`, `builtInEffects`, `ledOrder`), `Home` (`rooms`, `subZones`), `RunningZone` (`lights`, `lookName`), `AttentionItem` (`subject`), `LightStat`; `LightState` and `lightStates()` (`@/stage/show`, with Task 7's `switchedOffBy`); `SwitchedOff`, `switchedOff()`, `switchedOffWords()` (Task 7); `count()` (`@/live/words`); `formatTime()`, `formatList()`, `formatLatency()` (`@/lib/format`); Task 3's `latencyHistory()`, `lightOf()` and `lights-out`.
- Produces (all pure, no React):

```ts
// web/src/devices/devices-model.ts
export interface DeviceGroup { id: Id | null; name: string; lights: Light[]; looks: string[] }
export function deviceGroups(home: Home, lights: readonly Light[], running: readonly RunningZone[]): DeviceGroup[]
export function groupCount(group: DeviceGroup): string                       // "11 · running", or "11" with no look
export function headWords(lights: readonly Light[]): string                  // "19 lights, 412 LEDs"
export interface Words { text: string; signal: boolean }
export function headFacts(states: readonly LightState[], running: readonly RunningZone[], lastScanAt: string | null): Words[]
export type DeviceFilter = 'all' | 'attention' | 'lifx' | 'govee' | 'openrgb'
export const DEVICE_FILTERS: readonly { id: DeviceFilter; label: string }[]  // All, Needs attention, LIFX, Govee, OpenRGB
export function readFilter(param: string | null): DeviceFilter               // ?show=; anything else is 'all'
export function filterLights(lights: readonly Light[], filter: DeviceFilter, attention: readonly AttentionItem[]): Light[]
export function statusWords(state: LightState, off: SwitchedOff): Words
export interface LatencyCell { ms: number | null; mark: 'set' | 'est' | null }
export function latencyCell(light: Light, state: LightState, stat: LightStat | undefined): LatencyCell
export const DROPPED_SIGNAL_PCT = 1.5
export interface RateCells { sendRate: string; dropped: string; droppedSignal: boolean }
export function rateCells(light: Light, state: LightState, stat: LightStat | undefined): RateCells
export const CAPABILITY_WORDS: Record<Light['capabilities'][number], string> // Colour, Multizone, Matrix, Effects
export function ledOrderWords(order: string): string | null
export function canDoText(light: Light, state: LightState, stat: LightStat | undefined, look: string | null): string
export function lookOn(lightId: Id, running: readonly RunningZone[]): string | null   // the look of the running zone that lists it
export function latencyStats(samples: readonly (number | null)[]): { now: number; avg: number; p95: number } | null
```

- [ ] **Step 1: Read** rulings 2, 6, 16, 17, 18 and 23, §8.7 and §9.1's Devices column. In `Devices.html` read the head, one group header, one row and the open row's text. Don't copy its addresses.

- [ ] **Step 2: Write the failing tests**

```ts
// devices-model.test.ts
const hero = buildScenario('hero', HERO_NOW)
const out = buildScenario('lights-out', HERO_NOW)
const states = (state: ScenarioState) => [...lightStates(state.lights).values()]
const stateOf = (state: ScenarioState, id: Id) => lightStates(state.lights).get(id)!

it('groups by sub-zone, then room, in the order the lights come, as Devices.png draws them', () => {
  const groups = deviceGroups(hero.home, hero.lights, hero.running)
  expect(groups.map((group) => [group.id, groupCount(group), group.looks])).toEqual([
    ['living', '11 · running', [lookName('fireflies')]],
    ['kitchen', '2 · running', [lookName('homesunset')]],
    ['bedroom', '2 · running', [lookName('homesunset')]],
    ['office', '3 · running', [lookName('comets')]],
    ['corridor', '1 · running', [lookName('homesunset')]],
  ])
  const office = hero.home.subZones.find((zone) => zone.id === 'office')!.name
  expect(groups.map((group) => group.name)).toEqual([roomName('living'), roomName('kitchen'), roomName('bedroom'), office, roomName('corridor')])
})
it('puts a light with no room under "No room", and says only the count when nothing runs (Review Focus 3)', () => {
  const stray = { ...lightOf(hero, 'tube'), id: 'test-lamp', room: null, subZone: null }
  const last = deviceGroups(hero.home, [...hero.lights, stray], []).at(-1)!
  expect([last.id, last.name, groupCount(last), last.looks]).toEqual([null, 'No room', '1', []])
})
it('names two looks that share a group, in the running order', () => {
  // A second running zone listing one living-room light: the group's looks are both names, each once.
})
it("says the head as Devices.png does", () => {
  expect(headWords(hero.lights)).toBe('19 lights, 412 LEDs')
  expect(headFacts(states(hero), hero.running, hero.lastScanAt)).toEqual([
    { text: '17 streaming', signal: false },
    { text: '1 offline', signal: true },
    { text: '1 switched off elsewhere', signal: false },
    { text: 'Last scan 19:02', signal: false },
  ])
  expect(headFacts(states(hero), hero.running, null).map((fact) => fact.text)).not.toContain('Last scan 19:02')
})
it('counts the lights a look switched off apart, by look', () => {
  const look = lookName('goodnight')
  const n = runningOf(out, HOME_ZONE).lights.length
  expect(headFacts(states(out), out.running, null).map((fact) => fact.text)).toContain(`${n} switched off by ${look}`)
  // With running [] the same lights read `${n} switched off`.
})
it('filters', () => {
  expect(readFilter(null)).toBe('all'); expect(readFilter('govee')).toBe('govee'); expect(readFilter('nope')).toBe('all')
  expect(filterLights(hero.lights, 'govee', []).map((light) => light.id)).toEqual(['kcorner'])
  expect(filterLights(hero.lights, 'attention', hero.attention).map((light) => light.id)).toEqual(['rope'])
  expect(filterLights(hero.lights, 'all', [])).toHaveLength(19)
})
it("says each status in §9.1's words", () => {
  const elsewhere = { by: 'elsewhere' } as const
  const look = lookName('goodnight')
  expect(statusWords(stateOf(hero, 'tube'), elsewhere)).toEqual({ text: 'Streaming', signal: false })
  expect(statusWords(stateOf(hero, 'rope'), elsewhere)).toEqual({ text: 'Offline since 17:02', signal: true })
  expect(statusWords(stateOf(hero, 'candle2'), elsewhere).text).toBe('Switched off elsewhere · rejoins')
  expect(statusWords(stateOf(hero, 'candle2'), { by: 'look', look }).text).toBe(`Switched off by ${look}`)
  expect(statusWords(stateOf(hero, 'candle2'), { by: 'look', look: null }).text).toBe('Switched off')
  // own-effect: 'Own effect · LIFX Flame', and 'Own effect' with no name. streamed-copy: 'Streamed copy'.
  // reconnecting: 'Reconnecting'. idle: 'Idle · on' (power true), 'Idle · off' (false), 'Idle' (null). None of them signal.
})
it('reads the latency, its mark, the send rate and the drops', () => {
  const tube = lightOf(hero, 'tube')
  expect(latencyCell(tube, stateOf(hero, 'tube'), undefined)).toEqual({ ms: tube.latency.measuredMs, mark: null })
  expect(latencyCell(tube, stateOf(hero, 'tube'), { id: 'tube', send_fps: 20, latency_ms: 43, dropped_pct: 2 })).toEqual({ ms: 43, mark: null })
  expect(latencyCell(lightOf(hero, 'neon'), stateOf(hero, 'neon'), undefined).mark).toBe('set')
  expect(latencyCell(lightOf(hero, 'kcorner'), stateOf(hero, 'kcorner'), undefined).mark).toBe('est')
  expect(latencyCell(lightOf(hero, 'rope'), stateOf(hero, 'rope'), undefined)).toEqual({ ms: null, mark: null })
  expect(rateCells(lightOf(hero, 'rope'), stateOf(hero, 'rope'), undefined)).toEqual({ sendRate: '—', dropped: '—', droppedSignal: false })
  expect(rateCells(tube, stateOf(hero, 'tube'), { id: 'tube', send_fps: 19.6, latency_ms: 43, dropped_pct: 1.51 })).toEqual({
    sendRate: '20 fps', dropped: '1.5%', droppedSignal: true,
  })
  expect(rateCells(tube, stateOf(hero, 'tube'), { id: 'tube', send_fps: 20, latency_ms: 43, dropped_pct: 1.5 }).droppedSignal).toBe(false)
})
it('says the LED order', () => {
  expect(['bottom-to-top', 'top-to-bottom', 'along-path', 'reverse-path', 'rows', 'columns', '', 'spiral'].map(ledOrderWords)).toEqual([
    'bottom → top', 'top → bottom', 'along its path', 'against its path', 'row by row', 'column by column', null, null,
  ])
})
it('composes Can do from what is served', () => {
  const tube = lightOf(hero, 'tube')
  const effects = formatList(tube.builtInEffects.map((name) => name.replace('LIFX ', '')))
  const look = lookName('fireflies')
  expect(lookOn('tube', hero.running)).toBe(look)
  expect(canDoText(tube, stateOf(hero, 'tube'), undefined, look)).toBe(
    `LIFX ${effects} built in. In ${look} it gets a streamed frame ${tube.sendFps} times a second.`,
  )
  expect(canDoText(tube, stateOf(hero, 'tube'), undefined, null)).toBe(`LIFX ${effects} built in.`)
  expect(canDoText(lightOf(hero, 'kcorner'), stateOf(hero, 'kcorner'), undefined, null)).toBe('No built-in effects.')
  // own-effect with ownEffect 'LIFX Flame': `… In ${look} it runs its own LIFX Flame.`
  // streamed-copy of 'LIFX Flame' at 20: `… In ${look} it gets a streamed copy of LIFX Flame 20 times a second.`
  // An offline light, with a look or without: the first sentence only.
})
it("has the open row's three numbers from the served history", () => {
  expect(latencyStats(latencyHistory(lightOf(hero, 'tube')).samples)).toEqual({ now: 42, avg: 44, p95: 57 })
  expect(latencyStats([null, 40, null, 44, null])).toEqual({ now: 44, avg: 42, p95: 44 })
  expect(latencyStats([null, null])).toBeNull()
  expect(latencyStats([])).toBeNull()
})
```

- [ ] **Step 3: Run them to see them fail**

Run: `cd web && npx vitest run src/devices/devices-model.test.ts`
Expected: FAIL. `./devices-model` doesn't exist.

- [ ] **Step 4: Write it**

- `deviceGroups()`: a light's group id is `subZone ?? room ?? null`; the name is the sub-zone's, else the room's, else the id, and "No room" for null. Groups in the order their first light comes. `looks` is the `lookName` of each running zone whose `lights` holds one of the group's, in `running`'s order, each name once.
- `headFacts()`, in this order, each only when its count is above zero: one fact per status in the Status column's own words, lower case (`streaming`, `own effect`, `streamed copy`, `offline` in signal, then the switched-off lights: `switched off elsewhere`, `switched off by ${look}` once per look in `running`'s order, `switched off` for a mark with no look; then `idle`, `reconnecting`); last, `Last scan ${formatTime(new Date(lastScanAt))}` when it isn't null.
- `filterLights()`: `attention` keeps the lights some item's `subject` names (`type === 'light'`); a protocol filter compares `light.protocol` in lower case.
- `latencyCell()`: no number for an offline or switched-off light. Else `stat?.latency_ms ?? light.latency.overrideMs ?? light.latency.measuredMs ?? null`. The mark is `'set'` when `overrideMs` isn't null, else `'est'` when `estimated`.
- `rateCells()`: "—" twice for an offline or switched-off light. Else `${Math.round(fps)} fps` and `${pct.toFixed(1)}%` from the stat, else the light's own `sendFps` and `droppedPct`; signal when the number is above `DROPPED_SIGNAL_PCT`.
- `canDoText()`: when every built-in effect's name starts with the protocol, the protocol is said once (`LIFX Morph and Flame built in.`); otherwise the names as they are; with none, "No built-in effects." The second sentence only with a look and one of the three streamed statuses; `streamed-copy` with no effect name says "a streamed copy".
- `latencyStats()`: over the samples that aren't null. `now` is the last, `avg` the rounded mean, `p95` the nearest rank: `sorted[Math.ceil(0.95 * n) - 1]`.

- [ ] **Step 5: Run the gate**

Run: `cd web && npx vitest run src/devices && npx tsc -b && npm run lint`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add web/src/devices
git commit -m "feat(web): the Devices page's groups, counts, status words and latency numbers"
```

---

### Task 9: Devices: the table

**Files:**
- Create: `web/src/pages/devices.tsx`, `web/src/pages/devices.test.tsx`, `web/src/devices/devices-head.tsx`, `web/src/devices/device-row.tsx`, `web/src/devices/status-cell.tsx`, `web/src/devices/use-identify.ts`, `web/src/devices/device-detail.tsx`
- Modify: `web/src/app/routes.tsx:76-77`

**Interfaces:**
- Consumes: everything Task 8 produces; `identifyLight(id): Promise<number>` (seconds), `findLights(): Promise<ScanResult>`, `failureText()` (Task 5, `@/api/actions`); `scanText(result)` (Task 5, `@/lights/scan-text`); `LiveState.lastScanAt` (Task 2); `useSwitchedOff(zoneId)` (Task 7); `queries.lights()`, `queries.home()`; `useLive`, `useLiveShallow` (`@/api/live-store`); `lightState()` (`@/stage/show`); `useAnnounce()`; `Button`, `IconButton`, `Chip`, `Menu`, `MenuItem`, `MenuLinkItem`, `EmptyState`. `REFUSED`, the mock's refusal sentences (Task 3, `@/api/mocks/mock-server`).
- Produces:
  - `DevicesPage()` (`pages/devices.tsx`), mounted on `devices` with a child route `:deviceId` whose element is null, as Live keeps its zone routes, so opening a row doesn't remount the table.
  - `DeviceRow({ light, open, search }: { light: Light; open: boolean; search: string })`: the light's `<tr>`, its parts row when it has parts, and, when open, a row holding its `DeviceDetail`. `search` is the page's query string, kept on every link.
  - `useIdentify(light: Light): Identify` (`devices/use-identify.ts`), with `interface Identify { busy: boolean; run: () => void }`: one blink at a time for a light. The row holds it and hands it to its detail, so both buttons are busy together.
  - `DeviceDetail({ light, state, stat, identify }: { light: Light; state: LightState; stat: LightStat | undefined; identify: Identify })` (`devices/device-detail.tsx`): in this task only its first line, `${count(light.leds, 'LED')} · ${ledOrderWords(light.ledOrder)}` (the count alone when the order has no words). Task 10 fills it.
  - `StatusCell({ state }: { state: LightState })`: `statusWords()` with `useSwitchedOff(state.switchedOffBy)`, and the mark `Devices.html` and `State-Sheet.png` draw for the state.
  - Every row carries `data-light={light.id}`; the open row's detail row carries `data-detail={light.id}`. Later tasks and the browser tests find rows by them.

- [ ] **Step 1: Read** rulings 7, 12, 18, 20, 21 and 27, §8.7, §6.7's `DeviceRow` and §9.1. Read `Devices.html` from its head to the end of the first group, and its PC row; view `Devices.png`.

- [ ] **Step 2: Write the failing tests**

`devices.test.tsx`. `beforeEach`: `const state = seedRest()`, `seedLive()`, and `liveStore.setState({ lastScanAt: state.lastScanAt })`. `row(id)` is `document.querySelector('[data-light="id"]')`. Each case renders `renderApp('/next/devices')` unless it names a path. "Announced" means the page's one status region has the text: `expect(screen.getByRole('status')).toHaveTextContent(text)`.

```ts
it('says the head, and the last scan once the server has said it (Review Focus 2)', async () => {
  liveStore.setState({ lastScanAt: null })
  renderApp('/next/devices')
  expect(await screen.findByText(headWords(state.lights))).toBeInTheDocument()
  for (const fact of headFacts([...lightStates(state.lights).values()], state.running, null)) expect(screen.getByText(fact.text)).toBeInTheDocument()
  expect(screen.queryByText(/Last scan/)).toBeNull()
  act(() => liveStore.setState({ lastScanAt: state.lastScanAt }))
  expect(screen.getByText('Last scan 19:02')).toBeInTheDocument()
})
it('draws a group per deviceGroups() and a row per light, in order', async () => {
  // Each group header: its name, groupCount() and its looks. [data-light] in document order is GET /lights' order.
  // The tube's row: its name as a link to /next/devices/tube, `${model} · ${address}`, its LEDs, a chip per capability in
  // CAPABILITY_WORDS, 'Streaming', and latencyCell()/rateCells() in words (formatLatency(ms), '20 fps', '0.4%').
})
it('tags an override SET and an estimate est., and dashes an offline light', async () => {
  // within(row('neon')): 'SET'. within(row('kcorner')): 'est.'. No other row has either.
  // within(row('rope')): 'Offline since 17:02' and three '—'.
})
it("draws a PC's parts under its row, always", async () => {
  // After row('pc'): `${count(parts.length, 'part')}, one device`, then each part's name and LED count. No other light has such a row.
})
it('keeps the filter in the URL', async () => {
  const router = renderApp('/next/devices?show=govee')
  // Only kcorner's row is drawn, and its group. The Govee button has aria-pressed="true".
  // Click 'Needs attention': router.state.location.search is '?show=attention', only rope's row. Click 'All': the search is ''.
  // ?show=nope draws everything, with All pressed.
})
it('says so when a filter leaves nothing', async () => {
  // No attention items and ?show=attention: 'No lights need attention.'  A home without the protocol: 'No Govee lights.'
  // The first-run scenario (no lights at all): the head with its button, and 'No lights yet.'
})
it('opens a row by its link and by a click on the row, and closes it the same way', async () => {
  const router = renderApp('/next/devices?show=lifx')
  // Click the tube's name: the path is /devices/tube and the search is still ?show=lifx; [data-detail="tube"] is drawn and the
  // link has aria-current="true". Click it again: /devices?show=lifx, no detail row.
  // A click on the row's status cell opens it too. A click on its Identify or More button doesn't.
  // Opening another row closes the first: one detail row at a time.
})
it('opens the row a link names', async () => {
  renderApp('/next/devices/tube')
  expect(await screen.findByText('52 LEDs · bottom → top')).toBeInTheDocument()
})
it("goes back to the table and says so when the URL names a light that isn't there (Review Focus 3)", async () => {
  const router = renderApp('/next/devices/nope?show=lifx')
  await waitFor(() => expect(router.state.location.pathname).toBe('/devices'))
  expect(router.state.location.search).toBe('?show=lifx')
  expect(screen.getByRole('status')).toHaveTextContent("That light isn't here any more.")
  // The same when the open light leaves GET /lights while its row is open (set the lights query's data without it).
  // Not before the lights have loaded: a pending query moves nothing and says nothing.
})
it('blinks a light, and is busy for as long as the server says (Review Focus 5)', async () => {
  // vi.useFakeTimers; identifyLight (spied on @/api/actions) resolves 3. Click 'Identify {name}': called once with the id, the
  // button is disabled, `Blinking ${name}.` is announced. A second click sends nothing. After 3000 ms it is enabled again.
})
it("says why a light can't blink, in the server's words, and gives the button back at once (Review Focus 5)", async () => {
  // identifyLight rejects with new ApiError(409, REFUSED.held(name, roomName('kitchen')), path), the likeliest refusal in a real
  // home: failureText(`blink ${name}`, error) is announced, the server's sentence whole, and the button is enabled.
})
it('finds new lights once at a time, and says what it found (Review Focus 5)', async () => {
  // findLights pending: the button is disabled and reads 'Finding lights…'; a second click sends nothing.
  // It resolves { found: ['a'], back: [], lastScanAt }: scanText(result) is announced and the button reads 'Find new lights'.
  // It rejects: failureText('find new lights', error) is announced and the button is back.
})
it('offers Details and Show in map under More', async () => {
  // Open 'More for {name}': a menu named `More for ${name}` with 'Details' (opens the row) and 'Show in map', a link to /next/map/{id}.
})
it('says the load failed, and tries again', async () => {
  // The lights query in error with nothing cached: 'No lights to show', failureText('load the lights', error) and a Try again button that refetches.
})
it('has one status region', async () => {
  // Once the table is drawn: screen.getAllByRole('status') has length 1.
})
```

- [ ] **Step 3: Run them to see them fail**

Run: `cd web && npx vitest run src/pages/devices.test.tsx`
Expected: FAIL. `/next/devices` still draws the F6 placeholder.

- [ ] **Step 4: Write it**

- **The route:** `{ path: 'devices', handle: DEVICES, element: <DevicesPage />, children: [{ path: ':deviceId', handle: DEVICES, element: null }] }`.
- **The page** reads `queries.lights()` and `queries.home()`, and from the live store `running`, `attention` and `lastScanAt`. The open light is `useParams().deviceId`, the filter `readFilter(searchParams.get('show'))`. Nothing is drawn until the lights and the home have loaded; a failed load is the `EmptyState` above.
- **The head:** `headWords()`, then the facts with a signal fact in the signal colour, then the filter and the button. The filter is a `role="group"` named "Show" of `DEVICE_FILTERS` buttons with `aria-pressed`; `all` removes `show` from the URL, and each change replaces the history entry.
- **The table** is one `<table>` with the render's eight column heads (the last, "Actions", is there for screen readers as the render has it), inside a frame that scrolls sideways and can be focused (`tabIndex={0}`, `role="region"`, named "Lights"), so the page itself never scrolls sideways (ruling 7). Each group is a `<tbody>` whose first row is the group's header, a `<th scope="rowgroup">` across the table.
- **A row** reads its own light's update and stat from the live store with `useLiveShallow`, so the 1 Hz `stats` message re-renders only the rows whose numbers moved. Its name is a `<Link>`: to `/devices/{id}` plus the search, or back to `/devices` plus the search when it is the open row, which also has `aria-current="true"`. The `<tr>`'s own `onClick` does the same navigation for a mouse, and does nothing when the click landed in a button, a link or a menu.
- **Identify** is an `IconButton` named `Identify ${name}`, on `useIdentify()`: `run()` does nothing while busy; otherwise it calls `identifyLight()`, which answers the seconds, announces `Blinking ${name}.` and stays busy until that long after the answer. A refusal announces ``failureText(`blink ${name}`, error)`` and ends the busy state at once.
- **More** is an `IconButton` named `More for ${name}` opening a `Menu` with the same name: `MenuItem` "Details" and `MenuLinkItem` "Show in map" to `/map/{id}`. Task 11 adds the third item.
- **The unknown light:** an effect on the page, once the lights have loaded: when `deviceId` is set and no light has it, `navigate('/devices' + search, { replace: true })` and announce the sentence. Task 11 keeps this page's own removal from saying it.

- [ ] **Step 5: Run the gate**

Run: `cd web && npx vitest run src/pages/devices.test.tsx src/devices src/app && npx tsc -b && npm run lint`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add web/src/pages/devices.tsx web/src/pages/devices.test.tsx web/src/devices web/src/app/routes.tsx
git commit -m "feat(web): the Devices table: groups, live numbers, the filter, identify and find new lights"
```

---

### Task 10: Devices: the open row

**Files:**
- Create: `web/src/devices/strip-writer.ts`, `web/src/devices/strip-writer.test.ts`, `web/src/devices/led-strip.tsx`, `web/src/devices/sparkline.tsx`, `web/src/devices/use-latency-series.ts`, `web/src/devices/use-latency-series.test.tsx`, `web/src/devices/device-detail.test.tsx`
- Modify: `web/src/devices/device-detail.tsx`, `web/src/devices/devices-model.ts` and its test

**Interfaces:**
- Consumes: Task 9's `DeviceDetail` props and `Identify`; Task 8's `canDoText()`, `lookOn()`, `latencyStats()`, `ledOrderWords()`; `queries.latencyHistory(id)` and `notServed(error)` (Task 5); `LightStat.measured_ms` (Task 2); `switchedOffSentence()`, `useSwitchedOff()` (Task 7); Task 3's `latencyHistory()` and the mock's history route; `frames` (`@/api/live`), `LightFrame` (`@/api/frames`), `swatchFill()` (`@/lib/light-colour`), `isStreamed()`, `restingColour()` (`@/stage/show`), `LIVE_SPEC.reducedMotionMs`, `useReducedMotion()` (`@/lib/use-media-query`), `formatLatency()`, `Button`, `ButtonLink`; in tests `pushFrame()`, `restOn()`, `startMockServer()` (`@/test/live`).
- Produces:

```ts
// web/src/devices/strip-writer.ts
export const STRIP_CELLS_MAX = 64                                                   // ruling 31
export function stripCells(leds: number): number                                    // 1 to STRIP_CELLS_MAX
export function stripFills(frame: LightFrame, cells: number): string[]              // a swatchFill() per cell, first LED first
export interface Strip { element: HTMLElement; lightId: Id; state: LightState; calm: boolean }
export function registerStrip(strip: Strip): () => void                             // paints element's children; the return stops it
// web/src/devices/led-strip.tsx
export function LedStrip({ light, state }: { light: Light; state: LightState })
// web/src/devices/devices-model.ts
export function sparkPath(samples: readonly (number | null)[], width: number, height: number): string
// web/src/devices/sparkline.tsx
export function Sparkline({ samples, label }: { samples: readonly (number | null)[]; label: string })
// web/src/devices/use-latency-series.ts
export const SERIES_LENGTH = 60
export function useLatencySeries(lightId: Id): readonly (number | null)[] | null    // null: nothing to draw
```

- [ ] **Step 1: Read** rulings 1, 6, 8, 23, 30 and 31, §6.7's `DeviceDetail`, §7.5 and `web/src/lights/swatch-writer.ts`, whose loop the strip's writer follows. Read `Devices.html`'s open row (the row after the one that holds "More for" the open light) for its layout and sizes; view `Devices.png`.

- [ ] **Step 2: Write the failing tests**

```ts
// strip-writer.test.ts        const frameOf = (leds: number[][]): LightFrame => ({ rgb: Uint8Array.from(leds.flat()), seq: 1, count: leds.length, at: 0, recent: 1 })
it('draws a cell per LED, up to the cap', () => {
  expect([0, 1, 52, 64, 150].map(stripCells)).toEqual([1, 1, 52, 64, 64])
})
it("fills each cell with its LED's swatch fill, first LED first", () => {
  const leds = [[255, 0, 0], [0, 0, 0], [0, 0, 255]]
  expect(stripFills(frameOf(leds), 3)).toEqual(leds.map((led) => swatchFill(led as [number, number, number])))
  expect(stripFills(frameOf([[9, 9, 9]]), 1)).toEqual([swatchFill([9, 9, 9])])
})
it('samples a longer light evenly, from its first LED to its last', () => {
  const fills = stripFills(frameOf(Array.from({ length: 150 }, (_, i) => [i, 0, 0])), 64)
  expect(fills).toHaveLength(64)
  expect([fills[0], fills[63]]).toEqual([swatchFill([0, 0, 0]), swatchFill([149, 0, 0])])
  expect(fills[10]).toBe(swatchFill([Math.round((10 * 149) / 63), 0, 0]))
})

// devices-model.test.ts
it('draws the samples as one line, broken at each gap', () => {
  expect(sparkPath([10, 20, 30], 100, 10)).toBe('M0 10L50 5L100 0')
  expect(sparkPath([10, 20, null, 20, 10], 100, 10).match(/M/g)).toHaveLength(2)
  expect(sparkPath([7, 7, 7], 100, 10)).toBe('M0 5L50 5L100 5')
  expect(sparkPath([null, null], 100, 10)).toBe('')
  expect(sparkPath([], 100, 10)).toBe('')
  expect(sparkPath([42], 100, 10)).toBe('M0 5')   // a lone sample: no line yet, and no NaN
})
```

`use-latency-series.test.tsx`, with `renderHook` under the app's `queryClient`, `seedRest()`, `restOn(startMockServer())`, and `history = latencyHistory(lightOf(state, 'tube')).samples`. `stats(entries)` applies a `stats` message to `liveStore` through `applyMessage`.

```ts
it('is nothing until the history lands, then the history', async () => {
  // null first; then toEqual(history), 60 long.
})
it('adds a sample for each stats message after that, and keeps sixty', async () => {
  // stats([{ id: 'tube', …, measured_ms: 50 }]) then 51: the series is [...history.slice(2), 50, 51].
})
it("adds a gap when a stats message doesn't have the light, and nothing for a light it isn't about (Review Focus 3)", async () => {
  // stats([{ id: 'nope', …, measured_ms: 9 }]): the series ends with null, and is still 60 long.
})
it('grows from a short or an empty history, as after an engine start', async () => {
  // api.latencyHistory resolving { everyS: 1, samples: [40, 41] }: [40, 41], then [40, 41, 50] after a stats message.
  // Resolving { everyS: 1, samples: [] }: [], then [50].
})
it('leaves out what came before the history', async () => {
  // A stats message while the query is pending isn't in the series once it lands.
})
it('starts again for another light', async () => {
  // rerender with 'neon': null, then neon's own history, with none of the tube's added samples.
})
it("is nothing, and asks once, on an engine without the route (Review Focus 2)", async () => {
  // vi.spyOn(api, 'latencyHistory') rejecting new ApiError(404, 'Not Found', path): null after it settles;
  // two more stats messages later the spy has still been called once.
})
```

`device-detail.test.tsx`: `seedRest()`, `seedLive()`, `restOn(startMockServer())`, `renderApp('/next/devices/tube')`; `detail()` is `[data-detail="tube"]`.

```ts
it("paints a cell per LED from the light's frame", async () => {
  // vi.useFakeTimers. pushFrame('tube', 1, rgb of 52 LEDs), act(() => vi.advanceTimersToNextFrame()):
  // the img named 'LEDs in live colour' has 52 children whose style.background are stripFills(frame, 52), as the browser spells them.
  // With reduced motion (setReducedMotion(true)) a second frame at once isn't painted until LIVE_SPEC.reducedMotionMs has passed.
})
it("rests a light that isn't streamed", async () => {
  // /next/devices/rope: every cell is swatchFill([0, 0, 0]), whatever frame is pushed.
})
it('says what the light can do', async () => {
  // Under 'Can do': canDoText(tube, its state, its stat, lookOn('tube', state.running)).
})
it('draws the last 60 s and its three numbers, and moves on with stats', async () => {
  // An img named 'Latency, last 60 seconds'; beside now, avg and p95: '42 ms', '44 ms', '57 ms'.
  // A stats message with the tube's measured_ms 50: now reads '50 ms'.
})
it('draws the picture as soon as an engine that has just started has a sample', async () => {
  // api.latencyHistory resolves { everyS: 1, samples: [] }: no 'Latency · last 60 s' yet, and the rest of the row is there.
  // A stats message with the tube's measured_ms 50: the block is drawn, and now, avg and p95 all read '50 ms'.
})
it('draws no latency picture on an engine without the route (Review Focus 2)', async () => {
  // api.latencyHistory rejects with a 404: no 'Latency · last 60 s', no img, and the rest of the row is there.
})
it('says which look switched the light off', async () => {
  // lights-out, /next/devices/bedl: switchedOffSentence(name, { by: 'look', look: lookName('goodnight') }) is in the row.
  // The hero's candle2, switched off elsewhere: no such sentence.
})
it('prints the MAC and the firmware only for a light that has them', async () => {
  // tube: '00:00:5E:00:53:01 · fw 3.90'. bedl: no 'fw' anywhere in its detail.
})
it('goes to the map and blinks from here too', async () => {
  // 'Show in map' is a link to /next/map/tube. Clicking the detail's 'Identify' calls identifyLight('tube') once, and
  // both it and the row's 'Identify {name}' are disabled while it blinks.
})
```

- [ ] **Step 3: Run them to see them fail**

Run: `cd web && npx vitest run src/devices`
Expected: FAIL. `./strip-writer` and `./use-latency-series` don't exist, and the open row has one line.

- [ ] **Step 4: Write it**

- **`stripFills()`:** cell `c` of `n` takes LED `Math.round((c * (count - 1)) / (n - 1))`, and LED 0 when there is one cell.
- **`registerStrip()`** follows `swatch-writer.ts`: its own loop, asleep on `frames.onNextFrame()`, one animation frame per wake, a calm strip repainted at most once per `LIVE_SPEC.reducedMotionMs`. It writes a cell only when its fill changed. A light that isn't streamed, or has no frame yet, has every cell at `swatchFill(restingColour(state) ?? [0, 0, 0])`. Stopping takes the paint off.
- **`LedStrip`:** `stripCells(light.leds)` empty cells in a `role="img"` named "LEDs in live colour", registered in an effect on the light's id, its state and reduced motion.
- **`sparkPath()`:** x is the sample's index over the last index (0 for a lone sample), times the width; y runs from the smallest sample at the bottom to the largest at the top, and a flat line sits at half height; each number rounded to one decimal; an `M` after every gap.
- **`Sparkline`:** an `<svg role="img" aria-label={label}>` holding the one path, stretched to its box with a stroke that doesn't scale. Size and stroke are the render's.
- **`useLatencySeries()`:** `useQuery(queries.latencyHistory(lightId))`, and one `liveStore.subscribe()` that, once the history has landed, adds `stats?.[lightId]?.measured_ms ?? null` each time the store's `stats` object changes. What it added is dropped when the light changes or the history is fetched again. It returns the last `SERIES_LENGTH` of the history and what it added, and null while the query is pending or has failed. Nothing is said about a failure: the row works without the picture.
- **`DeviceDetail`**, in the render's three columns and order: the first line, `LedStrip`, the switched-off sentence when there is one, "Can do" and its paragraph, then `ButtonLink` "Show in map" to `/map/{id}` and `Button` "Identify" on `identify`; "Latency · last 60 s" with the `Sparkline` (label "Latency, last 60 seconds") and now, avg and p95 through `formatLatency()`, the whole block left out when the series or `latencyStats()` is null; last, `${mac} · fw ${firmware}`, or the one that's served, or nothing. Task 11 puts the override and Remove above that line.

- [ ] **Step 5: Run the gate**

Run: `cd web && npx vitest run src/devices src/pages/devices.test.tsx && npx tsc -b && npm run lint`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add web/src/devices
git commit -m "feat(web): a device's open row: its LEDs live, what it can do and its last 60 s of latency"
```

---

### Task 11: Devices: the latency override and Remove, and how a control saves

**Files:**
- Create: `web/src/forms/use-saver.ts`, `web/src/forms/use-saver.test.tsx`, `web/src/forms/saved-note.tsx`, `web/src/forms/saving-field.tsx`, `web/src/forms/saving-field.test.tsx`, `web/src/devices/latency-override.tsx`, `web/src/devices/remove-light.tsx`
- Modify: `web/src/devices/device-detail.tsx`, `web/src/devices/device-row.tsx`, `web/src/pages/devices.tsx`, `web/src/design/confirm-dialog.tsx`, and the tests `devices/device-detail.test.tsx`, `pages/devices.test.tsx`, `design/confirm-dialog.test.tsx`

**Interfaces:**
- Consumes: `setLatencyOverride(id, overrideMs): Promise<void>`, `removeLight(id): Promise<void>`, `failureText()` (Task 5); the mock's latency and remove routes (Task 3); Task 9's row, More menu and page; Task 10's `DeviceDetail`; `ApiError` (`@/api/rest`); `useAnnounce()`; `Field`, `Segmented`, `Button`, `Icon`, `ConfirmDialog`, `MenuItem`. `REFUSED`, the mock's refusal sentences (Task 3, `@/api/mocks/mock-server`).
- Produces:

```ts
// web/src/forms/use-saver.ts
export type SaveState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved' } | { kind: 'refused'; detail: string }
export const SAVED_MS = 2000
export interface Saver<T> { state: SaveState; run: (value: T) => Promise<boolean> }   // resolves true when it saved
/** `what` finishes "Couldn't …" when the server gave no reason of its own. */
export function useSaver<T>(save: (value: T) => Promise<unknown>, what?: string): Saver<T>   // what = 'save this'
export function refusalText(error: unknown, what: string): string

// web/src/forms/saved-note.tsx
/** Under a control: the refusal, or "Saved", or the restart note while `waits`. Always in the page, so `id` can describe the control. */
export function SavedNote({ id, state, waits = false }: { id: string; state: SaveState; waits?: boolean })

// web/src/forms/saving-field.tsx
export interface SavingFieldProps<T> {
  label: string
  unit?: string
  value: string                         // what the server has, as the field prints it
  parse: (text: string) => T | null     // null: the text can't be read
  saver: Saver<T>
  invalid?: string                      // what a null parse says; 'Type a number.' unless given
  waits?: boolean
  disabled?: boolean
  inputMode?: 'numeric' | 'decimal' | 'text'
  className?: string
}
export function SavingField<T>(props: SavingFieldProps<T>)

// web/src/devices/latency-override.tsx, web/src/devices/remove-light.tsx
export function LatencyOverride({ light }: { light: Light })
export function RemoveLight({ light, open, onOpenChange }: { light: Light; open: boolean; onOpenChange: (open: boolean) => void })
```

  - `ConfirmDialogProps`: `trigger` becomes optional, and `open?: boolean` and `onOpenChange?: (open: boolean) => void` are added. Without a trigger the caller opens it.
  - `DeviceDetail` gains `onRemove: () => void`.

- [ ] **Step 1: Read** rulings 14, 25 and 27, Review Focus 1, §12.3's "Light actions", and `Devices.html`'s override block and Remove button.

- [ ] **Step 2: Write the failing tests**

`use-saver.test.tsx`, with `renderHook` under `<AnnounceContext value={said}>`, `said` a `vi.fn()`:

```ts
it('goes saving, then saved for two seconds, then idle', async () => {
  // vi.useFakeTimers. run(1) with a save that resolves: 'saving', then 'saved', and after SAVED_MS 'idle'. run() resolved true.
})
it("keeps the server's sentence when it refuses, says it, and resolves false (Review Focus 1)", async () => {
  // save rejects new ApiError(422, REFUSED.override, '/api/lights/tube/latency'):
  // state is { kind: 'refused', detail: REFUSED.override }; said was called once, with that sentence.
})
it("says the server didn't answer when it didn't (Review Focus 1)", async () => {
  expect(refusalText(new ApiError(0, '', '/api/settings'), 'save this')).toBe("Couldn't save this. The server didn't answer.")
  expect(refusalText(new ApiError(500, 'Internal Server Error', '/api/settings'), 'set the override')).toBe("Couldn't set the override. Internal Server Error")
  expect(refusalText(new ApiError(422, REFUSED.hostPort, '/api/settings'), 'save this')).toBe(REFUSED.hostPort)
})
it('is never saved while the server has not answered', async () => {
  // A save that never settles: still 'saving' after 60 s of fake time, and said was never called.
})
it('lets the latest run win', async () => {
  // run(1) pending; run(2) resolves; then run(1) rejects: the state went saved and stays so (then idle), and nothing is said.
})
it('clears a refusal with the next good save (Review Focus 1)', async () => { /* refused, then run() resolves: 'saved' */ })
```

`saving-field.test.tsx`, with a host component that calls `useSaver(save)` and renders `<SavingField label="Override" unit="ms" value={value} parse={…Number or null…} saver={saver} />`:

```ts
it('shows what the server has, and follows it while nothing is typed', …)
it('saves on blur and on Enter, only when the text changed', …)        // save called with the parsed value, once each
it("says 'Type a number.' under the field and sends nothing when the text can't be read", …)
it("keeps what was typed after a refusal, with the server's sentence under it (Review Focus 1)", async () => {
  // Type 900, Enter; save rejects a 422: the field still says 900, has aria-invalid="true" and
  // toHaveAccessibleDescription(REFUSED.override). The value prop hasn't moved.
})
it('clears the error with a later good save, and shows Saved for two seconds', …)
it('puts the saved value back on Escape, and takes the error with it', …)
it('says the restart note for as long as waits is set', …)             // 'Saved · applies when the server next starts', with no timer
```

`device-detail.test.tsx` (the server is the mock: `restOn(startMockServer())`):

```ts
it('reads Auto for a measured light and Set, with its number, for an overridden one', async () => {
  // tube: in the group 'Latency override', Auto is pressed, the field 'Override, in milliseconds' is empty and disabled, and the help
  // reads 'Auto measures the round trip as it sends. Set a value if the light lands early or late.'
  // neon: Set is pressed and the field says its overrideMs. kcorner (an estimate): 'Auto uses an estimate for this light. Set a value if it lands early or late.'
})
it("sets the override to the light's measure when Set is chosen, and takes it off with Auto", async () => {
  // Click Set on the tube: PUT { overrideMs: Math.round(measuredMs) }; the row's latency cell gains 'SET'. Click Auto: PUT { overrideMs: null }; 'SET' goes.
})
it('saves a typed override, and keeps a refused one in the field (Review Focus 1)', async () => {
  // neon: type 120, Enter: the cached light's latency.overrideMs is 120. Type 900, Enter: the field says 900, the mock's
  // REFUSED.override is under it, and the cache still says 120.
})
it('removes a light after a confirm, from the row and from its menu', async () => {
  // The detail's 'Remove light…' opens an alertdialog named `Remove ${name}?` with the sentence below. Cancel: nothing is sent,
  // and focus is back on the button. 'Remove light': DELETE /api/lights/tube, the path is /devices (the search kept),
  // the status region says `Removed ${name}.` and never "That light isn't here any more.", and the row is gone once the lights are read again.
  // 'More for {name}' → 'Remove light…' opens the same dialog for a row that isn't open.
})
it('says why a light could not be removed, and keeps the row', async () => {
  // removeLight rejects: failureText(`remove ${name}`, error) is announced, the row and its detail stay, the path doesn't move.
})
```

`confirm-dialog.test.tsx`: with `open` and no trigger it is shown; Cancel and the confirm button call `onOpenChange(false)`; the existing trigger cases still pass.

- [ ] **Step 3: Run them to see them fail**

Run: `cd web && npx vitest run src/forms src/devices src/design/confirm-dialog.test.tsx`
Expected: FAIL. `src/forms` doesn't exist, and the open row has no override and no Remove.

- [ ] **Step 4: Write it**

- **`useSaver()`:** each `run()` takes a number; only the newest run's answer moves the state or is said. Saved goes back to idle after `SAVED_MS`. A refusal is announced through `useAnnounce()`.
- **`refusalText()`:** an `ApiError` with a 4xx status says its own `detail`; anything else is `failureText(what, error)`.
- **`SavedNote`:** an element with `id`, holding, first match wins: the refusal's `detail` in the signal colour; "Saved · applies when the server next starts" in the quiet colour while `waits`; a tick and "Saved" while saved; else nothing.
- **`SavingField`:** `Field` over a draft. Blur or Enter with a draft that differs from `value` parses it: null shows `invalid` under the field and sends nothing; otherwise `saver.run(parsed)`, and the draft is dropped only when that resolves true. Escape drops the draft and the error. While it shows an error the input has `aria-invalid="true"`; it is always `aria-describedby` its `SavedNote`.
- **`LatencyOverride`:** one saver over `(ms: number | null) => setLatencyOverride(light.id, ms)`, with `what` "set the override". A `Segmented` named "Latency override" with Auto and Set: Set is chosen when `overrideMs` isn't null; choosing Set runs the saver with `Math.round(light.latency.measuredMs ?? 0)`, choosing Auto with null. Then the `SavingField` "Override, in milliseconds" (unit "ms", numeric, disabled on Auto, `parse` a finite number rounded, else null), and ruling 14's help text.
- **`RemoveLight`:** a controlled `ConfirmDialog`: title `Remove ${name}?`, description "dj-ledfx forgets this light: its place on the map, its groups and its latency override. If it's still on the network, the next scan finds it again as a new light.", confirm "Remove light". On confirm: `removeLight()`, then, when this row is the open one, `navigate('/devices' + search, { replace: true })`, then announce `Removed ${name}.` The navigation comes before the lights are read again, so the page's "isn't here any more" never fires for its own removal.
- **The row** owns `removing` and one `RemoveLight`. "Remove light…" is the More menu's third `MenuItem` and a `danger` `Button` in the detail, above the MAC line; both set `removing`.

- [ ] **Step 5: Run the gate**

Run: `cd web && npx vitest run src/forms src/devices src/pages/devices.test.tsx src/design && npx tsc -b && npm run lint`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add web/src/forms web/src/devices web/src/pages web/src/design
git commit -m "feat(web): a device's latency override and Remove, on controls that save themselves"
```

---

### Task 12: Inputs: Tempo and Pro DJ Link

**Files:**
- Create: `web/src/inputs/inputs-model.ts`, `web/src/inputs/inputs-model.test.ts`, `web/src/inputs/input-card.tsx`, `web/src/inputs/tempo-card.tsx`, `web/src/inputs/prodjlink-card.tsx`, `web/src/pages/inputs.test.tsx`
- Modify: `web/src/pages/inputs.tsx`, `web/src/app/routes.tsx`, `web/src/chrome/sources.ts`, `web/src/live/phone-tempo.tsx`, `web/src/live/deck-slot.tsx`, `web/src/lib/format.ts`, `web/src/lib/use-now.ts`, and the tests `format.test.ts`, `sources.test.ts`

**Interfaces:**
- Consumes: Task 5's `nudgeTempo(direction: 'slower' | 'faster'): Promise<void>` and `queries.settings()`; Task 4's `asServed(state)`. Already there: `useTempo()` and `useTapTempo()` (`@/chrome/hooks`), `usePips(row, bar, stale, barText)` and `PIP_STYLE` (`@/chrome/pip-writer`), `SourceChain({ active, statuses, direction })`, `sourceStatuses(inputs, decks)`, `DeckSlot({ number, deck })`, `PhoneTempo`, `inputsOf(state)` (`@/api/mocks/mock-server`), `formatDuration`, `formatTime`, `formatTimeWithSeconds`, `formatBpm`.
- Produces:

```ts
// web/src/lib/use-now.ts: 'minute' is today's behaviour and the default; 'second' ticks on each second boundary.
export function useNow(every?: 'minute' | 'second'): Date
// web/src/lib/format.ts
export function formatDayMonth(date: Date): string             // "14 Sep"
export function formatSetSpan(from: Date, to: Date): string    // "Sun 20 Sep, 22:40–01:15": the start's day, an en dash, no spaces
export function formatAge(ms: number): string                  // under a second "40 ms", to the nearest 10; else formatDuration(ms)
// web/src/chrome/sources.ts
export function tapWords(tempo: TempoState): string            // phone-tempo.tsx's hint under TAP, moved as it is
// web/src/inputs/inputs-model.ts
export function inputsContext(inputs: Inputs | null): string
export function tempoLine(inputs: Inputs, decks: readonly Deck[]): string
export function chainStatuses(inputs: Inputs, decks: readonly Deck[], now: Date): Record<TempoSource, string>
export function listeningOn(served: string | null, interfaces: SettingsRead['interfaces']): string | null
export const BAR_AND_BEAT_OF_4: (bar: number, beat: number) => string    // "bar 42 · beat 2 of 4"
export interface CardStatus { text: string; tone: 'ok' | 'quiet' | 'signal' }
export const PRODJLINK_STATUS: Record<InputState, CardStatus>
// web/src/inputs/input-card.tsx: a <section> named by its <h2>, so tests find it as a region
export function InputCard(props: { icon: IconName; title: string; status: CardStatus; children: ReactNode })
// web/src/inputs/tempo-card.tsx, prodjlink-card.tsx: no props, each reads the live store
export function TempoCard()
export function ProDjLinkCard()
// web/src/live/deck-slot.tsx
export function DeckSlot(props: { number: number; deck: Deck | undefined; dashed?: boolean })
// web/src/pages/inputs.tsx
export function InputsPage()
export function InputsContext()
```

- [ ] **Step 1: Read** §8.8, §6.7 (SourceChain, DeckSlot), §9.3, rulings 13, 19 and 24. `Inputs.html` and `State-Inputs-Down.html`: the Tempo and Pro DJ Link cards. `web/src/live/phone-tempo.tsx`, whose pieces this task shares.

- [ ] **Step 2: Write the failing tests**

```ts
// inputs-model.test.ts
const hero = buildScenario('hero', HERO_NOW)
const down = buildScenario('inputs-down', HERO_NOW)
const dj = buildScenario('dj-playing', HERO_NOW)

it('lists the inputs the server sends (ruling 24, Review Focus 2)', () => {
  expect(inputsContext(inputsOf(hero))).toBe('Tempo, music, Home Assistant, the sun')
  expect(inputsContext(inputsOf(asServed(buildScenario('hero', HERO_NOW))))).toBe('Tempo, the sun')
  expect(inputsContext({ ...inputsOf(hero), sun: null })).toBe('Tempo, music, Home Assistant')
  expect(inputsContext(null)).toBe('Tempo')
})
it('says where the tempo is from', () => {
  expect(tempoLine(inputsOf(hero), hero.decks)).toBe('from the music')
  expect(tempoLine(inputsOf(dj), dj.decks)).toBe('from deck 2')
  const quiet = inputsOf(down)
  expect(tempoLine(quiet, down.decks)).toBe(
    `Internal · fell back at ${formatTimeWithSeconds(new Date(quiet.music!.updatedAt))} when the music went quiet`,
  )
  // Internal with the music fine or not served: "Internal · tapped 19:10" (how and when, as sourceStatuses says them); how 'default': "Internal".
  // Pro DJ Link with no master deck playing: "from Pro DJ Link".
})
it("gives the chain State-Inputs-Down's words, and leaves the rest as the top bar says them", () => {
  expect(chainStatuses(inputsOf(hero), hero.decks, HERO_NOW)).toEqual(sourceStatuses(inputsOf(hero), hero.decks))
  expect(chainStatuses(inputsOf(down), down.decks, HERO_NOW)).toMatchObject({ music: 'Stale · no beat for 42 s', internal: '118.0 · now driving' })
})
it('says where Pro DJ Link listens', () => {
  const eth0 = [{ name: 'eth0', address: '127.0.0.1' }]
  expect(listeningOn('127.0.0.1:50001', eth0)).toBe('eth0 · 127.0.0.1')
  expect(listeningOn('eth0', eth0)).toBe('eth0 · 127.0.0.1')
  expect(listeningOn('0.0.0.0:50001', eth0)).toBe('every network interface')
  expect(listeningOn('127.0.0.1:50001', [])).toBe('127.0.0.1:50001')
  expect(listeningOn(null, eth0)).toBeNull()
})

// format.test.ts
it('formats a day and month, a DJ set and an age', () => {
  expect(formatDayMonth(new Date(2026, 8, 14))).toBe('14 Sep')
  expect(formatSetSpan(new Date(2026, 8, 20, 22, 40), new Date(2026, 8, 21, 1, 15))).toBe('Sun 20 Sep, 22:40–01:15')
  expect([formatAge(40), formatAge(44), formatAge(42_000)]).toEqual(['40 ms', '40 ms', '42 s'])
})

// pages/inputs.test.tsx: seedRest(name), seedLive(name), renderApp('/next/inputs') at the desktop width.
// card(name) is within(screen.getByRole('region', { name })). A case that reads a duration ("no beat for 42 s")
// first sets the clock to the scenario's: vi.useFakeTimers(), vi.setSystemTime(HERO_NOW), as live.test.ts does.
it('draws the Tempo card as Inputs.png does', () => {
  // The top bar's context line is 'Tempo, music, Home Assistant, the sun'.
  // card('Tempo'): 'Always running', '121.8', 'BPM', 'from the music'; buttons 'Nudge slower', 'TAP', 'Nudge faster';
  // the group 'Where the tempo comes from' with aria-current on Music; and the help: "The first source that’s available
  // drives the clock. Tapping sets Internal and takes over until music or a DJ starts again."
})
it('nudges a sixteenth of a beat, and says what failed (ruling 19)', async () => {
  // 'Nudge faster': api.nudge was called with 1 / 16. Rejected with new ApiError(0, '', '/api/inputs/tempo/nudge'):
  // the status region has failureText('nudge the tempo', error).
})
it('turns TAP and the nudges off under a lock on Music or Pro DJ Link', () => {
  // inputs.tempo.lock 'music': the three buttons are disabled, and the help is tapWords(): "Locked to Music, so tapping is off."
})
it('draws an idle Pro DJ Link as Inputs.png does', () => {
  // card('Pro DJ Link'): 'No DJ'; four list items, "Deck 1" to "Deck 4", each "Empty";
  // 'Listening on eth0 · 127.0.0.1. Decks show up here the moment a CDJ or XDJ joins; their tempo takes over the clock.';
  // `Last DJ set: ${formatSetSpan(new Date(lastSet.from), new Date(lastSet.to))}`, the scenario's own lastSet.
})
it("draws a DJ's decks", () => { /* dj-playing: 'Connected', the master's slot says Master, 'Listening on eth0 · 127.0.0.1.' and no more of the sentence */ })
it('falls back as State-Inputs-Down.png says, on the same card (ruling 13)', () => {
  // inputs-down: '118.0', tempoLine()'s fell-back line, the chain's 'Stale · no beat for 42 s' and '118.0 · now driving';
  // the nudges and the help are still there; Pro DJ Link still draws four slots.
})
it('stays the Tempo tab on the phone', () => { /* 390 wide: PhoneTempo's "Decks" region, and no card('Pro DJ Link') */ })
```

`sources.test.ts` gains one case per branch of `tapWords()`, the words copied from `phone-tempo.tsx` as they are. `phone-tempo.test.tsx` stays green untouched.

- [ ] **Step 3: Run them to see them fail**

Run: `cd web && npx vitest run src/inputs src/pages/inputs.test.tsx src/lib/format.test.ts src/chrome/sources.test.ts`
Expected: FAIL. `src/inputs` doesn't exist, and the desktop page is the placeholder.

- [ ] **Step 4: Write it**

- **`inputsContext()`:** "Tempo", then "music" when `inputs.music` is served, "Home Assistant" when `inputs.homeAssistant` is, "the sun" when `inputs.sun` isn't null or absent, joined with ", ".
- **`tempoLine()`:** music: "from the music". Pro DJ Link: `from deck ${n}` for the playing master, else "from Pro DJ Link". Internal: the fell-back line while `inputs.music?.state === 'stale'` (the time is the music's `updatedAt`); else `Internal · ${how} ${formatTime(at)}`; "Internal" when `how` is `'default'` or `at` is null.
- **`chainStatuses()`:** `sourceStatuses()`, with two changes. A stale music reads `Stale · no beat for ${formatDuration(now − updatedAt)}`. Internal, while it is the tempo's source, reads `${formatBpm(internal.bpm)} · now driving`.
- **`listeningOn()`:** null for null. The host is `served` without a trailing `:port`. `0.0.0.0`, `::`, `[::]` or nothing: "every network interface". An interface with that address or that name: `${name} · ${address}`. Anything else: `served` as it is.
- **`PRODJLINK_STATUS`:** idle "No DJ" (quiet), connected "Connected" (ok), stale "Stale" (signal), disconnected "Disconnected" (signal).
- **`InputCard`:** the card head `Inputs.html` draws: the icon, the title as an `<h2>` that names the section, and the status in its tone.
- **`TempoCard`:** status "Always running". The BPM (`useTempo()`; "—" when it's null) and "BPM". The line: `tempoLine()`, then, while the beat counts bars, " · " and a span the pip writer fills through `BAR_AND_BEAT_OF_4`. A row of four pips registered with `usePips()`. "Nudge slower", TAP (`useTapTempo()`) and "Nudge faster"; all three disabled when `lock` is `'prodjlink'` or `'music'`; a failed nudge is announced as `failureText('nudge the tempo', error)`. A label "Where the tempo comes from" over `SourceChain` in a row with `chainStatuses(inputs, decks, useNow('second'))`. The help: the render's sentence while `lock` is `'auto'` or null, else `tapWords(tempo)`. Until `inputs` arrives the card draws the BPM, the pips and the buttons, and no line, chain or help.
- **`ProDjLinkCard`:** status `PRODJLINK_STATUS[state]`. A list of four `DeckSlot`s, `dashed` where the deck is absent or empty. `where` is `listeningOn(prodjlink.interface, interfaces)`, the interfaces from `queries.settings()` (none while it loads or isn't served). Idle: `Listening on ${where}. Decks show up here the moment a CDJ or XDJ joins; their tempo takes over the clock.`, starting at "Decks" when `where` is null. Otherwise `Listening on ${where}.` alone, or nothing. Then `Last DJ set: ${formatSetSpan(from, to)}` when `lastSet` isn't null.
- **`DeckSlot`:** `dashed` draws `Inputs.html`'s empty slot (its dashed border); `PhoneTempo` passes nothing and looks as it does.
- **`InputsPage`:** `PhoneTempo` on the phone, as today. Otherwise the cards in `Inputs.html`'s grid: Tempo, Pro DJ Link (Task 13 adds two, Task 14 the last). **`InputsContext`** draws `inputsContext(useLive((state) => state.inputs))`, and `INPUTS` in `routes.tsx` takes `Context: InputsContext` in place of its fixed `context`.

- [ ] **Step 5: Run the gate**

Run: `cd web && npx vitest run src/inputs src/pages src/chrome src/live src/lib && npx tsc -b && npm run lint`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add web/src/inputs web/src/pages web/src/app web/src/chrome web/src/live web/src/lib
git commit -m "feat(web): Inputs on the desktop: the Tempo and Pro DJ Link cards"
```

---

### Task 13: Inputs: Music Assistant and Home Assistant

**Files:**
- Create: `web/src/inputs/music-card.tsx`, `web/src/inputs/spectrum.tsx`, `web/src/inputs/home-assistant-card.tsx`, `web/src/inputs/entity-table.tsx`
- Modify: `web/src/inputs/inputs-model.ts`, `web/src/pages/inputs.tsx`, and the tests `inputs-model.test.ts`, `pages/inputs.test.tsx`

**Interfaces:**
- Consumes: Task 3's pending shapes (`MusicInput` with `bpm` and `url`; `HomeAssistantInput` with `tokenOk` and `stops`; `HomeAssistantEntity` with `name`, `detail`, `usedBy`); Task 5's `reconnectMusic(): Promise<void>` and `retryHomeAssistant(): Promise<void>`; Task 12's `InputCard`, `CardStatus`, `useNow('second')`, `formatAge()`; `ProgressBar({ value, label })` (`@/design/progress-bar`), `Button`, `ButtonLink`.
- Produces:

```ts
// web/src/inputs/inputs-model.ts
export function musicStatus(music: MusicInput, now: Date): CardStatus
export function homeAssistantStatus(input: HomeAssistantInput): CardStatus
export function homeAssistantFacts(input: HomeAssistantInput): string   // "homeassistant.local:8123 · token OK · 4 entities"
export function entityState(state: string): string                    // 'above_horizon' → "Above horizon"
export function formatLufs(lufs: number): string                      // -14 → "−14 LUFS", a real minus sign
// the components; each card reads its input from the live store and draws nothing while it's absent
export function MusicCard()
export function Spectrum(props: { bars: readonly number[]; dimmed?: boolean })   // role="img", named "Spectrum"
export function HomeAssistantCard()
export function EntityTable(props: { entities: readonly HomeAssistantEntity[] })
```

- [ ] **Step 1: Read** §8.8, §9.3 (stale and disconnected inputs), rulings 8, 9 and 10. `Inputs.html` and `State-Inputs-Down.html`: the Music Assistant and Home Assistant cards.

- [ ] **Step 2: Write the failing tests**

```ts
// inputs-model.test.ts
it('says how each input is', () => {
  const { music, homeAssistant } = inputsOf(buildScenario('hero', HERO_NOW))
  const down = inputsOf(buildScenario('inputs-down', HERO_NOW))
  expect(musicStatus(music!, HERO_NOW)).toEqual({ text: 'Connected · playing', tone: 'ok' })
  expect(musicStatus({ ...music!, track: null }, HERO_NOW)).toEqual({ text: 'Connected · nothing playing', tone: 'quiet' })
  expect(musicStatus(down.music!, HERO_NOW)).toEqual({ text: 'Stale · 42 s', tone: 'signal' })
  expect(musicStatus({ ...music!, state: 'disconnected' }, HERO_NOW)).toEqual({ text: 'Disconnected', tone: 'signal' })
  expect(homeAssistantStatus(homeAssistant!)).toEqual({ text: 'Connected', tone: 'ok' })
  expect(homeAssistantStatus(down.homeAssistant!)).toEqual({ text: 'Disconnected', tone: 'signal' })
  expect(homeAssistantFacts(homeAssistant!)).toBe('homeassistant.local:8123 · token OK · 4 entities')
  expect(homeAssistantFacts({ ...homeAssistant!, tokenOk: false, entities: homeAssistant!.entities.slice(0, 1) })).toBe(
    'homeassistant.local:8123 · token refused · 1 entity',
  )
  expect([entityState('off'), entityState('above_horizon'), formatLufs(-14)]).toEqual(['Off', 'Above horizon', '−14 LUFS'])
})

// pages/inputs.test.tsx, the clock at HERO_NOW in each
it('draws Music Assistant as Inputs.png does', () => {
  // card('Music Assistant'): 'Connected · playing', 'Rain', `Kerri Chandler · on ${roomName('living')} + ${roomName('kitchen')}`,
  // a progressbar 'Loudness' at 58 and '0.58 · −14 LUFS', the img 'Spectrum' and 'bass → treble',
  // 'Beat' with '121.8', 'Kick' '0.91', 'Snare' '0.12', 'Hi-hat' '0.44', and 'Updated 40 ms ago'. No combobox (ruling 9).
})
it('draws a stale Music Assistant as State-Inputs-Down.png does', async () => {
  // inputs-down: 'Stale · 42 s'; `Connected, but no loudness or beat since ${formatTimeWithSeconds(updatedAt)}. Audio looks are
  // holding their last frame; tempo moved to Internal.`; 'Loudness · last known' and '0.58 · last'.
  // 'Reconnect' calls api.reconnectMusic once; rejected, the status region has failureText('reconnect Music Assistant', error).
  // The link 'Open Music Assistant' goes to the input's url; with url null there is no such link.
})
it('draws Home Assistant as Inputs.png does', () => {
  // 'Connected', homeAssistantFacts(); a table with a row per entity of the scenario: its name, its id, entityState(state),
  // its detail and its usedBy. No button named /choose entities/i (ruling 9).
})
it('draws a disconnected Home Assistant as State-Inputs-Down.png does', async () => {
  // 'Disconnected'; `Can’t reach homeassistant.local:8123 since ${formatTime(new Date(since))}. Retrying every 10 s.`;
  // 'What stops working' over the scenario's two stops, each "name — effect"; no table.
  // 'Retry now' calls api.retryHomeAssistant; rejected, failureText('reach Home Assistant', error).
  // The link 'Check token' goes to /next/settings#inputs.
})
it('draws neither card for an engine that sends neither input (ruling 8, Review Focus 2)', () => {
  // liveStore.setState: inputs without `music` and `homeAssistant`. No region 'Music Assistant' or 'Home Assistant',
  // the Tempo and Pro DJ Link cards are there, and the context line is 'Tempo, the sun'.
})
```

- [ ] **Step 3: Run them to see them fail**

Run: `cd web && npx vitest run src/inputs src/pages/inputs.test.tsx`
Expected: FAIL. `musicStatus` isn't exported, and the page has two cards.

- [ ] **Step 4: Write it**

- **`musicStatus()`:** connected with a track "Connected · playing" (ok); connected or idle without one "Connected · nothing playing" (quiet); stale `Stale · ${formatDuration(now − updatedAt)}` (signal); disconnected "Disconnected" (signal). **`homeAssistantStatus()`:** "Connected" (ok) for connected and idle, "Stale" and "Disconnected" (signal). **`homeAssistantFacts()`:** the `url`, "token OK" or "token refused", and "1 entity" or `${n} entities`, joined with " · ". **`entityState()`:** underscores become spaces and the first letter a capital.
- **`MusicCard`**, by state:
  - *connected or idle:* the track's title ("Nothing playing" without a track), then `${artist} · on ${group.join(' + ')}` (the " · on …" part only for a group that isn't empty; ruling 9, the group is text). "Loudness", a `ProgressBar`, and `${loudness.toFixed(2)} · ${formatLufs(lufs)}`. "Spectrum", "bass → treble" and `Spectrum`. Four readouts: "Beat" with `formatBpm(bpm)` (left out when `bpm` is null), "Kick", "Snare", "Hi-hat", each to two decimals. `Updated ${formatAge(now − updatedAt)} ago`.
  - *stale:* the sentence in the test, whose "; tempo moved to Internal" is said only while the tempo's source is Internal. "Loudness · last known", the bar, `${loudness.toFixed(2)} · last`, and the spectrum `dimmed`. "Reconnect" and, when `url` isn't null, "Open Music Assistant" (a link, in a new tab).
  - *disconnected:* `Can’t reach Music Assistant. Last heard ${formatTimeWithSeconds(updatedAt)}.`, and the same two controls.
- **`Spectrum`:** one bar per value, its height the value, as `Inputs.html` draws it; `dimmed` is `State-Inputs-Down.html`'s.
- **`HomeAssistantCard`:** connected, idle or stale: `homeAssistantFacts()` ("token refused" in the signal colour) and `EntityTable`. Disconnected: the sentence in the test (its second half only when `retryS` isn't null), "What stops working" over `stops` (left out when empty), "Retry now", and "Check token", a link to `/settings#inputs`.
- **`EntityTable`:** a table with visually hidden heads "Entity", "State", "Detail", "Used by". A row: the name over the id in mono, `entityState(state)`, `detail ?? ''`, `usedBy ?? '—'`.
- **`InputsPage`** draws `MusicCard` while `inputs.music` is served and `HomeAssistantCard` while `inputs.homeAssistant` is, in `Inputs.html`'s places. With neither, the first two cards keep their places and nothing stands in.

- [ ] **Step 5: Run the gate**

Run: `cd web && npx vitest run src/inputs src/pages && npx tsc -b && npm run lint`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add web/src/inputs web/src/pages
git commit -m "feat(web): the Music Assistant and Home Assistant cards, drawn when the server sends them"
```

---

### Task 14: Inputs: Signals

**Files:**
- Create: `web/src/inputs/signals-model.ts`, `web/src/inputs/signal-writer.ts`, `web/src/inputs/signals-card.tsx`, and the tests `signals-model.test.ts`, `signal-writer.test.ts`, `signals-card.test.tsx`
- Modify: `web/src/api/queries.ts`, `web/src/api/queries.test.ts`, `web/src/pages/inputs.tsx`

**Interfaces:**
- Consumes: Task 2's `wantSignals(): () => void` (`@/api/live`) and `LiveState.signals: Record<string, SignalValue | null> | null`; Task 3's `Signal` and `SignalUse`; Task 5's `queries.signals()` (`retry: false`) and `notServed(error)`; Task 12's `InputCard`; `ProgressBar({ value, label, ref })` (`@/design/progress-bar`) and `writeProgress(bar, value)` (`@/design/progress`); `liveStore`, `applyMessage()` (`@/api/live-store`); `intersect(element, visible)` (`@/test/intersection`); `refetchOnNews()` (`queries.ts`).
- Produces:

```ts
// web/src/inputs/signals-model.ts
export const SIGNAL_SOURCES: Record<Signal['source'], string>   // Tempo, Music Assistant, Home Assistant, Sun, Clock
export function formatSignal(signal: Signal, value: SignalValue | null): string
export function meterShare(signal: Signal, value: SignalValue | null): number | null   // 0–1, or null for no meter
export function usedByWords(uses: readonly SignalUse[]): string
// web/src/inputs/signal-writer.ts
export interface SignalRow { signal: Signal; text: HTMLElement; meter: HTMLElement | null }
export function registerSignalRow(row: SignalRow): () => void
// web/src/inputs/signals-card.tsx
export function SignalsCard()
```

- [ ] **Step 1: Read** §8.8 (Signals), §12.4's Signals block, §7.5 ("No React state per frame"), rulings 8 and 26. `Inputs.html`: the Signals card. `web/src/lights/swatch-writer.ts` and `web/src/api/use-fx.ts`, the two patterns this task follows.

- [ ] **Step 2: Write the failing tests**

```ts
// signals-model.test.ts
const signal = (over: Partial<Signal> = {}): Signal => ({ name: 'loudness', source: 'music', value: 0.58, range: [0, 1], usedBy: [], ...over })
const use = (via: string, lookName: string) => ({ via, zoneId: 'z', lookId: null, lookName }) as SignalUse

it('formats a value by its decimals and unit', () => {
  expect(formatSignal(signal(), 0.583)).toBe('0.58')
  expect(formatSignal(signal({ decimals: 1, unit: '°' }), 2.14)).toBe('2.1°')
  expect(formatSignal(signal({ decimals: 0, unit: '°' }), 268)).toBe('268°')
  expect([formatSignal(signal(), 'idle'), formatSignal(signal(), true), formatSignal(signal(), null)]).toEqual(['idle', 'on', '—'])
})
it('reads a null unit or a null decimals as none, as the engine serves them', () => {
  expect(formatSignal(signal({ unit: null, decimals: 2 }), 0.583)).toBe('0.58')     // never '0.58null'
  expect(formatSignal(signal({ unit: '°', decimals: null }), 2.14)).toBe('2.14°')   // two decimals, as with no key
  expect(formatSignal(signal({ unit: null, decimals: null }), 'idle')).toBe('idle')
})
it('measures a number against its range, and nothing else', () => {
  expect(meterShare(signal({ range: [30, 300] }), 165)).toBe(0.5)
  expect(meterShare(signal(), 1.4)).toBe(1)
  expect([meterShare(signal({ range: null }), 0.5), meterShare(signal(), 'idle'), meterShare(signal(), null)]).toEqual([null, null, null])
})
it("says what uses a signal in the page's words", () => {
  expect(usedByWords([])).toBe('—')
  expect(usedByWords([use('look', 'A'), use('binding', 'B'), use('evening', 'C')])).toBe('A, B · a setting, C · Evening')
  expect(usedByWords([use('look', 'A'), use('look', 'A')])).toBe('A')   // one look in two zones
  expect(usedByWords([use('trigger', 'D')])).toBe('—')                   // a kind this page doesn't know is left out (§12.4)
})

// signal-writer.test.ts
it("writes the catalogue's value at once, then the channel's, and only a change", () => {
  // A row for signal(): its text is '0.58' and its meter 58 the moment it registers.
  // applyMessage(liveStore, { channel: 'signals', values: { loudness: 0.61 } }, 0): '0.61' and 61. The same message again
  // writes nothing (a MutationObserver on the text sees no record). A null: '—', and the meter stays where it was.
  // A message that doesn't name the signal leaves the row alone.
})
it('keeps one store subscription for every row, and none without rows', () => {
  // vi.spyOn(liveStore, 'subscribe'): two rows registered, called once; both let go, its unsubscribe was called.
})

// signals-card.test.tsx: seedRest(), seedLive(), renderApp('/next/inputs'); the card is the region named 'Signals'.
it('lists every signal as Inputs.png does', async () => {
  // '11 live'; column heads Signal, Now, From, Used by; a row per signal of the scenario in its order: the name,
  // formatSignal(signal, signal.value), SIGNAL_SOURCES[source], usedByWords(usedBy).
  // 'loudness' has a progressbar named 'loudness'; 'doorbell', which has no range, has none.
  // The hero serves unit: null on 'loudness' and decimals: null on 'doorbell': their cells read '0.58' and 'idle', and no cell holds 'null'.
})
it('asks for the channel only while it is on screen (ruling 26)', async () => {
  // On startMockDataLayer()'s socket: nothing sent at mount. act(() => intersect(card, true)): one { action: 'subscribe_signals', on: true }.
  // intersect(card, false): one { on: false }. Unmounting while on screen sends { on: false } too.
})
it('holds one subscription through a reconnect, and asks once when the link is back (Review Focus 5)', async () => {
  // On screen; the socket closes and the next one opens, as use-fx.test.ts does it for fx: the new socket was sent exactly
  // one subscribe_signals { on: true }, and going off screen then sends exactly one { on: false }.
})
it('redraws nothing for a value (§7.5)', async () => {
  // counted() around the card: after 20 signals messages its render count is what it was, and the row's text is the last value.
})
it("isn't drawn for an engine without signals, and asks once (ruling 8, Review Focus 2)", async () => {
  // api.signals rejects with new ApiError(404, 'Not Found', '/api/signals'): no region 'Signals'. A running push and
  // two seconds later api.signals has still been called once, and nothing was sent on the socket.
})
it('says another failure and offers to try again', async () => {
  // ApiError(500, …): the card, with failureText('load the signals', error) and a 'Try again' that calls api.signals again.
})

// queries.test.ts
it('reads the signals again when what is running changes, once they have been read', () => {
  // refetchOnNews: with ['signals'] in the cache a running push invalidates it; with nothing in the cache, or an error, it doesn't.
})
```

- [ ] **Step 3: Run them to see them fail**

Run: `cd web && npx vitest run src/inputs src/api/queries.test.ts`
Expected: FAIL. The three modules don't exist, and a `running` push leaves `['signals']` alone.

- [ ] **Step 4: Write it**

- **`formatSignal()`:** a null value "—"; a number `toFixed(decimals ?? 2)` then `unit ?? ''`; a string as it is; a boolean "on" or "off". A null `unit` or `decimals` reads as an absent one: the engine serves both keys on every signal, null where there is none. **`meterShare()`:** only a number with a `range`, as its share of the range, clamped to 0–1.
- **`usedByWords()`:** `look` is the look's name, `binding` is `${lookName} · a setting`, `evening` is `${lookName} · Evening`; any other `via` is left out; the same words are said once; joined with ", "; none is "—".
- **`registerSignalRow()`:** the rows live in a module-level set, with one `liveStore.subscribe()` while the set isn't empty. A row's value is `signals[name]` when the channel names it, else the catalogue's `signal.value`. The text is written when it differs from what's there, the meter through `writeProgress()` when `meterShare()` isn't null. Registering writes once.
- **`SignalsCard`:** `useQuery(queries.signals())`. Nothing is drawn while it loads or when `notServed(error)`. Any other error draws the card with its failure and "Try again". With data: an `InputCard` titled "Signals" with the status `${n} live`, and a table (heads "Signal", "Now", "From", "Used by"). Each row is its own component that registers with the writer in a layout effect: the name in mono, the value's span and, for a signal with a `range`, a `ProgressBar` named by the signal, then the source and the uses. An `IntersectionObserver` on the card sets "on screen", and an effect holds `wantSignals()` while it's true.
- **`refetchOnNews()`:** a change of `running` invalidates `['signals']` when the cache holds data for it.
- **`InputsPage`** draws `SignalsCard` last, across the grid as `Inputs.html` does.

- [ ] **Step 5: Run the gate**

Run: `cd web && npx vitest run src/inputs src/pages src/api && npx tsc -b && npm run lint`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add web/src/inputs web/src/pages web/src/api
git commit -m "feat(web): the Signals card: the catalogue, live while it's on screen"
```

---

### Task 15: Settings: the form

**Files:**
- Create: `web/src/settings/settings-model.ts`, `settings-model.test.ts`, `settings-row.tsx`, `integration-row.tsx`, `output-section.tsx`, `home-section.tsx`, `compass.tsx`, `inputs-section.tsx`, `lights-section.tsx` (all under `web/src/settings/`), `web/src/pages/settings.tsx`, `web/src/pages/settings.test.tsx`
- Modify: `web/src/app/routes.tsx`, `web/src/design/switch.tsx`, `web/src/design/controls.test.tsx`

**Interfaces:**
- Consumes: Task 11's `useSaver(save, what)`, `Saver<T>`, `SAVED_MS`, `SavedNote({ id, state, waits })`, `SavingField({ label, unit, value, parse, saver, invalid, waits })` (`@/forms/…`); Task 5's `saveSettings(patch: SettingsPatch): Promise<SettingsRead>`, `saveHome(part: HomeSettings): Promise<void>`, `queries.settings()`; Task 1's `SettingsRead`, `IntegrationSettings`; Task 3's `settingsRead(state)`; Task 4's `asServed(state)`; `usePreviewControl()` and `usePreviewOnly()` (`@/chrome/…`), `useConnection()`, `useThrottledValue()`, `Slider`, `Segmented`, `Select`, `Switch`, `EmptyState`, `count()`, `watchScrolling()` (`@/test/scroll`). `REFUSED`, the mock's refusal sentences (Task 3, `@/api/mocks/mock-server`).
- Produces:

```ts
// web/src/design/switch.tsx
SwitchProps gains `hideLabel?: boolean`    // the label still names the switch, and isn't drawn
// web/src/settings/settings-model.ts
export type SectionId = 'output' | 'home' | 'inputs' | 'lights' | 'backup'
export const SECTIONS: readonly { id: SectionId; label: string }[]   // Output, Home, Inputs, Light integrations, Backup
export function sectionOf(hash: string): SectionId                   // '#inputs' → 'inputs'; anything else 'output'
export function capPercent(cap: number): number                      // 0.9 → 90
export function capOf(percent: number): number                       // 90 → 0.9
export const FRAME_RATES: readonly number[]                          // 30, 45, 60, 90
export function waits(read: SettingsRead, ...keys: string[]): boolean
export function integrationFacts(lights: readonly Light[]): Record<'lifx' | 'govee' | 'openrgb', string>
export function interfaceItems(read: SettingsRead): Record<string, string>
export function parseNumber(text: string): number | null             // a finite number, else null
export function parseHost(text: string): string | null               // trimmed; null when nothing is left
// web/src/settings/settings-row.tsx
export function SettingsSection(props: { id: SectionId; title: string; children: ReactNode })   // <section id>, named by its <h2>
export function SettingsRow(props: { title: string; help: string; children: ReactNode })        // role="group", named by its title
// web/src/settings/integration-row.tsx: a Host field and a switch, one key a save
export function IntegrationRow(props: { block: 'lifx' | 'govee' | 'openrgb' | 'musicAssistant' | 'homeAssistant'; title: string; help: string; read: SettingsRead })
// the sections, and the page
export function OutputSection(props: { read: SettingsRead })
export function HomeSection(props: { home: Home })
export function Compass(props: { degrees: number })               // role="img": "North is up", or `North is ${degrees}° from up`
export function InputsSection(props: { read: SettingsRead })
export function LightsSection(props: { read: SettingsRead; lights: readonly Light[] })
export function SettingsPage()
```

- [ ] **Step 1: Read** §8.9, §12.3's Settings block, §5.6, and rulings 5, 8, 9, 15, 25 and 29. `Settings.html` beside `Settings.png`: every row's title and help sentence are its own, word for word. The Location field's value there is never copied.

- [ ] **Step 2: Write the failing tests**

```ts
// settings-model.test.ts
const hero = buildScenario('hero', HERO_NOW)
it('reads the section from the hash', () => expect([sectionOf('#inputs'), sectionOf(''), sectionOf('#nope')]).toEqual(['inputs', 'output', 'output']))
it('turns the cap into a percent and back', () => expect([capPercent(0.9), capOf(90), capOf(55)]).toEqual([90, 0.9, 0.55]))
it('knows which rows wait for a restart', () => {
  const read = { ...settingsRead(hero), pendingRestart: ['lifx.address'] }
  expect([waits(read, 'lifx.enabled', 'lifx.address'), waits(read, 'output.fps')]).toEqual([true, false])
})
it("counts each integration's lights (ruling 2)", () => {
  const of = (protocol: Light['protocol']) => hero.lights.filter((light) => light.protocol === protocol).length
  const pc = lightOf(hero, 'pc')
  expect(integrationFacts(hero.lights)).toEqual({
    lifx: `${count(of('LIFX'), 'light')} · LAN broadcast`,
    govee: `${count(of('Govee'), 'light')} · LAN multicast`,
    openrgb: `${pc.name} · ${count(pc.parts!.length, 'part')}`,
  })
  expect(integrationFacts([])).toEqual({ lifx: 'No lights · LAN broadcast', govee: 'No lights · LAN multicast', openrgb: 'No lights' })
})
it('lists the interfaces after Auto, and a saved one that is gone (ruling 29)', () => {
  const read = settingsRead(hero)
  expect(interfaceItems(read)).toEqual({ auto: 'Auto · every interface', eth0: 'eth0 · 127.0.0.1' })
  const gone = { ...read, settings: { ...read.settings, prodjlink: { interface: 'wlan9' } } }
  expect(interfaceItems(gone)).toEqual({ auto: 'Auto · every interface', eth0: 'eth0 · 127.0.0.1', wlan9: 'wlan9 · not found' })
})

// pages/settings.test.tsx: seedRest(), seedLive(), renderApp('/next/settings'). row(title) is within(screen.getByRole('group', { name: title })).
it('draws the sections as Settings.png does', () => {
  // The nav 'Settings sections': Output, Home, Inputs, Light integrations, Backup, with aria-current on Output. A level 2 heading for each of the first four.
  // Output: rows 'Preview only', 'Brightness cap', 'Engine frame rate', each with Settings.html's help; the slider 'Global brightness cap'
  // at 90 reading '90%'; 30, 45, 60, 90 with 60 pressed, and 'fps'.
})
it('opens at the section the address names', () => { /* watchScrolling(); '/next/settings#inputs': the section with id 'inputs' was scrolled into view, and its link is current */ })
it('turns preview only on through the control the top bar uses', async () => { /* row('Preview only')'s switch: api.saveSettings got { output: { previewOnly: true } } */ })
it('sends the cap as it is dragged, and the last value always', async () => {
  // Fake timers. fireEvent.change to 80, 70, 55 inside one 100 ms window: api.saveSettings got { output: { brightnessCap: 0.8 } }, then { output: { brightnessCap: 0.55 } }.
  // Rejected: the status region has failureText('set the brightness cap', error), and the slider is back at the server's value.
})
it('saves the frame rate at once, and says it waits for a restart (ruling 5)', async () => {
  // restOn(startMockServer()). '30': the row says 'Saved · applies when the server next starts', and still does after SAVED_MS.
  // '60' again: 'Saved', gone after SAVED_MS.
})
it("shows a frame rate the page doesn't offer beside the choices (ruling 29)", () => { /* the settings cache's fps 50: '50 fps', and none of the four pressed */ })
it('saves a field on blur and on Enter, one key at a time (ruling 25)', async () => {
  // row('Ceiling'): 'Ceiling' ← '3.2', blur: api.saveHome got { ceiling: 3.2 }, then 'Saved'. 'Beams' ← '3', Enter: { beams: 3 }.
  // row('LIFX'): 'Host' ← '127.0.0.1', Enter: api.saveSettings got { lifx: { address: '127.0.0.1' } }; its switch: { lifx: { enabled: false } }.
})
it('keeps what was typed when the server refuses, in its words (Review Focus 1)', async () => {
  // restOn(startMockServer()). row('LIFX') 'Host' ← 'lamp', blur: the field still holds 'lamp', is aria-invalid and is described by
  // REFUSED.ipv4('lifx.address'); the row never says Saved. Then '127.0.0.1', blur: the error is gone and the row says Saved.
})
it("keeps what was typed when the server doesn't answer (Review Focus 1)", async () => {
  // api.saveSettings rejects with new ApiError(0, '', '/api/settings'): the field keeps its text, described by failureText('save LIFX', error).
})
it('saves a location only with a place and both numbers (ruling 15)', async () => {
  // row('Location') has 'Place', 'Latitude' and 'Longitude', holding seedRest().home.location's own values.
  // 'Longitude' emptied and blurred: nothing sent. 'Latitude' ← 'abc': 'Type a number.', nothing sent.
  // 'Test place', 1 and 2, blurred: api.saveHome got { location: { name: 'Test place', lat: 1, lon: 2, confirmed: true } }.
})
it('turns the compass with the degrees', async () => { /* 'Degrees' ← '90', blur: api.saveHome got { northOffsetDeg: 90 }; the img is 'North is 90° from up', and 'North is up' at 0 */ })
it('lists the network interfaces and saves the one chosen', async () => {
  // The select 'Pro DJ Link network interface' shows 'eth0 · 127.0.0.1'; choosing 'Auto · every interface': api.saveSettings got { prodjlink: { interface: 'auto' } }.
})
it('draws the rows the server has settings for (rulings 8 and 9, Review Focus 2)', () => {
  // The hero: row('Music Assistant') and row('Home Assistant'), each with 'Host' and a switch; no button named /token/i.
  // The settings cache set to settingsRead(asServed(state)): neither row; the Inputs section holds the interface row alone.
})
it("says what failed when the settings can't be read", async () => { /* the query in error: 'No settings to show', failureText('load the settings', error), 'Try again' reads again */ })
```

`controls.test.tsx`: a `Switch` with `hideLabel` is still found by its name, and draws no visible label.

- [ ] **Step 3: Run them to see them fail**

Run: `cd web && npx vitest run src/settings src/pages/settings.test.tsx src/design/controls.test.tsx`
Expected: FAIL. `src/settings` doesn't exist, and `/settings` is the placeholder.

- [ ] **Step 4: Write it**

- **The model:** `integrationFacts()`: LIFX and Govee say `count(n, 'light')` ("No lights" for none) then " · LAN broadcast" and " · LAN multicast". OpenRGB says "No lights" for none, `${name} · ${count(parts, 'part')}` for one light, `count(n, 'light')` for more. `interfaceItems()`: `auto`, then each interface as `${name} · ${address}`, then the saved name as `${name} · not found` when no interface has it.
- **`SettingsPage`:** reads `queries.settings()`, `queries.home()` and `queries.lights()`, and draws nothing until all three have data. A failed read is `EmptyState` "No settings to show". The nav is `Link`s to `{ hash }`, `aria-current` by `sectionOf(location.hash)`; an effect scrolls the hash's section into view when the hash changes. `Settings.html`'s two columns on the desktop, one on the phone (ruling 7). Task 16 fills the `backup` section.
- **`OutputSection`:**
  - *Preview only:* a `Switch` (`tape`, `hideLabel`) on `usePreviewControl()`, showing `usePreviewOnly() ?? read.settings.output.previewOnly`. No tick: the tape is the answer.
  - *Brightness cap:* the `Slider` "Global brightness cap", 0 to 100, read as `${v}%`, on `useThrottledValue({ server: capPercent(cap), send: (percent) => saveSettings({ output: { brightnessCap: capOf(percent) } }), onFail, enabled: the link is live })`. A failure is announced as `failureText('set the brightness cap', error)`. No tick: the readout is the answer, as a zone's brightness.
  - *Engine frame rate:* a `Segmented` over `FRAME_RATES` and "fps", a saver with `what` "set the frame rate", and a `SavedNote` with `waits(read, 'output.fps')`. A saved rate that isn't one of the four is drawn beside the choices as `${fps} fps`.
- **`HomeSection`**, every row to `saveHome()`:
  - *Location:* three `Field`s, "Place", "Latitude" and "Longitude", over drafts that start from `home.location` (empty without one), one saver (`what` "save the location") and one `SavedNote`. On blur or Enter: a number field that holds something else shows "Type a number."; with a place and two numbers that differ from what's saved, `saver.run({ location: { name, lat, lon, confirmed: true } })`; otherwise nothing is sent.
  - *North:* `Compass` beside a `SavingField` "Degrees" (`parseNumber`, `{ northOffsetDeg }`, `what` "turn the home").
  - *Ceiling:* `SavingField`s "Ceiling" and "Beams", unit "m", shown to two decimals (`{ ceiling }` and `{ beams }`; `what` "set the ceiling height" and "set the beam height").
- **`IntegrationRow`:** one saver over `(part: Partial<IntegrationSettings>) => saveSettings({ [block]: part })`, `what` `save ${title}`. A `SavingField` "Host" (`parseHost`, `invalid` "Type an address.", sending `{ address }`), with ``waits(read, `${block}.enabled`, `${block}.address`)``, and a `Switch` (`hideLabel`, named by the title) sending `{ enabled }`.
- **`InputsSection`:** the row "Pro DJ Link network interface": a `Select` over `interfaceItems(read)`, a saver (`what` "choose the interface") and a `SavedNote` with `waits(read, 'prodjlink.interface')`. Then an `IntegrationRow` for `musicAssistant` and for `homeAssistant`, each only when the settings hold its block. No "Token…" (ruling 9).
- **`LightsSection`:** an `IntegrationRow` for LIFX, Govee and OpenRGB, its help `integrationFacts(lights)`'s line.
- `routes.tsx`: `settings` draws `SettingsPage`.

- [ ] **Step 5: Run the gate**

Run: `cd web && npx vitest run src/settings src/pages src/design src/forms && npx tsc -b && npm run lint`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add web/src/settings web/src/pages web/src/app web/src/design
git commit -m "feat(web): Settings: output, home, inputs and light integrations, each row saving itself"
```

---

### Task 16: Settings: Backup and restore

**Files:**
- Create: `web/src/settings/backup-card.tsx`, `web/src/settings/restore-dialog.tsx`, `web/src/settings/backup.test.tsx`
- Modify: `web/src/pages/settings.tsx`, `web/src/design/overlays.tsx`, `web/src/design/overlays.test.tsx`

**Interfaces:**
- Consumes: Task 5's `downloadBackup(): Promise<string>` (resolves with the filename) and `restoreBackup(file: File): Promise<SettingsRead>`, and `saveFile()` (`@/lib/save-file`, mocked in tests); Task 11's `refusalText(error, what)`; Task 12's `formatDayMonth()`; Task 15's `SettingsPage` and `SettingsSection`; Task 3's mock backup (`GET /api/backup`, `POST /api/backup/restore`, the 400 `REFUSED.notABackup`); `Dialog({ trigger, title, children, open, onOpenChange })` (`@/design/overlays`).
- Produces:

```ts
// web/src/design/overlays.tsx: `trigger` becomes optional. Without one the dialog is opened by `open`, and closing gives focus back to what had it.
// web/src/settings/backup-card.tsx
export function BackupCard(props: { read: SettingsRead })
// web/src/settings/restore-dialog.tsx: open while `file` isn't null
export function RestoreDialog(props: { file: File | null; onClose: () => void })
```

- [ ] **Step 1: Read** §8.9 (Backup), §12.3's "Backup and restore", rulings 4 and 28. `Settings.html`: the Backup card, whose sentences are used word for word, with §8.9's third restore sentence (ruling 28) after the render's two.

- [ ] **Step 2: Write the failing tests**

```ts
// backup.test.tsx: vi.mock('@/lib/save-file'); seedRest(), seedLive(), renderApp('/next/settings'); the card is the region named 'Backup'.
it('draws the Backup card as Settings.png does, and says what a restore leaves alone', () => {
  // "Everything in one file: looks, zones, the home map, devices, inputs and these settings.", 'Download backup',
  // `Last downloaded ${formatDayMonth(new Date(lastBackup.at))} · ${lastBackup.filename}` from the scenario,
  // "Restoring replaces everything here. Running looks stop first, then come back from the file. Preview only stays as it is.",
  // 'Restore from a file…'.
})
it("draws no 'Last downloaded' before a first download (Review Focus 2)", () => { /* the settings cache's lastBackup null */ })
it('downloads, says so, and moves the line (ruling 4)', async () => {
  // restOn(startMockServer()). 'Download backup': saveFile was called once; the status region says `Downloaded ${filename}.`;
  // the line names that file. While it runs the button is disabled.
})
it('says what failed when the download does', async () => { /* api.backup rejects with ApiError(500, …): failureText('download the backup', error), and saveFile wasn't called */ })
it('asks before it restores, then restores (ruling 28)', async () => {
  // restOn(server); text = server.handle('GET', '/api/backup').text. userEvent.upload(screen.getByLabelText('Backup file'), new File([text], 'home.toml')):
  // a dialog 'Restore from a file' with the card's three restore sentences and 'home.toml', and nothing sent. 'Restore': api.restore got the text,
  // the dialog is gone, and the status region says 'Restored from home.toml.'
})
it('adds that some settings wait for a restart', async () => {
  // api.restore answers a SettingsRead with pendingRestart ['output.fps']: 'Restored from home.toml. Some settings apply when the server next starts.'
})
it("keeps a refusal in the dialog in the server's words, and opens again for the same file (Review Focus 4)", async () => {
  // restOn(startMockServer()); a File holding 'hello'. 'Restore': the dialog stays, with REFUSED.notABackup;
  // the settings cache is what it was. 'Cancel', then the same File again: the dialog opens again, with no error in it.
})
it('cancels without sending', async () => { /* 'Cancel': api.restore wasn't called, and focus is back on 'Restore from a file…' */ })

// overlays.test.tsx
it('opens a Dialog that has no trigger, and gives focus back when it closes', async () => { /* open by a button outside it; Escape closes it; that button has focus */ })
```

- [ ] **Step 3: Run them to see them fail**

Run: `cd web && npx vitest run src/settings/backup.test.tsx src/design/overlays.test.tsx`
Expected: FAIL. The page has no Backup region, and `Dialog` needs a `trigger`.

- [ ] **Step 4: Write it**

- **`BackupCard`:** the `backup` section's content, as `Settings.html` draws the card. "Download backup" runs `downloadBackup()`, is disabled while it runs, and announces `Downloaded ${filename}.` or `failureText('download the backup', error)`. The "Last downloaded" line is drawn only while `read.lastBackup` isn't null. "Restore from a file…" clicks a visually hidden `<input type="file" accept=".toml">` labelled "Backup file"; its `change` keeps the file for the dialog and empties the input's value, so the same file can be picked again.
- **`RestoreDialog`:** a `Dialog` with no trigger, titled "Restore from a file": the card's three restore sentences (one constant, shared with the card), the file's name, "Cancel" and a `danger` button "Restore". "Restore" runs `restoreBackup(file)` and both buttons wait. Success: `onClose()`, then the announcement in the tests. A failure stays: `refusalText(error, 'restore the backup')` in the signal colour above the buttons, announced too. Closing forgets it.
- **`SettingsPage`** draws `BackupCard` in its `backup` section, in the second column as `Settings.html` does.

- [ ] **Step 5: Run the gate**

Run: `cd web && npx vitest run src/settings src/pages/settings.test.tsx src/design && npx tsc -b && npm run lint`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add web/src/settings web/src/pages web/src/design
git commit -m "feat(web): Settings: download a backup, and restore from a file"
```

---

### Task 17: In the browser

**Files:**
- Create: `web/e2e/devices.spec.ts`, `web/e2e/inputs.spec.ts`, `web/e2e/settings.spec.ts`, and their recorded baselines
- Modify: `web/e2e/helpers.ts`, `web/e2e/shell.spec.ts`, `web/e2e/live.spec.ts` (line 46's comment, which calls State-Inputs-Down "F6's Inputs page")

**Interfaces:**
- Consumes: `open(page, path, ready?)`, `settled(page)` (`e2e/helpers.ts`); `shell.spec.ts`'s `ROUTES`, `PAGES` and `OVERLAYS` lists, which already run axe on every route and the sideways-scroll check at every width; the mock's `?scenario=`, `?still` and `lights-out` (Task 3); the rows' `data-light` and `data-detail` (Task 9); every name the pages give their controls (Tasks 9 to 16); `lookName()` (`src/api/mocks/fixtures`).
- Produces: `axeViolations(page, exclude?)` exported from `helpers.ts` (moved from `shell.spec.ts`; `looks.spec.ts` keeps its own). Desktop baselines `devices.png`, `inputs.png`, `inputs-down.png`, `settings.png`.

- [ ] **Step 1: Read** §13.1's M6 row, §14 (the budget and accessibility), and `web/e2e/looks.spec.ts` for how a page's spec is laid out (`HERO_TIME`, `page.clock.setFixedTime()`, a skip per project). View `Devices.png`, `Inputs.png`, `State-Inputs-Down.png` and `Settings.png` once each and write down what each draws.

- [ ] **Step 2: Write the specs**

Every screenshot case sets the clock to `HERO_TIME`, opens with `?still`, runs on the desktop project only, and names the render it stands for.

```ts
// devices.spec.ts
test('matches Devices.png, its tube open', …)          // /next/devices?still; wait for 'Last scan'; open the row of tr[data-light="tube"] by its name link;
                                                       // wait for the img 'Latency, last 60 seconds'; toHaveScreenshot('devices.png')
test('opens a row from its address', …)                // /next/devices/tube: tr[data-detail="tube"] is visible, and its name link is aria-current
test('blinks a light, and says so', …)                 // 'Identify …' → the status region says 'Blinking …'
test('sets an override, refuses 900, and goes back to Auto', …)
                                                       // Set, 80, blur: the row's Latency cell says 80 ms and SET. 900: the mock's sentence under the field, which keeps 900. Auto: SET is gone
test('removes a light', …)                             // More for … → 'Remove light…' → 'Remove light': the row is gone, the address is /next/devices, the head counts one light fewer
test('finds new lights', …)                            // 'Find new lights' is busy, then the status region says scanText()'s words, and 'Last scan' is the clock's time
test('keeps the filter in the address', …)             // 'Needs attention': ?show=attention, one row; a reload keeps both
test('says which look switched lights off', …)         // ?scenario=lights-out: `5 switched off by ${lookName('goodnight')}` in the head, and the same look in a row's status
test('scrolls its table inside the page on a phone', …) // 390 and 320: the region 'Lights' is wider inside than out; the document and <main> are not

// inputs.spec.ts
test('matches Inputs.png', …)                          // /next/inputs?still; wait for the region 'Signals' and '11 live'; 'inputs.png'
test("matches State-Inputs-Down.png's cards", …)       // ?scenario=inputs-down&still; wait for 'Retry now'; 'inputs-down.png'
test('moves its signals without ?still', …)            // the Now cell of beat.phase reads two different values within a second
test('brings Home Assistant back with Retry now', …)   // inputs-down: 'Retry now' → the card says Connected and draws its table
test('is still the Tempo tab on a phone', …)           // the phone project: the heading 'Tempo' and the region 'Decks'

// settings.spec.ts
test('matches Settings.png', …)                        // /next/settings?still; wait for the slider 'Global brightness cap'; 'settings.png'
test('opens at the section its address names', …)      // /next/settings#inputs: the heading 'Inputs' is in the viewport and its link is current
test('saves a setting, with its tick', …)              // 30 fps: 'Saved · applies when the server next starts'. The cap dragged to 50: its readout says 50%
test("keeps a host the server refuses, in the server's words", …)
test('downloads a backup and restores it', …)          // page.waitForEvent('download'): suggestedFilename() matches /^dj-ledfx-backup-\d{4}-\d{2}-\d{2}\.toml$/ and
                                                       // 'Last downloaded' names it. The saved file through setInputFiles on 'Backup file': the dialog, 'Restore', 'Restored from …'
test("keeps a file that isn't a backup in the dialog", …) // a text file holding 'hello': the mock's sentence, and the dialog is still open
test('is one column on a phone', …)                    // 390 and 320: every section's left edge is the same, and nothing scrolls sideways
```

`shell.spec.ts`: check that `ROUTES` holds `/next/devices`, `/next/inputs` and `/next/settings` (add any that's missing), add `/next/devices/tube`, and give `OVERLAYS` three entries with a `path`: the More menu of a row, the remove dialog, and the restore dialog (opened with `setInputFiles`). So axe runs on each page and each overlay, on both projects.

- [ ] **Step 3: Run them**

```bash
for i in $(seq 1 60); do [ "$(ss -ltn | grep -cE ':(4174|4175) ')" = 0 ] && break; sleep 10; done
cd web && npx playwright test e2e/devices.spec.ts e2e/inputs.spec.ts e2e/settings.spec.ts e2e/shell.spec.ts
```

Expected: the four screenshot cases FAIL for want of a baseline, and everything else passes. A flow, axe or scroll case that fails is a bug in Tasks 9 to 16: fix it there, with a unit test that would have caught it.

- [ ] **Step 4: Compare each page with its render, by eye**

Open each actual screenshot from `web/test-results/` beside its PNG, once. Fix what differs in look or layout (a spacing, a weight, a colour, an order), reading the render's HTML for what the picture can't settle. What stays different must be on the list in "Differences from the renders" at the end of this plan; add a line there for anything it lacks, with the reason. The addresses, the MAC and the Location in the renders are never a difference to fix.

- [ ] **Step 5: Record the baselines**

Run: `cd web && npx playwright test e2e/devices.spec.ts e2e/inputs.spec.ts e2e/settings.spec.ts --update-snapshots`, then the same command without the flag.
Expected: four new PNGs under the three `-snapshots/` folders and no other baseline changed (`git status --short web/e2e`), then PASS.

- [ ] **Step 6: The budget, and the full gate**

```bash
cd web && npm run api:check && npm test 2>&1 | grep -E 'Test Files|Tests ' && npm run lint && npx tsc -b && npm run build 2>&1 | tail -1
for i in $(seq 1 60); do [ "$(ss -ltn | grep -cE ':(4174|4175) ')" = 0 ] && break; sleep 10; done
npm run e2e 2>&1 | tail -3
```

Expected: all pass. Vitest has more tests than Before Task 1's count and none failing; e2e has more passed and none failing. The build prints its gzipped JS: at or under §14's 400 KB. If it's over, load the three pages as `system` is loaded in `routes.tsx` (`lazy`), and run the gate again. Write the three numbers down for the PR.

- [ ] **Step 7: Commit**

```bash
git add web/e2e
git commit -m "test(web): Devices, Inputs and Settings in the browser: the renders, the flows, axe"
```

---

## The build stops here: is engine M7 slice 1 on master?

Everything above stands on pending types and the mock, and leaves a green gate. What comes next depends on whether slice 1 has merged:

```bash
git fetch origin && git grep -n '"/api/lights/scan"' origin/master -- web/src/api/generated/openapi.json
```

- **A line: slice 1 is on master**, the usual order. Go on with Task 18, whole.
- **No line:** stop, and tell the owner the branch is green up to Task 17. The owner chooses:
  - **wait for slice 1**, then Task 18 whole; or
  - **land F6 first.** Task 18 runs without its Steps 1 to 4 (there's nothing to move, and its as-served checks run on the mock), then Tasks 19 and 20, and the pull request says the contract's names are still pending.
- Never write a route into the generated files by hand.

**Of F6 and slice 1, whichever lands second moves slice 1's pending names.** If slice 1 lands after F6, its last task removes the pending names it serves, by Task 18's Step 3, and touches nothing else of F6's. **Slice 2 moves its own three names, whichever side of F6 it lands on.** Its commit that regenerates the types (its Task 6, not its last task) makes `Signal` and `SignalUse` generated aliases in `contract.ts`, takes them and `/api/signals` off the pending lists, and moves the mock's `/api/signals` route as it is into a group of its own, `signalRoutes()`, listed wherever `pendingRoutes()` is. If F6 merges while slice 2 is being built, slice 2 does that same move once more when it catches up with master. Slice 2 never touches `?served`, `asServed()`, a fixture, a screenshot, `ws-messages.ts` or `live-store.ts`: those are the web app's. So no build waits on another for more than the checks against the real engine, which are the owner's checklist.

---

### Task 18: Onto the real contract

Of F6 and slice 1, whichever lands second moves slice 1's pending names. This task is that move when slice 1 is on master first, the usual order. If the owner lands F6 first, Steps 1 to 4 are skipped: slice 1's last task then removes the pending names it serves, by Step 3's rules.

Slice 2's three names (`Signal`, `SignalUse`, `/api/signals`) are never this task's to move: slice 2's own build makes them generated aliases, in the commit that serves them. If slice 2 is on master too, which it normally won't be, this branch drops its pending copies of them in the merge (Step 1) and makes `?served` serve the signals the engine now serves (Step 3, "If slice 2 is on master too"). `?served` is the web app's: no engine build changes it.

**Files:**
- Modify: `web/src/api/contract.ts`, `web/src/api/contract.test.ts`, `web/src/api/rest.ts`, `web/src/api/mocks/mock-server.ts`, whatever else `tsc` names (with slice 2 on master, also `web/src/api/mocks/scenarios.ts` and the mock's tests); `web/e2e/devices.spec.ts`, `web/e2e/inputs.spec.ts`, `web/e2e/settings.spec.ts` and two new baselines

**Interfaces:**
- Consumes: engine M7 slice 1 on master. Its PR regenerated `web/src/api/generated/` and gave `contract.ts` a section "Served since engine M7 slice 1" with generated aliases (`ScanResult`, `LatencyOverride`, `LatencyHistory`, `IdentifyStarted`, `Settings`, `SettingsRead`, `SettingsUpdate`, `NetworkInterface`, `LastBackup`) and `contract.test.ts` a test of them. Task 1's pending names and forcing test; Task 3's `m7Routes()` and `REFUSED`; Task 4's `?served`. If slice 2 is on master too: its section "Served since engine M7 slice 2" in `contract.ts` (`Signal` and `SignalUse` as generated aliases), its test in `contract.test.ts`, and the mock's `signalRoutes()` group.
- Produces: `contract.ts` with every slice 1 name generated. `Slice1Path`, `PendingLight` and `PendingLightField` are gone; `PendingPath = LaterPath`; `PendingSchema = 'Signal' | 'SignalUse'`. If slice 2 is there too: `PendingSchema` is `never`, `LaterPath` has no `/api/signals`, the two signal types are master's aliases, and `?served` serves the tempo's, the sun's and the clock's signals. The names the pages import (`Light`, `LightUpdate`, `ScanResult`, `LatencyHistory`, `IntegrationSettings`, `Settings`, `AllSettings`, `SettingsPatch`, `SettingsRead`) keep their names. Desktop baselines `inputs-served.png` and `settings-served.png`.

- [ ] **Step 1: Merge master**

```bash
git fetch origin
git log --oneline $(git merge-base HEAD origin/master)..origin/master
git grep -n '"/api/signals"' origin/master -- web/src/api/generated/openapi.json
git merge origin/master
```

Expected: the log lists what master gained since this branch left it, engine M7 slice 1 among it; keep its lines for the PR. The `git grep` prints a line only if slice 2 is on master too: write down which, for Steps 3 to 5.

The merge goes through, or stops in `contract.ts`, `contract.test.ts` or `CLAUDE.md`. On a conflict keep both sides whole (in `contract.ts`, master's served section and this branch's pending section), finish the merge, and go on: Step 3 makes the two one.

**If the grep printed a line, slice 2 is on master**, and its build changed files under `web/` that this branch changed too. The merge may stop in any of them, and none is a reason to stop the build. Each ends as follows, whether git stopped in it or merged it by itself:

- `web/src/api/contract.ts`: master's section "Served since engine M7 slice 2" stays whole, with `Signal` and `SignalUse` as generated aliases. This branch's hand-written `Signal` and `SignalUse` go, and their pending names with them: `'Signal'` and `'SignalUse'` out of `PendingSchema`, `'/api/signals'` out of `LaterPath`. Master's own `PendingSchema` and `PendingPath`, which slice 2 left as `never`, give way to this branch's lists, less those three names. `SignalValue` stays hand-written. The rest of this branch's pending section stays, for Step 3.
- `web/src/api/contract.test.ts`: both sides, master's slice 2 test among them. Where both changed the forcing test, this branch's lines.
- `web/src/api/mocks/mock-server.ts`: this branch's routes and handlers (`m7Routes()`, `REFUSED`, the `subscribe_signals` case, `signals()`), and one thing of master's: `/api/signals` sits in the group `signalRoutes()`, compiled over `ApiPath` and listed wherever `pendingRoutes()` is listed, and not in `pendingRoutes()`, which keeps this branch's two one-shot routes. (Step 3 then lists the group under `served` too.) Where master gave `signals(now, names)` a fallback for a null value, this branch's lines stand: Task 2 already lets `SignalsMessage.values` hold a null.
- `web/src/api/mocks/scenarios.ts`: this branch's signal catalogue (Task 3), in place of the entries master reshaped in `heroSignals()`.
- `web/src/api/generated/`: never merged by hand. This branch doesn't change those files, so they are master's: `git checkout --theirs -- web/src/api/generated && git add web/src/api/generated` (in this merge "theirs" is master). Step 2's `api:check` says whether they are the engine's own, and `npm run api:types` writes them again if they aren't.

A conflict anywhere else: stop and tell the owner.

- [ ] **Step 2: Check the generated files, and see what the contract now forces**

Run: `uv sync --extra web && cd web && npm ci && npm run api:check; npx tsc -b`
Expected: `api:check` passes (master's generated files are the engine's own; if it doesn't, run `npm run api:types` and say so in the PR). `tsc` FAILS: duplicate identifiers for the names both sides define, and the forcing test's lines for each path and name the engine now serves. Write the list down. A `Slice1Path` or a pending name that *isn't* on it is served under another name or not at all: find it (`git grep -n '"/api/lights\|"/api/settings\|"/api/backup' -- web/src/api/generated/openapi.json`) and note the difference for the PR.

- [ ] **Step 3: Move the names**

- Delete this branch's hand-written `ScanResult`, `LatencyHistory`, `IntegrationSettings`, `Settings` and `Slice1Path`, and keep master's aliases. Add `export type IntegrationSettings = Schemas['IntegrationSettings']` beside them.
- `Light` is `Schemas['Light']` once the generated one has `switchedOffBy`; `PendingLight` and its line in the forcing test go. `LightUpdate` keeps its `Pick`.
- The two input blocks are still pending, so three names stay composed: `AllSettings = Settings & Partial<PendingSettings>`, `SettingsRead = Omit<Schemas['SettingsRead'], 'settings'> & { settings: AllSettings }`, and `SettingsPatch = Schemas['SettingsUpdate'] & { [Block in keyof PendingSettings]?: Partial<PendingSettings[Block]> }`.
- `rest.ts`: `identify()` answers `Schemas['IdentifyStarted']`, and the override's body is `Schemas['LatencyOverride']`.
- `mock-server.ts`: `m7Routes()` is compiled over `ApiPath`, as the served groups are. If the generated paths spell the parameter differently from `{light_id}`, the mock follows them.
- `contract.test.ts`: Task 1's "shapes slice 1's pending types" becomes "serves engine M7 slice 1 under the names the pages use", with the same assertions on the generated types; master's own test stays.
- **If slice 2 is on master too** (Step 1's `git grep` printed a line): `Signal` and `SignalUse` are generated aliases on master already, under "Served since engine M7 slice 2", so this branch makes none. Whatever the merge left of this branch's pending copies goes now: the hand-written `Signal` and `SignalUse`, `'Signal'` and `'SignalUse'` in `PendingSchema` (which is then `never`), and `'/api/signals'` in `LaterPath` (which keeps its two others). The mock's `/api/signals` route is in `signalRoutes()` and not in `pendingRoutes()`. Then this branch makes `?served` serve what the engine now serves. The switch is the web app's (ruling 22), and slice 2's build left it hiding signals:
  - Task 4's tests change first, and are seen to fail. `asServed()` leaves no signal from `music` or `home-assistant` in any scenario, and six signals in the hero. Under `served`, `GET /api/signals` is 200 with the six, `subscribe_signals { on: true }` is acked with their names and their values follow, and the two one-shot POSTs are still 404. Task 14's test of a 404 from `/api/signals` stays as it is: an older engine still answers so.
  - `asServed()` keeps the signals whose `source` is `tempo`, `sun` or `clock`, where it emptied the list. The music's and Home Assistant's still go.
  - With `served`, `signalRoutes()` stays in the mock's route list, and `subscribe_signals` is answered as it is without `served`. `pendingRoutes()`, now the two inputs' one-shot actions, still isn't listed.
  - Step 5's Inputs case takes its slice 2 form.
- **Where a generated shape differs from the pending one** (a key that became optional, another name, another type), the app follows the generated shape, never the other way, and the difference goes on a list for the PR. If the engine cut the brightness cap (its plan allows it) the row is drawn only when the key is served. If a generated shape can't serve something a page draws, stop and tell the owner.

- [ ] **Step 4: Check the mock's sentences against the engine's**

Run: `git grep -n "must be\|is offline\|is switched off\|is held by\|Preview only is on\|No light\|backup from this version\|subscribe_signals takes" origin/master -- src tests | head -60`
Expected: each of `REFUSED`'s sentences is there, word for word, but for the two that start "subscribe_signals takes": they are slice 2's, and are there only when slice 2 is on master. Where the engine's differs, `REFUSED` takes the engine's, and the tests that quote it follow through the constant.

- [ ] **Step 5: The engine as it serves, in the browser (Review Focus 2)**

Add three cases, each on the desktop project with the clock at `HERO_TIME`:

```ts
// inputs.spec.ts
test('draws what the engine serves after slice 1', …)   // /next/inputs?served&still: the regions Tempo and Pro DJ Link, and no region named
                                                        // Music Assistant, Home Assistant or Signals; the context line 'Tempo, the sun'; over three seconds the page
                                                        // asked for /api/signals once (page.on('request')); toHaveScreenshot('inputs-served.png')
// settings.spec.ts
test('draws the settings the engine has after slice 1', …) // /next/settings?served&still: one row under Inputs, no Music Assistant or Home Assistant row;
                                                        // toHaveScreenshot('settings-served.png')
// devices.spec.ts
test('draws Devices whole on the engine after slice 1', …) // /next/devices?served&still: 'Last scan', the tube's row open with its sparkline, and Identify answers
```

**With slice 2 on master** (Step 3, "If slice 2 is on master too"), the Inputs case is titled 'draws what the engine serves after slice 2' and expects instead: the regions Tempo, Pro DJ Link and Signals, and no region named Music Assistant or Home Assistant; the Signals card says "6 live", with a row for each signal `asServed()` keeps and none for `loudness`; the context line is still 'Tempo, the sun'. The count of `/api/signals` requests isn't checked: the card may read again when what is running changes. `inputs-served.png` is recorded with the card in it.

Run them after the port check (`for i in $(seq 1 60); do [ "$(ss -ltn | grep -cE ':(4174|4175) ')" = 0 ] && break; sleep 10; done`). The two screenshot cases fail for want of a baseline. Look at each actual screenshot once: no render stands for them, so the check is that nothing leaves a gap, a heading over nothing or an error where a card was. Then record them (`npx playwright test e2e/inputs.spec.ts e2e/settings.spec.ts --update-snapshots`, and once more without the flag): two new PNGs, and no other baseline changed.

- [ ] **Step 6: The full gate**

```bash
cd web && npm run api:check && npm test 2>&1 | grep -E 'Test Files|Tests ' && npm run lint && npx tsc -b && npm run build 2>&1 | tail -1
for i in $(seq 1 60); do [ "$(ss -ltn | grep -cE ':(4174|4175) ')" = 0 ] && break; sleep 10; done
npm run e2e 2>&1 | tail -3
```

Expected: all pass, and the build is at or under §14's 400 KB of gzipped JS. Write down the Vitest and e2e counts and the build's size for the PR.

- [ ] **Step 7: Commit**

```bash
git add web
git commit -m "feat(web): Devices, Inputs and Settings on engine M7 slice 1's generated contract"
```

When Steps 1 to 4 were skipped (F6 lands first), nothing moved onto the generated contract, so the message is `test(web): the three pages as the engine serves after M7 slice 1`.

With slice 2 on master too, the same commit carries the change to `?served`, and its message gains a second line: `?served serves the signals engine M7 slice 2 serves`.

---

### Task 19: Revise CLAUDE.md

**Files:**
- Modify: `CLAUDE.md`, and any comment under `web/` that still speaks of F6 as work to come

**Interfaces:**
- Consumes: every task.
- Produces: the repo's notes on F6.

- [ ] **Step 1: Edit, with one batched set of edits.** Each entry is found by the path it starts with, in the list under "web/ (the rebuilt app …)":
  - **Commands**, the `npm run dev` line: beside `?still` and `?protocol=1`, `?served` plays the mock as the engine serves after M7 slice 1 (no music, no Home Assistant, no signals). Where this branch made `?served` serve slice 2's signals (Task 18 Step 3), the line says "after M7 slice 2 (no music, no Home Assistant)".
  - `src/design/`: `ConfirmDialog` and `Dialog` can be opened from outside (`open`, `onOpenChange`); `Switch` takes `hideLabel`.
  - `src/chrome/`: `HERO_CHROME` is the specimen's alone. `useServerName()` is the address bar's host (the mock build's comes from `web/.env.mock`), and `useSunset()` is the sun input's.
  - `src/api/`: engine M7 slice 1's names in `contract.ts`, with the Music Assistant and Home Assistant settings, the signal types and `LaterPath` still pending (not the signal types if slice 2 is on master: they are its generated aliases); `rest.ts` reads a file answer and sends a text body; the actions (`identifyLight`, `setLatencyOverride`, `removeLight`, `findLights`, `nudgeTempo`, `saveSettings`, `saveHome`, `downloadBackup`, `restoreBackup`); `queries.settings()`, `queries.latencyHistory(id)` and `notServed(error)`, the 404 that means this engine doesn't have the thing and is never asked again; `wantSignals()`, the counted `signals` subscription; the store's `lastScanAt` and `signals`.
  - `src/api/mocks/`: `m7Routes()`; `REFUSED`, the engine's refusal sentences word for word; `asServed()` behind `?served`, the web app's own switch; the `lights-out` scenario; `DEVICE_NUMBERS` and `renders.node.test.ts`, which checks the mock's render-derived data against the pinned renders.
  - `src/lights/`: `switched-off.ts`, who switched a light off, in words, for Devices and Live.
  - Four new entries after `src/looks/`:
    - `src/devices/`: the Devices page (§8.7). `devices-model.ts` is the pure part (groups, the head's counts, the filter, status words, the cells, the latency numbers); `DeviceRow`, `StatusCell` and `DeviceDetail`; `strip-writer.ts` writes the open row's LEDs from the frame store; `useLatencySeries()` starts from the served history and adds each `stats` message; `LatencyOverride` and `RemoveLight`.
    - `src/inputs/`: the desktop Inputs page (§8.8), a card for each input the server sends. `inputs-model.ts` and `signals-model.ts` hold the words; `signal-writer.ts` writes the signals' values outside React, and `SignalsCard` holds the subscription only while it's on screen.
    - `src/settings/`: the Settings form (§8.9), a section a file, each row saving itself; `BackupCard` and `RestoreDialog`.
    - `src/forms/`: how a control saves itself. `useSaver()` (idle, saving, saved, refused), `SavingField` and `SavedNote`; `refusalText()` shows a 4xx's `detail` as it is.
  - `src/pages/`: `devices.tsx` (the open row is the URL, the filter `?show=`), `inputs.tsx` (the cards on the desktop, the Tempo tab on the phone) and `settings.tsx` (the section nav follows the hash).
  - `src/lib/`: `useNow('second')`, `save-file.ts`, `formatAge()`, `formatDayMonth()`, `formatSetSpan()`.
  - `e2e/`: `devices.spec.ts`, `inputs.spec.ts` and `settings.spec.ts`; `axeViolations()` in `helpers.ts`.
  - **Gotchas**, each starting "Web app:" as its neighbours do:
    - A page draws only what the server sends: an absent key draws nothing, a null draws "not set up", and a 404 from `/api/signals` or a light's history is "not served" (`notServed()`), not a failure. `?served` is how to see a page as the engine serves it.
    - `?served` is the web app's. An engine build that serves a pending name moves the name onto the generated contract and the mock's route out of `pendingRoutes()`, and leaves the switch alone. The next web build makes `?served` serve the new thing and records its screenshots again.
    - A refusal under a control is the server's `detail`, printed as it is, so the mock's `REFUSED` has to say what the engine's tests say.
    - Settings has five fields named "Host": a test finds the row by its group's name first.
    - A duration on a page ("Stale · 42 s") reads the clock: a test sets it (`vi.useFakeTimers()`, `vi.setSystemTime(HERO_NOW)`) before it renders.
    - The Signals card subscribes only on screen: a test puts it there with `intersect()` from `src/test/intersection.ts`.
    - A setting that waits for a restart is named in `pendingRestart`; the app says so and never restarts the engine.

- [ ] **Step 2: Check, and commit**

Run: `grep -rnE "until F6|F6's|milestone=\"F6\"" CLAUDE.md web/src web/e2e`
Expected: nothing. A line it prints is a comment an earlier task left behind: reword it to say what is there now, and run the task's gate over the file's folder.

```bash
git add CLAUDE.md web
git commit -m "docs: CLAUDE.md for Devices, Inputs and Settings (F6)"
```

---

### Task 20: Open the PR

This task never merges. Master may have moved since Task 18: slice 1 may have landed while F6 was going first, and slice 2, which is built after slice 1, may have landed too.

**Files:**
- Modify, only where a merge asks: `CLAUDE.md`, and any `web/` file master changed beside this branch.

**Interfaces:**
- Consumes: every task's commits; Task 18's list of differing shapes and its counts; the lists at the end of this plan ("The owner's checklist", "Follow-ups", "Differences from the renders"); master as it is now.
- Produces: the pull request.

- [ ] **Step 1: Master, once more**

```bash
git fetch origin
git log --oneline HEAD..origin/master
git grep -c '"/api/signals"' HEAD origin/master -- web/src/api/generated/openapi.json
git merge origin/master
(cd web && npm run api:check && npx tsc -b && echo "nothing to move")
```

The `git grep` prints a line for each of the two that has engine M7 slice 2's route: this branch as it was before the merge (`HEAD`), and master.

- **`tsc` fails on the forcing test or on a name defined twice, over a slice 1 name:** slice 1 landed while F6 was going first. Of the two, this branch is now the second to land, so it moves those names: Task 18's Steps 2 to 6 for what master gained, read from this plan (`docs/superpowers/plans/2026-12-07-f6-devices-inputs-settings.md`).
- **The grep names `origin/master` and not `HEAD`:** slice 2 landed since this branch last merged master. Its three names are generated aliases on master, so this branch makes none: it drops its own pending copies in the merge, and makes `?served` serve the signals the engine now serves. From the same plan file: Task 18 Step 1's list ("If the grep printed a line, slice 2 is on master") for how each file ends, Task 18 Step 3's "If slice 2 is on master too", Step 4's grep for the two `subscribe_signals` sentences, Step 5's Inputs case in its slice 2 form, and Step 6. Do it even when `tsc` passes and "nothing to move" prints: a merge can leave nothing declared twice, and nothing but this branch changes `?served`. Then the lines Task 19 wrote about `?served` in `CLAUDE.md` say "after M7 slice 2", and the commit is `feat(web): ?served serves the signals engine M7 slice 2 serves`. If slice 1 landed with it, the bullet above applies too, and Task 18's Steps 2 to 6 cover both.
- **Neither, and "nothing to move":** go on.
- **A conflict in `CLAUDE.md`, `contract.ts` or `contract.test.ts`:** keep both sides. **With slice 2 newly on master,** `contract.ts`, `contract.test.ts`, `mocks/mock-server.ts`, `mocks/scenarios.ts` and the generated files may each conflict, and none is a reason to stop. Master's aliases stay, and this branch's hand-written `Signal` and `SignalUse` go with their pending names. The mock keeps this branch's routes and handlers, with `/api/signals` in master's `signalRoutes()` group and not in `pendingRoutes()`. `scenarios.ts` keeps this branch's signal catalogue. The generated files are master's, never merged by hand. Task 18 Step 1's list has each in full. **In a baseline:** keep this branch's, and Step 2 compares it again. **Anywhere else:** stop and tell the owner.

- [ ] **Step 2: The whole web gate, from a clean install**

```bash
uv sync --extra web
(cd web && npm ci && npm run api:check && npm test 2>&1 | grep -E 'Test Files|Tests ' && npm run lint && npx tsc -b && echo "tsc ok" && npm run build 2>&1 | tail -1)
for i in $(seq 1 60); do [ "$(ss -ltn | grep -cE ':(4174|4175) ')" = 0 ] && break; sleep 10; done; ss -ltn | grep -cE ':(4174|4175) '
(cd web && npm run e2e 2>&1 | tail -3)
```

Expected: `api:check` passes; Vitest passes, the node tests among them (if `renders.node.test.ts` or `design-numbers.node.test.ts` fails, a new handoff landed: stop and tell the owner); lint and `tsc -b` are clean; the build is within §14's 400 KB; the port check prints `0`; e2e passes. A screenshot that master's changes moved is compared by eye with its render and recorded again. Write down the counts and the build's size.

- [ ] **Step 3: Scope and privacy checks**

Run F10's Task 10 Step 3 checks (`docs/superpowers/plans/2026-10-14-f10-effects-in-space.md`, "Scope and privacy checks"), with three changes: `f6` in place of `f10` in the scratch file's name; `docs/` left out of the first command and listed by the second line below; and the demo home's place added to the names file, with the first line below, after the script that writes the file and before the two greps that read it.

```bash
node -e "console.log(require('./web/src/api/mocks/home.json').location.name)" >> /tmp/f6-names.txt
git diff --stat origin/master...HEAD -- docs/
```

Expected:
- No diff under `frontend/`, `src/`, `tests/` or the Python project files, and under `docs/` this plan alone.
- The copies identical, and a clean tree.
- From the privacy greps, these and nothing else: `eth0` and `wlan9`, the mock's interface names; ruling 30's documentation MAC, which starts `00:00:5E:00:53`; and, in this plan's own lines, a name the plan quotes from the spec. Look at any other match by eye. A name from the demo home in a test is a typed name: read it from the fixture instead. An address, a MAC, a place or a name from anywhere else comes out.

- [ ] **Step 4: Push and open the PR**

```bash
git push -u origin feature/web-f6-devices-inputs-settings
gh pr create --base master --title "F6: Devices, Inputs and Settings" --body-file - <<'EOF'
## Summary

Milestone F6 (the handoff's M6) of the web app rebuild, per docs/superpowers/plans/2026-12-07-f6-devices-inputs-settings.md: `/devices`, `/inputs` and `/settings` are §8.7 to §8.9's pages, built against engine M7 slice 1's contract.

- **Devices:** the table grouped by room, with each light's status, latency, send rate and dropped frames, live; a filter kept in the address; one row open at `/devices/{id}` with its LEDs in live colour, what it can do, its last 60 s of latency, the latency override, Identify and Remove; Find new lights. A light a look switched off says which look, here and on Live.
- **Inputs:** a card for each input the server sends. Tempo (tap, nudge, the source chain) and Pro DJ Link today. Music Assistant, Home Assistant and Signals are built on the mock and appear when the engine serves them.
- **Settings:** output, home, inputs and light integrations. Each row saves itself and answers with a "Saved" tick, a note when the value waits for a restart, or the server's own sentence under the control. Download backup, and Restore from a file.
- **The data layer:** engine M7 slice 1's contract, an action for every control, and the mock serving all of it with the engine's refusal sentences. `?served` plays the mock as the engine serves <after slice 1 / after slice 2, its signals included>.
- **Baselines:** `devices.png`, `inputs.png`, `inputs-down.png` and `settings.png`, each compared by eye with its render first, and `inputs-served.png` and `settings-served.png`.

## For the owner

Three decisions to confirm. Each fills a gap the handoff or the spec leaves.

1. **On a phone, Devices and Settings are the desktop pages made narrow.** The handoff draws a phone layout for each (`Phone-Devices`, `Phone-Settings`), and this PR doesn't build them: the Devices table scrolls sideways inside the page, and Settings is one column. Both work and pass the accessibility checks at 320 and 390 px. Inputs on a phone is still the Tempo tab. Why: the spec gives phone layouts to F9, the Looks library went the same way, and both phone renders open screens that don't exist yet (the map, and settings pages nothing draws).
2. **Three controls the renders draw aren't here:** "+ Choose entities" and "Token…" for Home Assistant, and the choice of speaker group on the Music Assistant card (the group is shown as text). Each opens a picker or a dialog that no render and no spec section draws, and each needs engine work after this round. Until then those three are set in the engine's configuration.
3. **Location is three fields (Place, Latitude, Longitude) where `Settings.png` draws one.** The sun needs coordinates, the spec says "place + lat/lon", and nothing turns a place name into coordinates. The row is taller than the render's, and the numbers are typed by hand.

The other rulings are the plan's "Decisions already made".

- The contract's names: <generated, from engine M7 slice 1 on master / still pending: slice 1's last task moves them>. The three signal names: <pending here: slice 2's own build moves them / slice 2's generated aliases, already on master>.
- Where the engine's shapes differed from the plan's pending ones: <Task 18's list, "nowhere", or "not compared yet">.
- Master gained <Task 18's log, in a line> while this was built.
- Bundle: <n> KB of gzipped JS (+<n> KB), against 400.
- After the merge and a deploy: the plan's "The owner's checklist", one step per "go". Nothing in this PR was run against a real light or the deployed engine.

## Differences from the renders

<the plan's list, as Task 17 left it>

## Follow-ups

<the plan's list>

## Test plan

- [x] `npm test` (<count> tests in <files> files), lint, `tsc -b`, `api:check`, build
- [x] `npm run e2e` (<passed> passed, <skipped> skipped), with `devices.spec.ts`, `inputs.spec.ts` and `settings.spec.ts`
- [ ] The owner's checklist on the real engine, after the merge and a deploy

🤖 Generated with [Claude Code](https://claude.com/claude-code)
EOF
```

Fill in the placeholders from Task 18 and Steps 1 and 2 before sending. The three numbered decisions go out as they are written here. In Follow-ups, the entry "`?served` after slice 2" goes in only while slice 2 isn't on master: with slice 2 there, Task 18 or Step 1 did it.

If master gains slice 1 or slice 2 while the pull request is open, Steps 1 to 3 run again on the branch and the push carries what they changed. The PR's lines about the contract's names and `?served`, and its Follow-ups, are brought up to date.

---

## The owner's checklist

Steps for the owner, not tasks for a builder. They come after both pull requests are merged (engine M7 slice 1 and this one) and the owner has deployed, and each waits for the owner's "go".

- The deploy is the owner's word (CLAUDE.md, "Deployment"). It carries everything on master that isn't running yet, and an earlier milestone's own checklist may still be open: the owner picks the order.
- Engine M7 slice 1's pull request lists the same actions by their calls. Here each is done from its page: what's checked is the page.
- These steps reach real lights. Nothing from them goes into the repo, an issue or a pull request: no address, no light's name, no backup file. Say "a light" and "the file".
- A step that goes wrong is written down as it was seen, and stops the list. Nothing is fixed on the deployed engine.

- [ ] **1. Look, and touch nothing.**
  - `/next/devices`: every light is in its room, and the head's counts are right. "Last scan" appears within a couple of seconds and moves on about every 30 s, as the engine scans by itself. Latency, Send rate and Dropped move.
  - Open one row: its LEDs move in the colours the stage shows. The latency picture is there at once, then moves once a second.
  - `/next/inputs`: the Tempo and Pro DJ Link cards and no others. If engine M7 slice 2 is deployed too, a Signals card as well, with the tempo's, the sun's and the clock's signals moving. The top bar reads "Tempo, the sun". Pro DJ Link's "Listening on" line makes sense for this machine.
  - `/next/settings`: the values are the engine's own, and there's no "Last downloaded" line yet.
- [ ] **2. Download a backup, before anything is changed.** "Download backup": a file named `dj-ledfx-backup-<today>.toml` lands in the browser's downloads, and the card says "Last downloaded" with today's date and the file's name. The file holds the real home: keep it out of the repo. Steps 6 and 8 lean on it.
- [ ] **3. Identify.** On a light in sight: it blinks white for about 3 s and is then as it was (its look carries on, or its own colour and power return). With Preview only on: the page says the engine's refusal, and the light does nothing. On a light that's offline or switched off, if there is one: the refusal names it, and a switched-off light stays off. Two more refusals may turn up, and each is said as the engine words it: a light whose look has crashed, and a light nothing is running on that can't be read just then.
- [ ] **4. The latency override.** On a light in a look with a beat: Set, 80. The row reads 80 ms with SET, and the light lands off the beat its neighbours keep. 900: refused under the field in the engine's words, and the field keeps 900. Auto: SET goes, and the measured value is back. A set override is still there after the engine next starts; check that whenever a start happens.
- [ ] **5. Find new lights.** The button is busy for about 10 s. Then the page says what it found (nothing new, in a settled home), and "Last scan" is now.
- [ ] **6. Remove a light.** One that's switched on and on the network. More, "Remove light…", confirm: the row goes, and its zone carries on without it. Within about 30 s it's back as a new light: under "No room", with no place and no override. That's the contract: nothing keeps a list of lights to ignore.
- [ ] **7. The brightness cap.** With a look running, drag "Global brightness cap" down: the real lights dim as it moves, and the stage with them. Then back to where it was.
- [ ] **8. Restore.** "Restore from a file…" with step 2's file: the dialog names it. "Restore": running looks stop and come back, the page says "Restored from …", step 6's light is back in its room, at its place, and Preview only is as it was before the restore. Then a file that isn't a backup (any text file): the refusal stays in the dialog in the engine's words, and nothing changes.
- [ ] **9. A setting that waits for a restart.** Change "Engine frame rate": the row says "Saved · applies when the server next starts", a reload keeps the note, and nothing restarts. Set it back: the note goes.
- [ ] **10. Preview only, from Settings.** On: the app is taped off, the top bar's control agrees, and nothing is sent to the lights. Off again.
- [ ] **11. A look that switches lights off,** if Goodnight is in the library: start it on a zone the owner chooses. Its lights read "Switched off by Goodnight" on Devices and on Live. Turn it off: they come back on, and the words go.

---

## Follow-ups

What F6 found and doesn't fix, and what later work picks up. Task 20 puts the list in the pull request.

- **Three controls wait for their engine slices and a design** (ruling 9): "+ Choose entities", "Token…" and the Music Assistant card's choice of group. No render draws what they open.
- **The Music Assistant and Home Assistant cards stand on shapes this plan proposed:** `MusicInput.bpm` and `url`; `HomeAssistantInput.tokenOk` and `stops`; an entity's `name`, `detail` and `usedBy`; the `musicAssistant` and `homeAssistant` settings blocks; `POST /inputs/music/reconnect` and `/inputs/home-assistant/retry`. No engine plan holds them yet. The slice that builds those inputs settles them, and the forcing test fails when the engine serves one under these names.
- **Slice 2 (signals and bindings):** on the real engine the Signals card draws as soon as `/api/signals` answers, with nothing to change here. Slice 2's own build moves `Signal`, `SignalUse` and `/api/signals` onto the generated contract, in the commit that serves them, and the mock's route into a group of its own, `signalRoutes()`. Bindings are F8's editor.
- **`?served` after slice 2.** Slice 2's build never changes `?served`: the switch is the web app's. So once slice 2 lands, the switch goes on hiding signals, and plays the engine after slice 1 and not the engine as it is. The next web build makes `?served` serve the tempo's, the sun's and the clock's signals, their route and the channel (this plan's Task 18 Step 3, "If slice 2 is on master too", is the list), checks `REFUSED`'s two `subscribe_signals` sentences against the engine's, and records `inputs-served.png` again. This entry is left out of the pull request if slice 2 was on master when this branch last merged it: then it is done.
- **"Used by" has no words for a trigger.** `SignalUse` has no kind for one, so the doorbell's and bedtime's cells can't say "armed" or "on bedtime" as `Inputs.png` does. A later `via`, with the triggers.
- **The phone:** `Phone-Devices` and `Phone-Settings`, in F9 (ruling 7).
- **"Show in map"** opens `/map/{id}`, a placeholder until F7.
- **Refusals read like keys** ("lifx.address must be an IPv4 address"). The page prints the engine's sentence as it is. Plainer words are an engine change, and the mock's `REFUSED` follows it.
- **A removed light that's still on the network comes back** within a scan, with no place. An ignore list has no design.
- **Location has no place search:** the coordinates are typed (ruling 15).
- **Which source Internal took over from** (`internal.keptFrom`) isn't served this round. The Tempo card works out "fell back … when the music went quiet" from the music input being stale, and has no words for a DJ who left.
- **The server has no name of its own:** the rail shows the address bar's host (ruling 11).
- **The old routes** (`/config`, `/devices/scan`, `/devices/{name}`) are no longer called from `web/`. They stay for the old UI until F11.

---

## Differences from the renders

Known before the build. Task 17 adds what the screenshots show, and Task 20 puts the list in the pull request.

**Devices**
- **Addresses, the MAC and the firmware** are the mock's own; the render's are never copied (ruling 30).
- **The override's help** doesn't say "every 10 s" (ruling 14).
- **"Can do"** in the open row names the light's own effects and what its running look sends it. The render's last clause is left out (ruling 23).
- **Status words the render doesn't draw:** "Idle · on", "Reconnecting", "Switched off by *look*" (rulings 6 and 17).
- **The LED strip** draws at most 64 cells (ruling 31).

**Inputs**
- **The Music source's status** has no "· 99% sure": nothing serves a confidence.
- **No "+ Choose entities"**, and the Music Assistant group is text (ruling 9).
- **The down state's Tempo and Pro DJ Link cards** are `Inputs.png`'s, where `State-Inputs-Down` draws shorter ones (ruling 13). The Signals card stays in the down state.
- **"Sun 20 Sep"** for the last DJ set, where the render says "Sat": the demo's date is a Sunday.
- **The doorbell's state** reads "Off" where the render says "Idle": the page prints the entity's state.
- **"Used by"** for the doorbell, bedtime and `time.evening`: the contract has no kind for a trigger yet (Follow-ups).
- **The context line** lists the inputs the server sends (ruling 24).
- **"Listening on"** names the mock's interface and address.

**Settings**
- **Location** is three fields (ruling 15).
- **No "Token…"** (ruling 9).
- **"Saved · applies when the server next starts"** beside a row that waits (ruling 5). The render draws only the tick.
- **Preview only and the cap** show no tick: they apply at once and show it themselves.
- **Each switch is named** by its row. The render's are all labelled "None", a slip.
- **The restore sentence** ends "Preview only stays as it is." (§8.9, ruling 28): a restore leaves it alone.
- **The Host fields** hold the mock's addresses.

**All three**
- **On the engine as it serves this round** (`?served`): no Music Assistant or Home Assistant card, one row under Inputs in Settings, and "Tempo, the sun". No Signals card either until slice 2 serves signals; with slice 2, the card lists the tempo's, the sun's and the clock's six, where the render lists eleven. No render draws this.
- **The phone:** the desktop pages reflowed (ruling 7).

---

## Test plan

- **Unit (Vitest):**
  - The contract and the socket: `contract.test.ts` (the forcing test, the shapes), `rest.test.ts`, `ws-messages.test.ts`, `live-store.test.tsx`, `live-client.test.ts`, `live.test.ts`.
  - The mock: `mock-server.test.ts`, `scenarios.test.ts`, `choice.test.ts`, and `renders.node.test.ts` against the pinned renders.
  - The actions: `actions.test.ts`, `queries.test.ts`, `scan-text.test.ts`.
  - Switched off by a look: `switched-off.test.ts`, and the swatch's, the zone detail's, the tooltip's and the zone view's own tests.
  - Devices: `devices-model.test.ts`, `strip-writer.test.ts`, `use-latency-series.test.tsx`, `device-detail.test.tsx`, `pages/devices.test.tsx`.
  - Saving: `use-saver.test.tsx`, `saving-field.test.tsx`.
  - Inputs: `inputs-model.test.ts`, `signals-model.test.ts`, `signal-writer.test.ts`, `signals-card.test.tsx`, `pages/inputs.test.tsx`.
  - Settings: `settings-model.test.ts`, `pages/settings.test.tsx`, `backup.test.tsx`.
- **Browser (Playwright):** `devices.spec.ts`, `inputs.spec.ts` and `settings.spec.ts`: four screenshots against their renders, two of the engine as it serves, and the flows (identify, the override, remove, the scan, the filter, a save and a refusal, a download and a restore). `shell.spec.ts` runs axe on the three pages, the open row and three overlays, and the sideways-scroll check at every width.
- **By eye:** Task 17's side-by-side with `Devices.png`, `Inputs.png`, `State-Inputs-Down.png` and `Settings.png`; Task 18's two as-served screenshots.
- **On the real engine:** the owner's checklist, and nothing before it.

---

## Coverage

| Spec | Task |
|---|---|
| §8.7 head: the counts, the facts, Last scan | 8 (`headWords`, `headFacts`), 9 (rulings 2, 3) |
| §8.7 filter: All, Needs attention, LIFX, Govee, OpenRGB | 8 (`filterLights`), 9 (rulings 18, 21) |
| §8.7 Find new lights | 5 (`findLights`, `scanText`), 9 (ruling 20) |
| §8.7 table grouped by room; the group header | 8 (`deviceGroups`), 9 (ruling 16) |
| §8.7 columns: Light, LEDs, Can do, Status, Latency (est., SET), Send rate, Dropped, Actions | 8, 9 |
| §8.7 one row expands inline; the PC's parts | 9, 10 |
| §6.7 `DeviceRow`, `StatusCell`; §9.1's Devices status and copy | 8 (`statusWords`), 9 (rulings 6, 12, 17) |
| §6.7 `DeviceDetail`: strip, what it can do, sparkline with now / avg / p95 | 10 (rulings 1, 23, 30, 31) |
| §6.7 `DeviceDetail`: override, Show in map, Identify, Remove | 9, 11 (rulings 14, 27) |
| §9.1 switched off; §12.3 `switchedOffBy` | 7 (ruling 6) |
| §8.8 Tempo: BPM, source line, pips, nudge, TAP, the source chain; §11.5 | 5 (`nudgeTempo`), 12 (ruling 19) |
| §8.8 Pro DJ Link: four slots, the interface, the last DJ set | 12 (ruling 13) |
| §8.8 Music Assistant; Home Assistant | 13 (rulings 9, 10) |
| §8.8 Signals | 14 (ruling 26) |
| §8.8 states: `State-Inputs-Down`; §9.3 | 12, 13, 17 |
| §9.4 first run, no lights found | 9 ("No lights yet.") |
| §9.5 the rail's dot on Devices and Inputs | the shell's, built in F2; "Needs attention" in the filter is 8 and 9 (ruling 18) |
| §10 Copy | Global Constraints; each task's Step 1 names its sentences' source |
| §6.7 `InputCard`, `SourceChain`, `DeckSlot`, `Spectrum`, `EntityTable` | 12, 13 |
| §8.9 section nav, the form, the Backup card | 15, 16 |
| §8.9 Output: Preview only, the cap, the frame rate | 15 |
| §8.9 Home: Location, North, Ceiling, Beams | 15 (ruling 15) |
| §8.9 Inputs: the interface; Music Assistant; Home Assistant | 15 (rulings 8, 9, 29) |
| §8.9 Light integrations, with counts | 15 (ruling 2) |
| §8.9 Backup: download and the last one; restore and its dialog | 5, 16 (rulings 4, 28) |
| §8.9 "save on blur/toggle with an inline "Saved" tick; … inline errors, never toasts" | 11 (`useSaver`, `SavingField`), 15 (rulings 5, 25) |
| §4.3 `/devices`, `/devices/:id`, `/inputs`, `/settings`; Appendix A | 9 (ruling 21), 12, 15 |
| §4.1 the rail's server name; §4.2 the phone's sunset | 6 (ruling 11) |
| §3.5 identify, latency override, remove, scan | 5, 9, 11, 18; the owner's checklist |
| §3.5 export and import of everything | 5, 16, 18; the owner's checklist |
| §3.5 live per-LED colour from the frame stream | 10 (`LedStrip`) |
| §3.5 beat, BPM, pitch-adjusted tempo from Pro DJ Link, deck number | 12 (`DeckSlot`, the Tempo card) |
| §3.5 per-device send rate, effective latency, dropped frames, connection status | 2, 8, 9 |
| §12.3 Light actions, Settings, Backup and restore | 1, 3, 5, 18 |
| §12.4 `stats`, `lights`, `signals`, `subscribe_signals` | 2, 3, 7, 14 |
| §12.4 Signals: `unit` and `decimals`, null where there is none; the ack's `names`; a name the catalogue doesn't list | 2 (`AckMessage.names`), 3 (the catalogue, the channel), 14 (`formatSignal`) |
| §12.4 Bindings | not F6: F8's editor, after slice 2 |
| §12.5 Mocks | 3, 4; 18 (`?served` with slice 2's signals, when slice 2 is on master) |
| §13.1 M6 "Match references" | 17 |
| §13.1 M6 "all parity items in 3.5 work against the real backend" | 18; the owner's checklist |
| §14 baselines, axe on every route, the bundle budget | 17, 18, 20 |
