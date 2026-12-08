# M7 Slice 2: Signals and Bindings (engine) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The engine gets its signal bus, and a look's setting can follow a signal. Six signals (the beat's and the bar's phase, the BPM, the sun's elevation and azimuth, the evening) are read at each frame's own moment and handed to every effect as `ctx.signals`. `GET /signals` lists them with their source, range, unit and live value, and with the running zones whose look uses each (`usedBy`); the `signals` channel sends their values 10 times a second to a session that asked. A layer's setting that says `bindable` takes a `binding`: the engine reads it, checks it, saves it and serves it back (until now it refused the look), and works the setting's value out for every frame: mapped, eased, smoothed, and resting at the setting's own value while the signal has none. A rate that follows a signal keeps its place, so nothing jumps. The old UI and every look without a binding behave exactly as before.

**Architecture:** Six pieces on what exists. (1) `signals/bus.py`: a `SignalBus` is fed by functions of the moment (the tempo clock, the sun, the evening) and gives a frame its `SignalView` (`at(t)`), the catalogue its specs and the page its rounded values. The zone manager owns the home's one bus and every runtime reads it. (2) A binding is the look model's (`looks/model.py`): read leniently from what's saved, checked strictly on the way in (`validate_look`), fitted for a saved look (`fit_bindings`: clamped, or dropped). (3) `ParamSettings.follow` writes one setting with no check and no rebuild, and `ParamSettings._paced` lets an effect's clock keep its place when its rate moves. (4) `zones/bindings.py` has the map, the ease and a bound setting's state; `ZoneRuntime` steps each bound setting at the top of every frame it draws, its own or a replaced look's. (5) `signals/catalogue.py` works `usedBy` out from what the zone manager says is running. (6) The web: `GET /signals`, the `signals` channel beside `fx` and `stats`, new `ContractModel`s, `npm run api:types`, and the names in `contract.ts`.

**Tech Stack:** Python 3.14, numpy, FastAPI, Pydantic, pytest with pytest-asyncio. No new dependency. Under `web/`, the regenerated `src/api/generated/`, `src/api/contract.ts` and `src/api/contract.test.ts` change, and in the mock only what the compiler then names (Task 6 lists it).

**Spec:** `docs/superpowers/specs/2026-09-23-web-app-rebuild-design.md` §12.4 ("**Signals**" and "**Bindings**", the `signals` row of the channel table, `subscribe_signals {on, names?}` among the commands), §12.3 (`GET /signals`) and §12.2 (`SettingValue`, `SettingSchema`, `Binding`); `docs/superpowers/specs/2026-09-23-home-effects-engine-design.md` §7.3 (signals), §7.5 (bindings), §4.1 (the budget) and §4.2 (what an effect knows of its moment). The docs PR that carries this plan wrote the two §12.4 blocks. Read them before starting.

**What exists.** Slice 2 starts from master as slice 1 leaves it (its PR merged), not from today's. Slice 1 changes some of the files named here, so everything below names functions and classes, never lines:

- **Signals.** `effects/context.py` has `SignalView` (`get(name, default=0.0)`), `NO_SIGNALS` and four names (`DJ_BEAT`, `EVENING`, `SUN_ELEVATION`, `SUN_AZIMUTH`). `render_context(clock, t, dt, evening, *, sun, elapsed_s)` reads the tempo clock at `t` and makes the view itself (`_signals`, cached by `_home_signals`): the DJ's beat while a Pro DJ Link lock is fresh, the evening only when above 0, the sun while there is one. There is no bus, no catalogue, no route and no channel. The web app's `Signal` and `/api/signals` are hand-written pending names in `contract.ts`.
- **The sun and the evening.** `home/sun.py`'s `Sun` and `Evening` read the home's location at most once a second. `Evening()` answers 0.0 while the home has none. `RuntimeEnv` carries both (`evening`, `sun`), and `ZoneRuntime.tick` reads them once a tick and passes them to `render_context`; the sun also decides whether a look that needs it waits (`_follow_inputs`, `_missing`).
- **Bindings.** `looks/model.py`'s `_layer_from_dict` refuses a setting that has one (`LookError`, "bindings arrive in M7"), `_layer_to_dict` writes `{"value": …}` only, and `contract.SettingValue.binding` is an untyped dict that is always null. `EffectParam.bindable` exists and `SettingSchema.bindable` is served: 38 settings on 23 effects say they bind, every one a number with a `min` and a `max` on a `ParamSettings` effect.
- **A setting at run time.** `ParamSettings` (`effects/base.py`) keeps its settings in `self._values`. `set_params` checks every value; `_apply_params` then drops the per-LED cache (`_kept_for`) and calls `_prepare()`. `ZoneRuntime.update_look` calls it for a layer whose settings changed, and compiles the look again when its layout or `needs` changed.
- **Rates.** Six effects multiply a clock by a rate setting: `aurora_curtains` and `lava_plasma` (`speed`), `fireflies` (`speed`, through `particle_tools.wander`), `vortex` (`turns_per_bar`), `spotlights` and `wisp` (a step every `hold_s + move_s`). Four lay their events on a grid of `usual / rate` over the clock's whole time: `embers`, `rain_storm`, `ripples` and `fountain` (`particle_tools.Streams` and their own).
- **The runtime.** `ZoneRuntime._compile` makes each layer's effect (`make_effect`); `_render_look` draws a frame and is what `render()` reaches for the zone's own look and, through `_as_drawn`, for a look a transition replaces; `twin()` copies a runtime for a zone that takes some of its lights. A waiting zone's `_render_look` returns dark before it draws anything.
- **The zone manager.** `_running` holds each running zone (`_Running`: `since`, `runtime`, which is None while a saved look can't be read); `_stopped` tells a saved look from a draft by asking the look store for its id; `_resumed` reads a saved assignment's look with `look_from_dict` and no `validate_look`. `LookStore.load` reads each saved look, validates it and skips one that fails.
- **The socket.** `web/ws.py`'s `_handle_command` has `subscribe_fx {on}`: a bool or an `error`, one named poll task a session (`fx_poll`), an ack that carries `on`. `ClientSubscription` (`web/state.py`) holds a session's subscriptions. Slice 1's `stats_message` goes to every session with no subscription.
- **The web's names.** `web/src/api/contract.ts` ends its served sections with slice 1's "Served since engine M7 slice 1", then a pending section with a hand-written `Signal` and the lists `PendingSchema` and `PendingPath`. `contract.test.ts`'s "has no pending type the backend already serves" fails `tsc -b` the moment a generated name is still in one of those lists.

**Execution:** in a new worktree, `~/code/.worktrees/dj-ledfx/m7-slice-2` on branch `feature/m7-slice-2-signals-bindings`, by the method the owner picks. Branch it from `origin/master` after slice 1's PR has merged; Before Task 1 checks that and stops if it hasn't. This slice opens a PR of its own. The web app's F6 may or may not be on master by then: Task 6 says what each case means for `contract.ts`, and Task 10 says it again for an F6 that merges while this slice is built.

**How to read the tasks.** Each step gives the signatures, the constants, the test names with what each asserts, and the exact values. The code those determine is the implementer's. A test comes first and is seen to fail.

---

## Global Constraints

Every task's requirements include these. Quotes are verbatim from the specs.

- The web spec's two blocks are binding as written: "**Signals**" and "**Bindings**" in §12.4, with the channel table's `signals` row, the `subscribe_signals {on, names?}` command and §12.3's `GET /signals`. Four of their sentences rule everything below. "The value is worked out for each frame, at the moment the frame is shown." "**No value:** while the signal has none (`null`, a value that isn't a number, or a name the catalogue doesn't list) the setting rests at its own `value`, and moves between resting and following with the same smoothing." "A saved look is never refused for a binding: its numbers are clamped, and one that can't be read is dropped, leaving the `value`." "The engine's own `beat.dj` (a DJ's deck drives the clock) isn't in the catalogue, and nothing binds to it."
- Engine §7.3: "`ctx.signals` samples them at the frame's target time". Engine §7.5: "Any bindable look parameter can follow a signal".
- **The frame budget.** Engine §4.1: "Everything stays on the single asyncio event loop. Budget: under 5 ms per zone frame on one core." A bound setting is worked out every frame for every running zone, so `Effect.set_params` is not its path (it checks every setting and rebuilds everything derived). The perf run covers it: every built-in look with every modifier on and every bindable setting bound stays under the budget, and is slower than itself unbound by less than 100 µs, a fiftieth of the budget. Measured while planning, on the seeded home's LEDs: frames take 38 to 645 µs; writing every bindable setting every frame adds at most 38 µs (the look whose bound setting is read per LED, so that term is built again each frame), about 5 µs more for a frame's own view of the bus, and about 1 µs a binding for the map and the ease. 100 µs is two and a half times the worst of that, far enough above the run-to-run noise (about 10 µs) not to fail by chance, and well below what a real mistake costs (building every per-LED term again each frame: about 170 µs). `uv run pytest -m perf -q` is otherwise no slower than its baseline.
- **The old UI and every look without a binding behave exactly as before.** The old UI's effect deck (`ZoneManager.classic_layer`, `set_classic_effect`) and its `/config`, `/state/*` and `/devices/*` routes aren't touched. A classic effect still gets the DJ's beat through `to_beat_context`. A look with no binding is stored byte for byte as today and draws bit for bit what it draws today, with one exception that ruling 12 owns: a rate edited while its look runs keeps its place instead of jumping.
- **Errors**, as the app already answers them: a body the contract refuses is FastAPI's 422; a look the engine can't run is a 400 with one sentence (`LookError` through `answers()`). Saved data is read leniently: a saved binding the app wouldn't write is clamped or dropped, never a reason to skip a look, fail a start or refuse a restore.
- **The cut.** This slice is the bus and its six signals, `ctx.signals` from it, the catalogue with `usedBy`, `GET /signals`, the `signals` channel, bindings in the model and the contract, the per-frame value, and the names in `contract.ts`. **Deferred**, and said so wherever it would otherwise be expected: Music Assistant and Home Assistant, their signals, strings and booleans as values, a signal that goes stale and its ease to neutral, stored samples and interpolation (later M7 slices); a trigger's `usedBy`; the five event rates as bindable (ruling 3); the web app's Signals card (F6), its editor for a binding (F8), `web/src/api/ws-messages.ts` and everything else under `web/` that the compiler doesn't name.
- **The repo is public.** No LAN addresses, MACs, SSIDs, real light or room names, light model names, the home's location or AI model names in code, tests, commits, the PR or this plan. Fixtures use made-up ids (`test-lamp`, `lamp`, the zones `home`, `a` and `b`), a made-up place (the perf test's `Location("Test", 12.5, -40.25)`) and `127.0.0.1`. This slice needs no other address; Task 10's check allows the ones slice 1's did (the wildcard `0.0.0.0`, the protocol defaults `255.255.255.255` and `239.255.255.250`, `239.255.255.251`, and the documentation ranges `192.0.2.0/24` and `198.51.100.0/24`) and counts anything else. A name the code needs is read at run time from the seed (`seed_lights()`), never typed.
- **No real light is ever reached.** Tests use the fakes (`FakeLight`, `FakeRoutes`, `runtime_fakes`). The only run of the app is Task 8's, in a loopback-only namespace with simulated backends. No task touches a light, the deployed `dj-ledfx-app-1`, docker's state, UFW, port 8080, UDP 4002 or 50001 outside a namespace. Nobody starts, stops or rebuilds the deployed container. `--demo` is not lamp-safe (it only skips Pro DJ Link) and the `run-demo` skill uses it: never use either.
- **`uv` only**, never pip: `uv sync --extra web` once, then `uv run …`.
- **The gate each task runs before its commit:** `uv run ruff check .` clean, `uv run ruff format --check .` with no findings, `uv run mypy src/` no worse than the baseline, and `uv run pytest -q` green, each against the baselines Before Task 1 measures on that day's master. During a task run only its own test files; run the full gate once, before the commit. Use `uv run ruff format` and `uv run ruff check --fix` only on the files the task touched. A task that changes a route, a contract model or a route's docstring (the docstring is the route's OpenAPI description) runs `(cd web && npm run api:types)` in the same commit, then `(cd web && npx tsc -b && npm test && npm run lint)` and `uv run pytest tests/web/test_openapi_types.py -q`.
- **Commits:** one per task, the message starting `M7: `, with no attribution trailer of any kind. No stacked branches. Never a bare `git stash`.

## Spec Rulings

Where the specs leave a choice, this plan makes it. Each says why, and what changes if it's wrong. The first three are the owner's to look at; the third was found while planning.

1. **A binding changes neither `needs` nor `uses`.** A bound look never waits for its signal's input. Bound to the sun's elevation in a home with no location it starts, draws and rests at its setting's own value, where a look that *needs* the sun waits dark. Its card goes on saying what its effects read; what follows what is in the look's own bindings and, while it runs, in `usedBy`. *Why:* the spec's sentence. Waiting is for a look with nothing to draw without its input, and a binding always has its resting value. *If wrong:* `ZoneRuntime._missing` also asks each binding's signal for its source: one function and its tests, and nothing saved changes.
2. **A signal the catalogue doesn't list is accepted, and its binding rests.** A look bound to `loudness` saves and runs today, and rests until a later slice feeds that name. So does a misspelt name: nothing says so until F8's editor offers the catalogue's names. *Why:* the spec's sentence ("catalogues differ between homes and versions and a look must stay editable where its input is missing"): a look made where Music Assistant is linked must open, save and run where it isn't. *If wrong:* `validate_look` is given the bus's names and answers a 400 for one it doesn't know, on the way in only; a saved look still isn't refused.
3. **Five settings stop saying `bindable`, until their effects keep each event's birth.** `embers.per_lamp`, `rain_storm.drops_per_lamp`, `rain_storm.strikes_per_min`, `ripples.drops_per_min` and `fountain.rate`. Master marks 38 settings bindable; 33 stay (Task 3 lists them). *Why:* these five lay their events (an ember, a drop, a strike) on a grid of `usual / rate` over the clock's whole time, so a rate that moves at all lays every event again. Measured on the seeded home's LEDs at a real clock's time, with the rate moving a thousandth of its range a frame: 41% to 72% of the LEDs changed from one frame to the next for the embers, the rain and the ripples; the storm's strikes came and went on single frames; `fountain.rate` is capped by the particle room in the built-in look and uses the same grid below the cap. A setting that says it binds and flickers when bound is worse than one that doesn't say it. Nobody loses a binding: until this slice no look could hold one. *If wrong:* each gets its `bindable=True` back, a line each, and flickers when bound until the follow-up (the PR lists it: events that keep their birth).
4. **The six signals** are the spec's table, in its order, and the catalogue's order is the order the bus was fed. `bpm`'s range is the clock's own bounds (`MIN_BPM`, `MAX_BPM`). `beat.dj` is fed with no spec: effects read it as today, the catalogue and the channel don't carry it, and `SignalView.number` answers None for it, so a binding to it rests. *If wrong:* a spec is one line in `signals/bus.py`.
5. **This slice's bus reads each signal by a function of the moment and keeps no samples.** `SignalBus.add(read, *specs)` takes a function of the frame's moment, and `at(t)` calls each. The tempo is exact at the frame's own moment (the clock's position at `t`, which is now plus the look-ahead). The sun and the evening are M6's providers, which read the home's place at most once a second and answer for now: up to a second and the look-ahead behind, about 0.004° of sun. Engine §7.3's "timestamped values" with "interpolating between samples", and its ease to neutral, arrive with the first input that pushes samples and can go stale (music); the web spec says "None of the six goes stale." The catalogue and the channel read the bus now; a frame reads it at its own moment. *Why:* nothing here needs a stored sample, and a clock read at `t` is better than two samples of it. *If wrong:* `publish(name, value, t)` and a two-sample read go behind the same `at(t)`; no caller changes.
6. **`time.evening` has no value while the home has no location.** `Evening()` answers None then (today 0.0) and the bus carries no `time.evening`; a look still reads its neutral, 0 (`signals.get(EVENING)`). With a location the bus carries the amount, 0 included (today only above 0). *Why:* the table's last column; a binding must rest then, not follow a made-up 0. *If wrong:* the feed sends 0.0 for None: one line.
7. **`usedBy`, as the server works it out.** One entry a zone, the oldest start first. `binding` when a visible streamed layer has a setting bound to that name (a hidden layer isn't drawn, so its binding doesn't count); else `evening`; else `look` by the signal's `source`, which is never `clock`. `lookId` is null when the look store doesn't hold the running look's id (a draft), as `_stopped` already tells the two apart. A zone waiting for an input is listed: its look uses the signal the moment it can. A crashed zone, or one whose saved look can't be read, isn't: nothing of it is drawn. During a transition it's the new look. *If wrong:* `ZoneManager.running_looks()` is one comprehension.
8. **The channel.** `on` must be true or false (an `error` otherwise, as `subscribe_fx` answers). `names` absent or null is every signal; a list is those of the catalogue it names, in the catalogue's order; an empty list, or only names the catalogue doesn't list, is acked with `names: []` and sent nothing. What was asked is matched against the catalogue at every send, so a signal that joins later reaches a session that asked for all. A new `subscribe_signals` replaces the last. A message goes out every tenth of a second whether or not a value moved, with the catalogue's values (rounded to `decimals`, null for none). There is no frame-protocol condition: unlike `fx`, it pairs with no frame. *If wrong:* each is a line in `_handle_command` or `signals_message`.
9. **The value, where the spec leaves a choice.** The moment is the frame's own (`ctx.t`), and the step between two frames is the difference of their moments, never below 0: the ease is the same at any frame rate and through a skipped frame. The eased value is kept as a fraction and a whole-number setting is given `floor(v + 0.5)`, so a slow ease passes through each whole number once. A value "isn't a number" when it is a bool, a string, NaN or infinite. While a zone waits (dark) nothing is stepped, and the first frame it then draws takes the whole wait as its step. *If wrong:* each is a line in `zones/bindings.py`.
10. **The bounds, by the app's two conventions.** The 422 is the look body's own: `contract.Binding` states its bounds and FastAPI answers as it does for a layer's opacity (its list, no sentence of ours); no page shows it before F8's editor, whose controls keep inside them. The 400 is one sentence from `validate_look`, like a setting's own value. Every look on its way in (saved, started or previewed as a draft, an overlay) passes `validate_look`. Every look read from what's saved (the look store, a running zone's saved assignment, so a restore too) passes `fit_bindings` instead: it clamps `outMin` and `outMax` into the setting's range and drops a binding on a setting that doesn't bind. The runtime trusts neither: it follows only a `ParamSettings` effect's setting that says `bindable`, and leaves any other binding resting. *If wrong (the 422 should be a sentence):* `look_in` checks by hand and raises `HTTPException(422, detail=…)`.
11. **The cheap path.** `ParamSettings.follow(key, value)` writes one value with no check and no `_prepare()`, and drops the per-LED cache only for a setting its class says it reads per LED (`_per_leds_reads`: `calm_m` in `focus_field`, `warmth` in `sunset_gradient` and so in `home_sunset`). *Why:* the frame budget above. The value needs no check: `u` is clamped, and `outMin` and `outMax` are inside the setting's range by ruling 10. No `_prepare` override derives anything from a setting that binds (they derive colours; `ripples` resets a cache for the rate ruling 3 takes out). *If wrong (a later bindable setting is read per LED, or in `_prepare`, and not declared):* Task 3's test draws every bindable setting, followed after a frame, against a fresh effect, and fails.
12. **A rate keeps its place.** The eight bindable settings that multiply a clock (`aurora_curtains.speed`, `lava_plasma.speed`, `fireflies.speed`, `vortex.turns_per_bar`, and `hold_s` and `move_s` of `spotlights` and `wisp`) go through `ParamSettings._paced`, which hands the effect a clock that keeps `rate × clock` continuous when the rate moves. *Why:* a million seconds into a clock, a rate that moves a thousandth of its range moves `t × rate` by whole cycles. Measured, with the rate moving that much a frame: 13% to 91% of the LEDs changed from one frame to the next; paced, 0.0% to 0.3% more than the same look at rest. The design's own example is one of these (Fireflies' speed follows loudness) and engine §7.5's is another (Aurora's speed). Until a rate moves, `_paced` returns the clock it was given, so every look draws bit for bit what it draws today. It also ends the jump when a rate's slider moves while its look runs, which `update_look`'s docstring already promises ("a chase keeps its position while a slider moves"). *If wrong:* the six call sites go back to their own clock, and the eight join ruling 3's five.
13. **An edit while a look runs.** `update_look` with the same layers: a binding that was there goes on from where it was, with its new map, smoothing and resting value; a new binding starts from the value the setting was drawn with and eases with its smoothing; a removed one lets go at once, to the setting's own value. A change of layout compiles the look again and it starts on its targets, as a start does. *Why:* F8's editor sends the whole look on every change, and a slider elsewhere on the layer mustn't restart an ease. *If wrong (a removed binding should ease out):* its state is kept for one more ease; the contract doesn't change.
14. **A twin and a replaced look go on following.** `twin()` copies each bound setting's value and moment and each effect's pace, and a replaced look is stepped by the frame that draws it. *Why:* the twin's own promise, "so the taken lights don't jump".
15. **`unit` and `decimals` are served as the look schema's optional keys are:** present, and null where there is none (`unit` for four of the six). The generated type reads `unit?: string | null`. *Why:* it is how `SettingSchema.unit`, `min` and `max` are served already, and nothing in `web/` drops a null. *If wrong:* a serializer on `contract.Signal` leaves the two keys out (`response_model_exclude_none` can't: a signal's `value` must stay null).
16. **The contract's `value` is the spec's union from the start** (`number | string | boolean | null`), though this slice sends numbers and null. *Why:* the music and Home Assistant slices then change no type a page reads. *If wrong:* one annotation.
17. **The web's names move in the task that serves them, and only what the compiler forces changes.** `Signal` and `/api/signals` are pending names on master, so `tsc -b` fails in the commit that regenerates the types (Task 6), with or without F6. That commit moves the names onto the generated contract, moves the mock's `/api/signals` route into a group of its own listed exactly where the pending group is (so every scenario, `?protocol=1` and F6's `?served` answer as before), gives a fixture the served shape where it has the old one, and gives a read of a key that can now be null its fallback. Nothing else of the web app's changes: the channel's types in `ws-messages.ts` stay hand-written and F6's, and `?served` goes on hiding signals until the web app says otherwise. *Why:* the engine's PR shouldn't decide what a web page shows, or record a web screenshot again. *If wrong (slice 2 should also make `?served` serve signals):* F6's own list for that is its Task 18's "If slice 2 is on master too" (Step 3).

## Review Focus

The five kinds of input most likely to break this slice. Each has its tests in the task that owns it; a reviewer checks they are there and bite.

1. **Saved data the app wouldn't write.** A binding that isn't an object; one with a number missing, NaN or infinite, an empty or 65-character signal, `inMin` equal to `inMax`, an unknown curve, a smoothing of −5 or 99999; an `outMax` past the setting's range; a binding on a setting that doesn't bind or that the effect doesn't have. In the look store and in a running zone's saved assignment (Task 2). A binding the running effect can't follow (Task 4).
2. **A signal with no value, of the wrong kind, or not listed.** None, NaN, a bool, a string, a name nobody feeds, `beat.dj` (Tasks 1 and 4). The home's location cleared and set while a bound look runs (Task 8). Null, never 0, in the catalogue and on the channel (Tasks 6 and 7).
3. **A value that moves every frame, at a real clock's time.** A rate that moves a thousandth of its range each frame a million seconds in, and a setting read per LED (Task 3). A whole-number setting through a slow ease; the same ease at 60 and at 30 frames a second and through a skipped frame; every bindable setting bound at once, inside the budget (Task 4).
4. **State carried from one runtime, look or frame to the next.** A twin taken mid-ease and after a rate moved; a replaced look through its transition; an edit that adds, changes or removes a binding while the look runs; a recompile; a zone that waits, then draws (Task 4). A zone that waits, crashes, stops or comes back from a restart, in `usedBy` (Task 5, and Task 8's second pass).
5. **A session, and where the two repos' halves meet.** `subscribe_signals` on, off, on again, with new names, with none, with `on` missing; a session that never asked; a socket that closes (Task 7). `contract.ts` with and without F6 on master, at Task 6 and again after Task 10's rebase.

## File Structure

| File | Responsibility |
|---|---|
| `src/dj_ledfx/signals/__init__.py`, `signals/bus.py` (new) | `SignalSpec`, `SignalBus`, `home_signals`: the six signals and the engine's own `beat.dj` |
| `src/dj_ledfx/signals/catalogue.py` (new) | `RunningLook`, `SignalUse`, `used_by`: which running zones use a signal, and how |
| `src/dj_ledfx/zones/bindings.py` (new) | The map, the ease, and a bound setting's state from frame to frame |
| `src/dj_ledfx/web/router_signals.py` (new) | `GET /signals` |

Modified, task by task: `effects/context.py` (1), `home/sun.py` (1), `zones/runtime.py` (1, 4), `zones/manager.py` (1, 2, 5), `looks/model.py` (2), `looks/store.py` (2), `effects/params.py` (2, its comment), `web/contract.py` (2, 6), `effects/base.py` (3), `effects/aurora_curtains.py`, `lava_plasma.py`, `fireflies.py`, `vortex.py`, `spotlights.py`, `wisp.py`, `focus_field.py`, `sunset_gradient.py`, `embers.py`, `rain_storm.py`, `ripples.py`, `fountain.py` (3), `web/app.py` (6), `web/state.py` (7), `web/ws.py` (7), `web/src/api/generated/`, `contract.ts`, `contract.test.ts` (2, 6), `web/src/api/mocks/` (6, only what the compiler names). `main.py` and `create_app` don't change: the zone manager makes the bus from the clock, the sun and the evening it is already given, and the web reads it from the zone manager. Test helpers: `tests/runtime_fakes.py` (4), `tests/api_home.py` (6).

New test files: `tests/signals/__init__.py`, `tests/signals/test_bus.py`, `tests/signals/test_catalogue.py`, `tests/effects/test_follow.py`, `tests/zones/test_bindings.py`, `tests/zones/test_runtime_bindings.py`, `tests/zones/test_manager_signals.py`, `tests/web/test_signals_api.py`, `tests/web/test_ws_signals.py`.

## Before Task 1

- [ ] **Step 1: The worktree.**

```bash
git -C /home/anirudhlath/code/private/dj-ledfx fetch origin
git -C /home/anirudhlath/code/private/dj-ledfx worktree add -b feature/m7-slice-2-signals-bindings ~/code/.worktrees/dj-ledfx/m7-slice-2 origin/master
W=~/code/.worktrees/dj-ledfx/m7-slice-2; cd "$W"
test -f docs/superpowers/plans/2026-12-07-m7-slice-2-signals-bindings.md && test -f src/dj_ledfx/web/router_settings.py && grep -c "Served since engine M7 slice 1" web/src/api/contract.ts
```

Expected: no error and a count of 1. `web/router_settings.py` and that section are slice 1's alone. If either is missing, slice 1 hasn't merged: stop and say so.

- [ ] **Step 2: Dependencies.** `uv sync --extra web` and `(cd web && npm ci)`.

- [ ] **Step 3: Baselines**, on this day's master:

```bash
uv run pytest -q 2>&1 | tail -1 | tee /tmp/m7s2-baseline-tests.txt
uv run ruff check . && uv run ruff format --check .
uv run mypy src/ 2>&1 | tee /tmp/m7s2-baseline-mypy.txt | tail -1
uv run pytest -m perf -q 2>&1 | tail -1 | tee /tmp/m7s2-baseline-perf.txt
(cd web && npm run api:check)
unshare -rn true && echo "namespaces: ok"
grep -c "'/api/signals'" web/src/api/contract.ts; grep -c "export function asServed" web/src/api/mocks/scenarios.ts
```

Expected: every test passing (the count is slice 1's; whatever it reads on the day is the baseline), ruff clean, mypy's last line (the baseline), the perf tests green, `api:check` clean, `namespaces: ok` (Task 8 needs an unprivileged network namespace; if it fails, say so before Task 8). The last line says which case Task 6 meets: `/api/signals` is still in `contract.ts` (at least 1), and `asServed` counts 0 when F6 isn't on master and 1 when it is. Note which.

---

### Task 1: The signal bus, and `ctx.signals` from it

**Files:**
- Create: `src/dj_ledfx/signals/__init__.py`, `src/dj_ledfx/signals/bus.py`, `tests/signals/__init__.py`, `tests/signals/test_bus.py`
- Modify: `src/dj_ledfx/effects/context.py`, `src/dj_ledfx/home/sun.py`, `src/dj_ledfx/zones/runtime.py`, `src/dj_ledfx/zones/manager.py`
- Test: `tests/signals/test_bus.py`, `tests/effects/test_context.py`, `tests/effects/test_strobe.py`, `tests/home/test_sun.py`, `tests/zones/test_runtime.py`, `tests/zones/test_manager_lifecycle.py`

**Interfaces:**
- Consumes: `beat_and_bar` (`tempo/timeline.py`); `TempoClock.position_at`, `.bpm`, `.source`, `.stale`; `MIN_BPM`, `MAX_BPM` (`tempo/model.py`); `SunPoint`, `Evening` (`home/sun.py`); `FixedSun`, `AT_DUSK` (`tests/sun_fakes.py`); `FakeTime`, `tempo_clock`, `play` (`tests/tempo_fakes.py`); `make_home` (`tests/zones/conftest.py`).
- Produces:
  - `effects/context.py`: `BEAT_PHASE = "beat.phase"`, `BAR_PHASE = "bar.phase"` and `BPM = "bpm"` beside the four names there. `SignalView(values=None, listed: Collection[str] | None = None)` keeps `get(name, default=0.0)` and gains `number(name) -> float | None`: the value when the name is listed (`listed=None`: every name is) and the value is an int or a float that is finite and not a bool; else None. `render_context(clock, t, dt, signals: SignalView = NO_SIGNALS, *, elapsed_s=0.0)` reads the tempo's fields from the clock as today and carries `signals` as given. `_signals`, `_home_signals` and `_DJ_SIGNALS` go. `to_beat_context` doesn't change.
  - `signals/bus.py`:
    - `SignalSource = Literal["tempo", "music", "home-assistant", "sun", "clock"]`.
    - `@dataclass(frozen=True) class SignalSpec`: `name: str`, `source: SignalSource`, `low: float`, `high: float`, `unit: str | None = None`, `decimals: int = 2`.
    - `Feed = Callable[[float], Mapping[str, float]]`: what a source says at a moment. A name it leaves out has no value.
    - `class SignalBus`: `add(read: Feed, *specs: SignalSpec) -> None` (a feed may say a name it gives no spec: it reaches the frames and isn't listed); `at(t) -> SignalView` (every fed value, `listed` the catalogue's names); `catalogue() -> tuple[SignalSpec, ...]` (in the order added); `values(t) -> dict[str, float | None]` (the catalogue's names in order, each rounded to its `decimals`; None for no value or one `number` refuses; never clamped).
    - `TEMPO_SIGNALS`, `SUN_SIGNALS`, `CLOCK_SIGNALS`, the six specs:

      | name | source | low–high | unit | decimals |
      |---|---|---|---|---|
      | `beat.phase` | `tempo` | 0–1 | | 2 |
      | `bar.phase` | `tempo` | 0–1 | | 2 |
      | `bpm` | `tempo` | `MIN_BPM`–`MAX_BPM` (30–300) | | 1 |
      | `sun.elevation` | `sun` | −90–90 | `°` | 1 |
      | `sun.azimuth` | `sun` | 0–360 | `°` | 0 |
      | `time.evening` | `clock` | 0–1 | | 2 |

    - `home_signals(clock, sun: Callable[[], SunPoint | None] | None = None, evening: Callable[[], float | None] | None = None) -> SignalBus`, three feeds in this order. The tempo: `beat.phase` and `bar.phase` from `beat_and_bar(clock.position_at(t))`, `bpm` from `clock.bpm`, and `DJ_BEAT: 1.0` with no spec while `clock.source == "prodjlink" and not clock.stale` (left out otherwise). The sun: `sun.elevation` and `sun.azimuth` from the `SunPoint`, nothing while there is none. The evening: `time.evening` while `evening()` isn't None, 0.0 included.
  - `home/sun.py`: `Evening.__call__() -> float | None`: None while the home has no location (ruling 6).
  - `zones/runtime.py`: `RuntimeEnv.evening: Callable[[], float | None] = lambda: None`. New `RuntimeEnv.signals: Callable[[float], SignalView] | None = None`; with None the runtime makes a bus of its own, `home_signals(env.clock, env.sun, env.evening).at`, so a runtime a test builds with `evening=` or `sun=` still gets them. `RuntimeEnv.sun` stays, for waiting. `ZoneRuntime.tick` reads the signals once, at the frame's `target` (the moment the frame is shown), and no longer reads the evening itself.
  - `zones/manager.py`: `ZoneManager.signals: SignalBus`, made in `__init__` as `home_signals(clock, sun, evening)`; the `RuntimeEnv` it builds gets `signals=self.signals.at`, so every zone, twin and preview reads the home's one bus. Its `evening` parameter becomes `Callable[[], float | None]` with the default `lambda: None`.

- [ ] **Step 1: Write the failing tests:**
  - `tests/signals/test_bus.py`:
    - `test_the_catalogue_lists_the_six_in_order`: `home_signals(clock).catalogue()` is the table above, row for row.
    - `test_the_tempo_is_read_at_the_frames_own_moment`: an internal clock at 120 BPM: `at(t)` and `at(t + 0.25)` differ by half a beat in `beat.phase`, each equal to `beat_and_bar(clock.position_at(…))`'s; `get(BPM) == 120.0`.
    - `test_a_djs_beat_is_carried_and_not_listed`: with a fresh Pro DJ Link lock, `at(t).get(DJ_BEAT) == 1.0`, `at(t).number(DJ_BEAT) is None`, and `DJ_BEAT` is in neither `catalogue()` nor `values(t)`; with the lock stale, and with the internal clock, `get(DJ_BEAT) == 0.0`.
    - `test_the_sun_is_carried_while_there_is_one`: `sun=FixedSun(AT_DUSK)`: `number(SUN_ELEVATION) == 2.0` and `number(SUN_AZIMUTH) == 270.0`; with no sun `number(SUN_ELEVATION) is None` and `get(SUN_ELEVATION, 12.0) == 12.0`.
    - `test_the_evening_is_carried_while_the_home_has_a_location`: `evening=lambda: 0.0`: `number(EVENING) == 0.0` and `values(t)[EVENING] == 0.0`; `evening=lambda: None`: `number(EVENING) is None`, `get(EVENING) == 0.0` and `values(t)[EVENING] is None`.
    - `test_values_are_rounded_for_the_page_and_none_for_no_value`: a bus fed `bpm` 121.84, `time.evening` 0.6249 and `sun.azimuth` 268.4 gives 121.8, 0.62 and 268.0; a spec nobody feeds, and one fed NaN, give None.
    - `test_a_frame_reads_unrounded_values`: the same bus's `at(t).get("bpm") == 121.84`.
    - `test_a_later_feed_joins_the_catalogue`: after `bus.add(lambda t: {"loudness": 0.5}, SignalSpec("loudness", "music", 0.0, 1.0))` the catalogue has seven, the new one last, and `at(t).number("loudness") == 0.5`.
  - `tests/effects/test_context.py`: `test_a_dj_s_beat_is_signalled_to_the_looks`, `test_the_evening_is_signalled_to_the_looks`, `test_a_frame_carries_the_suns_signals_while_there_is_one` and `test_a_pro_dj_link_lock_with_no_dj_signals_no_dj` go: their cases are the bus's above. In their place: `test_a_frame_carries_the_view_it_is_given` (`render_context(clock, t, dt, view).signals is view`; with none given it is `NO_SIGNALS`) and `test_number_is_a_listed_finite_number_or_none`, parametrized: 0.5 → 0.5; 3 → 3.0; True, `"on"`, NaN, infinity and a name that isn't there → None; `SignalView({"x": 0.5}, listed=())` → None; `listed=("x",)` → 0.5. The file's other `render_context` calls lose their `evening` and `sun` arguments.
  - `tests/home/test_sun.py`: `test_evening_reads_the_homes_location_once_a_second` expects None, not 0.0, while there is no location.
  - `tests/effects/test_strobe.py`, `tests/zones/test_runtime.py`: a `render_context` call whose effect reads the DJ's beat passes `home_signals(clock).at(t)`.
  - `tests/zones/test_runtime.py`: `test_a_frames_signals_are_read_at_its_own_moment` (an env with `signals=` a recorder: one `tick(now)` calls it once, with the frame's target, `now` plus the look-ahead, and the look is drawn with the view it returned); `test_a_runtime_given_no_signals_makes_its_own_bus` (`runtime_of(look, evening=lambda: 0.5)` draws with `ctx.signals.get(EVENING) == 0.5`).
  - `tests/zones/test_manager_lifecycle.py`: `test_the_manager_owns_the_homes_one_bus`: `make_home(evening=lambda: 0.5, sun=FixedSun(AT_DUSK))`: `manager.signals.values(now)` reads `time.evening` 0.5, `sun.elevation` 2.0 and `sun.azimuth` 270.0; a feed added to `manager.signals` afterwards (a made-up `probe`) is in the view two running zones' next frames are drawn with (a field made for the test draws `ctx.signals.get("probe")`).

- [ ] **Step 2: Run them to see them fail:** `uv run pytest tests/signals tests/effects/test_context.py tests/home/test_sun.py tests/zones/test_runtime.py tests/zones/test_manager_lifecycle.py -q`. Expected: FAIL. There is no `dj_ledfx.signals`, and `render_context` takes no view.

- [ ] **Step 3: Implement.** The tempo's feed calls `beat_and_bar` once for both phases; `render_context` goes on reading the clock itself for the frame's own beat fields (the same numbers, from the same clock at the same `t`). `SignalBus.at` merges the feeds' answers in the order added into one dict and makes one `SignalView` with the catalogue's names (a frozenset `add` keeps). No guard for a feed that raises: the clock, the sun and the evening are read outside the render's `try` today and stay there; a later feed that can fail guards itself. `_follow_inputs` and `_missing` go on reading `env.sun`. `SignalView`'s docstring ("Until M7 there are four…") says what there is now.

- [ ] **Step 4: Run the Step 2 command**, then `uv run pytest tests/effects tests/zones -q` and `uv run pytest -m perf -q`. Expected: all pass (a frame's view costs about 5 µs).

- [ ] **Gate and commit:** the gate, then `git add -A src tests && git commit -m "M7: a signal bus, read at each frame's own moment"`.

### Task 2: Bindings in the contract and the model

**Files:**
- Modify: `src/dj_ledfx/looks/model.py`, `src/dj_ledfx/looks/store.py`, `src/dj_ledfx/zones/manager.py`, `src/dj_ledfx/web/contract.py`, `src/dj_ledfx/effects/params.py` (a comment), `web/src/api/generated/`, `web/src/api/contract.ts`, `web/src/api/contract.test.ts`
- Test: `tests/looks/test_model.py`, `tests/looks/test_store.py`, `tests/zones/test_manager_lifecycle.py`, `tests/web/test_looks_api.py`, `tests/web/test_backup_restore_api.py`

**Interfaces:**
- Consumes: `look_from_dict`, `look_to_dict`, `_layer_from_dict`, `_layer_to_dict`, `validate_look`, `make_effect`, `LookError` (`looks/model.py`); `EffectParam.bindable`, `.min`, `.max`; `LookStore.load`; `ZoneManager._resumed`; `contract.look_in`, `look_out`, `ContractModel`, `Finite`; `answers()` (`web/errors.py`: a `LookError` is a 400 with its sentence).
- Produces:
  - `looks/model.py`:
    - `Curve = Literal["linear", "ease"]`, `MAX_SIGNAL_NAME = 64`, `MAX_SMOOTHING_MS = 10_000.0`.
    - `@dataclass(frozen=True, slots=True) class Binding`: `signal: str`, `in_min: float`, `in_max: float`, `out_min: float`, `out_max: float`, `smoothing_ms: float = 0.0`, `curve: Curve = "linear"`.
    - `Layer.bindings: Mapping[str, Binding] = field(default_factory=dict)`, by setting key. `Layer.settings` stays the plain values, so nothing that reads a setting changes.
    - Reading (`_layer_from_dict`): the refusal goes. A setting's `binding` is read by `_binding(data) -> Binding | None` from the contract's keys (`signal`, `inMin`, `inMax`, `outMin`, `outMax`, `smoothingMs`, `curve`), leniently. It is None (the binding dropped, the `value` kept) when `data` isn't a mapping; `signal` isn't a string of 1 to 64 characters; one of the five numbers is missing, not a number, a bool, NaN or infinite; `inMin == inMax`; or `curve` is neither. A `smoothingMs` outside 0–10000 is clamped.
    - Writing (`_layer_to_dict`): a bound setting is `{"value": v, "binding": {…the seven keys…}}`; any other stays `{"value": v}`, so a look with no binding is stored byte for byte as before.
    - `validate_look(look)` gains, after each layer's `make_effect(layer)`, for each of the layer's bindings: `LookError(f"Layer '{layer.name}': {key} can't follow a signal")` when the effect's `parameters()` has no such setting or doesn't mark it `bindable`; then `LookError(f"Layer '{layer.name}': {key} would follow {binding.signal} to {value}, above max {param.max}")`, or `…, below min {param.min}`, for the first of `out_min` and `out_max` outside the setting's range. A map turned round inside the range passes. The signal's name is checked against no catalogue (ruling 2).
    - `fit_bindings(look) -> Look`, for a look read from what's saved: a binding on a setting the layer's effect doesn't have or doesn't mark `bindable` is dropped; `out_min` and `out_max` are clamped into the setting's range; a layer `make_effect` refuses is left as it is (`validate_look`, or the runtime, says why as it always did); the same object comes back when nothing changed.
  - `looks/store.py`: `LookStore.load` passes each look it reads through `fit_bindings`, then `validate_look`.
  - `zones/manager.py`: `ZoneManager._resumed` passes the look it reads through `fit_bindings`.
  - `web/contract.py`: `class Binding(ContractModel)`: `signal: str = Field(min_length=1, max_length=64)`; `in_min`, `in_max`, `out_min`, `out_max: Finite`; `smoothing_ms: float = Field(ge=0, le=10000, allow_inf_nan=False)`; `curve: Literal["linear", "ease"]`; a model validator that refuses `in_min == in_max` ("inMin and inMax must differ"). All seven are required. `SettingValue.binding: Binding | None = None`. `look_in` already hands `look_from_dict` the keys `_binding` reads; `look_out` serves a bound setting's binding, and null for any other.

- [ ] **Step 1: Write the failing tests** (a `color_carousel` layer named `Glow`: its `level` is 0–1 and binds, its `turn_s` doesn't):
  - `tests/looks/test_model.py`:
    - `test_a_binding_is_read_and_written_back`: `"level": {"value": 0.9, "binding": {"signal": "bpm", "inMin": 30, "inMax": 300, "outMin": 0.1, "outMax": 1.0, "smoothingMs": 250, "curve": "ease"}}` reads as `settings["level"] == 0.9` and `bindings["level"] == Binding("bpm", 30.0, 300.0, 0.1, 1.0, 250.0, "ease")`; `look_to_dict` writes the seven keys back; `look_from_dict(look_to_dict(look)) == look`.
    - `test_a_look_with_no_binding_is_stored_as_before`: every setting `look_to_dict` writes is exactly `{"value": v}`.
    - `test_a_saved_binding_that_cant_be_read_is_dropped`, parametrized: the binding `"bpm"` (not a mapping); `signal` `""`, 65 characters, 5; `inMin` missing, `"1"`, True, NaN, infinity; `outMax` missing; `smoothingMs` missing or `"fast"`; `inMin == inMax`; `curve` `"cubic"` or missing. Each time the setting keeps its `value`, the layer has no binding and nothing raises.
    - `test_a_saved_smoothing_is_clamped`: −5 → 0.0; 99999 → 10000.0.
    - `test_a_binding_on_a_setting_that_doesnt_bind_is_refused`: bound `turn_s`: `validate_look` raises `LookError`, "Layer 'Glow': turn_s can't follow a signal".
    - `test_a_bindings_out_range_must_be_inside_the_settings_own`: `outMax` 1.5: "Layer 'Glow': level would follow bpm to 1.5, above max 1.0"; `outMin` −0.1: "…to -0.1, below min 0.0"; `outMin` 1.0 with `outMax` 0.2 passes.
    - `test_a_signal_the_catalogue_doesnt_list_is_accepted`: bound to `loudness`: `validate_look` passes.
    - `test_fit_bindings_clamps_and_drops`: `outMin` −0.5 and `outMax` 1.5 on `level` come back 0.0 and 1.0; a binding on `turn_s` is dropped and its `value` kept; a layer of a kind nobody registered comes back as it was; a look with nothing to fit is the same object.
    - In `test_looks_m1_cannot_run_are_refused_with_the_reason`, the case that expects "M7" for a binding goes.
  - `tests/looks/test_store.py`: `test_a_bound_look_round_trips` (saved, then read by a new `LookStore` on the same database: equal); `test_a_saved_look_is_never_refused_for_its_binding` (rows written straight to the table with `outMax` 1.5, with a binding on `turn_s`, and with a binding that isn't a mapping: all three load; the first has `out_max == 1.0`, the others no binding and their `value`).
  - `tests/zones/test_manager_lifecycle.py`: `test_a_resumed_look_keeps_its_binding_clamped` (a saved assignment whose look has `outMax` 1.5: after `resume()` the zone runs and its runtime's look has `out_max == 1.0`; one whose binding can't be read runs unbound); `test_a_draft_with_a_binding_it_cant_take_isnt_started` (`start` with a draft bound on `turn_s` raises `LookError`, and nothing runs).
  - `tests/web/test_looks_api.py`:
    - `test_a_look_is_saved_and_served_with_its_binding`: `POST /api/looks` → 201; it and `GET /api/looks/{id}` serve `settings.level` as `{"value": 0.9, "binding": {…as sent…}}`, and an unbound setting as `{"value": …, "binding": None}`.
    - `test_a_bindings_bounds_are_a_422`, parametrized: `signal` `""` and 65 characters; `inMin` `"x"`; `outMax` as the bare JSON token `Infinity`; `inMin == inMax`; `smoothingMs` −1 and 10001; `curve` `"cubic"`; a key missing. Each a 422, and nothing is saved.
    - `test_a_binding_the_setting_cant_take_is_a_400_with_the_reason`: on `turn_s`: 400 with `detail` "Layer 'Glow': turn_s can't follow a signal"; `outMax` 1.5: 400, "Layer 'Glow': level would follow bpm to 1.5, above max 1.0". The same from `PUT /api/looks/{id}` and from `POST /api/zones/{id}/start` with the look as a draft.
  - `tests/web/test_backup_restore_api.py` (slice 1's): `test_a_bound_look_survives_a_backup_and_its_restore` (`GET /api/backup`, then `POST /api/backup/restore` with that body: the look is served with its binding as before); `test_a_restored_binding_is_fitted_never_refused` (the same file with the binding's `outMax` edited to 1.5: the restore is a 200 and the look is served with `outMax` 1.0).

- [ ] **Step 2: Run them to see them fail:** `uv run pytest tests/looks tests/zones/test_manager_lifecycle.py tests/web/test_looks_api.py tests/web/test_backup_restore_api.py -q`. Expected: FAIL. A binding is refused ("bindings arrive in M7").

- [ ] **Step 3: Implement.** The comments that promise this ("bindings arrive in M7", in `effects/params.py` and `web/contract.py`) say it is here. `Layer`'s equality now covers its bindings; Task 4's `update_look` leans on that.

- [ ] **Step 4: Run the Step 2 command.** Expected: all pass.

- [ ] **Step 5: Regenerate the types.** `(cd web && npm run api:types)`. In `contract.ts`, after slice 1's "Served since engine M7 slice 1" section and before the pending one, start `// ── Served since engine M7 slice 2 (signals, bindings) ──…` with `export type Binding = Schemas['Binding']` and a one-line doc comment. In `contract.test.ts` add `it("serves engine M7 slice 2's signals and bindings", …)`: `'Binding'` extends `keyof components['schemas']`. Task 6 adds to both. Nothing in the web app has a hand-written `Binding`, so `(cd web && npx tsc -b && npm test && npm run lint)` is green as it stands.

- [ ] **Gate and commit:** the gate and `uv run pytest tests/web/test_openapi_types.py -q`, then `git add -A src tests web/src/api && git commit -m "M7: a look's binding is read, checked, saved and served"`.

### Task 3: A setting followed cheaply, a rate that keeps its place, and what binds

**Files:**
- Create: `tests/effects/test_follow.py`
- Modify: under `src/dj_ledfx/effects/`: `base.py`, `aurora_curtains.py`, `lava_plasma.py`, `fireflies.py`, `vortex.py`, `spotlights.py`, `wisp.py`, `focus_field.py`, `sunset_gradient.py`, `embers.py`, `rain_storm.py`, `ripples.py`, `fountain.py`
- Test: `tests/effects/test_follow.py`, `tests/effects/test_rain_storm.py`, and any test that says one of the five binds

**Interfaces:**
- Consumes: `ParamSettings` (`_values`, `_kept_for`, `_per_leds`, `_apply_params`, `_prepare`; `effects/base.py`); `EffectParam`; `FieldEffect.render(ctx, leds)`; `ParticleEffect.place(leds)`, `.step(ctx)`, `.sample(ctx, leds)`; `seeded_ledset()` (`tests/map_home.py`); `tempo_ctx` (`tests/conftest.py`).
- Produces, on `ParamSettings`:
  - `_per_leds_reads: ClassVar[frozenset[str]] = frozenset()`: the settings a class's `_per_leds` build reads. `focus_field`: `{"calm_m"}`. `sunset_gradient`: `{"warmth"}`, which `home_sunset` inherits.
  - `follow(self, key: str, value: float) -> None`, for a bound setting, every frame: it writes `self._values[key]` when the value differs, and sets `self._kept_for = None` only when `key in self._per_leds_reads`. No check and no `_prepare()` (ruling 11).
  - `_paced`, an effect's clock for a rate that may move (ruling 12). Until the rate moves it returns the clock it was given; after, `rate × clock` stays continuous:

    ```python
    def _paced(self, name: str, rate: float, clock: float) -> float:
        pace = self.__dict__.setdefault("_pace", {})
        last = pace.get(name)
        if last is None:
            pace[name] = (rate, 0.0)
            return clock
        r0, offset = last
        if rate != r0:
            offset += clock * (r0 - rate)
            pace[name] = (rate, offset)
        return clock if offset == 0.0 else clock + offset / rate
    ```

    Every rate it is given has a `min` above 0.
  - `pace() -> dict[str, tuple[float, float]]` (a copy) and `keep_pace(pace) -> None`, for a twin (Task 4). Not `place`: that name is `ParticleEffect`'s.
  - `_apply_params` leaves the pace alone, so a rate edited while its look runs keeps its place too.
  - The six call sites:
    - `aurora_curtains.render`: `t = self._paced("speed", speed, ctx.t)`, used where `ctx.t` multiplied `speed` (the drift, `t * 0.05 * speed`, and the `t * 0.4 * speed` term).
    - `lava_plasma.render`: `flow = self._paced("speed", speed, ctx.t) * speed * _FLOW`.
    - `fireflies.positions`: `wander(u[:, :WANDER_DRAWS], self._paced("speed", speed, ctx.t), speed, low, high)`. The flare keeps `ctx.t`.
    - `vortex.positions`: `turn = 2.0 * math.pi * (u[:, 1] + self._paced("turns_per_bar", speed, bars) * speed)`, `speed` being the setting. The height keeps `bars`.
    - `spotlights.positions` and `wisp.positions`: `clock = self._paced("step", 1.0 / (hold + move), ctx.t) / (hold + move) + spot / count` (`wisp / count` in `wisp`).
  - `bindable=True` leaves `embers.per_lamp`, `rain_storm.drops_per_lamp`, `rain_storm.strikes_per_min`, `ripples.drops_per_min` and `fountain.rate` (ruling 3). Two sentences say a signal can bind `strikes_per_min`: the comment on `rain_storm`'s particle room, and the docstring of `test_the_drops_of_a_crowded_home_stay_as_they_are_whatever_the_lightning_setting`. They now say it will again once a strike keeps its birth. The room itself, and that test, stay.
  - **What binds after this task**, 33 settings on 21 effects: `aurora_curtains` (`speed`, `level`), `beat_bursts` (`per_beat`, the one whole number), `bouncing_ball` (`height_m`), `checker_cubes` (`punch`, `level`), `color_carousel` (`level`), `fireflies` (`speed`), `focus_field` (`calm_m`, `level`), `fountain` (`height_m`), `goodnight` (`level`), `home_sunset` (`level`, `warmth`), `lava_plasma` (`speed`, `level`), `lighthouse_beam` (`level`), `ripples` (`level`), `scanner_plane` (`width`, `level`), `shockwave_shell` (`reach_m`, `level`), `snowfall` (`per_lamp`), `speaker_waves` (`sparkle`, `level`), `spotlights` (`hold_s`, `move_s`), `sunset_gradient` (`level`, `warmth`), `vortex` (`turns_per_bar`), `wisp` (`hold_s`, `move_s`, `level`). Eight of them are rates and go through `_paced`: the six call sites' settings.

- [ ] **Step 1: Write the failing tests**, in `tests/effects/test_follow.py`, on `seeded_ledset()`. A helper `drawn(effect, ctx)` gives a field's `render(ctx, leds)`, or for particles `place(leds)` once, then `step(ctx)` and `sample(ctx, leds)`. Two effects compared are given the same seed.
  - `test_what_binds`: the `(kind, key)` pairs whose `EffectParam` says `bindable`, over every registered effect, are exactly the 33 above, typed out in the test; each is on a `ParamSettings` class and is a float or an int with a `min` and a `max`; the five of ruling 3 aren't among them.
  - `test_a_setting_followed_before_the_first_frame_draws_what_a_fresh_effect_draws`, all 33: `follow(key, v)` on a new effect, `v` three quarters of the way from `min` to `max` (the nearest whole number for `per_beat`), then a frame: equal to the frame of an effect made with that value.
  - `test_a_setting_followed_after_a_frame_draws_what_a_fresh_effect_draws`, the 25 that aren't rates: a frame at the default, `follow(key, v)`, a second frame at the same moment: equal to a fresh effect's with that value at that moment. This is what catches a setting read per LED, or in `_prepare`, and not declared.
  - `test_paced_returns_the_clock_itself_until_its_rate_moves`: `_paced("speed", 0.3, t) == t` exactly for any `t` while the rate stays 0.3; with the rate 0.6 at `t = 100.0`, `0.6 * _paced("speed", 0.6, 100.0) == pytest.approx(30.0)` (where `0.3 × 100` had it), and a second later the product is 0.6 further.
  - `test_a_setting_that_moves_draws_as_steadily_as_one_at_rest`, all 33: 120 frames from `tempo_ctx(2_000_000 + n / 30)` (120 BPM, so a million seconds in and a sixtieth apart), the setting moving a thousandth of its range each frame through `follow` (rounded for `per_beat`, as `Bound` will): the mean share of LEDs whose brightest channel changes by more than 0.05 from one frame to the next is within 0.02 of the same effect's at rest. (Measured: within 0.007 for all 33. Without `_paced` the eight rates read 0.13 to 0.91.)
  - `test_only_the_declared_settings_rebuild_the_per_led_cache`: after a frame, following `focus_field.calm_m`, `sunset_gradient.warmth` or `home_sunset.warmth` sets `_kept_for` to None; following any other of the 33 leaves it.
  - `test_follow_neither_checks_nor_prepares`: on a `ParamSettings` subclass made for the test, whose `_prepare` counts its calls: `follow` doesn't call it, and takes a value past the setting's `max` without raising (the bounds are the binding's, checked on the way in).
  - A test elsewhere that says one of the five binds (`git grep -n bindable -- tests`) now says it doesn't.

- [ ] **Step 2: Run them to see them fail:** `uv run pytest tests/effects/test_follow.py -q`. Expected: FAIL. `ParamSettings` has no `follow`.

- [ ] **Step 3: Implement.**

- [ ] **Step 4: Run** `uv run pytest tests/effects -q` and `uv run pytest -m perf -q`. Expected: all pass, every effect's own tests untouched: until a rate moves, `_paced` hands back the very clock it was given.

- [ ] **Gate and commit:** the gate, then `git add -A src tests && git commit -m "M7: a setting followed cheaply, a rate that keeps its place, and the 33 that bind"`.

### Task 4: The runtime follows its bindings

**Files:**
- Create: `src/dj_ledfx/zones/bindings.py`, `tests/zones/test_bindings.py`, `tests/zones/test_runtime_bindings.py`
- Modify: `src/dj_ledfx/zones/runtime.py`, `tests/runtime_fakes.py`, `tests/zones/test_runtime_perf.py`

**Interfaces:**
- Consumes: `looks.model.Binding`, `Layer.bindings`; `SignalView.number`; `ParamSettings.follow`, `.pace`, `.keep_pace`, `.parameters()`; `ZoneRuntime._compile`, `._streamed`, `._render_look`, `._render_layers`, `.update_look`, `.twin`, `._as_drawn`, `.render`; `ParamField` (`effects/field.py`); `runtime_of`, `look_of`, `register_fields` (`tests/runtime_fakes.py`); `render_ctx` (`tests/conftest.py`); the perf file's `with_every_modifier`, `home_runtime`, `tick_times`, `FRAME_BUDGET_S`.
- Produces:
  - `zones/bindings.py`:
    - `target(binding: Binding, s: float) -> float`: `u = clamp((s − in_min) / (in_max − in_min), 0, 1)`; `curve == "ease"` makes it `u * u * (3 − 2 * u)`; the answer is `out_min + u * (out_max − out_min)`.
    - `eased(value: float, goal: float, dt_s: float, smoothing_ms: float) -> float`: `goal` when `smoothing_ms <= 0`; else `value + (goal − value) * (1 − exp(−dt_s / (smoothing_ms / 1000)))`.
    - `class Bound` (with `__slots__`): `index: int` (the layer's place among the streamed), `effect: ParamSettings`, `key: str`, `binding: Binding`, `rest: float` (the setting's own value), `whole: bool` (an int setting), `value: float | None = None` (where the ease is; None before its first frame), `at: float | None = None` (that frame's moment). `step(signals: SignalView, t: float) -> None`: `s = signals.number(binding.signal)`; the goal is `rest` when `s` is None, else `target(binding, s)`; a `value` of None starts on the goal; else `value = eased(value, goal, dt, binding.smoothing_ms)` with `dt = max(0.0, t − at)`, or 0 while `at` is None; then `at = t` and `effect.follow(key, math.floor(value + 0.5) if whole else value)`.
    - `bound_settings(streamed: Sequence[tuple[Layer, FieldEffect | ParticleEffect]]) -> list[Bound]`: one for each binding of each streamed layer whose effect is a `ParamSettings` and whose `parameters()[key]` says `bindable`. Any other binding is left out, so its setting rests (ruling 10).
  - `ZoneRuntime`:
    - `_compile` ends with `self._bound = bound_settings(self._streamed)`: a compiled look starts on its targets.
    - `_render_look` steps every `Bound` from `ctx.signals` and `ctx.t`, after its early return for a waiting or empty zone and before `_render_layers`. So the zone's own look, a preview, a twin and a look a transition replaces (drawn through `_as_drawn`) all follow, each by the frame that draws it, and a waiting zone steps nothing (ruling 9).
    - `update_look`, in place: a layer gets `set_params(**layer.settings)` when its settings or its bindings changed. Then the bound list is made again: a `Bound` whose layer index and key were bound before takes the old one's `value` and `at`; a new one takes as its `value` what the effect had for that setting before this edit, with `at` None (one frame there, then it eases); a binding that is gone leaves the setting on its own value, which `set_params` just wrote. A recompile starts on the targets again (ruling 13).
    - `twin()`: the twin's `Bound`s take this runtime's `value` and `at`, matched by layer index and key, and each of its `ParamSettings` effects is given `keep_pace(…)` of the effect it copies (ruling 14).
  - `tests/runtime_fakes.py`: `FollowField(ParamField, register=False)`, registered as `follow_field` by `register_fields()`, with `level` (float 0–1, default 0.5, bindable), `count` (int 1–8, default 2, bindable), `speed` (float 0.5–4.0, default 1.0, bindable) and `tint` (float 0–1, default 0.0, not bindable). Every LED is drawn red `level`, green `count / 8`, blue the fraction of `self._paced("speed", speed, ctx.t) * speed`. `follow_layer(*, bindings: Mapping[str, Binding] | None = None, **settings) -> Layer`.
  - `tests/zones/test_runtime_perf.py`: `BINDINGS_SHARE_S = 0.0001  # a fiftieth of the budget`; `fully_bound(look) -> Look`: every bindable setting of every streamed layer bound to `beat.phase` (in 0→1; out from `max(min, own − (max − min) / 20)` to its own value; `smoothing_ms` 100; `curve` ease), so every bound setting moves on every frame and the look stays near its own.

- [ ] **Step 1: Write the failing tests:**
  - `tests/zones/test_bindings.py`:
    - `test_the_map`: `Binding("bpm", 30, 300, 0.1, 1.0)`: 60 → 0.2, 240 → 0.8, 20 → 0.1, 400 → 1.0.
    - `test_the_ease`: `curve="ease"`, 0→1 onto 0→1: 0.25 → 0.15625, 0.5 → 0.5, 0.75 → 0.84375.
    - `test_a_map_turned_round`: `in_min` 1, `in_max` 0: 0.25 → 0.75; `out_min` 1.0, `out_max` 0.2: 0.5 → 0.6.
    - `test_the_time_constant`: `eased(0, 1, 1.0, 1000) == pytest.approx(0.63212, abs=1e-5)`; two steps of 0.5 s equal one of 1 s; a `dt_s` of 0 changes nothing; a `smoothing_ms` of 0 is the goal at once.
  - `tests/zones/test_runtime_bindings.py`, on a one-layer `follow_field` look with the zone's brightness 1.0. A frame is `runtime.render(replace(render_ctx(t=…), signals=SignalView({…})))` and its red is the level:
    - `test_a_bound_setting_follows_its_signal`: `level` bound to `bpm` (30→300 onto 0.1→1.0, no smoothing): `bpm` 60 draws 0.2; 240 draws 0.8.
    - `test_a_look_starts_on_its_target`: with a smoothing of 1000 the first frame is already 0.2, not the setting's own 0.5.
    - `test_a_setting_moves_toward_its_target_with_the_time_constant`: smoothing 1000, on 0.2, then `bpm` 240: the frame 1 s later draws 0.57927. The same, to 1e-6, through 60 frames a sixtieth apart, through 30 a thirtieth apart, and with one of the 60 left out.
    - `test_no_value_rests_at_the_settings_own_value`, parametrized: the signal absent; NaN; True; a name that isn't listed (`SignalView({"x": 0.5}, listed=())`, bound to `x`); `beat.dj` from `home_signals(clock).at(t)` while a DJ plays. The level is 0.5.
    - `test_it_eases_between_resting_and_following`: smoothing 1000, on 0.8 (`bpm` 240), then no value: 1 s later 0.61036, on its way to 0.5; the value back: toward 0.8 from there.
    - `test_a_whole_number_setting_takes_the_nearest`: `count` bound 0→1 onto 1→8: a signal of 0.4857 (a target of 4.4) draws green 4/8, and 0.5 (4.5) draws 5/8; through a slow ease from 1 to 8 the greens drawn are 1/8 to 8/8 in turn, never stepping back.
    - `test_a_bound_rate_keeps_its_place`: `speed` bound to a signal that rises a thousandth a frame, from `t = 1_000_000.0`: the blue moves by that frame's `speed / 60` (mod 1), to 1e-6, on every frame.
    - `test_an_edit_while_the_look_runs`, through `update_look`: `tint` changes: the ease goes on from where it was. The binding's map changes: it eases from where it was to the new target. A binding is added to a running unbound `level`: the next frame draws the value it had, the ones after ease. The binding is removed: the next frame draws the setting's own value. The setting's own `value` changes while its signal has none: it eases to the new resting value.
    - `test_a_recompile_starts_on_the_target`: an `update_look` that adds a layer: the next frame is on the target.
    - `test_a_twin_carries_what_its_bindings_reached`: mid-ease, and after a bound rate has moved: `twin()`'s next frame equals the runtime's own next frame.
    - `test_a_replaced_look_goes_on_following_through_its_transition`: a bound look replaced with a 2 s fade: while it fades, what it adds to the frame still moves with its signal.
    - `test_a_bound_look_never_waits_for_its_signals_input`: `level` bound to `sun.elevation` with `sun=lambda: None`: `waiting_for == ()`, and a tick sends the level 0.5.
    - `test_a_look_that_stops_waiting_starts_on_its_target`: a look that needs the sun and has a bound `level` with a smoothing of 1000, started with no sun: the first frame it draws once the sun is there is on the target.
    - `test_a_binding_the_effect_cant_take_is_left_resting`: a runtime made straight from a look bound on `tint` (no `validate_look` on this path) draws `tint`'s own value, and nothing raises.
  - `tests/zones/test_runtime_perf.py`:
    - `test_every_look_fully_bound_stays_inside_the_frame_budget`: every built-in look, `with_every_modifier`, `fully_bound`, on the seeded home's LEDs (`home_runtime`, whose own bus moves `beat.phase` on every tick): the median of `tick_times` is under `FRAME_BUDGET_S`.
    - `test_following_costs_a_fiftieth_of_the_budget_at_most`: for each built-in look with a bindable setting: its bound median less its unbound median, each the smallest of three runs of 240 ticks, is under `BINDINGS_SHARE_S`. A failure names the look. (Measured while planning: 38 µs at most.)

- [ ] **Step 2: Run them to see them fail:** `uv run pytest tests/zones/test_bindings.py tests/zones/test_runtime_bindings.py -q`. Expected: FAIL. There is no `dj_ledfx.zones.bindings`.

- [ ] **Step 3: Implement.** `update_look` reads what each effect has for a newly bound setting before it calls `set_params`. Nothing here touches `_missing`: a binding never makes a look wait (ruling 1).

- [ ] **Step 4: Run the Step 2 command**, then `uv run pytest tests/zones -q` and `uv run pytest -m perf -q`. Expected: all pass, the two new perf tests among them. If `test_following_costs_a_fiftieth_of_the_budget_at_most` fails, find what is built again on every frame; don't raise the number.

- [ ] **Gate and commit:** the gate, then `git add -A src tests && git commit -m "M7: a bound setting follows its signal, frame by frame"`.

### Task 5: The catalogue's `usedBy`

**Files:**
- Create: `src/dj_ledfx/signals/catalogue.py`, `tests/signals/test_catalogue.py`, `tests/zones/test_manager_signals.py`
- Modify: `src/dj_ledfx/zones/manager.py`

**Interfaces:**
- Consumes: `SignalSpec`; `EVENING`; `Look.needs`, `.uses`, `.modifiers.evening`, `streamed_layers(look)`, `Layer.bindings`; `ZoneManager._running`, `_Running.since` and `.runtime`, `ZoneRuntime.look` and `.crash`, the look store's `get`; `look_of`, `follow_layer` (`tests/runtime_fakes.py`); `make_home` (`tests/zones/conftest.py`).
- Produces:
  - `signals/catalogue.py`:
    - `@dataclass(frozen=True) class RunningLook`: `zone_id: str`, `look: Look`, `saved: bool`.
    - `Via = Literal["look", "binding", "evening"]`; `@dataclass(frozen=True) class SignalUse`: `via: Via`, `zone_id: str`, `look_id: str | None`, `look_name: str`.
    - `used_by(spec: SignalSpec, running: Sequence[RunningLook]) -> list[SignalUse]`: at most one entry a zone, in the order given. `binding` when a binding of one of `streamed_layers(look)` names `spec.name`; else `evening` when `spec.name == EVENING` and `look.modifiers.evening`; else `look` when `spec.source` is in `look.needs` or `look.uses`; else none. `look_id` is the look's id when `saved`, else None (ruling 7).
  - `ZoneManager.running_looks() -> list[RunningLook]`: the zones in `_running` that have a runtime whose `crash` is None, the oldest `since` first. The look is `runtime.look` (the new one during a transition). `saved` is whether the look store holds that id, as `_stopped` asks. No preview and no overlay.

- [ ] **Step 1: Write the failing tests:**
  - `tests/signals/test_catalogue.py`, with the six specs and made-up zones `home`, `a` and `b`:
    - `test_a_binding_names_its_signal_alone`: a look with `level` bound to `bpm`: `bpm` has one `binding` entry; `beat.phase` has none.
    - `test_a_look_that_needs_the_tempo_uses_its_three_signals`: `needs=("tempo",)`: `look` for `beat.phase`, `bar.phase` and `bpm`, nothing for the other three. The same with `uses=("tempo",)`.
    - `test_binding_wins_over_evening_wins_over_look`: for `time.evening`, a look bound to it with the Evening modifier on is `binding`, and with the modifier alone `evening`; for `sun.elevation`, `needs=("sun",)` is `look`, and bound to it as well `binding`, once.
    - `test_the_evening_is_never_a_look`: no `needs` or `uses` gives `time.evening` an entry (its source is `clock`).
    - `test_a_hidden_layers_binding_doesnt_count`: the bound layer with `visible=False`: no entry.
    - `test_a_draft_has_no_look_id`: `saved=False`: `look_id is None`, and `look_name` is the look's name.
    - `test_one_entry_a_zone_in_the_order_given`: two zones give two entries in order; two layers of one look bound to the same signal give one.
  - `tests/zones/test_manager_signals.py`:
    - `test_running_looks_lists_what_runs_oldest_first`: `a` started, then `b`: `a`, `b`.
    - `test_a_saved_look_and_a_draft`: a look from the store is `saved`; one started as a draft isn't.
    - `test_a_waiting_zone_is_listed_and_a_crashed_one_isnt`: a look that needs the sun, with no sun, is listed; a zone whose field raised isn't.
    - `test_a_zone_whose_saved_look_cant_be_read_isnt_listed`.
    - `test_a_preview_and_an_overlay_arent_listed`.
    - `test_off_takes_the_zone_out`.
    - `test_during_a_transition_it_is_the_new_look`.

- [ ] **Step 2: Run them to see them fail:** `uv run pytest tests/signals/test_catalogue.py tests/zones/test_manager_signals.py -q`. Expected: FAIL. There is no `dj_ledfx.signals.catalogue`.

- [ ] **Step 3: Implement.**

- [ ] **Step 4: Run the Step 2 command.** Expected: all pass.

- [ ] **Gate and commit:** the gate, then `git add -A src tests && git commit -m "M7: which running zones use a signal, and how"`.

### Task 6: `GET /signals`, and the web's names

**Files:**
- Create: `src/dj_ledfx/web/router_signals.py`, `tests/web/test_signals_api.py`
- Modify: `src/dj_ledfx/web/contract.py`, `src/dj_ledfx/web/app.py`, `tests/api_home.py`, `web/src/api/generated/`, `web/src/api/contract.ts`, `web/src/api/contract.test.ts`, `web/src/api/mocks/mock-server.ts`, and under `web/src/` only what `tsc -b` then names

**Interfaces:**
- Consumes: `get_zones(request)` (`web/state.py`; a 503 with no zone manager); `ZoneManager.signals`, `.running_looks()`; `used_by`; `ContractModel`; `api_home`, `build_home`; in `web/`: `Schemas`, `ApiPath`, `PendingSchema`, `PendingPath`, `compile`, `pendingRoutes()`.
- Produces:
  - `web/contract.py`:
    - `class SignalUse(ContractModel)`: `via: Literal["look", "binding", "evening"]`, `zone_id: str`, `look_id: str | None`, `look_name: str`.
    - `class Signal(ContractModel)`: `name: str`, `source: Literal["tempo", "music", "home-assistant", "sun", "clock"]`, `value: float | str | bool | None`, `range: tuple[float, float] | None`, `unit: str | None = None`, `decimals: int | None = None`, `used_by: list[SignalUse]` (rulings 15 and 16).
    - `signals_out(bus: SignalBus, running: Sequence[RunningLook], now: float) -> list[Signal]`: the catalogue in order, each with its value from `bus.values(now)`, its `range` `(low, high)`, its `unit` and `decimals`, and `used_by(spec, running)`.
  - `web/router_signals.py`: `GET /signals` with `response_model=list[Signal]`, included under `/api` by `create_app` beside the other routers. It reads `time.monotonic()` once. Its docstring is the route's OpenAPI description: "The signal catalogue: every signal with its source, range and unit, its value as the answer was made (null while it has none), and the running zones whose look uses it. The `signals` channel moves the values. `usedBy` changes only as what's running changes, so read this again when `running` pushes."
  - `tests/api_home.py`: `api_home(…, evening=None)` beside its `sun`, passed on to `build_home`.

- [ ] **Step 1: Write the failing tests**, in `tests/web/test_signals_api.py`:
  - `test_the_catalogue_lists_the_six`: `GET /api/signals` → 200, and each entry's `(name, source, range, unit, decimals)` is, in order, `("beat.phase", "tempo", [0, 1], None, 2)`, `("bar.phase", "tempo", [0, 1], None, 2)`, `("bpm", "tempo", [30, 300], None, 1)`, `("sun.elevation", "sun", [-90, 90], "°", 1)`, `("sun.azimuth", "sun", [0, 360], "°", 0)`, `("time.evening", "clock", [0, 1], None, 2)`; every `usedBy` is `[]`.
  - `test_values_are_null_without_a_location_and_rounded_with_one`: with no sun and no evening the three tempo values are numbers and the other three null; with `sun=FixedSun(AT_DUSK)` and `evening=lambda: 0.6249` they are 2.0, 270.0 and 0.62.
  - `test_used_by_names_the_zone_and_how`: a saved look that needs the sun, started on `home`: `sun.elevation` and `sun.azimuth` each have `[{"via": "look", "zoneId": "home", "lookId": <its id>, "lookName": <its name>}]`. A draft named `Dry run` with `level` bound to `bpm`, started on a group: `bpm` has `{"via": "binding", "zoneId": <the group's id>, "lookId": None, "lookName": "Dry run"}`. After `POST /api/zones/{id}/off` for both, every `usedBy` is `[]`.
  - `test_no_zones_is_a_503`.

- [ ] **Step 2: Run them to see them fail:** `uv run pytest tests/web/test_signals_api.py -q`. Expected: FAIL with 404s.

- [ ] **Step 3: Implement.**

- [ ] **Step 4: Run the Step 2 command.** Expected: all pass.

- [ ] **Step 5: Regenerate the types, and move the web's pending names** (ruling 17). `(cd web && npm run api:types)`, then `(cd web && npx tsc -b)`. It fails, as it is built to: `contract.test.ts`'s "has no pending type the backend already serves" finds `Signal` and `/api/signals` in the pending lists. Change what the compiler names, and nothing else:
  - `contract.ts`: under "Served since engine M7 slice 2", `export type Signal = Schemas['Signal']` and `export type SignalUse = Schemas['SignalUse']`, a line of doc comment each. The hand-written `interface Signal` goes, and a hand-written `SignalUse` if F6 put one there. `SignalValue` stays as it is, hand-written. `'Signal'` (and `'SignalUse'`) leave `PendingSchema`; `'/api/signals'` leaves `PendingPath` (with F6 on master it leaves `LaterPath`, which `PendingPath` then is). A list left empty becomes `never`.
  - `contract.test.ts`: the slice 2 test gains `'Signal'` and `'SignalUse'` extending `keyof components['schemas']`, and `'/api/signals'` extending `ApiPath`.
  - `mocks/mock-server.ts`: `/api/signals` no longer compiles inside `pendingRoutes()`, which is typed over `PendingPath`. Move the route as it is into a group of its own, `signalRoutes()`, compiled over `ApiPath`, and list that group in every place `pendingRoutes()` is listed and nowhere else. So every scenario, `?protocol=1` and (with F6 on master) `?served` answer exactly as before. A `pendingRoutes()` left with no route stays, empty.
  - Whatever else `tsc -b` then names, each with the least change. A fixture in the old shape takes the served one. A read of a key that can now be null gets its fallback: the mock's `signals(now, names)` puts `signal.value`, now nullable, into `SignalsMessage.values`.

  Then `(cd web && npx tsc -b && npm test && npm run lint)`: green, with no test's expectation changed. `web/src/api/ws-messages.ts` and `live-store.ts`, the channel's hand-written types, are the web app's and aren't touched. Before Task 1 noted which case this is:
  - **F6 isn't on master.** Both lists become `never`. The old-shape fixture is `heroSignals()` in `mocks/scenarios.ts`: each entry keeps its `name`, `value` and `unit` and gains `source`, `range` and `usedBy: []` (its look ids were the old shape's; nothing on master reads them, and F6's own catalogue replaces these entries when it rebases).
  - **F6 is on master.** `PendingSchema` loses `'Signal'` and `'SignalUse'`; `LaterPath` loses `'/api/signals'` and keeps its two others. F6's fixtures have the served shape already; a read of `unit` or `decimals`, which the generated type has as `string | null` and `number | null`, may need its fallback. The mock's `?served` goes on hiding signals though the engine now serves them: that, and its screenshot, are the web app's to change (a follow-up in the PR).

- [ ] **Gate and commit:** the gate and `uv run pytest tests/web/test_openapi_types.py -q`, then `git add -A src tests web/src/api && git commit -m "M7: GET /signals, the catalogue with usedBy"`.

### Task 7: The `signals` channel

**Files:**
- Create: `tests/web/test_ws_signals.py`
- Modify: `src/dj_ledfx/web/state.py`, `src/dj_ledfx/web/ws.py`

**Interfaces:**
- Consumes: `ClientSubscription` (its `set_fx` and `fx_changed` are the model); `_handle_command`'s `subscribe_fx` branch; `_fx_poll`; `Session`; slice 1's `stats_message`; `SignalBus.catalogue`, `.values`; from `tests/web/test_ws_fx.py`: `Socket`, `BrokenSocket`, `_until`, `CountedSubscription`, `_recording_polls`.
- Produces:
  - `web/state.py`: `ClientSubscription` gains `signals_on: bool = False`, `signals_asked: frozenset[str] | None = None` (None: every signal), `signals_changed: asyncio.Event`, and `set_signals(on: bool, asked: frozenset[str] | None) -> None`, which sets the two and the event. `signal_bus(app) -> SignalBus | None`: the zone manager's; None with no zone manager.
  - `web/ws.py`:
    - `SIGNALS_FPS: Final = 10`.
    - `signals_names(bus, asked) -> list[str]`: the catalogue's names that were asked for (all of them for None), in the catalogue's order.
    - `signals_message(bus, asked, now) -> dict[str, Any] | None`, beside `stats_message`: `{"channel": "signals", "values": {name: value}}` from `bus.values(now)` for `signals_names(bus, asked)`; None when that leaves no name.
    - `_signals_poll(ws, app, sub)`: one task a session, named `signals_poll`, made by the session's first `subscribe_signals` and ended with the socket, as `fx_poll` is. While `sub.signals_on` it sends `signals_message(…)` (unless None) and sleeps `1.0 / SIGNALS_FPS`; while off it waits on `signals_changed`. A send that fails ends this session's poll alone.
    - `_handle_command`, `subscribe_signals` (ruling 8). `on` isn't a bool: `{"channel": "error", "id": cmd_id, "detail": "subscribe_signals takes on: true or false"}`. `names` is there and neither null nor a list of strings: `…"detail": "subscribe_signals takes names: a list of signal names"`. No zone manager: `…"detail": "Signals aren't available"`. Else `sub.set_signals(on, None if names is None else frozenset(names))`, and the ack `{"channel": "ack", "id": cmd_id, "action": "subscribe_signals", "on": on, "names": […]}`: `signals_names(bus, asked)` with `on` true, `[]` with `on` false.

- [ ] **Step 1: Write the failing tests**, in `tests/web/test_ws_signals.py`, on the model of `test_ws_fx.py`. What the two files share is imported from where slice 1 left it, or moved to a `tests/ws_fakes.py` (the repo's way with shared fakes); it isn't copied:
  - `test_a_session_that_asked_gets_every_signal_ten_times_a_second`: over a second of the poll, 9 to 11 messages, each `{"channel": "signals", "values": {…}}` with the six names in the catalogue's order, sent though no value moved.
  - `test_a_session_that_didnt_ask_gets_none`.
  - `test_names_narrow_it_and_an_unknown_name_is_left_out`: `names: ["bpm", "nope"]` is acked with `names == ["bpm"]`, and each message's `values` has `bpm` alone; `names: ["time.evening", "bpm"]` is acked `["bpm", "time.evening"]`.
  - `test_no_names_left_sends_nothing`: `names: []`, and `names: ["nope"]`: acked with `names == []`, and no message.
  - `test_a_value_is_null_while_the_signal_has_none`: with no sun, `values["sun.elevation"] is None`, the key there.
  - `test_off_stops_it_and_a_new_subscribe_replaces_the_names`: `on: false` is acked `{"on": False, "names": []}` and no message follows; on again with `names: ["bpm"]`, then with no `names`: all six.
  - `test_what_isnt_a_subscription_is_an_error`, parametrized: `on` missing, `"yes"`, 1; `names` `"bpm"`, `[1]`: the `error` with its sentence, and the session's subscription is as it was.
  - `test_a_signal_that_joins_later_reaches_a_session_that_asked_for_all`: after `bus.add(…)`, the next message has seven keys.
  - `test_with_no_zones_it_is_an_error`: "Signals aren't available".
  - `test_one_sessions_failed_send_ends_its_poll_alone` (`BrokenSocket`).
  - `test_repeated_toggles_keep_one_poll_task_and_closing_the_socket_ends_it`, through the `TestClient` websocket, as its `fx` namesake.

- [ ] **Step 2: Run them to see them fail:** `uv run pytest tests/web/test_ws_signals.py -q`. Expected: FAIL. `subscribe_signals` is an action the socket doesn't know.

- [ ] **Step 3: Implement.** No contract model changes: the channel's messages aren't in the OpenAPI, and `ws-messages.ts` is hand-written and the web app's. So nothing is regenerated.

- [ ] **Step 4: Run the Step 2 command**, then `uv run pytest tests/web -q`. Expected: all pass.

- [ ] **Gate and commit:** the gate, then `git add -A src tests && git commit -m "M7: the signals channel, ten times a second to a session that asked"`.

### Task 8: A lamp-safe dry run

No files change; the scripts go to a temporary directory. This run reaches no light: the device backends are cleared and replaced by simulated ones, and the namespace has only loopback. So it needs no owner go. The app is started twice on one database: the second start is the restart.

- [ ] **Step 1: Write the driver and the probe.** `D=$(mktemp -d /tmp/m7-dry.XXXXXX)`. The driver is slice 1's, as it was:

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

`$D/probe.py` takes `$D` and `first` or `second`. It uses `httpx` against `http://127.0.0.1:8098` and prints one line a check: the check's name, then `ok` or what it saw instead. It prints statuses, counts and true or false only, never a name, an id or a number from the map. Its helpers: `report()` reads `$D/lights.json` (each simulated light's brightest channel since the last write, twice a second); `peaks(seconds)` collects every light's peaks over the time given; a session is `_open_websocket(8098)`, read with `_read_frame`, a command sent as `_client_frame(1, json.dumps(command).encode())`, all three from `tests/test_main.py` (no WebSocket client is installed; a command stays under 126 bytes). Two made-up looks:

```python
BPM = {"signal": "bpm", "inMin": 30, "inMax": 300, "outMin": 0.1, "outMax": 1.0, "smoothingMs": 0, "curve": "linear"}
SUN = {"signal": "sun.elevation", "inMin": -90, "inMax": 90, "outMin": 0.1, "outMax": 0.2, "smoothingMs": 0, "curve": "linear"}

def draft(value, binding):
    layer = {"id": "glow", "name": "Glow", "type": "field", "kind": "color_carousel",
             "settings": {"level": {"value": value, "binding": binding}}}
    return {"name": "Dry run", "category": "ambient", "layers": [layer]}
```

`color_carousel` draws every LED's brightest channel at `level`, so a peak is 255 times the level.

And the two bodies the PR's checklist gives the owner for real lights (Task 10, Step 5: its steps 3 and 4), kept as the strings they are, so that what the owner pastes is what ran here:

```python
BOUND_TEST = '{"look": {"name": "Bound test", "category": "ambient", "layers": [{"id": "glow", "name": "Glow", "type": "field", "kind": "color_carousel", "settings": {"level": {"value": 0.6, "binding": {"signal": "bar.phase", "inMin": 0, "inMax": 1, "outMin": 0.15, "outMax": 0.9, "smoothingMs": 150, "curve": "ease"}}}}]}}'
BOUND_RATE = '{"look": {"name": "Bound rate", "category": "ambient", "layers": [{"id": "flies", "name": "Fireflies", "type": "particles", "kind": "fireflies", "settings": {"speed": {"value": 0.3, "binding": {"signal": "bar.phase", "inMin": 0, "inMax": 1, "outMin": 0.1, "outMax": 1.5, "smoothingMs": 400, "curve": "ease"}}}}]}}'
```

The probe posts each as it is (`content=BOUND_TEST.encode()` with `content-type: application/json`), never rebuilt from a dict.

`first`, in order:
  - waits up to 60 s for `GET /api/lights` to list every simulated light (the report's keys), then `POST /api/lights/placement/guess`;
  - **a place:** `PUT /api/home {"location": {"name": "Test", "lat": 12.5, "lon": -40.25}}` → 200;
  - **the catalogue:** `GET /api/signals` → 200 with the names `beat.phase`, `bar.phase`, `bpm`, `sun.elevation`, `sun.azimuth`, `time.evening` in that order, the ranges `[0, 1]`, `[0, 1]`, `[30, 300]`, `[-90, 90]`, `[0, 360]`, `[0, 1]`, and every `usedBy` empty; within 3 s every `value` is a number (the sun and the evening are read at most once a second);
  - **a bound look follows:** `PUT /api/inputs/tempo {"lock": "internal", "bpm": 60}` → 200 and `POST /api/zones/home/start {"look": draft(1.0, BPM)}` → 200; after 2 s every peak over 2 s is within 45–57 (a level of 0.2). `PUT /api/inputs/tempo {"lock": "internal", "bpm": 240}` → 200; after 1 s every peak over 2 s is within 198–210 (0.8);
  - **`usedBy`, a binding:** `GET /api/signals`: `bpm`'s `usedBy` is one entry, `via` `binding`, `zoneId` `home`, `lookId` null, `lookName` `Dry run`; every other signal's is empty;
  - **no value rests:** `POST /api/zones/home/start {"look": draft(1.0, SUN)}` → 200; after 2 s every peak over 2 s is within 20–57 (0.1 to 0.2). `PUT /api/home {"location": null}` → 200; within 3 s every peak is 255 (the setting's own 1.0), and `GET /api/signals` has `sun.elevation`, `sun.azimuth` and `time.evening` null and `bpm` a number. The place set again → 200; within 3 s every peak is back within 20–57;
  - **Off:** `POST /api/zones/home/off` → 204, and every `usedBy` is empty;
  - **the channel:** two sessions. One sends `{"action": "subscribe_signals", "on": true, "id": 1}`: its ack has `on` true and six `names`, and over the next 2 s it reads 15 to 25 `signals` messages, each with six keys. The other sends nothing and reads no `signals` message in those 2 s. The first then sends `"names": ["bpm", "nope"]`: acked with `names` `["bpm"]`, and its next message has one key. Then `"on": false`: acked, and no `signals` message in the next second;
  - **the bounds:** `POST /api/looks` with `draft(1.0, {**BPM, "inMax": 30})` → 422; with `draft(1.0, {**BPM, "outMax": 1.5})` → 400; with the same binding on `turn_s` (its `value` 60) → 400 whose `detail` ends "can't follow a signal"; with `draft(1.0, BPM)` → 201, its `settings.level.binding` as sent; `DELETE /api/looks/{id}` → 204;
  - **the owner's two calls:** `POST /api/zones/home/start` with `BOUND_TEST` → 200, and `GET /api/signals`: `bar.phase`'s `usedBy` is one entry, `via` `binding`, `zoneId` `home`, `lookId` null, `lookName` `Bound test`, and every other signal's is empty. The same with `BOUND_RATE` → 200: `bar.phase`'s one entry has `lookName` `Bound rate`. `POST /api/zones/home/off` → 204, and every `usedBy` is empty;
  - **left running:** `POST /api/zones/home/start {"look": draft(1.0, BPM)}` → 200.

`second`, after the restart: waits for every light; `PUT /api/inputs/tempo {"lock": "internal", "bpm": 240}` → 200; with nothing started, within 5 s every peak over 2 s is within 198–210 (the resumed look follows), and `bpm`'s `usedBy` is the `binding` entry for `home` with `lookId` null; `POST /api/running/stop-all` → 204, and every `usedBy` is empty.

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

### Task 9: CLAUDE.md and README

**Files:**
- Modify: `CLAUDE.md`, `README.md`

- [ ] **Step 1: `CLAUDE.md`.** Run `claude-md-management:claude-md-improver` on it, then `/claude-md-management:revise-claude-md` with this branch's learnings. Check that the file now says these, and change what it says otherwise:
  - **Architecture:** `signals/bus.py` (the home's one `SignalBus`, the zone manager's; fed by functions of the moment; `at(t)` for a frame, `values(t)` rounded for the page; the six signals; `beat.dj` fed and not listed). `signals/catalogue.py` (`used_by`, from `ZoneManager.running_looks()`). `zones/bindings.py` (the map, the ease, `Bound`). `looks/model.py`'s `Binding`, `Layer.bindings`, `validate_look`'s two checks and `fit_bindings`. `ParamSettings.follow` and `_paced`. `web/router_signals.py`. `render_context` is given the frame's `SignalView` and no longer makes one.
  - **Web routes:** `GET /signals`; the `signals` channel (10 Hz, to a session that sent `subscribe_signals {on, names?}`; the ack's `names`; null for no value).
  - **Key Design Decisions:** a binding changes neither `needs` nor `uses`, and a signal nobody lists rests (rulings 1 and 2); a bound setting is followed, never given to `set_params` (the frame budget); a rate goes through `_paced`; this bus keeps no samples, and where stored samples and the ease to neutral will go (ruling 5).
  - **Testing:** `tests/effects/test_follow.py` is where a new bindable setting joins the list and is proven steady; `follow_field` in `tests/runtime_fakes.py`; the two perf tests and `BINDINGS_SHARE_S`.
  - **Gotchas:** a new bindable setting that a `_per_leds` build reads goes in `_per_leds_reads`; one that multiplies a clock goes through `_paced`; one that lays events on a grid of `usual / rate` isn't marked bindable (the five); `follow` doesn't check, so only `Bound` calls it; a saved binding is fitted, never refused; `contract.ts`'s pending lists fail `tsc -b` the moment the engine serves one of their names.

- [ ] **Step 2: `README.md`.** One line in the feature list: a look's setting can follow a signal (the tempo, the sun, the evening), and the app lists its signals with what uses each.

- [ ] **Step 3: Kept and broken promises.** `git grep -n "until M7\|in M7\|engine M7\|arrive in M7" -- src tests CLAUDE.md README.md docs/superpowers/specs`. Each hit that promises something this slice delivered (the signal bus, bindings, `GET /signals`, the `signals` channel) now says so; each that promises music or Home Assistant stays as it is. Don't touch the specs' text beyond a stale promise.

- [ ] **Step 4: Offer the controller one line for the memory file `project_dj_ledfx_redesign.md`** (slice 2 built: its PR's number, what the owner's checklist still holds, the follow-ups), to write only on their go.

- [ ] **Gate and commit:** the gate, then `git add -A CLAUDE.md README.md docs src tests && git commit -m "M7: CLAUDE.md and README for signals and bindings"`.

### Task 10: Catch up with master, check, and open the PR

- [ ] **Step 1: Catch up.** `git fetch origin && git rebase origin/master`. Conflicts in `contract.ts`, `contract.test.ts` and `CLAUDE.md` are resolved by keeping both sides. Then `(cd web && npm run api:types)` and `git status --short web/src/api/generated` (expected: clean, or a regeneration to commit as `M7: regenerate the web types`).

- [ ] **Step 2: The web side, again.** If F6 merged while this slice was being built, the rebase brings its pending `Signal`, `SignalUse` and `/api/signals` back beside this slice's aliases, and `(cd web && npx tsc -b)` fails on "has no pending type the backend already serves", or on a name declared twice. Do Task 6's Step 5 once more, in its "F6 is on master" case: the generated aliases stay, F6's hand-written `Signal` and `SignalUse` go, the names leave `PendingSchema` and `LaterPath`, and `/api/signals` sits in `signalRoutes()`, listed wherever `pendingRoutes()` is. Nothing else of F6's changes: its fixtures, its `?served`, its screenshots and `ws-messages.ts` stay as it left them. Run the web gate and commit as `M7: the web's Signal names, on the generated contract`. If F6 hasn't merged, there is nothing to do here: F6's own catch-up meets this slice's aliases and keeps them.

- [ ] **Step 3: Every gate.**

```bash
uv run ruff check . && uv run ruff format --check .
uv run mypy src/ 2>&1 | tail -1      # no worse than /tmp/m7s2-baseline-mypy.txt
uv run pytest -q -rs 2>&1 | tail -3
uv run pytest -m perf -q 2>&1 | tail -1
(cd web && npm run api:check && npx tsc -b && npm test && npm run lint && npm run build)
```

If the rebase changed anything under `src/`, run Task 8 again.

- [ ] **Step 4: Nothing private in the diff.** This prints counts only; expected 0 on every line. A count above 0 is looked at, never explained away: the name goes, or a sentence that only happens to spell one is reworded. Then read the added lines once for an AI model's name: none belongs.

```bash
git diff origin/master...HEAD > /tmp/m7s2-diff.txt
uv run python - <<'EOF'
import ipaddress, json, re
from pathlib import Path
from dj_ledfx.home.seed import OWNER_ROOM_NAMES, seed_lights
diff = Path("/tmp/m7s2-diff.txt").read_text().lower()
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
rm /tmp/m7s2-diff.txt
```

- [ ] **Step 5: Push and open the PR.** `git push -u origin feature/m7-slice-2-signals-bindings`, then `gh pr create --base master --title "M7 slice 2: signals and bindings (the bus, the catalogue, the channel, bound settings)" --body-file <file>`. The body has:
  - **Summary:** what the slice builds, in five lines.
  - **For the owner:** rulings 1, 2 and 3 in full, each with its "if wrong"; rulings 4 to 17 a line each.
  - **Deferred:** the Global Constraints' list.
  - **Follow-ups found and not fixed here** (a line each):
    - Music Assistant's and Home Assistant's signals arrive with their links, strings and booleans among their values. `Signal.value` is the union already.
    - The trigger kind of `usedBy` (a trigger's armed look): a new `via` with its own keys.
    - The five event rates bind again once their effects keep each event's birth (ruling 3).
    - Stored, timestamped samples with interpolation, and the ease to neutral, arrive with the first input that pushes samples (music). Until then the sun and the evening are read at most once a second.
    - A binding's 422 is the body's own list; F8's editor may want a sentence.
    - The Look Editor's render lists the sun's elevation under the Evening modifier, where the engine's modifier reads `time.evening` alone: F8's to settle.
    - With F6 on master: the web's mock still hides signals under `?served`, and its screenshot is as it was. Both are the web app's to change now that the engine serves them (F6's plan has the list: its Task 18 Step 3, "If slice 2 is on master too").
    - With F6 not on master yet: the web client's `subscribeSignals` sends no `on`, which the engine answers with an `error`. Nothing on master calls it. F6 changes it, and makes `?served` serve the signals in its own merge of master.
    - `zones/manager.py` is past 1,800 lines (slice 1's follow-up, still open).
  - **Test plan:** the gates' last lines against their baselines, the two new perf tests' numbers, and the dry run's two passes as they printed.
  - **After you merge and deploy (each step only on your "go"):** against the deployed app on `127.0.0.1:8080`. The commands are fish. No page makes or shows a binding until the web app's F8, so a bound look is started by the calls given here, with made-up looks.
    1. **The catalogue.** `curl -s http://127.0.0.1:8080/api/signals` lists six signals. `bpm` and the two phases have numbers. The sun's two and `time.evening` have numbers if the home has its location, and null if not. Every `usedBy` is empty unless a look runs. With a look running the answer carries your zones' ids and looks' names: don't paste it anywhere public.
    2. **The Signals card.** Once the web app's F6 is deployed, Inputs shows the Signals card: the six, their values moving about ten times a second, and what uses each. Until F6 is deployed, step 1's call is the only view.
    3. **A bound look on real lights.** Pick a moment when nothing you want to keep runs on the zone: the call replaces what runs there.

       ```fish
       set zone home   # every light; or a group's id from: curl -s http://127.0.0.1:8080/api/zones
       curl -s -X POST http://127.0.0.1:8080/api/zones/$zone/start -H 'content-type: application/json' -d '{"look": {"name": "Bound test", "category": "ambient", "layers": [{"id": "glow", "name": "Glow", "type": "field", "kind": "color_carousel", "settings": {"level": {"value": 0.6, "binding": {"signal": "bar.phase", "inMin": 0, "inMax": 1, "outMin": 0.15, "outMax": 0.9, "smoothingMs": 150, "curve": "ease"}}}}]}}'
       ```

       The lights turn slowly through the colours, and their brightness rises through each bar and falls back at the downbeat. Step 1's call now shows `bar.phase` used by that zone, `via` `binding`, `lookId` null.
    4. **A rate that follows keeps its place.**

       ```fish
       curl -s -X POST http://127.0.0.1:8080/api/zones/$zone/start -H 'content-type: application/json' -d '{"look": {"name": "Bound rate", "category": "ambient", "layers": [{"id": "flies", "name": "Fireflies", "type": "particles", "kind": "fireflies", "settings": {"speed": {"value": 0.3, "binding": {"signal": "bar.phase", "inMin": 0, "inMax": 1, "outMin": 0.1, "outMax": 1.5, "smoothingMs": 400, "curve": "ease"}}}}]}}'
       ```

       The fireflies drift faster through each bar, and none jumps. Then `curl -s -X POST http://127.0.0.1:8080/api/zones/$zone/off`: the lights go back as they were, and step 1's `usedBy` empties.
    5. **What you can't see yet.** No page makes, shows or edits a binding until the web app's F8. The Looks page shows a bound look like any other, and a look saved with a binding (through `POST /api/looks`) keeps it.

  The two `-d` bodies of steps 3 and 4 go into the body exactly as written here. They are Task 8's `BOUND_TEST` and `BOUND_RATE`, character for character, which its dry run started on simulated lights. If either changed after that run, run Task 8 again before opening the PR.

  The body ends with the line "🤖 Generated with [Claude Code](https://claude.com/claude-code)". No commit carries a trailer.

- [ ] **Step 6: Review.** Run the final review the owner's method calls for, fix every finding (Minor ones included), push, and tell the controller the PR's number. Never merge: the owner merges, and deploys at their word.

---

## Hand-off

- **To the owner:** rulings 1 to 3, and the checklist. Nothing deploys or touches a light until your go.
- **To the later M7 slices (music, Home Assistant):** a source joins the home's bus with `ZoneManager.signals.add(read, *specs)`. A signal that goes stale eases to its neutral inside its own feed, and stored samples with interpolation go behind `SignalBus.at` (ruling 5). `Signal.value` is the union already, and `SignalView.number` is what keeps a string or a boolean away from a binding. A trigger's use is a new `via`. `beat.dj` shows how to feed a name and keep it out of the catalogue. The five rates of ruling 3 wait for events that keep their birth. A new bindable setting joins the list in `tests/effects/test_follow.py`.
- **To the web app (F6, F8):**
  - `unit` and `decimals` are there and null where a signal has none (`unit?: string | null` in the generated type).
  - `usedBy` changes only with what runs: read `GET /signals` again when `running` pushes. A draft's `lookId` is null.
  - `subscribe_signals` needs `on`. The ack carries `on` and the `names` it sends. A message goes out every tenth of a second whether or not a value moved, and a value is null while its signal has none.
  - A binding's bounds: a 422 (the body's own list) for its shape; a 400 with one sentence for a setting that doesn't bind, or an out range past the setting's own. An editor that keeps `outMin` and `outMax` inside the setting's `min`–`max` never meets the 400.
  - 33 settings say `bindable`; five rates don't for now (ruling 3). A signal the catalogue doesn't list is accepted and rests, so F8's editor is where a misspelt name is caught.
  - The mock's `?served` still hides signals, and `ws-messages.ts` and `live-store.ts` weren't touched.
- **Deferred:** the Global Constraints' list.

## Coverage

| Spec item | Task |
|---|---|
| Engine §7.3: a `SignalBus` of named values from inputs | 1 |
| Engine §7.3: `ctx.signals` at the frame's target time | 1 |
| Engine §7.3: timestamped samples, interpolation, a stale signal easing to neutral | deferred (ruling 5): none of the six goes stale |
| Engine §7.3: a catalogue with each signal's live value, its source and what uses it | 5, 6 |
| Engine §7.5: a bindable parameter follows a signal, linear or ease | 2, 3, 4 |
| Engine §4.1: the frame budget, with every bindable setting bound | 4 |
| §12.3 `GET /signals` | 6 |
| §12.4 `Signal`, `SignalUse`, `SignalValue`; the six signals' table | 1, 6 |
| §12.4 `usedBy`: binding, else evening, else look; running zones only | 5, 6 |
| §12.4 the channel: 10 Hz, `subscribe_signals {on, names?}`, the ack, an unlisted name left out | 7 |
| §12.4 no value is null, in the catalogue and on the channel | 1, 6, 7 |
| §12.4 `beat.dj` isn't in the catalogue and nothing binds to it | 1, 4 |
| §12.4 Music Assistant's and Home Assistant's signals | deferred (later M7 slices) |
| §12.2 `SettingValue.binding`, `Binding`, `SettingSchema.bindable` | 2, 3 |
| §12.4 Bindings: what binds | 2, 3 |
| §12.4 Bindings: the value (the map, the ease, the smoothing, a start on the target, whole numbers) | 4 |
| §12.4 Bindings: no value rests, with the same smoothing | 4 |
| §12.4 Bindings: needs and uses unchanged | 4, 5 |
| §12.4 Bindings: the bounds (422, 400, a saved look clamped or its binding dropped) | 2 |
| §12.4 Bindings: a signal the catalogue doesn't list is accepted | 2, 4 |
| The web contract: generated types, the names under "Served since engine M7 slice 2" | 2, 6, 10 |
| A lamp-safe dry run | 8 |
| The owner's checklist and the follow-ups | 10 |
