# M7 Slice 1: The App's Routes (engine) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The web app's Devices and Settings pages get the routes they're drawn against. A light can be identified (a 3 s white blink through the scheduler that leaves it as it was), given an absolute latency override that survives restarts and travels in backups, and removed. `POST /lights/scan` runs one scan and says what it found; `stats` carries what Auto would use (`measured_ms`) and when the last scan ended, and `GET /lights/{id}/latency/history` serves the last 60 s. A light its own look switched off says which zone did it (`switchedOffBy`). Settings are typed (`GET` and `PUT /settings`) and come with the server's interfaces, the keys that wait for a restart and the last backup. Three settings become real (the home-wide brightness cap, LIFX's broadcast address, Govee's multicast address) and Pro DJ Link can listen on one interface. `GET /backup` downloads the home with each light under its id, and `POST /backup/restore` checks the file, replaces what's saved and reloads the running config. The old UI's routes behave exactly as before.

**Architecture:** Seven pieces on what exists. (1) Each light action lives where the thing it acts on lives. Identify and remove are the zone manager's, because it owns capture and release: a blink is a route of its own (`BlinkRoute`) that the scheduler sends like any other, and `_sync` ends it and puts the light back by the paths Off and Start already use. Scan, and the override's rows and trackers, are the discovery orchestrator's; the override itself is `LatencyTracker`'s. (2) `LatencySampler` keeps a minute of what Auto would use, a sample a second. (3) The cap is applied where device colours are made (`to_device_colors`), so the lights and the stage get the same numbers, and it lowers a firmware effect's brightness. (4) `web/settings.py` maps the typed `Settings` onto the config's own fields and back; `PUT /settings` and `PUT /config` share one commit (`commit_config`). (5) `prodjlink/interfaces.py` lists the server's interfaces, and the listener binds by device. (6) Backup and restore are `toml_io`'s export and import with two flags (`by_id`, `replace`), a check that runs before anything changes (`read_backup`), and `ZoneManager.replace_state`, which the old import already uses. (7) The web contract: new `ContractModel`s, `npm run api:types`, and the new names in `contract.ts`.

**Tech Stack:** Python 3.14, numpy, FastAPI, Pydantic, pytest with pytest-asyncio. No new dependency: the interfaces are read with the standard library (`socket`, `fcntl`). Under `web/`, only the regenerated `src/api/generated/`, `src/api/contract.ts` and `src/api/contract.test.ts` change.

**Spec:** `docs/superpowers/specs/2026-09-23-web-app-rebuild-design.md` §12.3 ("**Light actions**", "**Settings**", "**Backup and restore**", and the `trigger` sentence of "**Overlays**"), §12.4 (the `stats` and `lights` rows), §8.9 and §9; `docs/superpowers/specs/2026-09-23-home-effects-engine-design.md` §6.3 (latency, "with a 60 s history") and §6.4 (a light is never switched on by anything but a look being applied, and is left as it was). The docs PR that carries this plan wrote those three §12.3 blocks. Read them before starting.

**What exists.** Slice 1 starts from master at `f28d27c`, after M6 #65 and F5 #64:

- **Lights.** `web/router_lights.py` has `GET /lights` and `GET`/`PUT /lights/{light_id}/output`. Everything else is the old UI's, by name: `POST /devices/{name}/identify` (`DeviceManager.identify_device`, which sends frames past the scheduler, fights a zone's stream and leaves an idle light black), `PUT /devices/{name}/latency` (`{"manual_offset_ms": …}`, an offset added to the measurement), `DELETE /devices/{name}` (drops the device and its row, nothing else), `POST /devices/scan` and `/devices/discover` (`DiscoveryOrchestrator.run_scan() -> int`).
- **Latency.** `LatencyTracker.effective_latency_ms` is the link's latency, the display delay and the offset added up. `contract.LightLatency.override_ms` is always None. Nothing keeps a history.
- **Capture and release.** `ZoneManager._captured` holds each light's state from before a zone first changed it (`b""`: it couldn't be captured), saved in `device_saved_state`; `_sync` applies a zone's look or releases the light, and `_release` restores it. `_Running.switched_off` marks the lights a run's own timer switched off (M6's lights out).
- **Settings.** `/config` takes and answers the whole config, untyped. Only `engine.preview_only` applies at once (`router_config._apply_live`); the `X-Requires-Restart` header says whether anything else changed. `main._load_config_from_db` reads the saved config at a start.
- **Backup.** `GET /state/export` and `POST /state/import` (`persistence/toml_io.py`). The export keys each light by its name; the import merges, and never reloads the running config, so a restored setting waits unseen for a restart.
- **Pro DJ Link.** `listen_address(interface)` binds `network.interface` as an address. Measured while planning, in an empty network namespace: a socket bound to an interface's own address hears no broadcast, so today any value but `auto` hears no beats (Task 9).
- **`stats`.** `ws.stats_message` sends each light's `send_fps`, `latency_ms` and `dropped_pct` once a second to every session, with no subscription.

**Execution:** in a new worktree, `~/code/.worktrees/dj-ledfx/m7-slice-1` on branch `feature/m7-slice-1-app-routes`, by the method the owner picks. Branch it from `origin/master` after the docs PR with this plan has merged; Before Task 1 sets it up. The web app's F6 is planned beside this one and built at the same time; its last tasks wait for this slice to be on master, and it regenerates the types and moves its own pending names then. They meet at `web/src/api/contract.ts`, where Task 15 rebases over whatever has merged. Slice 2 (signals and bindings) is a plan and a PR of its own, built after this one merges.

**How to read the tasks.** Each step gives the signatures, the constants, the test names with what each asserts, and the exact values. The code those determine is the implementer's. A test comes first and is seen to fail.

---

## Global Constraints

Every task's requirements include these. Quotes are verbatim from the specs.

- The web spec's three blocks are binding as written: "**Light actions**", "**Settings**" and "**Backup and restore**" in §12.3. Three of their sentences rule everything below. "A light is addressed by its id, never by its name, and the PC is one light: its parts act together." "A refusal's `detail` is one sentence the page can show as it is." "`/config` stays the old UI's, as it is, until F11."
- Engine §6.4, as M6 kept it: nothing but a look being applied switches a light on, and Off puts a light back as it was before a zone took it. Identify, remove and the cap follow both.
- **The old UI's routes behave exactly as before:** `/config`, `/config/export`, `/config/import`, `/state/export`, `/state/import`, and every `/devices/*` route (identify, latency, delete, scan, discover). A task that changes a function one of them uses keeps that route's answers, status codes and order of writes, and adds a test that says so beside the new route's.
- **Errors**, as the app already answers them: an id no light has is a 404; a refusal for what the home is doing just now is a 409 with one sentence; a value out of bounds is a 422. Pydantic's own 422 carries a list, so a bound whose sentence the page shows is checked by hand and raised as `HTTPException(422, detail="one sentence")`; a body of the wrong type keeps FastAPI's 422. A file that isn't a backup is a 400. Saved data is read leniently: a row or a file value the app wouldn't write is skipped or served as it is, never a reason to fail a start, a read or a restore.
- **The cut.** This slice is the light actions, `stats` and the history, `switchedOffBy`, typed settings and their three new keys, the cap, Pro DJ Link's interface, backup and restore, and the `trigger` trim. **Deferred**, and said so wherever it would otherwise be expected: signals and bindings (slice 2); Music Assistant and Home Assistant, their `Settings` blocks and `TempoInput.internal.keptFrom` (later M7 slices); the web app's pages, queries and actions, `web/src/api/ws-messages.ts` and `contract.ts`'s `LightUpdate` (F6's); retiring the old UI's routes (F11); an ignore list for removed lights; an integration switched on or off without a restart.
- **The repo is public.** No LAN addresses, MACs, SSIDs, real light or room names, light model names, the home's location or AI model names in code, tests, commits, the PR or this plan. Fixtures use made-up ids (`test-lamp`, `lamp`, lamps a–d) and `127.0.0.1`. The only other addresses are the wildcard `0.0.0.0`, the two protocol defaults `255.255.255.255` and `239.255.255.250`, `239.255.255.251` (a multicast address that isn't the default) and the documentation ranges (`192.0.2.0/24`, `198.51.100.0/24`); Task 15's check counts anything else. A name the code needs is read at run time from the seed (`seed_lights()`), never typed. Nothing prints the server's real interfaces or addresses: a test asserts on `lo` and `127.0.0.1` only.
- **No real light is ever reached.** Tests use the fakes (`FakeLight`, `FakeRoutes`, fake backends and transports). The only run of the app is Task 13's, in a loopback-only namespace with simulated backends. No task touches a light, the deployed `dj-ledfx-app-1`, docker's state, UFW, port 8080, UDP 4002 or 50001 outside a namespace. Nobody starts, stops or rebuilds the deployed container. `--demo` is not lamp-safe (it only skips Pro DJ Link) and the `run-demo` skill uses it: never use either.
- **`uv` only**, never pip: `uv sync --extra web` once, then `uv run …`.
- **The gate each task runs before its commit:** `uv run ruff check .` clean, `uv run ruff format --check .` with no findings, `uv run mypy src/` no worse than the baseline, and `uv run pytest -q` green. During a task run only its own test files; run the full gate once, before the commit. Use `uv run ruff format` and `uv run ruff check --fix` only on the files the task touched. A task that changes a route, a contract model or a route's docstring (the docstring is the route's OpenAPI description) runs `(cd web && npm run api:types)` in the same commit, then `(cd web && npx tsc -b && npm test && npm run lint)` and `uv run pytest tests/web/test_openapi_types.py -q`.
- **Commits:** one per task, the message starting `M7: `, with no attribution trailer of any kind. No stacked branches. Never a bare `git stash`.
- Engine §4.1: "Everything stays on the single asyncio event loop. Budget: under 5 ms per zone frame on one core." The cap sits on the send path: at 1 it costs one comparison a frame, and `uv run pytest -m perf -q` is no slower than its baseline.

## Spec Rulings

Where the specs leave a choice, this plan makes it. Each says why, and what changes if it's wrong. The first five are the owner's to look at; the last two of those were found while planning.

**The owner's**

1. **Owner's: restore replaces.** Restore takes the file as the request body, **replaces** (looks, stars, recent looks, groups, what runs, the map and placements; settings key by key; lights merge), reloads the running config, checks the file before changing anything, and answers `SettingsRead`. `GET /backup` exports each light under its id; files keyed by name still import. *Why:* it makes the handoff's sentence true, needs no new dependency, and fixes the settings being silently un-restored. *If wrong* (the owner wanted a merge): `/state/import` still merges and the new route is one flag away.
2. **Owner's: what the cap means.** The home-wide brightness cap is built in this slice: each LED no brighter than the cap, colour kept (the per-look cap's meaning), after the zone's brightness and an overlay, firmware lights too, and the stage shows it. *Why:* §8.9 and §12.1 list it and the page's second row is nothing without it. It is the largest piece of settings work. *If cut:* `brightnessCap` leaves `Settings` and the page draws no row.
3. **Owner's: removing a light that is online.** `DELETE /lights/{id}` forgets any light, online or not; one still on the network is found again by the next scan as a new light. *Why:* the render draws "Remove light…" on a streaming light's row, an ignore list has no design (nor a way back), and `_merge` (`devices/discovery.py`) already treats an unknown id as new. *If wrong:* a confirmed slip on an online light loses its place on the map (a backup has it); refusing online lights instead is one check and a 409.
4. **Owner's, found while planning: identify blinks only a light it can put back.** A light no zone holds is captured first, as a zone's start captures it, and gets that back after the blink; one that can't be read just then is refused (409). A light a zone holds blinks only while that zone's look is running on it, and the look carries on afterwards; one its zone holds without sending to it (its look has crashed, or has switched it dark for good) is refused. A zone's light that can't be read still blinks: its look is what puts it back. A Govee lamp can't be read while another program holds UDP 4002 (CLAUDE.md), so in a home set up that way identify refuses a Govee lamp while no zone holds it, and blinks it while a look runs on it. *Why:* the spec promises "Afterwards the light is as it was", and today's blink leaves an idle light black, against engine §6.4. *If wrong* (the owner would rather such a lamp blink and stay dark until something sets it): the two "can't be put back" checks go.
5. **Owner's, found while planning: a restore leaves preview only as it is here.** Every other setting the file holds takes the file's value. *Why:* preview only is the switch that keeps a run off the lamps. A file made with it off would switch output on the moment it's restored into a home that has it on, and one made with it on would stop a live home's lights. *If wrong:* one line goes and the file's value applies with the rest.

**Settings**

6. **Typed settings beside `/config`.** The new app's settings are a typed `GET /settings` and `PUT /settings` beside `/config`, not a typed `/config`. *Why:* the old UI owns `/config`'s untyped whole-config shape (typing its body would turn its 400s into 422s), a header can't be typed, and the page needs things `/config` has no place for. *If wrong:* one route pair to rename; both write the same rows either way.
7. **The shape.** `Settings` is grouped as the page is (`output`, `prodjlink`, `lifx`, `govee`, `openrgb`) and comes inside `SettingsRead` with the read-only facts (`interfaces`, `pendingRestart`, `lastBackup`); PUT takes any part. *Why:* it keeps what a PUT may send apart from what it may not. *If wrong:* a rename; no behaviour hangs on the grouping.
8. **What applies when.** Only preview only and the brightness cap apply at once; every other key waits for a start and is named in `pendingRestart`, worked out from the config the engine started with. *Why:* that is what the code does today for everything but preview only, and the answer has to survive a reload. *If wrong* (the owner wants an integration's switch to act at once): that is a separate piece of work, backends started and stopped while running.
9. **Three addresses.** LIFX's broadcast address and Govee's multicast address become real settings, read at start, and OpenRGB's is one `host:port` string. *Why:* §8.9 lists all three and the render draws a Host field on each row; each is a few lines with today's constant as the default. *If wrong:* the two keys leave and the page draws no field for them. (Govee's group is fixed by its protocol, so that field is of little use; it's there because the spec and the render have it.)
10. **`prodjlink.interface` is `'auto'` or an interface's name**, and `interfaces` lists the server's IPv4 interfaces, read with the standard library. The listener binds to the named interface by device, never to its address (Task 9 settles that by test first). A value that's gone at start only warns and nothing is heard: there is no silent fall-back to every interface. An address the old UI saved is mapped to the interface that has it. *Why:* a name survives an address change and is what binding by device takes; a fall-back would hide a wrong setting. *If wrong:* the key holds an address instead, which is what `listen_address` takes today; `ifaddr` replaces the standard-library reader if it proves too thin.
11. **`fps`.** `PUT /settings` takes an `fps` of 30, 45, 60 or 90 only; another saved value (the old UI's) is still served. *Why:* it's what the control offers. *If wrong:* a range check replaces the list.
12. **A bound's refusal is one sentence, raised by hand.** `PUT /settings` and the latency override check their values in code and answer `HTTPException(422, detail=<one sentence that starts with the key>)`. *Why:* the page shows `detail` as it is, and Pydantic's own 422 is a list. *If wrong:* the bounds move into the models and the page reads the list.

**Lights**

13. **"Last scan" rides `stats`.** It is `last_scan_at` on the `stats` message and `ScanResult.lastScanAt`; there is no `GET /lights/scan`. *Why:* it changes every 30 s with nothing else to announce it, and `stats` is already the Devices page's 1 Hz feed, sent to every session. *If wrong:* a five-line typed GET and a poll each minute.
14. **One scan route.** `POST /lights/scan` → `{found, back, lastScanAt}`; `/lights/discover` leaves §12.3. `found` and `back` name lights, not devices: the PC found whole is one entry, and a new part of a PC already known is in neither. *Why:* both old routes run the same scan, and the page lists lights. *If wrong:* nothing: the old routes stay until F11.
15. **Identify's shape.** It answers 202 `{durationS: 3}` and blinks through the scheduler. A second identify while the light blinks answers 202 and changes nothing. Anything that syncs the light during the blink (Start, Off, a take-over, lights out, a removal) ends it and wins. Turning preview only on ends every blink first, so each light is put back while sending is still allowed. The capture of a light no zone holds goes into the zones' own store (`device_saved_state`), so an engine stopped mid-blink puts the light back at its next start. *Why:* today's blink fights the zone's stream, and a blink that is a route can't. *If wrong* (the owner wants a blink to switch a light on): one check goes.
16. **`overrideMs` is absolute.** It replaces the measured latency, the display delay and the old UI's offset: 0–500, kept in the device row's `extra` and so in backups; the answer is the whole `Light`; `stats` gains `measured_ms`. The old UI's offset applies only under Auto and is no part of `measured_ms`. *Why:* a zone renders at most 500 ms ahead (`HORIZON_CAP_S`, `zones/runtime.py`), so a larger number can't be honoured; "what Auto would use" must not move when the override does. *If wrong:* the bound is one constant.
17. **The history is the engine's.** A `LatencySampler` keeps each light's last 60 samples of what Auto would use, one a second, from the engine's start; a sample is None while no part of the light is online, and the estimate for a light only estimated. `stats`'s `measured_ms` follows the same rule (null while the light is offline), so what the page adds itself is what the engine would have kept. Under an override the history goes on showing the measurement. *Why:* both specs promise a served history (engine §6.3, web §12.1), and a page opened on a light should show its last minute at once. *If wrong:* the page builds the line from `stats` alone and the route goes.
18. **`switchedOffBy`.** A light its own look switched off keeps the status `switched-off` and gains `switchedOffBy`, the zone whose running look did it, on `Light` and on the `lights` channel. *Why:* it is the truth the engine holds (`_Running.switched_off`: exactly the lights Off puts back switched on), and it is the smallest change: a reader that misses the field says today's words, where a new status a reader missed would draw a dark light as lit. *If wrong:* the field goes unread. Two edges for the page's sentence: no mark survives an engine start, so a light Goodnight switched off before one reads plain `switched-off` and Off leaves it off; and a Govee lamp that can't be read has no capture, so it stays off after Off though the field named it.
19. **Removal's edges.** A group left with no lights stays, empty. A light that can't be put back at that moment (it's offline, or preview only is on) is forgotten as it stands, its capture dropped. *Why:* a group is the owner's, and deleting it is a second decision; "forget" that kept a capture would restore a stale state at some later start. *If wrong:* delete an emptied group in the same step; keep the capture until the light is seen again.

**Backup and restore**

20. **`GET /backup` notes its download** (time and filename) in a `_meta` row, and `SettingsRead.lastBackup` serves it; there is no `GET /backup/last`. A fetch by a script counts as a download. *Why:* the fact is about the home's newest backup, not one browser's, and the Backup card sits on the page that reads `/settings`. *If wrong:* one more tiny route.
21. **What a restore checks before it changes anything:** the body is UTF-8, is TOML, has a `[home]` table whose `body` is a home map the engine can read, and its settings, laid over the saved ones, make a config. A file from before the map (no `[home]`) is refused here, and the old page's import still takes it. *Why:* "nothing has changed" has to be true for the failures a person can cause by picking the wrong file; a replace with no map would leave a home with no rooms. *If wrong:* a check is one clause.
22. **A restore's order, and what still merges.** Before the zones change, the cap goes down to the smaller of the running cap and the file's, so the file's looks never start brighter than either; the reload afterwards sets the file's. The old UI's presets, scenes and device groups merge as `/state/import` merges them, and `config.toml` isn't rewritten: `state.db`'s settings win at a start. A restore never writes a file's `[config._meta]` table: those rows are the app's own. *Why:* a restored home should not flash, and the old UI's tables have no place in the new app's promise. *If wrong:* each is one statement.
23. **Nothing measured is in the new file.** `GET /backup` leaves each light's `last_latency_ms` out; a light restored from it starts from its kind's seed. `GET /state/export` is unchanged. *Why:* the spec says "Nothing measured is in it", and a latency from another day is a guess. *If wrong:* one field comes back.

**Elsewhere**

24. **The stage's `fx` brightness is the smaller of the zone's and the cap.** *Why:* particles are drawn by the page from `fx` and should dim with the lights; it isn't exact for colours the cap leaves alone. *If wrong:* `fx` keeps the zone's brightness.
25. **The overlay's `trigger` is trimmed** and must be 1 to 200 characters after it. *Why:* one line. No cost.
26. **Don't split `zones/manager.py` first.** This slice adds about 150 lines there (identify, forget a light, the cap, "switched off by"). *If wrong:* the split lands before the Home Assistant triggers slice, which is where the file grows.
27. **`TempoInput.internal.keptFrom` waits** for the Music Assistant slice. *Why:* until then the only source the clock can fall back from is Pro DJ Link, so the page can say it. No cost.

## Review Focus

The five kinds of input most likely to break this slice. Each has its tests in the task that owns it; a reviewer checks they are there and bite.

1. **A light made of several devices (the PC).** Every light action takes a light id and acts on all its parts: identify blinks the parts it can and refuses only when none can (Task 5); the override reaches every part's tracker and row, and a part found later takes it (Task 3); remove drops every part in one step (Task 6); scan names the PC once (Task 2); the history is its slowest online part's (Task 4).
2. **State that changes while something is in flight.** A Start, an Off, lights out, preview only or a removal during a blink; an old blink's timer firing after a newer blink began (Task 5). A scan that finds a ghost while it's being removed (Task 6). A restore while looks run and while another config write waits (Tasks 10 and 12). Two scans asked for at once (Task 2).
3. **Saved data the app wouldn't write.** A row's `extra` that isn't JSON, or an override that is a string, a bool, negative or 900 (Task 3). A saved `fps` of 50 and an interface saved as an address (Tasks 9 and 10). A backup keyed by name, a file with no `[home]`, an unreadable map, settings that make no config (Tasks 11 and 12). A device setting the config refuses (Task 8).
4. **The old UI beside the new routes.** `/config` writes show in `pendingRestart`, and its answers and header are unchanged (Tasks 7 and 10). The old offset under Auto and under an override (Task 3). `/state/export`'s file is byte-for-byte today's, and `/state/import` still merges and reloads nothing (Tasks 11 and 12). The old identify, delete and scan routes (Tasks 2, 5 and 6).
5. **Anything reaching a light that shouldn't.** Identify under preview only, on a light that's off, or on one it couldn't put back (Task 5). The cap never switching a light on, and sending nothing under preview only (Task 7). A removal that restores a light once and never again (Task 6). A restore that would switch preview only off (Task 12). The cap at 1 leaving every sent byte as it is today (Task 7).

## File Structure

| File | Responsibility |
|---|---|
| `src/dj_ledfx/latency/history.py` (new) | `LatencySampler`: a minute of what Auto would use, per light |
| `src/dj_ledfx/prodjlink/interfaces.py` (new) | The server's IPv4 interfaces; which one a saved value means |
| `src/dj_ledfx/web/settings.py` (new) | `Settings` to and from the config's fields; the bounds; `pending_restart` |
| `src/dj_ledfx/web/router_settings.py` (new) | `GET` and `PUT /settings` |
| `src/dj_ledfx/web/router_backup.py` (new) | `GET /backup`, `POST /backup/restore` |

Modified, task by task: `zones/manager.py` (1, 5, 6, 7), `zones/lights.py` (1, 6), `zones/model.py` (5), `zones/runtime.py` and `zones/frames.py` (7), `scheduling/route.py` (5, 7), `scheduling/scheduler.py` (3, 5), `devices/discovery.py` (2, 3), `devices/lifx/transport.py`, `devices/lifx/discovery.py`, `devices/govee/transport.py`, `devices/govee/backend.py` (8), `latency/tracker.py` (3), `latency/memory.py` (6), `prodjlink/listener.py` (9), `persistence/toml_io.py` (10, 11, 12), `config.py` (7, 8, 12), `types.py` (3), `main.py` (3, 4, 6, 7, 9, 12), `web/contract.py` (1–5, 10), `web/router_lights.py` (2–6), `web/router_config.py` (7, 10), `web/errors.py` (5), `web/state.py` (4), `web/ws.py` (2), `web/app.py` (4, 6, 10, 11). Test helpers: `tests/conftest.py` (3, 7), `tests/zone_home.py` (5, 6), `tests/api_home.py` (4, 5).

New test files: `tests/latency/test_history.py`, `tests/zones/test_manager_identify.py`, `tests/zones/test_manager_forget.py`, `tests/zones/test_manager_cap.py`, `tests/prodjlink/by_device_probe.py`, `tests/prodjlink/test_by_device.py`, `tests/prodjlink/test_interfaces.py`, `tests/web/test_light_scan_api.py`, `tests/web/test_light_latency_api.py`, `tests/web/test_light_identify_api.py`, `tests/web/test_light_remove_api.py`, `tests/web/test_settings_api.py`, `tests/web/test_backup_restore_api.py`.

## Before Task 1

- [ ] **Step 1: The worktree.**

```bash
git -C /home/anirudhlath/code/private/dj-ledfx fetch origin
git -C /home/anirudhlath/code/private/dj-ledfx worktree add -b feature/m7-slice-1-app-routes ~/code/.worktrees/dj-ledfx/m7-slice-1 origin/master
W=~/code/.worktrees/dj-ledfx/m7-slice-1; cd "$W"
test -f docs/superpowers/plans/2026-12-07-m7-slice-1-app-routes.md && grep -c "Light actions" docs/superpowers/specs/2026-09-23-web-app-rebuild-design.md
```

Expected: the plan is there and the count is at least 1. If not, the docs PR hasn't merged: stop and say so.

- [ ] **Step 2: Dependencies.** `uv sync --extra web` and `(cd web && npm ci)`.

- [ ] **Step 3: Baselines.**

```bash
uv run pytest -q 2>&1 | tail -1 | tee /tmp/m7s1-baseline-tests.txt
uv run ruff check . && uv run ruff format --check .
uv run mypy src/ 2>&1 | tee /tmp/m7s1-baseline-mypy.txt | tail -1
uv run pytest -m perf -q 2>&1 | tail -1 | tee /tmp/m7s1-baseline-perf.txt
(cd web && npm run api:check)
unshare -rn true && echo "namespaces: ok"
```

Expected: `3072 passed, 1 skipped` or more (master's last full run; whatever it reads on the day is the baseline), ruff clean, mypy `Found 16 errors in 4 files`, the perf tests green, `api:check` clean, and `namespaces: ok` (Tasks 9 and 13 need an unprivileged network namespace; if it fails, say so before Task 9).

---

### Task 1: `switchedOffBy`, and the overlay's trigger trimmed

**Files:**
- Modify: `src/dj_ledfx/zones/manager.py`, `src/dj_ledfx/zones/lights.py`, `src/dj_ledfx/web/contract.py`, `web/src/api/generated/`
- Test: `tests/zones/test_manager_lights_out.py`, `tests/zones/test_lights.py`, `tests/web/test_lights_api.py`, `tests/web/test_ws_channels.py`, `tests/web/test_overlay_api.py`

**Interfaces:**
- Consumes: `_Running.switched_off: set[str]` (the lights that run's lights-out timer switched off, which Off switches back on); `ZoneManager._power` (each light's power as last read); `LightMonitor.refresh()` and `_status_of`; `combine_states(light_id, states)`; `contract.light_out` and `light_update_out`.
- Produces:
  - `ZoneManager.switched_off_by(self, device_id: str) -> str | None`: the id of the running zone whose `switched_off` holds the light, while `self._power.get(device_id) is False`. None otherwise.
  - `LightState.switched_off_by: str | None = None`, the last field. `refresh()` sets it from the manager when the status it worked out is `switched-off`, else None. `combine_states` gives a light of several devices the first of its parts' that isn't None when the combined status is `switched-off`, else None.
  - `contract.Light.switched_off_by: str | None = None` and `contract.LightUpdate.switched_off_by: str | None = None` (`switchedOffBy` on the wire), filled from the state.
  - `OverlayRequest.trigger: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)] = "api"`.

- [ ] **Step 1: Write the failing tests:**
  - `tests/zones/test_manager_lights_out.py`, with the file's `_out_look`, `_started` and `_powers` helpers:
    - `test_switched_off_by_names_the_zone_whose_look_did_it`: after the look's lights-out moment, `switched_off_by(light)` is the zone's id for each light it switched off.
    - `test_switched_off_by_is_none_elsewhere`: None for a light no zone holds that reads off, for a zone's light that reads off without the look having done it, for one switched on again at the lamp, and for every light after Off.
    - `test_no_mark_survives_a_restart`: after `home.restart()` a light the look had switched off still reads off, and `switched_off_by` is None.
  - `tests/zones/test_lights.py`:
    - `test_refresh_carries_switched_off_by`: the state's field is the zone's id while the status is `switched-off` and the manager names one; None under every other status, even when the manager names one.
    - `test_a_combined_state_takes_its_parts_switched_off_by`.
  - `tests/web/test_lights_api.py`: the whole-dict assertion gains `"switchedOffBy": None`; `test_a_light_names_the_zone_that_switched_it_off` patches `ZoneManager.switched_off_by` to answer `"home"` for a zone light that reads off, and `GET /api/lights` gives `status: "switched-off"` with `switchedOffBy: "home"`.
  - `tests/web/test_ws_channels.py`: `test_the_lights_channel_carries_switched_off_by` (None, and the zone's id under the same patch).
  - `tests/web/test_overlay_api.py`: `test_the_trigger_is_trimmed`: `"  doorbell  "` → 201 and the overlay on `GET /api/running` has `trigger: "doorbell"`; `"   "` → 422; 201 characters → 422; 200 characters with a space either side → 201.
- [ ] **Step 2: Run them to see them fail:** `uv run pytest tests/zones/test_manager_lights_out.py tests/zones/test_lights.py tests/web/test_lights_api.py tests/web/test_ws_channels.py tests/web/test_overlay_api.py -q`. Expected: the new tests fail (no `switched_off_by`, a missing key, a 201 where a 422 is expected).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the Step 2 command.** Expected: all pass.
- [ ] **Step 5: Regenerate the types:** `(cd web && npm run api:types)`. `Light` gains `switchedOffBy`; nothing is added to `contract.ts` (its hand-written `LightUpdate` is F6's to extend). Run `(cd web && npx tsc -b && npm test && npm run lint)`.
- [ ] **Gate and commit:** the gate and `uv run pytest tests/web/test_openapi_types.py -q`, then `git add -A src tests web/src/api && git commit -m "M7: a light names the zone that switched it off; the overlay's trigger is trimmed"`.

### Task 2: Scan with its result

**Files:**
- Create: `tests/web/test_light_scan_api.py`
- Modify: `src/dj_ledfx/devices/discovery.py`, `src/dj_ledfx/web/contract.py`, `src/dj_ledfx/web/router_lights.py`, `src/dj_ledfx/web/ws.py`, `web/src/api/generated/`, `web/src/api/contract.ts`, `web/src/api/contract.test.ts`
- Test: `tests/devices/test_discovery.py`, `tests/web/test_ws.py`, the new file

**Interfaces:**
- Consumes: `DiscoveryOrchestrator.run_scan() -> int` and `_discover_backend(backend, known)` (one scan under `_scan_lock`); `_merge(device) -> bool`; `devices.lights.light_id_of(info)`; `web.state.get_discovery(request)` (a 503 when the app has no orchestrator) and `get_light_monitor(request)`; `as_utc` (the helper `persistence/toml_io.py` uses); `api_home(tmp_path, lights, zones, backends=[…])`, which builds a real orchestrator over the given backends.
- Produces:
  - In `devices/discovery.py`:
    - `@dataclass(frozen=True) class ScanReport`: `found: tuple[str, ...]`, `back: tuple[str, ...]`, `ended_at: datetime`. Light ids, each once, in the order first met.
    - `DiscoveryOrchestrator.__init__(..., link_memory=None, *, now: Callable[[], datetime] = utcnow)`.
    - `async def scan(self) -> ScanReport`: one scan in its turn. `found` holds the lights no device of which was managed when the scan began; `back` holds the other lights of which a device was offline and answered. A new part of a light already known is in neither.
    - `last_scan_at: datetime | None` (a property): when the last scan ended. Every scan sets it in a `finally`, the 30 s loop's and one that failed included. None before the first.
    - `run_scan() -> int` keeps its answer (how many devices the scan merged). `_merge(device) -> Literal["found", "back"] | None`.
  - In `web/contract.py`: `instant_text(moment: datetime) -> str` (`as_utc(moment).isoformat().replace("+00:00", "Z")`, the text Pydantic gives a UTC `datetime`); `class ScanResult(ContractModel)` with `found: list[str]`, `back: list[str]`, `last_scan_at: datetime`; `scan_result_out(report: ScanReport) -> ScanResult`.
  - `POST /lights/scan` → 200 `ScanResult`. It refreshes the light monitor before it answers, so `GET /lights` lists what was found at once. Its docstring: "Run one scan now. Answers when it ends, after about 10 s; a scan asked for while another runs waits its turn. Runs under preview only too: a scan sends no colours."
  - `ws.stats_message(app)["last_scan_at"]: str | None`, `instant_text` of the orchestrator's value. None unless that value is a `datetime` (`tests/web/test_ws.py` passes a `MagicMock` app). The key is there in the failure branch too.

- [ ] **Step 1: Write the failing tests:**
  - `tests/devices/test_discovery.py`. The file's `_found` helpers build OpenRGB devices, which collapse into the PC: use them for the PC cases only, and plain `lifx`-backend infos for the rest.
    - `test_scan_names_a_new_light_once`: `found == ("lamp",)`, `back == ()`; a second scan gives both empty.
    - `test_scan_names_a_light_that_came_back`: `lamp` managed and offline, then found: `back == ("lamp",)`, `found == ()`.
    - `test_scan_names_the_pc_once`: two parts found in one scan give the PC's light id once in `found`.
    - `test_a_new_part_of_a_known_pc_is_in_neither`.
    - `test_last_scan_at_is_set_by_every_scan`: None at first; with `now` injected, `scan()` sets it and `report.ended_at` equals it; `run_scan()` sets it too; a scan whose backend raises still moves it on.
    - `test_run_scan_answers_as_before`: 1 for a new light, 1 for one that came back, 2 for two PC parts, 0 for nothing.
  - `tests/web/test_light_scan_api.py`:
    - `test_scan_answers_what_it_found`: with a backend that finds `lamp`, 200 with `found == ["lamp"]`, `back == []` and a `lastScanAt`; `GET /api/lights` lists it.
    - `test_scan_names_a_light_that_came_back`: after `api.home.devices.demote_device("lamp")`, `back == ["lamp"]`.
    - `test_scan_runs_under_preview_only`: 200, and the light is listed.
    - `test_scans_take_turns`: two requests at once both answer 200, and the light is in exactly one `found`.
    - `test_scan_without_discovery_is_a_503`.
    - `test_the_old_scan_routes_answer_as_before`: `POST /api/devices/scan` and `/api/devices/discover` keep the status and body `tests/web/test_router_devices.py` pins.
  - `tests/web/test_ws.py`: `test_stats_carries_the_last_scan`: None with no orchestrator, before the first scan and for a `MagicMock` app; `instant_text(moment)` after a scan, equal to the route's `lastScanAt`; present when the stats can't be read.
- [ ] **Step 2: Run them to see them fail:** `uv run pytest tests/devices/test_discovery.py tests/web/test_light_scan_api.py tests/web/test_ws.py -q`. Expected: `AttributeError: scan`, 404s and a missing key.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the Step 2 command.** Expected: all pass.
- [ ] **Step 5: Regenerate the types:** `(cd web && npm run api:types)`. In `contract.ts`, after the "Served since engine M6" section and before the pending one, start `// ── Served since engine M7 slice 1 (light actions, settings, backup) ──…` with `export type ScanResult = Schemas['ScanResult']` and a one-line doc comment. In `contract.test.ts` add `it("serves engine M7 slice 1's light actions and settings", …)`: `'ScanResult'` extends `keyof components['schemas']` and `'/api/lights/scan'` extends `ApiPath`. Later tasks add to both. Run `(cd web && npx tsc -b && npm test && npm run lint)`.
- [ ] **Gate and commit:** the gate and `uv run pytest tests/web/test_openapi_types.py -q`, then `git add -A src tests web/src/api && git commit -m "M7: POST /lights/scan says what it found; stats carries the last scan"`.

### Task 3: The latency override

**Files:**
- Create: `tests/web/test_light_latency_api.py`
- Modify: `src/dj_ledfx/latency/tracker.py`, `src/dj_ledfx/devices/discovery.py`, `src/dj_ledfx/main.py`, `src/dj_ledfx/types.py`, `src/dj_ledfx/scheduling/scheduler.py`, `src/dj_ledfx/web/contract.py`, `src/dj_ledfx/web/router_lights.py`, `tests/conftest.py`, `web/src/api/generated/`, `web/src/api/contract.ts`, `web/src/api/contract.test.ts`
- Test: `tests/latency/test_tracker.py`, `tests/devices/test_discovery.py`, `tests/scheduling/test_scheduler.py`, `tests/test_main.py`, `tests/web/test_pc_api.py`, the new file

**Interfaces:**
- Consumes: `LatencyTracker` (`link_latency_ms`, `display_ms`, `manual_offset_ms`, `effective_latency_ms`, `effective_latency_s`); `StateDB.set_device_extra(stable_id, key, value)` (sets one key of a row's `extra` JSON and keeps the rest; None removes it; an upsert without `extra` leaves it alone); `DiscoveryOrchestrator._recall(device, had=None)`, `_merge`, `_persist_device(adapter)`; `main.py`'s loop that gives each saved row an offline device with `LatencyTracker(strategy=StaticLatency(last_latency))`; `DeviceStats` and `LookaheadScheduler.get_device_stats()`; `contract.light_out`, `light_stats`, `LightLatency`; `list_lights` in `web/router_lights.py`; `tests/conftest.py::device_stats`.
- Produces:
  - In `latency/tracker.py`: `MAX_OVERRIDE_MS: Final = 500.0`; `override_ms: float | None` (a property with a setter; None is Auto; the bounds are the callers'); `auto_latency_ms` = `link_latency_ms + display_ms`; `effective_latency_ms` = the override when one is set, else `auto_latency_ms + manual_offset_ms`.
  - In `devices/discovery.py`:
    - `OVERRIDE_KEY: Final = "latency_override_ms"`.
    - `saved_override(row: Mapping[str, Any]) -> float | None`: the row's `extra[OVERRIDE_KEY]` when `extra` is a JSON object and the value is a finite number from 0 to 500 that isn't a bool. None otherwise.
    - `async def set_latency_override(self, stable_ids: Sequence[str], value: float | None) -> None`: for each id, the row's key first (when there's a database), then the managed device's tracker, looked up after the write. It doesn't take the scan lock.
    - `async def apply_overrides(self) -> None`: sets every managed device's tracker to `saved_override` of its row (None clears it). Task 12 calls it after a restore.
    - `_recall(device, had)` copies `had.override_ms`. A device new to `_merge` takes the override another device of its light holds. `_persist_device` writes the tracker's override under `OVERRIDE_KEY` when it isn't None.
  - `main._ghost_tracker(row: Mapping[str, Any]) -> LatencyTracker`: `StaticLatency(row.get("last_latency_ms") or 50.0)` with `override_ms = saved_override(row)`, used by that loop.
  - `DeviceStats.measured_ms: float | None = None`, filled by the scheduler: the tracker's `auto_latency_ms` while the device is `online` with a connected adapter, None otherwise. `device_stats(..., measured_ms: float | None = 20.0)` in `tests/conftest.py`.
  - `light_out`: `latency.measured_ms` is the largest `round(auto_latency_ms, 1)` of its parts, and `override_ms` the first part's that isn't None. `light_stats`: each entry gains `"measured_ms"`, the largest of its parts' that isn't None, rounded to 1 decimal, and None when every part's is: null while the light is offline, as Task 4's samples are. `latency_ms` stays the latency in use.
  - `contract.LatencyOverride(ContractModel)`: `override_ms: float | None`, required.
  - In `web/router_lights.py`: `_entry(request, light_id) -> LightEntry` (a 404 `No light '{light_id}'`); `_light_out(request, entry) -> api.Light`, one light built as `list_lights` builds each (they share the code); `PUT /lights/{light_id}/latency` → 200 with the whole `Light`. A value that isn't finite or is outside 0–500 is `HTTPException(422, "overrideMs must be between 0 and 500, or null for Auto")`.

- [ ] **Step 1: Write the failing tests:**
  - `tests/latency/test_tracker.py`:
    - `test_an_override_replaces_everything`: link 20 ms, `display_ms=30`, `manual_offset_ms=15`: `auto_latency_ms == 50.0` and `effective_latency_ms == 65.0`; with `override_ms = 120.0`, `effective_latency_ms == 120.0`, `effective_latency_s == 0.12` and `auto_latency_ms == 50.0`; set back to None, 65.0.
    - `test_an_override_of_zero_is_an_override`.
    - `test_round_trips_move_only_what_auto_would_use`: under an override, `update_rtt` and `recall` move `auto_latency_ms` and leave `effective_latency_ms`.
  - `tests/devices/test_discovery.py`:
    - `test_saved_override_reads_leniently`, parametrised: no `extra`, `"not json"`, `"[]"`, `"{}"`, and the values `"120"`, `true`, `-1`, `500.5`, `900` → None; `120` → 120.0; `0` → 0.0; `500` → 500.0.
    - `test_set_latency_override_reaches_the_row_and_the_tracker`; None removes the key and leaves the rest of `extra` (a Govee output) as it was.
    - `test_an_override_reaches_every_part_of_the_pc`.
    - `test_a_light_found_again_keeps_its_override`: an offline device with one, found by a scan.
    - `test_a_new_part_takes_its_lights_override`: its tracker has it, and its row once persisted.
    - `test_apply_overrides_follows_the_rows`: a row changed under a running tracker is taken; a row that lost the key clears it.
  - `tests/test_main.py`: `test_a_ghost_tracker_carries_its_saved_override`: a row with `last_latency_ms` 35.0 and an override of 120 gives `auto_latency_ms == 35.0` and `effective_latency_ms == 120.0`; a row with neither gives 50.0 and no override.
  - `tests/scheduling/test_scheduler.py`: `test_device_stats_carry_what_auto_would_use`: `measured_ms` is the tracker's `auto_latency_ms`, and `effective_latency_ms` the override while one is set. For a device that is offline, or whose adapter isn't connected, `measured_ms` is None.
  - `tests/web/test_light_latency_api.py`. The override lives in the device's row, so each test saves one first: `await api.home.db.upsert_device({"id": "lamp", "name": "Lamp", "backend": "fake"})`.
    - `test_put_sets_an_override`: `{"overrideMs": 120}` → 200, a whole `Light` with `latency.overrideMs == 120.0` and `latency.measuredMs` as before; `GET /api/lights` agrees; the row's `extra` holds `latency_override_ms`.
    - `test_null_is_auto`.
    - `test_bounds`, parametrised: `-1`, `500.5` and `1e9` → 422 with exactly that sentence as `detail`; `0` and `500` → 200; `"fast"` and a body without the key → FastAPI's 422 (a list).
    - `test_unknown_light_is_a_404`: `detail == "No light 'nope'"`.
    - `test_the_pc_takes_it_on_every_part`.
    - `test_stats_carry_measured_ms`: under an override of 120 the light's entry has `latency_ms == 120.0` and `measured_ms == 20.0`.
    - `test_stats_measured_ms_is_null_while_offline`, on `contract.light_stats`: `device_stats("lamp", measured_ms=None)` gives `measured_ms` None with `latency_ms` as it was; the PC with one part's None gives the other's, and None with both.
    - `test_the_old_offset_applies_only_under_auto`: `PUT /api/devices/Lamp/latency {"manual_offset_ms": 15}` answers as before; under Auto the latency in use is 35.0 and `measuredMs` stays 20.0; under an override of 120 it is 120.0.
  - `tests/web/test_pc_api.py`: the whole-dict assertion on the `stats` entry gains `"measured_ms": 20.0`.
- [ ] **Step 2: Run them to see them fail:** `uv run pytest tests/latency/test_tracker.py tests/devices/test_discovery.py tests/scheduling/test_scheduler.py tests/test_main.py tests/web/test_light_latency_api.py tests/web/test_pc_api.py -q`. Expected: no `override_ms`, no `saved_override`, 405s on the new route.
- [ ] **Step 3: Implement.** The PUT calls `get_discovery(request).set_latency_override(entry.devices, body.override_ms)` and answers `_light_out`.
- [ ] **Step 4: Run the Step 2 command.** Expected: all pass.
- [ ] **Step 5: Regenerate the types.** `contract.ts` gains `LatencyOverride`; the test gains it and `'/api/lights/{light_id}/latency'`. Run `(cd web && npx tsc -b && npm test && npm run lint)`.
- [ ] **Gate and commit:** the gate and `uv run pytest tests/web/test_openapi_types.py -q`, then `git add -A src tests web/src/api && git commit -m "M7: an absolute latency override, kept in the light's row"`.

### Task 4: The latency history

**Files:**
- Create: `src/dj_ledfx/latency/history.py`, `tests/latency/test_history.py`
- Modify: `src/dj_ledfx/web/contract.py`, `src/dj_ledfx/web/router_lights.py`, `src/dj_ledfx/web/state.py`, `src/dj_ledfx/web/app.py`, `src/dj_ledfx/main.py`, `tests/api_home.py`, `web/src/api/generated/`, `web/src/api/contract.ts`, `web/src/api/contract.test.ts`
- Test: `tests/latency/test_history.py`, `tests/web/test_light_latency_api.py`

**Interfaces:**
- Consumes: Task 3's `LatencyTracker.auto_latency_ms` and `_entry(request, light_id)`; `DeviceManager.lights` (the `LightIndex`: `entries`, each with `id` and `devices`) and `get_by_stable_id(id)` (a managed device with `status`, `adapter.is_connected` and `tracker`); `web.state._required`; `main.py`'s task list, where the link memory's `run` is started.
- Produces:
  - In `latency/history.py`: `HISTORY_SAMPLES: Final = 60`, `SAMPLE_EVERY_S: Final = 1.0`, and `class LatencySampler`:
    - `__init__(self, devices: DeviceManager, *, every_s: float = SAMPLE_EVERY_S, sleep: Callable[[float], Awaitable[None]] = asyncio.sleep)`; `every_s` (a property).
    - `sample(self) -> None`: one sample for each light in `devices.lights.entries`: the largest `auto_latency_ms` of its devices that are `online` with a connected adapter, rounded to 1 decimal, or None when none is. A light no longer in the index is dropped.
    - `samples(self, light_id: str) -> list[float | None]`: oldest first, at most 60; `[]` for a light not sampled yet.
    - `forget(self, light_id: str) -> None`.
    - `async def run(self) -> None`: sample, sleep `every_s`, for ever. A `sample()` that raises is logged and the loop goes on.
  - `contract.LatencyHistory(ContractModel)`: `every_s: float`, `samples: list[float | None]`.
  - `web.state.get_latency_history(request) -> LatencySampler` (a 503 when the app has none); `create_app(..., latency_history: LatencySampler | None = None)` → `app.state.latency_history`; `api_home` gives its app one, not run.
  - `GET /lights/{light_id}/latency/history` → `LatencyHistory`; a 404 for an id no light has.
  - `main.py` builds one beside the web app and adds `asyncio.create_task(latency_history.run())` to its tasks.

- [ ] **Step 1: Write the failing tests:**
  - `tests/latency/test_history.py`:
    - `test_a_sample_is_what_auto_would_use`: a light at 20.04 gives `[20.0]`, and still does under an override of 120.
    - `test_offline_is_none`: an offline device, and one whose adapter isn't connected.
    - `test_the_pc_gives_its_slowest_online_part`: parts at 12.0 and 31.5 give 31.5; 12.0 with the slower one offline; None with both offline.
    - `test_a_light_only_estimated_gives_its_estimate`: nothing measured yet gives the seed.
    - `test_it_keeps_sixty`: after 61 samples there are 60, and the first is gone.
    - `test_a_light_that_left_is_dropped`, and `forget` drops one.
    - `test_run_goes_on_after_a_failure`, with `sleep` injected.
  - `tests/web/test_light_latency_api.py`:
    - `test_history_serves_the_samples`: `{"everyS": 1.0, "samples": []}` at first, and `[20.0, 20.0]` after `api.app.state.latency_history.sample()` twice.
    - `test_history_of_an_unknown_light_is_a_404`; `test_history_without_a_sampler_is_a_503`.
- [ ] **Step 2: Run them to see them fail:** `uv run pytest tests/latency/test_history.py tests/web/test_light_latency_api.py -q`. Expected: `ModuleNotFoundError: dj_ledfx.latency.history`, 404s.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the Step 2 command.** Expected: all pass.
- [ ] **Step 5: Regenerate the types.** `contract.ts` gains `LatencyHistory`; the test gains it and `'/api/lights/{light_id}/latency/history'`. Run `(cd web && npx tsc -b && npm test && npm run lint)`.
- [ ] **Gate and commit:** the gate and `uv run pytest tests/web/test_openapi_types.py -q`, then `git add -A src tests web/src/api && git commit -m "M7: a minute of each light's latency, served on request"`.

### Task 5: Identify through the scheduler

**Files:**
- Create: `tests/zones/test_manager_identify.py`, `tests/web/test_light_identify_api.py`
- Modify: `src/dj_ledfx/scheduling/route.py`, `src/dj_ledfx/scheduling/scheduler.py`, `src/dj_ledfx/zones/model.py`, `src/dj_ledfx/zones/manager.py`, `src/dj_ledfx/web/errors.py`, `src/dj_ledfx/web/contract.py`, `src/dj_ledfx/web/router_lights.py`, `tests/zone_home.py`, `tests/api_home.py`, `web/src/api/generated/`, `web/src/api/contract.ts`, `web/src/api/contract.test.ts`
- Test: `tests/scheduling/test_route.py`, the two new files

**Interfaces:**
- Consumes, in `zones/manager.py`: `_sync(device_ids, power_on=())` (applies a zone's look to each light or releases it); `_capture(adapter) -> bytes` (`b""`: it couldn't be read); `_read(adapter)` (a reading with `.power`); `_prepare(adapter)` (puts a light into streaming); `_captured`; `_applied` (`STREAMS`, from `zones/runtime.py`, marks a light that streams already); `_power`; `_is_out(device_id)`; `owner_of(device_id)`; `_preview_only`; `_monotonic` and `_sleep`; `_db.save_device_states(states)`; the `RouteTable` protocol. Elsewhere: the scheduler's send loop, which asks a light's route for `colors_at(time.monotonic() + latency, led_count)`; `errors.answers()`; Task 3's `_entry`; `tests/zones/conftest.py::make_home` and `tests/zone_home.py::FakeClock` (`monotonic()`, `sleep`, `advance(seconds)`); `GlowFirmware` in `tests/conftest.py`.
- Produces:
  - In `scheduling/route.py`:
    - `class Route(Protocol)`: `streaming: bool` and `colors_at(self, target_time: float, led_count: int) -> NDArray[np.uint8] | None`. The scheduler's `_routes` and `set_route`, `RouteTable.set_route` and `FakeRoutes` take a `Route | None`.
    - `IDENTIFY_BLINK_S: Final = 0.3`.
    - `@dataclass(frozen=True) class BlinkRoute`: `start: float`, `end: float`, `level: float = 1.0`, `streaming: bool = True`. `colors_at` gives `(led_count, 3)` uint8: every channel `round(255 * level)` while `start <= target_time < end` and `int((target_time - start) / IDENTIFY_BLINK_S)` is even, black otherwise.
  - `zones/model.py`: `class LightUnavailableError(ZoneError)`; `errors.answers()` answers it 409 with `str(exc)`, in the clause that holds `ZoneNotRunningError`.
  - `zones/manager.py`: `IDENTIFY_S: Final = 3.0` and `async def identify(self, name: str, device_ids: Sequence[str]) -> None` (`name` is the light's, for the refusals).
  - `contract.IdentifyStarted(ContractModel)`: `duration_s: float`. `POST /lights/{light_id}/identify` → 202 `{"durationS": 3.0}`, calling `identify(entry.name, entry.devices)` inside `answers()`.
  - `api_home(..., monotonic=None, sleep=None)`, passed on to `build_home`.

**`identify`, under the manager's lock:**

1. Preview only is on: raise `LightUnavailableError("Preview only is on: nothing is sent to the lights")`.
2. Any of the devices is blinking already: return. A second identify changes nothing.
3. Each device blinks or has a reason not to, the first that applies:
   - it isn't managed, isn't `online`, or its adapter isn't connected: `"{name} is offline"`;
   - its power is False (`self._power` when the manager has read it, else `(await self._read(adapter)).power`): `"{name} is switched off"`;
   - a zone owns it: it blinks only while that zone's look is being sent to it (the zone has a runtime with `crash is None`, the device is in `self._applied`, and it isn't out). Otherwise `"{name} is held by {zone name}, which isn't sending to it just now"`;
   - no zone owns it: with a capture still waiting in `self._captured` it blinks as it is. Otherwise `state = await self._capture(adapter)`: `b""` gives `"{name} can't be read, so it couldn't be put back as it was"`, anything else is a new capture and it blinks.
4. No device can blink: raise `LightUnavailableError` with the first device's reason. Otherwise the ones that can't are left out (the PC with a part offline blinks the rest).
5. The new captures go into `self._captured` and are saved with one `save_device_states`, before any light is changed.
6. One `BlinkRoute(now, now + IDENTIFY_S)` for the call, `now = self._monotonic()`. For each device: unless `self._applied.get(device_id) == STREAMS`, `await self._prepare(adapter)` and `self._applied.pop(device_id, None)`; then `self._identifying[device_id] = route` and `self._routes.set_route(device_id, route)`.
7. Unless the manager is closed, a task kept in `self._identify_timers` awaits `self._sleep(IDENTIFY_S)` and then, under the lock, calls `_sync` with the devices whose `_identifying` entry **is still this route**. `close()` cancels those tasks.

**How a blink ends:** `_sync` begins by forgetting the blink of every light it's given (`self._identifying.pop`), then does what it does today. So a light no zone holds is released and its capture forgotten, a streaming light gets its look's route back, and a light whose look runs its own effect has it started again (its `_applied` entry is gone). A Start, an Off, a take-over or lights out during a blink ends it and wins, and no other method needs a guard. One addition: `set_preview_only(True)` syncs the blinking lights before it sets the flag, so they're put back while sending is still allowed.

- [ ] **Step 1: Write the failing tests:**
  - `tests/scheduling/test_route.py`: `test_a_blink_route_blinks`: `BlinkRoute(10.0, 13.0)` gives all 255 (shape `(4, 3)`, uint8) at 10.0 and 10.7, and all 0 at 10.3, 10.95, 13.0, 99.0 and 9.9; `level=0.5` gives 128; `streaming` is True.
  - `tests/zones/test_manager_identify.py`, with `make_home` and a `FakeClock` passed as `monotonic=` and `sleep=`. `FakeRoutes.send_frames()` asks a route for a time long past a blink's end, so assert on `home.routes.routes[...]` and on `colors_at(clock.monotonic(), 4)`, not on frames.
    - `test_an_idle_light_blinks_and_is_put_back`: after `identify("A", ["a"])` the light's calls hold `capture` then `prepare_stream`, the saved states (`db.load_all_device_states()`) are `{"a": b"before"}`, and its route is a `BlinkRoute` from now to now + 3.0. After `await clock.advance(IDENTIFY_S)` it has no route, `calls[-1] == ("restore", b"before")` and the saved states are `{}`.
    - `test_a_streaming_light_blinks_and_its_look_carries_on`: no new `capture` or `prepare_stream`; afterwards its route is its zone's `DeviceRoute` again, streaming, and there's no `restore`.
    - `test_a_light_running_its_own_effect_gets_it_back`: with `GlowFirmware`, the effect is started once more after the blink.
    - `test_refusals`, parametrised; each raises `LightUnavailableError` with its sentence and leaves the light with no route and no `capture`, `prepare_stream` or `restore` call: `connected=False` → `"A is offline"`; `power=False` → `"A is switched off"`; `captured=None` with no zone → `"A can't be read, so it couldn't be put back as it was"`; preview only → `"Preview only is on: nothing is sent to the lights"`; a zone whose look crashed → `"A is held by Desk, which isn't sending to it just now"` (the zone's name).
    - `test_a_zones_light_that_cant_be_read_still_blinks`: `captured=None` in a running zone.
    - `test_the_pc_blinks_the_parts_it_can`: one of two devices offline, the other blinks; both offline is `"PC is offline"`.
    - `test_a_second_identify_changes_nothing`: the route is the same object, and it ends 3 s after the first call.
    - `test_a_start_during_a_blink_wins`: an idle light is blinking and a zone starts on it: its route is the zone's and its capture stays saved; when the old timer fires nothing changes and there's no `restore`.
    - `test_off_during_a_blink_puts_the_light_back`: one `restore`, no route, and the timer changes nothing.
    - `test_preview_only_ends_a_blink_first`: the idle light has its `restore` and no route once `set_preview_only(True)` returns.
    - `test_an_old_timer_never_ends_a_newer_blink`: identify at 0 s, a sync ends it at 1 s (`set_brightness` on its zone), identify again at 2 s; at 3 s the route is still the second blink's, and at 5 s it has ended.
    - `test_identify_never_switches_a_light_on`: no `("power", True)` call in any case above.
    - `test_close_cancels_the_timers`.
  - `tests/web/test_light_identify_api.py`: `test_identify_answers_202` (`{"durationS": 3.0}`); `test_refusals_are_409s` (the same five, `detail` the sentence); `test_unknown_light_is_a_404`; `test_the_old_identify_route_is_unchanged` (202 `{"status": "identifying"}`; 404 `Device not found: nope`).
- [ ] **Step 2: Run them to see them fail:** `uv run pytest tests/scheduling/test_route.py tests/zones/test_manager_identify.py tests/web/test_light_identify_api.py -q`. Expected: `ImportError: BlinkRoute`, no `identify`, 405s.
- [ ] **Step 3: Implement.** `DeviceManager.identify_device` and the old route stay as they are.
- [ ] **Step 4: Run the Step 2 command, then `uv run pytest tests/zones tests/scheduling -q`.** Expected: all pass (the `Route` typing and `_sync`'s first line touch every zone test).
- [ ] **Step 5: Regenerate the types.** `contract.ts` gains `IdentifyStarted`; the test gains it and `'/api/lights/{light_id}/identify'`. Run `(cd web && npx tsc -b && npm test && npm run lint)`.
- [ ] **Gate and commit:** the gate and `uv run pytest tests/web/test_openapi_types.py -q`, then `git add -A src tests web/src/api && git commit -m "M7: identify blinks through the scheduler and leaves the light as it was"`.

### Task 6: Remove a light

**Files:**
- Create: `tests/zones/test_manager_forget.py`, `tests/web/test_light_remove_api.py`
- Modify: `src/dj_ledfx/zones/manager.py`, `src/dj_ledfx/zones/lights.py`, `src/dj_ledfx/latency/memory.py`, `src/dj_ledfx/web/app.py`, `src/dj_ledfx/main.py`, `src/dj_ledfx/web/router_lights.py`, `tests/zone_home.py`, `web/src/api/generated/`, `web/src/api/contract.test.ts`
- Test: the two new files, `tests/latency/test_memory.py`, `tests/zones/test_lights.py`

**Interfaces:**
- Consumes, in `zones/manager.py`: `_lock`; `_zones` and `_store.save_zone(record)`; `_running`; `_members(zone)`; `_regroup(zone_id, members)` as `update_group` calls it; `_stop(*zone_ids) -> list[str]` (the lights to sync); `_follow_members() -> (joined, changed)`; `_redraw()`; `_sync`; `_adapter(device_id)`; the per-light state named in step 6 below; Task 5's `_identifying`. Elsewhere: `DeviceManager.remove_device(stable_id)`; `LookaheadScheduler.remove_device(stable_id)` (it exists and cancels the light's send task); `StateDB.delete_device(device_id)`; `HomeMap.remove_placement(target_id)`, which refuses a target the device manager doesn't know; `LinkMemory._links` and its `link_memory` table; `LightMonitor._readings`, `_missed`, `_read_at` and `refresh()`; Task 3's `_entry`; Task 4's `LatencySampler.forget`.
- Produces:
  - `RouteTable.remove_device(self, stable_id: str) -> None`. `FakeRoutes.remove_device` drops the route and appends the id to `removed: list[str]`.
  - `async def forget_lights(self, device_ids: Sequence[str]) -> list[DeviceAdapter]` on `ZoneManager`: the adapters it removed, for the caller to disconnect.
  - `async def forget(self, stable_id: str) -> None` on `LinkMemory`: drops the link and its row.
  - `def forget(self, device_ids: Sequence[str]) -> None` on `LightMonitor`: drops their readings, then `refresh()`.
  - `create_app(..., link_memory: LinkMemory | None = None)` → `app.state.link_memory`; `main.py` passes its own.
  - `DELETE /lights/{light_id}` → 204.

**`forget_lights`, in one hold of the lock:**

1. `self._forgetting = frozenset(device_ids)`, cleared in a `finally`. `_members` leaves those out, so no zone takes one back while it goes.
2. Each group record that holds one is saved without it, in `self._zones` and the store. A group left with none stays, empty (ruling 19). If the group is running and isn't `all_lights`: regroup it to what's left, or, with nothing left, `released += await self._stop(zone_id)`.
3. `joined, changed = await self._follow_members()`: rooms, sub-zones, the whole home and all-lights groups let it go.
4. `self._redraw()`, then `await self._sync([*device_ids, *released, *changed], power_on=joined)`. Each light is unowned by now, so it's released as Off would release it, while its adapter is still known. A blink ends first (Task 5).
5. A light that couldn't be put back just then (it's offline, or preview only is on) is forgotten as it stands.
6. Forget what's held about each: `_captured` (and its saved state, where one is left), `_applied`, its power state (`_forget_power`), `_restore_on`, `_out_pending`, `_deferred_power_on`, `_identifying`.
7. For each: note its adapter, then `self._devices.remove_device(id)` and `self._routes.remove_device(id)` back to back, with no await between.
8. Emit `ZonesChanged` once the lock is released, and return the adapters.

**The route, in this order:**

1. `entry = _entry(request, light_id)` (the 404).
2. The map first, while it still knows the light: `await home_map.remove_placement(target)` for the light's id and each of its parts' ids (a plain light's one part is itself: each id once), where the app has a map.
3. `adapters = await get_zones(request).forget_lights(entry.devices)`.
4. Straight after, with nothing awaited in between: `await db.delete_device(id)` for each device, then `await link_memory.forget(id)` where the app has one. A scan that finds the light again writes its row after this delete.
5. `await adapter.disconnect()` for each; a failure is logged and passed over.
6. `monitor.forget(entry.devices)`, and `sampler.forget(entry.id)` where the app has one.

**Don't take the orchestrator's scan lock around any of it.** `/state/import` holds the zones' lock and takes the scan lock inside it; a removal that took them the other way round could deadlock. A scan in flight skips a light that was online when it began, so it doesn't bring one back; a later scan finds it as new.

- [ ] **Step 1: Write the failing tests:**
  - `tests/zones/test_manager_forget.py`:
    - `test_a_zones_light_is_released_and_forgotten`: a zone runs on `a` and `b`; after `forget_lights(["a"])`, `a.calls[-1] == ("restore", b"before")`, `"a"` is in `home.routes.removed`, `home.devices.get_by_stable_id("a")` is None, the saved states hold no `a`, the zone runs on with `b`, and the answer is `[a]`'s adapter.
    - `test_a_zone_left_with_no_lights_stops`.
    - `test_a_group_loses_the_light_and_stays`: in the store and in `manager.zones()`; a group left with none has `lights == ()` and a start on it is the 400 it is today.
    - `test_a_room_and_the_whole_home_let_it_go`.
    - `test_no_zone_takes_it_back_while_it_goes`: a group started over a room that shares the light.
    - `test_an_idle_light_gets_no_call`.
    - `test_a_blinking_light_is_put_back_first`.
    - `test_under_preview_only_nothing_is_sent`: no call on the light, and its saved state is gone.
    - `test_an_offline_light_is_forgotten_as_it_stands`.
    - `test_the_pc_goes_whole`: both parts in one call.
    - `test_a_light_found_again_is_new`: added again and started on, it's captured again.
  - `tests/web/test_light_remove_api.py`:
    - `test_remove_forgets_the_light_everywhere`: 204; gone from `GET /api/lights`, from its group on `GET /api/zones`, from `db.load_devices()`, from the map's placements and from the link memory; its history is a 404.
    - `test_unknown_light_is_a_404`.
    - `test_remove_then_scan_finds_it_as_new`: with `backends=[backend]`, `POST /api/lights/scan` gives `found == ["lamp"]`; it has no override and no place, and a row again.
    - `test_a_scan_in_flight_brings_a_removed_ghost_back_as_new`: the light is offline, a scan is held inside its backend (an `asyncio.Event`), the light is removed, and the scan then finds it: it's listed again with no place and no override, it has a row, and neither request fails.
    - `test_the_lights_channel_loses_it`.
    - `test_a_light_that_wont_disconnect_is_still_removed`.
    - `test_the_old_delete_route_is_unchanged`: `DELETE /api/devices/{name}` answers `{"status": "removed"}` and leaves the light's group and placement as they were.
  - `tests/latency/test_memory.py`: `test_forget_drops_the_link_and_its_row`. `tests/zones/test_lights.py`: `test_forget_drops_a_lights_readings`.
- [ ] **Step 2: Run them to see them fail:** `uv run pytest tests/zones/test_manager_forget.py tests/web/test_light_remove_api.py tests/latency/test_memory.py tests/zones/test_lights.py -q`. Expected: no `forget_lights`, no `forget`, 405s.
- [ ] **Step 3: Implement.** The old `DELETE /devices/{name}` stays as it is.
- [ ] **Step 4: Run the Step 2 command.** Expected: all pass.
- [ ] **Step 5: Regenerate the types.** The test gains `'/api/lights/{light_id}'`. Run `(cd web && npx tsc -b && npm test && npm run lint)`.
- [ ] **Gate and commit:** the gate and `uv run pytest tests/web/test_openapi_types.py -q`, then `git add -A src tests web/src/api && git commit -m "M7: DELETE /lights/{id} lets a light go and forgets it"`.

### Task 7: The home-wide brightness cap

**Files:**
- Create: `tests/zones/test_manager_cap.py`
- Modify: `src/dj_ledfx/config.py`, `src/dj_ledfx/scheduling/route.py`, `src/dj_ledfx/zones/frames.py`, `src/dj_ledfx/zones/runtime.py`, `src/dj_ledfx/zones/manager.py`, `src/dj_ledfx/web/router_config.py`, `src/dj_ledfx/main.py`, `tests/conftest.py`
- Test: `tests/scheduling/test_route.py`, `tests/zones/test_frames.py`, `tests/zones/test_runtime_modifiers.py`, `tests/zones/test_manager_identify.py`, `tests/web/test_preview_only_config.py`, `tests/test_config.py`, the new file

**Interfaces:**
- Consumes: `to_device_colors(colors, led_count, scale=1.0)` in `scheduling/route.py` (floats 0–1 in, `(led_count, 3)` uint8 out), called twice in `DeviceRoute.colors_at` (the plain frame and the overlay mix) and twice in `FrameFeed.frames` (`zones/frames.py`); the `FrameSource` protocol a route reads (`ring`, `leds`, `brightness`); `RuntimeEnv`, built once in the manager's constructor; `ZoneRuntime._firmware_brightness` and `applied_key(device_id)`, which holds it, so a change restarts the effect at the next sync; `ZoneFx(stream, zone_id, fx, brightness)` in `zones/frames.py`; `ZoneManager._known_lights()` and `_sync`; `router_config._apply_live(request, config)` and `_requires_restart(old, new)`; `AppConfig.__post_init__`; `RingSource` and `ring_route` in `tests/conftest.py`; Task 5's `BlinkRoute.level`.
- Produces:
  - `EngineConfig.brightness_cap: float = 1.0`. `AppConfig.__post_init__` refuses one that isn't a finite number from 0 to 1, or is a bool: `ValueError("brightness cap must be between 0 and 1")`.
  - `to_device_colors(colors, led_count, scale=1.0, cap=1.0)`. With `cap >= 1.0` it does exactly what it does today. Below 1, after the scale and the clip: an LED whose brightest channel is over `cap` is multiplied by `cap / that channel`; then the conversion as today (`+ 0.5`, uint8).
  - `FrameSource.cap: float`, passed by both calls in `DeviceRoute.colors_at` (the cap comes after the overlay mix) and both in `FrameFeed.frames`; `RingSource.cap = 1.0` and `ring_route(..., cap=1.0)` in `tests/conftest.py`.
  - `RuntimeEnv.cap: Callable[[], float] = lambda: 1.0`; `ZoneRuntime.cap` reads it; `_firmware_brightness` is `min(today's value, self.cap)`; the `fx` brightness is `min(runtime.brightness, runtime.cap)` (ruling 24).
  - `ZoneManager(..., brightness_cap: float = 1.0)`, `brightness_cap` (a property), and `async def set_brightness_cap(self, value: float) -> None`: `ZoneError("Brightness cap must be between 0 and 1")` for a value that isn't finite or is outside 0–1; nothing at all when it equals the cap in use; otherwise, under the lock, it sets it and calls `_sync(self._known_lights())`. Streaming lights need no sync (their route reads the cap each frame); the sync restarts the firmware effects, whose applied key has moved. It switches nothing on, sends nothing under preview only and emits no event.
  - Identify's blink is `BlinkRoute(now, now + IDENTIFY_S, level=self._brightness_cap)`.
  - `_apply_live` applies the cap, **then** preview only, so a write that lowers the cap and turns preview only off never sends a frame at the old cap. `_requires_restart`'s `rest()` also sets `brightness_cap=1.0`, so a write of the cap alone answers `X-Requires-Restart: false`. `main.py` passes `config.engine.brightness_cap` to the manager.

- [ ] **Step 1: Write the failing tests:**
  - `tests/scheduling/test_route.py`:
    - `test_the_cap_dims_an_led_and_keeps_its_colour`: `[1.0, 0.5, 0.0]` at cap 0.5 → `[128, 64, 0]`; `[0.4, 0.2, 0.1]` at cap 0.5 → `[102, 51, 26]`, as without a cap.
    - `test_a_cap_of_one_changes_nothing`: for a random frame and scale, the bytes equal those of the call without `cap`.
    - `test_a_cap_of_zero_is_black`.
    - `test_the_cap_comes_after_the_zones_brightness`: white at scale 0.5 and cap 0.8 → 128; at scale 1.0 and cap 0.8 → 204.
    - `test_a_route_caps_what_it_sends`: `ring_route(..., cap=0.5)` gives nothing over 128, with and without an overlay.
  - `tests/zones/test_frames.py`: `test_the_stage_gets_the_capped_frames`; `test_fx_brightness_is_the_smaller_of_the_zones_and_the_cap`.
  - `tests/zones/test_runtime_modifiers.py`: `test_the_cap_lowers_a_firmware_effects_brightness`: zone 0.8, the look's cap 0.5, the home's 0.3 → 0.3; the home's at 1.0 → 0.4. `test_the_applied_key_moves_with_the_cap`.
  - `tests/zones/test_manager_cap.py`:
    - `test_a_streaming_light_dims_at_once`: a look at full white, `set_brightness_cap(0.5)`, and `home.routes.send_frames()` gives 128 on every channel.
    - `test_a_firmware_effect_restarts_dimmer`: the effect is started again, at the capped brightness.
    - `test_the_cap_never_switches_a_light_on`: a zone's light that reads off gets no `("power", True)`.
    - `test_nothing_is_sent_under_preview_only`: no call on any light.
    - `test_the_same_cap_does_nothing`: no call, no sync.
    - `test_bounds`: `-0.1`, `1.1` and `nan` raise `ZoneError("Brightness cap must be between 0 and 1")`.
  - `tests/zones/test_manager_identify.py`: `test_a_blink_is_no_brighter_than_the_cap`: under 0.5 the blink's `level` is 0.5.
  - `tests/web/test_preview_only_config.py`:
    - `test_a_config_write_of_the_cap_applies_at_once`: `PUT /api/config {"engine": {"brightness_cap": 0.5}}` → 200 with `X-Requires-Restart: false`; the manager's cap is 0.5 and the `engine` row is saved.
    - `test_a_bad_cap_is_a_400`: 1.5, −1 and `true`; nothing applied or saved.
    - `test_the_cap_goes_down_before_preview_only_goes_off`: one write of both; the order of the two calls on the manager.
  - `tests/test_config.py`: the default is 1.0; 1.5, −0.1, `nan` and `True` are refused with the sentence.
- [ ] **Step 2: Run them to see them fail:** `uv run pytest tests/scheduling/test_route.py tests/zones/test_frames.py tests/zones/test_runtime_modifiers.py tests/zones/test_manager_cap.py tests/zones/test_manager_identify.py tests/web/test_preview_only_config.py tests/test_config.py -q`. Expected: `TypeError` on `cap=`, no `set_brightness_cap`.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the Step 2 command, then `uv run pytest -m perf -q`.** Expected: all pass, and perf no slower than `/tmp/m7s1-baseline-perf.txt`.
- [ ] **Gate and commit:** the gate, then `git add -A src tests && git commit -m "M7: a home-wide brightness cap, applied where device colours are made"`.

### Task 8: LIFX's broadcast address and Govee's multicast address

**Files:**
- Modify: `src/dj_ledfx/config.py`, `src/dj_ledfx/devices/lifx/transport.py`, `src/dj_ledfx/devices/lifx/discovery.py`, `src/dj_ledfx/devices/govee/transport.py`, `src/dj_ledfx/devices/govee/backend.py`
- Test: `tests/test_config.py`, `tests/test_device_settings.py`, `tests/devices/lifx/test_transport.py`, `tests/devices/lifx/test_discovery.py`, `tests/devices/govee/test_transport.py`, `tests/devices/govee/test_backend.py`

**Interfaces:**
- Consumes: `LifxTransport.discover(self, timeout_s=1.0, on_record=None, skip_macs=())`, which broadcasts its `GetService` to `("255.255.255.255", 56700)`; `LifxBackend.discover(config, …)` in `lifx/discovery.py`, which calls it; `GoveeTransport.discover(self, timeout_s=10.0, on_record=None)`, which sends its scan to `(MULTICAST_ADDR, DISCOVERY_PORT)`; the Govee backend's `discover(config, …)`; `AppConfig.__post_init__`'s checks. The orchestrator keeps the config the engine started with, so both keys are read at a start.
- Produces:
  - `LIFXConfig.broadcast_address: str = "255.255.255.255"` and `GoveeConfig.multicast_address: str = "239.255.255.250"`. `AppConfig.__post_init__` refuses one that isn't a string `ipaddress.IPv4Address` takes: `ValueError("lifx broadcast_address must be an IPv4 address")` and `ValueError("govee multicast_address must be an IPv4 address")`.
  - `LifxTransport.discover(..., skip_macs=(), broadcast_address: str = "255.255.255.255")`; `LifxBackend.discover` passes `config.devices.lifx.broadcast_address`.
  - `GoveeTransport.discover(..., on_record=None, address: str = MULTICAST_ADDR)`; the Govee backend passes `config.devices.govee.multicast_address`.

- [ ] **Step 1: Write the failing tests:**
  - `tests/test_config.py`: `test_the_discovery_addresses_default_to_the_protocols`; `test_a_discovery_address_must_be_ipv4`, parametrised over both keys with `""`, `"lamp.local"`, `"256.1.1.1"`, `"::1"` and `7`, each refused with its sentence.
  - `tests/test_device_settings.py`, beside its tests of `_load_config_from_db`: `test_saved_device_settings_carry_the_addresses` (rows under `devices.lifx` and `devices.govee` reach the config a start reads); `test_a_saved_address_the_config_refuses_leaves_the_lights_on_defaults` (a saved `broadcast_address` of `"lamp.local"`: the start doesn't fail, and the device settings are the defaults).
  - `tests/devices/lifx/test_transport.py`: `test_discover_broadcasts_to_the_address_given` (`"192.0.2.255"`), beside the test that pins today's broadcast, which still passes without the argument.
  - `tests/devices/lifx/test_discovery.py`: `test_the_backend_passes_the_configured_address`.
  - `tests/devices/govee/test_transport.py`: `test_discover_sends_its_scan_to_the_address_given` (`"239.255.255.251"`), and the default is unchanged.
  - `tests/devices/govee/test_backend.py`: `test_the_backend_passes_the_configured_address`.
- [ ] **Step 2: Run them to see them fail:** `uv run pytest tests/test_config.py tests/test_device_settings.py tests/devices/lifx/test_transport.py tests/devices/lifx/test_discovery.py tests/devices/govee/test_transport.py tests/devices/govee/test_backend.py -q`. Expected: `TypeError` on the new arguments and fields.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the Step 2 command.** Expected: all pass.
- [ ] **Gate and commit:** the gate, then `git add -A src tests && git commit -m "M7: LIFX's broadcast address and Govee's multicast address are settings"`.

### Task 9: Pro DJ Link on one interface

`network.interface` is bound as an address today, and a socket bound to an interface's own address hears no broadcast, which is what Pro DJ Link's beats are. Step 1 settles that by test before anything is built on it.

**Files:**
- Create: `tests/prodjlink/by_device_probe.py`, `tests/prodjlink/test_by_device.py`, `src/dj_ledfx/prodjlink/interfaces.py`, `tests/prodjlink/test_interfaces.py`
- Modify: `src/dj_ledfx/prodjlink/listener.py`, `src/dj_ledfx/main.py`
- Test: the new files, `tests/prodjlink/test_listener.py`

**Interfaces:**
- Consumes, in `prodjlink/listener.py`: `listen_address(interface) -> tuple[str, int]` (`"0.0.0.0"` for `auto`, else the value itself); `start_listener(event_bus, interface="0.0.0.0", port=PRODJLINK_PORT)`; `hear_pro_dj_link(event_bus, host, port) -> tuple[ProDJLinkListener | None, Listening]` (an `OSError` warns and gives `(None, Listening(failed=True))`); `PRODJLINK_PORT` (50001, from `prodjlink/constants.py`). In `main.py`: `host, port = args.dj_listen or listen_address(config.network.interface)`. `tests/tempo_fakes.py::beat_packet`.
- Produces (outcome A below):
  - In `prodjlink/interfaces.py`:
    - `CAN_CHOOSE: Final = True`: whether one interface can be chosen. Task 10 reads it.
    - `ipv4_interfaces() -> list[tuple[str, str]]`: each interface with an IPv4 address, as `(name, address)`, in the system's order. Standard library only: `socket.if_nameindex()` and, per name, `fcntl.ioctl(sock, 0x8915, struct.pack("256s", name.encode()[:15]))` (SIOCGIFADDR; bytes 20 to 24 are the address). A name whose ioctl raises `OSError` has no IPv4 address and is left out. Where either call isn't there, an empty list.
    - `listen_target(interface: str, interfaces: Sequence[tuple[str, str]]) -> str | None`: `"auto"` → None (every interface, as today); an IPv4 address (the old UI saved one) → the name of the interface that has it, else the value itself; anything else is a name and is returned as it is. A name that isn't there makes the bind fail, which warns (ruling 10).
  - `start_listener(event_bus, interface="0.0.0.0", port=PRODJLINK_PORT, *, device: str | None = None)`: for a device it makes its own UDP socket with `SO_BROADCAST` and `SO_BINDTODEVICE` (the name as bytes), non-blocking, bound to `("0.0.0.0", port)`, and hands it to `create_datagram_endpoint(..., sock=sock)`; an `OSError` on the way closes the socket and is raised. Without one, exactly as today.
  - `hear_pro_dj_link(event_bus, host, port, *, device: str | None = None)`: by device, `Listening.address` is `f"{device}:{port}"` with the port really bound.
  - `main.py`: `--dj-listen` still decides alone; otherwise `hear_pro_dj_link(event_bus, "0.0.0.0", PRODJLINK_PORT, device=listen_target(config.network.interface, ipv4_interfaces()))`. `listen_address` goes, and the two tests that pin it are replaced by `listen_target`'s.

- [ ] **Step 1: Settle the question.** Write `tests/prodjlink/by_device_probe.py`, a script that runs inside an empty network namespace and prints one JSON object. With `ip` it brings `lo` up, adds a veth pair `v0`/`v1` (`192.0.2.1/24 brd 192.0.2.255` on `v0`, `198.51.100.1/24 brd 198.51.100.255` on `v1`), brings both up, and writes `0` to `rp_filter` and `1` to `accept_local` under `/proc/sys/net/ipv4/conf/` for `all`, `v0` and `v1`. Then, one listener at a time on UDP 50001, it sends one broadcast to `255.255.255.255:50001` from a socket bound by device to `v1` and waits 0.5 s to hear it:
  - `address`: the listener is bound to `("192.0.2.1", 50001)`, today's way;
  - `any`: bound to `("0.0.0.0", 50001)`;
  - `device`: bound to `("0.0.0.0", 50001)` by device `v0`;
  - `other_device`: the same by device `lo`.

  `tests/prodjlink/test_by_device.py::test_only_a_bind_by_device_hears_one_interfaces_broadcasts` runs it with `["unshare", "-rn", sys.executable, <the probe's path>]`, is skipped (saying why) where `unshare -rn true` fails or `ip` is missing, and asserts the object. Run `uv run pytest tests/prodjlink/test_by_device.py -q -rs`. It must run, not skip, on the build box.
  - **Outcome A**, measured while planning: `{"address": false, "any": true, "device": true, "other_device": false}`. Go on with the steps below.
  - **Outcome B**, `address` is true: the address hears after all. Stop and report the object to the controller; the fix is then a name mapped to its address at start, and `listen_address` stays.
  - **Outcome C**, `device` is false, or the test can only skip: the setting isn't offered. Stop and report. On the controller's word: `CAN_CHOOSE = False`, the listener stays as it is, `interfaces` is still served, Task 10 takes only `'auto'`, and Task 15's PR names the follow-up.
- [ ] **Step 2: Write the failing tests:**
  - `tests/prodjlink/test_interfaces.py`:
    - `test_loopback_is_listed`: `("lo", "127.0.0.1") in ipv4_interfaces()`. Never print the list or assert on all of it: the box's other interfaces are private.
    - `test_listen_target`, parametrised with `[("lo", "127.0.0.1"), ("eth0", "192.0.2.1")]`: `"auto"` → None; `"eth0"` → `"eth0"`; `"gone0"` → `"gone0"`; `"192.0.2.1"` → `"eth0"`; `"198.51.100.7"` → `"198.51.100.7"`.
  - `tests/prodjlink/test_listener.py`:
    - `test_a_device_that_isnt_there_only_warns`: `device="nope0"`, port 0 → `(None, Listening(failed=True))`.
    - `test_listening_by_device_names_it`: `device="lo"`, port 0 → a listener whose `Listening.address` starts with `"lo:"`.
    - The tests of listening without a device pass unchanged.
  - The probe gains a fifth entry, `engine`: the engine's own `hear_pro_dj_link(bus, "0.0.0.0", 50001, device="v0")` given a `beat_packet` out of `v1`, true when the bus got the beat. The test expects `"engine": true`.
- [ ] **Step 3: Run them to see them fail:** `uv run pytest tests/prodjlink -q -rs`. Expected: `ModuleNotFoundError: dj_ledfx.prodjlink.interfaces`, a `TypeError` on `device=`, and `engine` missing.
- [ ] **Step 4: Implement.** `SO_BINDTODEVICE` needs no privilege on Linux 5.7 and later.
- [ ] **Step 5: Run `uv run pytest tests/prodjlink tests/test_main.py -q -rs`.** Expected: all pass, none skipped.
- [ ] **Gate and commit:** the gate, then `git add -A src tests && git commit -m "M7: Pro DJ Link listens on one interface by device"`.

### Task 10: Typed settings

**Files:**
- Create: `src/dj_ledfx/web/settings.py`, `src/dj_ledfx/web/router_settings.py`, `tests/web/test_settings_api.py`
- Modify: `src/dj_ledfx/web/contract.py`, `src/dj_ledfx/web/router_config.py`, `src/dj_ledfx/web/app.py`, `src/dj_ledfx/persistence/toml_io.py`, `web/src/api/generated/`, `web/src/api/contract.ts`, `web/src/api/contract.test.ts`
- Test: the new file, `tests/persistence/test_toml_io.py`; `tests/web/test_router_config.py`, `tests/web/test_config_device_settings.py` and `tests/web/test_preview_only_config.py` pass unchanged

**Interfaces:**
- Consumes: in `web/router_config.py`, `_merge_config(existing, updates) -> AppConfig` (a `ValueError` or `TypeError` for a config that can't be), `_write_config(request, body)`, `_device_rows(body, devices)` and `_apply_live` (Task 7: the cap, then preview only); `request.app.state.config`, `config_turn` and `config_path`; `StateDB.save_config_bulk(section, {key: JSON text})` and `load_config(section)`, where the section `_meta` is in no export; `main._load_config_from_db(db)`, what a start reads; Task 7's `EngineConfig.brightness_cap`; Task 8's two addresses; Task 9's `ipv4_interfaces()` and `CAN_CHOOSE`.
- Produces:
  - In `web/contract.py`, each a `ContractModel`:
    - `OutputSettings`: `preview_only: bool`, `brightness_cap: float`, `fps: int`. `ProDjLinkSettings`: `interface: str`. `IntegrationSettings`: `enabled: bool`, `address: str`.
    - `Settings`: `output`, `prodjlink`, `lifx`, `govee`, `openrgb` (the last three an `IntegrationSettings`).
    - `NetworkInterface`: `name: str`, `address: str`. `LastBackup`: `at: datetime`, `filename: str`.
    - `SettingsRead`: `settings: Settings`, `interfaces: list[NetworkInterface]`, `pending_restart: list[str]`, `last_backup: LastBackup | None = None`.
    - `OutputSettingsUpdate`, `ProDjLinkSettingsUpdate`, `IntegrationSettingsUpdate` and `SettingsUpdate`: the same fields, each `… | None = None`, with `StrictBool` for `preview_only` and `enabled`. A key sent as null is a key not sent.
  - In `web/settings.py`:
    - `RESTART_KEYS: Final = ("output.fps", "prodjlink.interface", "lifx.enabled", "lifx.address", "govee.enabled", "govee.address", "openrgb.enabled", "openrgb.address")`.
    - `settings_out(config: AppConfig) -> api.Settings`, by the table below.
    - `pending_restart(started: AppConfig, running: AppConfig) -> list[str]`: the `RESTART_KEYS` whose value differs between the two `settings_out`, in that order.
    - `class SettingRefused(ValueError)`: its text is a 422's `detail`.
    - `config_changes(update: api.SettingsUpdate, interfaces: Sequence[tuple[str, str]]) -> dict[str, Any]`: the `/config`-shaped body for the keys sent, and only those. It raises `SettingRefused` at the first bound a value breaks.
  - In `web/router_config.py`: `async def commit_config(request: Request, new_config: AppConfig, body: Mapping[str, Any]) -> None`, the second half of `_write_config` moved out: `config.toml` where the app has a path, the flat sections' rows, the device settings `body` names, the running config replaced, `_apply_live`. `_write_config` keeps its merge and its answer and calls it, so `PUT /config`'s order and answers don't change.
  - In `web/router_settings.py`: `async def settings_read(request: Request) -> api.SettingsRead`; `GET /settings`; `PUT /settings` (body `SettingsUpdate`), both answering `SettingsRead`.
  - `create_app`: `app.state.started_config = config`, never replaced; `app.state.interfaces = ipv4_interfaces`, a callable a test replaces; the router included under `/api`.
  - In `persistence/toml_io.py`: `LAST_BACKUP_KEY: Final = "last_backup"`; `async def note_backup(db: StateDB, at: datetime, filename: str) -> None` (one `_meta` row of JSON, `{"at": <as_utc(at).isoformat()>, "filename": …}`); `async def last_backup(db: StateDB) -> tuple[datetime, str] | None` (None for no row or one it can't read).

| `Settings` key | The config's field |
|---|---|
| `output.previewOnly`, `output.brightnessCap`, `output.fps` | `engine.preview_only`, `engine.brightness_cap`, `engine.fps` |
| `prodjlink.interface` | `network.interface` |
| `lifx.enabled`, `lifx.address` | `devices.lifx.enabled`, `devices.lifx.broadcast_address` |
| `govee.enabled`, `govee.address` | `devices.govee.enabled`, `devices.govee.multicast_address` |
| `openrgb.enabled` | `devices.openrgb.enabled` |
| `openrgb.address` | `devices.openrgb.host` and `.port`, as `host:port`. The text before the last colon is the host; without a colon the port is 6742 |

**The refusals**, each `SettingRefused` with exactly this sentence:
- `"output.brightnessCap must be between 0 and 1"`: not finite, or outside.
- `"output.fps must be 30, 45, 60 or 90"`.
- `"prodjlink.interface must be 'auto' or one of: lo, eth0"`, the interfaces' names joined with `", "`; `"prodjlink.interface must be 'auto'"` where there are none or `CAN_CHOOSE` is False.
- `"lifx.address must be an IPv4 address"` and `"govee.address must be an IPv4 address"`.
- `"openrgb.address must be host or host:port, with a port from 1 to 65535"`: an empty host, a space in it, or a port that isn't a whole number in range.

**`PUT /settings`, in its turn under `config_turn`:** `config_changes` (a `SettingRefused` is `HTTPException(422, str(exc))`); `_merge_config(running, changes)` (a `ValueError` or `TypeError` is a 422 with its text); `await commit_config(request, new_config, changes)`; answer `settings_read(request)`.

- [ ] **Step 1: Write the failing tests** in `tests/web/test_settings_api.py`. Each test first sets `api.app.state.interfaces = lambda: [("lo", "127.0.0.1"), ("eth0", "192.0.2.1")]`.
  - `test_get_serves_the_defaults`: the whole body: `output` `{"previewOnly": false, "brightnessCap": 1.0, "fps": 60}`, `prodjlink` `{"interface": "auto"}`, `lifx` `{"enabled": true, "address": "255.255.255.255"}`, `govee` `{"enabled": true, "address": "239.255.255.250"}`, `openrgb` `{"enabled": true, "address": "127.0.0.1:6742"}`; `interfaces` the two above as `{name, address}`; `pendingRestart` `[]`; `lastBackup` null.
  - `test_put_changes_only_the_keys_sent`: `{"lifx": {"enabled": false}}` leaves `lifx.address` and every other key; a key sent as null changes nothing.
  - `test_preview_only_and_the_cap_apply_at_once`: the manager has both, and `pendingRestart` is `[]`.
  - `test_a_restart_only_key_is_pending_until_set_back`: `{"output": {"fps": 90}}` → `["output.fps"]`, on the PUT's answer and on a GET; set back to 60 → `[]`.
  - `test_pending_keys_come_in_the_lists_order`: `openrgb.address`, `lifx.enabled` and `output.fps` changed → `["output.fps", "lifx.enabled", "openrgb.address"]`.
  - `test_a_config_write_is_pending_too`: `PUT /api/config {"engine": {"fps": 90}}`, then `GET /api/settings` names `output.fps`.
  - `test_what_a_put_saves_is_what_a_start_reads`: after `{"govee": {"address": "239.255.255.251"}, "openrgb": {"address": "localhost:7000"}}`, `main._load_config_from_db(db)` has both (host `localhost`, port 7000), and no `devices.lifx` row was written: a kind not named pins no default.
  - `test_bounds`, parametrised; each a 422 with exactly its sentence and nothing saved or applied: `brightnessCap` 1.5 and −0.1; `fps` 50 and 0; `interface` `"wlan9"`; `lifx.address` `"lamp.local"` and `"256.1.1.1"`; `govee.address` `""`; `openrgb.address` `""`, `"host:0"`, `"host:70000"`, `"host:port"` and `"a b"`.
  - `test_values_a_put_takes`: `interface` `"eth0"` and `"auto"`; `openrgb.address` `"localhost"`, served back as `"localhost:6742"`; `fps` 30, 45, 60 and 90; a cap of 0 and of 1.
  - `test_a_saved_value_a_put_wouldnt_take_is_served`: after `PUT /api/config` saves `fps` 50 and `network.interface` `"192.0.2.1"`, GET serves both as they are.
  - `test_a_wrong_type_is_fastapis_422`: `previewOnly: "yes"` and `fps: "fast"` give a `detail` that is a list.
  - `test_puts_take_turns`: two at once (`fps` 90, and LIFX off) are both saved.
  - `test_last_backup_is_served`: after `note_backup(db, datetime(2026, 9, 14, 12, 0, tzinfo=UTC), "dj-ledfx-backup-2026-09-14.toml")`, `lastBackup == {"at": "2026-09-14T12:00:00Z", "filename": "dj-ledfx-backup-2026-09-14.toml"}`; a row it can't read gives null.
  - `tests/persistence/test_toml_io.py`: `test_a_backup_note_round_trips`; `test_the_note_is_in_no_export`.
- [ ] **Step 2: Run them to see them fail:** `uv run pytest tests/web/test_settings_api.py tests/persistence/test_toml_io.py -q`. Expected: 404s on `/api/settings`, `ImportError: note_backup`.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the Step 2 command, then `uv run pytest tests/web/test_router_config.py tests/web/test_config_device_settings.py tests/web/test_preview_only_config.py -q`.** Expected: all pass, the old route's tests unchanged.
- [ ] **Step 5: Regenerate the types.** `contract.ts` gains `Settings`, `SettingsRead`, `SettingsUpdate`, `NetworkInterface` and `LastBackup`; the test gains them and `'/api/settings'`. Run `(cd web && npx tsc -b && npm test && npm run lint)`.
- [ ] **Gate and commit:** the gate and `uv run pytest tests/web/test_openapi_types.py -q`, then `git add -A src tests web/src/api && git commit -m "M7: typed settings, with the interfaces, what waits for a restart and the last backup"`.

### Task 11: Backup

**Files:**
- Create: `src/dj_ledfx/web/router_backup.py`, `tests/web/test_backup_restore_api.py`
- Modify: `src/dj_ledfx/persistence/toml_io.py`, `src/dj_ledfx/web/app.py`, `web/src/api/generated/`, `web/src/api/contract.test.ts`
- Test: `tests/persistence/test_toml_io.py`, the new file; `tests/web/test_backup_api.py` passes unchanged

**Interfaces:**
- Consumes: `export_toml(db) -> str`, whose `[devices]` table is keyed by each light's name and holds `backend`, `led_count`, `ip`, `mac`, `device_id`, `sku`, `last_latency_ms` and `extra`; `import_toml(db, toml_str)`, which rebuilds each id as `backend:mac`, `backend:device_id` or `backend:` and the name's slug; the row's `device_type` column, which the export leaves out today; Task 10's `note_backup`; `ZoneManager.now()` (the clock the fixtures set: `api.home.clock[0] = …`); `get_db`, `get_zones`.
- Produces:
  - `export_toml(db, *, by_id: bool = False) -> str`. By id, each device's table is keyed by its row's id, holds `name` and `device_type` (where the row has one) beside what it holds today, and leaves `last_latency_ms` out (ruling 23). Without the flag the text is today's, byte for byte.
  - The import reads both layouts, table by table: a device table with a string `name` is keyed by its id, and its `device_type` is imported; one without is keyed by its name and its id rebuilt as today.
  - `GET /backup` in `web/router_backup.py` → 200, `media_type="application/toml"`, `Content-Disposition: attachment; filename="dj-ledfx-backup-YYYY-MM-DD.toml"` from the server's local date (`get_zones(request).now().astimezone().date()`). It then notes the download with `note_backup`. Its docstring says both. `create_app` includes the router under `/api`.

- [ ] **Step 1: Write the failing tests:**
  - `tests/persistence/test_toml_io.py`:
    - `test_by_id_keys_each_light_by_its_id`: a row `{"id": "fake:lamp", "name": "Lamp", "backend": "fake", "device_type": "fake", "led_count": 4, "last_latency_ms": 31.0, "extra": '{"latency_override_ms": 120}'}` gives a table `devices."fake:lamp"` with `name`, `backend`, `device_type`, `led_count` and `extra`, and no `last_latency_ms`.
    - `test_without_the_flag_the_export_is_todays`: keyed by name, with `last_latency_ms`, and no `name` or `device_type` key.
    - `test_a_by_id_file_imports_under_its_ids`: into an empty database the rows have the same ids, names, device types and `extra`; an id that isn't `backend:mac` (`"lamp"`) is kept.
    - `test_two_lights_with_one_name_both_survive_by_id`.
    - `test_a_file_keyed_by_name_still_imports`: the ids are rebuilt as today.
    - `test_layouts_are_told_apart_table_by_table`: one of each in a file.
  - `tests/web/test_backup_restore_api.py`, with `moment = datetime(2026, 9, 14, 12, 0, tzinfo=UTC)`, `api.home.clock[0] = moment` and `name = f"dj-ledfx-backup-{moment.astimezone().date()}.toml"` (the server's date, whatever timezone the box is in):
    - `test_backup_downloads_the_file`: 200, a `content-type` starting `application/toml`, `content-disposition == f'attachment; filename="{name}"'`, and a body that parses as TOML with a light's table under its id.
    - `test_backup_notes_the_download`: `GET /api/settings` then has `lastBackup == {"at": "2026-09-14T12:00:00Z", "filename": name}`.
    - `test_a_backup_carries_the_override`: a light with an override of 120 has it in its table's `extra`.
    - `test_the_old_export_is_unchanged_and_notes_nothing`: `GET /api/state/export` is keyed by name and `lastBackup` stays null.
- [ ] **Step 2: Run them to see them fail:** `uv run pytest tests/persistence/test_toml_io.py tests/web/test_backup_restore_api.py -q`. Expected: a `TypeError` on `by_id=`, 404s on `/api/backup`.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the Step 2 command, then `uv run pytest tests/web/test_backup_api.py -q`.** Expected: all pass.
- [ ] **Step 5: Regenerate the types.** The test gains `'/api/backup'`. Run `(cd web && npx tsc -b && npm test && npm run lint)`.
- [ ] **Gate and commit:** the gate and `uv run pytest tests/web/test_openapi_types.py -q`, then `git add -A src tests web/src/api && git commit -m "M7: GET /backup downloads the home with each light under its id"`.

### Task 12: Restore

**Files:**
- Modify: `src/dj_ledfx/config.py`, `src/dj_ledfx/main.py`, `src/dj_ledfx/persistence/toml_io.py`, `src/dj_ledfx/web/router_backup.py`, `web/src/api/generated/`, `web/src/api/contract.test.ts`
- Test: `tests/web/test_backup_restore_api.py`, `tests/persistence/test_toml_io.py`, `tests/test_config.py`; `tests/web/test_backup_api.py`, `tests/test_main.py`, `tests/test_device_settings.py`, `tests/web/test_config_device_settings.py` and `tests/web/test_preview_only_config.py` pass unchanged

**Interfaces:**
- Consumes: in `main.py`, `_CONFIG_SECTIONS`, `_devices_config(sections)` and `_load_config_from_db(state_db)` (the config a start reads: None when none of its sections is saved; a flat section that makes no config raises; refused device settings are logged and the lights run on defaults); `import_toml`'s config loop, which drops a file's `devices.*` settings when `_device_settings_kept(data)` is false; `StateDB.load_all_config() -> dict[tuple[str, str], object]`, `write_many(statements)` and `save_config_bulk`; `home.model.home_from_dict` (a `ValueError` for a map it can't read); `ZoneManager.replace_state(restore)`, which stops what runs, awaits `restore()` holding the manager's lock, loads the zones and starts the saved running looks; `/state/import`'s `restore()` in `web/router_config.py`, the model for this one; `discovery.apply_outputs()`; Task 3's `apply_overrides()`; Task 7's `set_brightness_cap`, `brightness_cap` and `_apply_live`; Task 10's `settings_read`; Task 11's layouts.
- Produces:
  - In `config.py`: `CONFIG_SECTIONS`; `config_from_sections(sections: Mapping[str, Mapping[str, object]]) -> AppConfig | None`, today's `_load_config_from_db` from the grouped rows on; `async def load_config_from_db(db: StateDB) -> AppConfig | None` (`StateDB` imported for typing only). `main.py` imports them under its old private names, so its tests don't change.
  - In `persistence/toml_io.py`:
    - `config_rows(data: Mapping[str, Any]) -> tuple[dict[str, dict[str, str]], list[str]]`: the rows the import's config loop writes (section, key, JSON text) and the old device settings it drops. The loop uses it.
    - `config_sections_after(saved: Mapping[tuple[str, str], object], data: Mapping[str, Any]) -> dict[str, dict[str, object]]`: the saved config with the file's rows laid over it, grouped by section, each value as `load_all_config` would read it back.
    - `class NotABackup(ValueError)`: its text is a 400's `detail`.
    - `read_backup(body: bytes, saved: Mapping[tuple[str, str], object]) -> tuple[str, AppConfig | None]`: the file's text, and the config a start would read once it's imported. It checks, in this order, each a `NotABackup`:
      1. the body isn't UTF-8: `"The file isn't text"`;
      2. it isn't TOML: `"The file isn't TOML: {error}"`;
      3. it has no `[home]` table with a string `body`: `"The file holds no home map, so it isn't a backup from this version"`;
      4. `home_from_dict(json.loads(body))` raises a `ValueError`: `"The file's home map can't be read: {error}"`;
      5. `config_from_sections(config_sections_after(saved, data))` raises: `"The file's settings can't be used: {error}"`.
    - `import_toml(db, toml_str, *, replace: bool = False)`. With `replace` it first runs one `db.write_many` of `DELETE FROM zone_assignments`, `DELETE FROM recent_looks`, `DELETE FROM look_stars`, `DELETE FROM looks`, `DELETE FROM placements`, `DELETE FROM home_map_unreadable`, `DELETE FROM zone_members WHERE zone_id IN (SELECT id FROM zones WHERE kind='group')` and `DELETE FROM zones WHERE kind='group'`, then imports as today, but for one thing: a `[config._meta]` table in the file is skipped (those rows are the app's own: the schema's version, the backup note). Without the flag, exactly as today.
  - `POST /backup/restore` in `web/router_backup.py` → 200 `SettingsRead`; a `NotABackup` is a 400 with its sentence. Its docstring says the body is the file's text.

**The route, in its turn under `config_turn`:**

1. `text, restored = read_backup(await request.body(), await db.load_all_config())`. A refusal here has changed nothing.
2. The cap goes down first (ruling 22): when `restored` isn't None, `await zones.set_brightness_cap(min(zones.brightness_cap, restored.engine.brightness_cap))`.
3. `await zones.replace_state(restore)`. `restore()` awaits `import_toml(db, text, replace=True)`. In a `finally` it first writes `engine.preview_only` back to the running config's value (ruling 5: also when the import failed half-way), then reloads the looks, the home map (where the app has one) and the tempo, as `/state/import`'s does. After that, `discovery.apply_outputs()` and `discovery.apply_overrides()` where the app has an orchestrator. Nothing inside `restore()` may call `set_preview_only` or `set_brightness_cap`: `replace_state` holds the lock both take.
4. In a `finally` around step 3: `new = await load_config_from_db(db)`; when it isn't None, the running config becomes `dataclasses.replace(new, scene_config=running.scene_config)` and `_apply_live` applies it. So a restore that failed half-way still leaves the running config saying what's saved.
5. Answer `settings_read(request)`.

`config.toml` isn't rewritten: `state.db`'s settings win at a start. `/state/import` stays a merge and reloads nothing.

- [ ] **Step 1: Write the failing tests:**
  - `tests/web/test_backup_restore_api.py`, with two homes as `tests/web/test_backup_api.py` builds them (`api_home(tmp_path / "old", …)` gives the file, `api_home(tmp_path / "new", …)` takes it):
    - `test_restore_replaces`: the new home's own look, star, recent look, group and placement are gone, the file's are there, and the file's running look runs.
    - `test_a_light_the_file_doesnt_hold_stays_known`: still on `GET /api/lights`, with no place and in no group.
    - `test_a_bad_file_changes_nothing`, parametrised by the start of `detail`: `b"\xff\xfe"` → `"The file isn't text"`; `b"x = ["` → `"The file isn't TOML"`; a file with settings and no `[home]` → `"The file holds no home map"`; `b'[home]\nbody = "{}"\n'` → `"The file's home map can't be read"`; a good file with `fps = "fast"` under `[config.engine]` → `"The file's settings can't be used"`. Each is a 400, and a look saved before is still there, what ran still runs and `GET /api/settings` is as it was.
    - `test_the_answer_names_restored_keys_that_wait`: the file's `fps` is 90: `settings.output.fps == 90`, `pendingRestart == ["output.fps"]`, and the running config has it.
    - `test_restore_leaves_preview_only_as_it_is_here`: on here and off in the file, it stays on and no light gets a call; off here and on in the file, it stays off.
    - `test_an_import_that_fails_half_way_still_keeps_preview_only`: with `import_toml` patched to save the file's `preview_only` and then raise, the request fails, and preview only is as it was, in the manager and in the saved row.
    - `test_the_cap_goes_down_before_the_looks_start`: 1.0 here and 0.3 in the file: the manager's cap is 0.3 when `replace_state` is entered. 0.3 here and 1.0 in the file: still 0.3 then, and 1.0 afterwards.
    - `test_overrides_are_carried`: the file's light has 120: its tracker uses 120.0 after the restore and `GET /api/lights` shows `overrideMs: 120.0`.
    - `test_the_backup_note_outlives_a_restore`.
    - `test_an_item_it_cant_read_is_skipped`: a look with no body and a broken placement table; the rest is restored, 200.
    - `test_a_restore_waits_its_turn`: with `config_turn` held, the request doesn't finish until it's released.
    - `test_the_old_import_still_merges_and_reloads_nothing`: `POST /api/state/import` with the same file keeps a look saved here since, and leaves the running config's `fps` as it was.
  - `tests/persistence/test_toml_io.py`: `test_replace_clears_what_the_file_replaces` (only the file's looks, stars, recent looks, groups and placements are left; a room's zone row, a device row the file doesn't hold and a preset are still there); `test_a_replace_never_writes_the_files_meta_rows` (a file with a `[config._meta]` table leaves the schema's version and the backup note as they were); `test_read_backup_checks_in_order`; `test_read_backup_gives_the_config_a_start_would_read`.
  - `tests/test_config.py`: `test_config_from_sections`: None with none of its sections (the tempo's alone doesn't count); a flat section that makes no config raises; refused device settings give the defaults.
- [ ] **Step 2: Run them to see them fail:** `uv run pytest tests/web/test_backup_restore_api.py tests/persistence/test_toml_io.py tests/test_config.py -q`. Expected: 404s or 405s on the route, `ImportError: read_backup`.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the Step 2 command, then `uv run pytest tests/web/test_backup_api.py tests/test_main.py tests/test_device_settings.py tests/web/test_config_device_settings.py tests/web/test_preview_only_config.py -q`.** Expected: all pass.
- [ ] **Step 5: Regenerate the types.** The test gains `'/api/backup/restore'`. Run `(cd web && npx tsc -b && npm test && npm run lint)`.
- [ ] **Gate and commit:** the gate and `uv run pytest tests/web/test_openapi_types.py -q`, then `git add -A src tests web/src/api && git commit -m "M7: POST /backup/restore checks the file, replaces and reloads the running config"`.

### Task 13: A lamp-safe dry run

No files change; the scripts go to a temporary directory. This run reaches no light: the device backends are cleared and replaced by simulated ones, and the namespace has only loopback. So it needs no owner go. The app is started twice on one database: the second start is the restart.

- [ ] **Step 1: Write the driver and the probe.** `D=$(mktemp -d /tmp/m7-dry.XXXXXX)`, and from the worktree:

```bash
cat > "$D/driver.py" <<'EOF'
import asyncio
import json
import sys
from pathlib import Path

sys.path.insert(0, "tests")  # FakeLight
from conftest import FakeLight  # noqa: E402

import dj_ledfx.main  # noqa: E402
from dj_ledfx.devices.backend import DeviceBackend, DiscoveredDevice  # noqa: E402
from dj_ledfx.home.seed import seed_lights  # noqa: E402
from dj_ledfx.latency.tracker import tracker_for  # noqa: E402

REPORT = Path(sys.argv.pop(1))  # what the simulated lights received, for the probe
SIMS: dict[str, FakeLight] = {}
reporting: list[asyncio.Task[None]] = []

DeviceBackend._registry.clear()  # no real backend: nothing reaches a light


async def report() -> None:
    while True:
        out = {}
        for key, light in SIMS.items():
            fresh = light.frames[getattr(light, "reported", 0) :]
            light.reported = len(light.frames)
            calls = [name for name, _ in light.calls]
            out[key] = {
                "peak": max((int(frame.max()) for frame in fresh), default=None),
                "restores": calls.count("restore") + calls.count("restore_off"),
            }
        REPORT.with_suffix(".tmp").write_text(json.dumps(out))
        REPORT.with_suffix(".tmp").replace(REPORT)
        await asyncio.sleep(0.5)


class SimBackend(DeviceBackend):  # registers itself
    def is_enabled(self, config):
        return True

    async def discover(self, config, on_found=None, skip_ids=None, known=()):
        if not reporting:
            reporting.append(asyncio.create_task(report()))
        found = []
        for n, seed in enumerate(seed_lights()):  # the seed's names, read here, never typed
            if skip_ids and f"sim-{n}" in skip_ids:
                continue
            light = SIMS[f"sim-{n}"] = FakeLight(f"sim-{n}", name=seed.name, led_count=seed.leds)
            device = DiscoveredDevice(light, tracker_for(config.devices.lifx, name=seed.name), None)
            if on_found is not None:
                on_found(device)
            found.append(device)
        return found


sys.argv = ["dj_ledfx", *sys.argv[1:]]
dj_ledfx.main.main()
EOF
```

`$D/probe.py` takes `$D` and `first` or `second`. It uses `httpx` against `http://127.0.0.1:8098` and prints one line a check: the check's name, then `ok` or what it saw instead. It prints statuses, counts and true or false only, never a name, an id or a number from the map. Three helpers: `report()` reads `$D/lights.json` (each simulated light's brightest channel since the last write, twice a second, and how often it was restored); `peaks(light, seconds)` collects that light's peaks over the time given; `stats()` opens `/ws` with `_open_websocket(8098)` and reads frames with `_read_frame`, both from `tests/test_main.py` (no WebSocket client is installed), until one's JSON has `channel == "stats"`: `stats` reaches every session once a second with no subscription. A is the first id of `GET /api/lights` sorted and B the last; `first` writes A to `$D/a.txt` for `second`.

`first`, in order:
  - waits up to 60 s for `GET /api/lights` to list every simulated light (the report's keys), then `POST /api/lights/placement/guess`;
  - **identify, idle:** `POST /api/lights/{A}/identify` → 202 with `durationS` 3; a peak of 255 within 4 s; 5 s after the call A's `restores` is one more than before and its status is `idle`;
  - `POST /api/zones/home/start {"lookId": "sunset"}` → 200;
  - **identify, in a look:** the same call → 202; 5 s later A's status is `streaming`, its peaks still arrive and its `restores` hasn't moved;
  - **the override:** `PUT /api/lights/{A}/latency {"overrideMs": 120}` → 200 with `latency.overrideMs` 120 and `latency.measuredMs` as `GET /api/lights` gave it before; A's entry in `stats()` has `latency_ms` 120 and `measured_ms` as before;
  - **remove, then scan:** `DELETE /api/lights/{B}` → 204 and one light fewer on `GET /api/lights`; `POST /api/lights/scan` → 200 with `found == [B]`, `back == []` and a `lastScanAt`; B is listed again with `shape` null; the next `stats()` has that instant as `last_scan_at`;
  - **the cap:** `PUT /api/settings {"output": {"brightnessCap": 0.5}}` → 200 with `pendingRestart == []`; after 1.5 s, no light's peak over 2 s is above 128; an identify of A then peaks at exactly 128 over 4 s; the cap is set back to 1;
  - **backup:** `GET /api/backup` → 200, a `content-disposition` whose filename matches `dj-ledfx-backup-\d{4}-\d{2}-\d{2}\.toml`; the body is kept; `GET /api/settings` has a `lastBackup` with that filename;
  - **restore:** `POST /api/zones/home/off` → 204, and `POST /api/zones/groups {"name": "dry run", "lights": [A]}` → 201. Then `POST /api/backup/restore` with the kept body → 200 with a `settings` key; `GET /api/zones` has no group, and its `home` has `state: running` (the file was made while the look ran); A's `latency.overrideMs` is still 120;
  - **what waits:** `PUT /api/settings {"output": {"fps": 90}}` → 200 with `pendingRestart == ["output.fps"]`.

`second`, after the restart: waits for every light; A's `latency.overrideMs` is 120 and its `stats()` entry has `latency_ms` 120; `GET /api/settings` has `output.fps` 90, `pendingRestart == []` and a `lastBackup`; `POST /api/running/stop-all` → 204.

- [ ] **Step 2: Run it in a loopback-only namespace**, with a fresh database:

```bash
unshare -rn sh -c '
  d=$0
  ip link set lo up
  start() {
    uv run --offline python "$d/driver.py" "$d/lights.json" --dj-listen 127.0.0.1:0 --web --web-host 127.0.0.1 --web-port 8098 --config "$d/config.toml" --db "$d/state.db" >> "$d/app.log" 2>&1 &
    app=$!
  }
  start
  uv run --offline python "$d/probe.py" "$d" first
  kill -TERM $app; wait $app
  start
  uv run --offline python "$d/probe.py" "$d" second
  kill -TERM $app; wait $app
' "$D"
grep -c Traceback "$D/app.log"
```

Expected: every line of both passes ends `ok`, and the `Traceback` count is 0. If a check differs, fix it in the task that owns it and run again. Delete `$D` afterwards (`rm -r "$D"`).

- [ ] **Step 3: Tell the controller** the two passes' output as it printed. Nothing is committed.

### Task 14: CLAUDE.md and README

**Files:**
- Modify: `CLAUDE.md`, `README.md`

- [ ] **Step 1: `CLAUDE.md`.** Run `claude-md-management:claude-md-improver` on it, then `/claude-md-management:revise-claude-md` with this branch's learnings. Check that the file now says these, and change what it says otherwise:
  - **Architecture:** `latency/history.py` (`LatencySampler`), `prodjlink/interfaces.py`, `web/settings.py`, `web/router_settings.py`, `web/router_backup.py`; `scheduling/route.py`'s `Route` and `BlinkRoute`; the zone manager's `identify`, `forget_lights`, `set_brightness_cap` and `switched_off_by`; the orchestrator's `scan()`, `last_scan_at`, `set_latency_override` and `apply_overrides`; `config.config_from_sections`.
  - **Web routes:** `POST /lights/scan`, `POST /lights/{id}/identify`, `PUT /lights/{id}/latency`, `GET /lights/{id}/latency/history`, `DELETE /lights/{id}`, `GET`/`PUT /settings`, `GET /backup`, `POST /backup/restore`; `stats` carries `measured_ms` and `last_scan_at`; the old UI's `/devices/*`, `/config` and `/state/*` are unchanged and stay until F11.
  - **Key Design Decisions:** identify is a route the scheduler sends, blinks only a light it can put back, and `_sync` ends it; the override is absolute and lives in the device row's `extra`; the cap is applied in `to_device_colors`, after the zone's brightness and an overlay, and lowers a firmware effect's brightness; only preview only and the cap apply at once, and `pendingRestart` is worked out from the config the engine started with; a restore checks first, replaces, keeps preview only as it is and lowers the cap before the looks start; Pro DJ Link binds by device, never to an interface's address.
  - **Testing:** `tests/prodjlink/test_by_device.py` needs `unshare -rn` and `ip`; `api_home(monotonic=, sleep=)`; `FakeRoutes.removed`; `api.app.state.interfaces` is a callable a test replaces.
  - **Gotchas:** the zones' lock is taken before the scan lock, never the other way round (a removal takes no scan lock); a removal takes the light off the map before the device manager forgets it (`HomeMap.remove_placement` refuses a light it can't find); nothing inside `replace_state`'s `restore()` may take the zones' lock; a Govee lamp that can't be read is refused by identify while no zone holds it; `interfaces` lists the host's own, since the app is deployed with host networking (a bridged container would list only its own).
- [ ] **Step 2: `README.md`.** The feature list gains one line for the app's routes (light actions, typed settings, backup and restore). Nothing about the web app's pages: those are F6's.
- [ ] **Step 3: Kept and broken promises.** `git grep -n "until M7\|in M7\|engine M7\|manual_offset\|/state/import" -- src tests CLAUDE.md README.md docs/superpowers/specs`. Each hit that promises something this slice delivered now says so; one that promises signals, bindings or the integrations says which slice. Don't touch the specs' text beyond a stale promise.
- [ ] **Step 4: Offer the controller one line for the memory file `project_dj_ledfx_redesign.md`** (M7 slice 1 built, the PR's number once it has one, what waits for the owner), to write only on their go.
- [ ] **Gate and commit:** the gate, then `git add -A CLAUDE.md README.md docs src tests && git commit -m "M7: CLAUDE.md and README for the app's routes"`.

### Task 15: Catch up with master, check, and open the PR

- [ ] **Step 1: Catch up.** `git fetch origin && git rebase origin/master`. Conflicts in `contract.ts`, `contract.test.ts` and `CLAUDE.md` are resolved by keeping both sides. Then `(cd web && npm run api:types)` and `git status --short web/src/api/generated` (expected: clean, or a regeneration to commit as `M7: regenerate the web types`).
- [ ] **Step 2: The web side.** If F6 merged first, `contract.ts` may hold a hand-written pending type under a name this slice now serves. `(cd web && npx tsc -b)` fails on "has no pending type the backend already serves" and names it: delete the pending one, keep the generated alias, and change nothing else of F6's.
- [ ] **Step 3: Every gate.**

```bash
uv run ruff check . && uv run ruff format --check .
uv run mypy src/ 2>&1 | tail -1      # no worse than /tmp/m7s1-baseline-mypy.txt
uv run pytest -q -rs 2>&1 | tail -3  # more passed than /tmp/m7s1-baseline-tests.txt; tests/prodjlink/test_by_device.py not among the skipped
uv run pytest -m perf -q 2>&1 | tail -1
(cd web && npm run api:check && npx tsc -b && npm test && npm run lint && npm run build)
```

- [ ] **Step 4: Nothing private in the diff.** This prints counts only; expected 0 on every line. A count above 0 is looked at, never explained away: the name goes, or a sentence that only happens to spell one is reworded. Then read the added lines once for an AI model's name: none belongs.

```bash
git diff origin/master...HEAD > /tmp/m7s1-diff.txt
uv run python - <<'EOF'
import ipaddress, json, re
from pathlib import Path
from dj_ledfx.home.seed import OWNER_ROOM_NAMES, seed_lights
diff = Path("/tmp/m7s1-diff.txt").read_text().lower()
added = "\n".join(l for l in diff.splitlines() if l.startswith("+") and not l.startswith("+++"))
home = json.loads(Path("docs/design/web-app/home.json").read_text())
rooms = {r["name"].lower() for r in home.get("rooms", [])} | {n.lower() for n in OWNER_ROOM_NAMES.values()}
lights = {s.name.lower() for s in seed_lights()} - {"pc"}  # the specs' own word for the computer's lights
words = lambda names: sum(len(re.findall(rf"\b{re.escape(n)}\b", added)) for n in names if n)
docs = [ipaddress.ip_network(n) for n in ("192.0.2.0/24", "198.51.100.0/24", "203.0.113.0/24")]
allowed = {"0.0.0.0", "255.255.255.255", "239.255.255.250", "239.255.255.251"}
def private(text):
    try:
        ip = ipaddress.ip_address(text)
    except ValueError:
        return False  # not an address (a test's 256.1.1.1)
    return not (ip.is_loopback or text in allowed or any(ip in net for net in docs))
print("room names:", words(rooms))
print("light names:", words(lights))
print("lat/lon literals:", len(re.findall(r"\b(lat|lon|latitude|longitude)\b\s*[=:]\s*-?\d", added)))
print("ip addresses:", sum(private(m) for m in re.findall(r"\b\d{1,3}(?:\.\d{1,3}){3}\b", added)))
print("mac addresses:", len(re.findall(r"\b(?:[0-9a-f]{2}:){5}[0-9a-f]{2}\b", added)))
EOF
rm /tmp/m7s1-diff.txt
```

- [ ] **Step 5: Push and open the PR.** `git push -u origin feature/m7-slice-1-app-routes`, then `gh pr create --base master --title "M7 slice 1: the app's routes (light actions, settings, backup and restore)" --body-file <file>`. The body has:
  - **Summary:** what the app can now ask for, in six lines: the light actions, `stats` and the history, `switchedOffBy`, typed settings and the cap, Pro DJ Link's interface (with Task 9's measured object), backup and restore.
  - **For the owner:** rulings 1 to 5 in full, each with its "if wrong"; then rulings 6 to 27, a line each.
  - **Deferred:** the Global Constraints' cut.
  - **Follow-ups found and not fixed here**, a line each:
    - the old import (`/state/import`) writes any `[config.*]` section a file holds, the app's own `_meta` rows included, never reloads the running config, and isn't one transaction; a restore shares the last of those;
    - `toml_io._EXPORTABLE_CONFIG_SECTIONS` is defined and never used;
    - the old `DELETE /devices/{name}` cleans up nothing but the row, and the old identify fights a zone's stream and leaves an idle light black: both stay until F11;
    - identify refuses a Govee lamp no zone holds while UDP 4002 is held elsewhere (ruling 4); whether leaving such a lamp's razer mode alone would put it back wasn't checked, for want of a lamp;
    - identify also refuses a zone's light its look isn't sending to;
    - a removed light that is still on the network comes back at the next scan: an ignore list has no design;
    - a container on docker's bridge would list only its own interfaces, so `auto` would be the only useful value there (not this deployment: the committed `docker-compose.yml` uses host networking, and the list is the host's);
    - Govee's multicast address is a setting because the spec and the render have it; the protocol fixes the group;
    - a restore doesn't rewrite `config.toml` (`state.db` wins at a start);
    - the backup's filename takes the server's date, so a container left on UTC names a late-evening backup for the next day;
    - `zones/manager.py` is past 1,800 lines: split it before the Home Assistant triggers slice;
    - `TempoInput.internal.keptFrom` waits for the Music Assistant slice;
    - `web/src/api/ws-messages.ts` and `contract.ts`'s `LightUpdate` are F6's to extend (`measured_ms`, `last_scan_at`, `switchedOffBy`).
  - **Test plan:** the gates' last lines against their baselines, Task 9's object, and Task 13's two passes as they printed.
  - **After you merge and deploy (each step only on your "go"):** against the deployed app on `127.0.0.1:8080`, from the new pages once F6 is deployed or with the calls named:
    1. **Identify.** `POST /api/lights/{id}/identify` on a lamp nothing is running on: the lamp asked for, and no other, blinks white for 3 s and ends as it was, colour and power. On a lamp inside a running look: it blinks, and the look carries on. On a lamp that is switched off: a 409, and it stays off. On a Govee lamp nothing is running on: it either blinks and comes back, or answers the 409 that it can't be read (ruling 4). Say which, and whether that's acceptable.
    2. **The override.** `PUT /api/lights/{id}/latency {"overrideMs": 200}` on a lamp in a tempo look: it visibly leaves the beat; `GET /api/lights` shows 200 with `measuredMs` unchanged. After a restart of the container it's still there. `{"overrideMs": null}` puts it back on the beat.
    3. **The cap.** `PUT /api/settings {"output": {"brightnessCap": 0.3}}` while a look runs: every lamp dims at once, one running its own effect too, and no lamp that was off comes on. Back to 1: as before.
    4. **Find new lights.** `POST /api/lights/scan` answers what it found, and `GET /api/settings` shows `interfaces`: the host's own, since the app runs with host networking. Read the list where it is; never paste it anywhere public.
    5. **Backup.** `GET /api/backup` saves a file named for the day, and `lastBackup` says so.
    6. **Remove, find again, restore.** `DELETE /api/lights/{id}` on a placed lamp that is on: it ends as it was and leaves the list, its group and the map. The next scan finds it as new. Star a look, then `POST /api/backup/restore` with step 5's file: the lamp is back in its place, the star is gone, what ran at step 5 runs, preview only is as it was, and nothing flashes brighter than the cap.
    7. **Pro DJ Link**, when the decks are next on: with `interface` left on `auto`, the tempo still follows a playing deck.

  The body ends with the line "🤖 Generated with [Claude Code](https://claude.com/claude-code)". No commit carries a trailer.
- [ ] **Step 6: Review.** Run the final review the owner's method calls for, fix every finding (Minor ones included), push, and tell the controller the PR's number. Never merge: the owner merges, and deploys at their word.

---

## Hand-off

- **To the owner:** the PR, with rulings 1 to 5 to check (restore replaces; what the cap means; removing a light that is online; identify blinks only what it can put back; a restore keeps preview only) and the real-light checklist, each step only on their go after they merge and deploy.
- **To slice 2 (signals and bindings):** `contract.ts`'s "Served since engine M7 slice 1" section and its test, to add to; `stats_message`, which the signals channel sits beside; `web/settings.py`'s table and `RESTART_KEYS`, where the Music Assistant and Home Assistant blocks will go; `LatencySampler`, the model for a signal's last minute; `config_from_sections`, for any new config section.
- **To the web app (F6):**
  - regenerate the types and move its pending names (Task 15, Step 2 says what happens when it merged first);
  - `ws-messages.ts` gains `measured_ms` on each `stats` light (a number, or null while the light is offline) and `last_scan_at`; `LightUpdate` gains `switchedOffBy`;
  - every refusal's `detail` is one sentence to show as it is: identify's 409s (offline, switched off, held by a zone that isn't sending to it, can't be read, preview only), the 422s of `PUT /settings` and the override, a restore's 400s;
  - a group can have no lights (after a removal), and a start on it is a 400;
  - a second identify within 3 s answers 202 and changes nothing, so the button needs no guard;
  - the history starts again at an engine start, and its samples are null while a light is offline (one that is only switched off still answers, and has samples);
  - `interfaces` lists the host's own where the app runs with host networking, as it is deployed (a bridged container would list only its own); `prodjlink.interface` may hold a value no control offers (an address the old UI saved), served as it is;
  - a restore's answer is the new `SettingsRead`: no second fetch, and `pendingRestart` says what the file changed that waits.
- **Deferred:** the Global Constraints' cut, and the PR's follow-ups.

## Coverage

| Spec item | Task |
|---|---|
| Web §12.3 Light actions: identify | 5 (rulings 4, 15), 7 (its level under the cap), 13 |
| Web §12.3 Light actions: the latency override; §8.6 | 3 (ruling 16), 13 |
| Web §12.3 Light actions: the latency history; engine §6.3 "with a 60 s history"; web §12.1 | 4 (ruling 17) |
| Web §12.3 Light actions: remove | 6 (rulings 3, 19), 13 |
| Web §12.3 Light actions: scan and its result | 2 (rulings 13, 14), 13 |
| Web §12.4 `stats`: `measured_ms`, `last_scan_at` | 3, 2 |
| Web §12.4 `lights`: `switchedOffBy`; `Light.switchedOffBy` | 1 (ruling 18) |
| Web §12.3 Settings: the shape, `interfaces`, `pendingRestart`, `lastBackup`, the bounds | 10 (rulings 6 to 8, 11, 12) |
| Web §12.3 Settings: the brightness cap; §8.9 | 7 (rulings 2, 24), 10, 13 |
| Web §12.3 Settings: LIFX's, Govee's and OpenRGB's addresses | 8, 10 (ruling 9) |
| Web §12.3 Settings: `prodjlink.interface` | 9, 10 (ruling 10) |
| Web §12.3 "`/config` stays the old UI's" | 7, 10 (their unchanged-route tests) |
| Web §12.3 Backup and restore: `GET /backup`, the file, `lastBackup` | 11 (rulings 20, 23), 10 (the note) |
| Web §12.3 Backup and restore: restore | 12 (rulings 1, 5, 21, 22), 13 |
| Web §12.3 Overlays: `trigger` trimmed | 1 (ruling 25) |
| Engine §6.4: a light is left as it was, and nothing but a look switches one on | 5, 6, 7 |
| Engine §4.1 budget | 7 (perf) |
| The old UI's routes behave as before | 2, 3, 5, 6, 10, 11, 12 |
| Generated web types; `contract.ts` | 1 to 6, 10 to 12, 15 |
| Web §12.3 Signals, bindings; §12.4 `signals` | deferred to slice 2 |
| `TempoInput.internal.keptFrom`; Music Assistant's and Home Assistant's settings | deferred (ruling 27; later M7 slices) |
