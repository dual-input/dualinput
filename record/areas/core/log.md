# Core: log

Its entries on the core's loop, its timers and math, its log, its clients and the panel bridge, and the core helper moved into the [project memory](https://github.com/dual-input/memory) on 2026-12-18, under its parts core, clients, and core helper, so a link to one of them finds no heading here: `node tools/memory.ts search <words>` finds what it said.
What's left is how the core reaches the sim and our WASM module, for that move.

What we found about the core's own process, its loop and its edge, newest entry first.
The probes are in [experiments/areas/core](../../../experiments/areas/core), and their raw output is in its `results/` folder.

## 2026-12-15: A core restarted in a flight said our WASM module was missing until it heard the module's next status write, so Missing waits 3s as Stopped does

**Asked:** why does the bench's case of a restarted core that follows ([the apps' cases](../interface/01-apps.md#cases-for-the-bench)) fail on CI now and then, as it did on 2026-12-08 and 2026-12-15?

**Expected:** no trouble notification for our package, as the case found in stage 16 ([flight-model log](../flight-model/log.md#2026-11-11-on-the-bench-a-following-aircraft-keeps-to-the-flying-ones-path-400ms-behind-and-samples-that-arrive-together-after-a-gap-made-follow-jump)).

**Found:** the case passed only when the module's first status write reached the core before the core started `Follow`.

- In CI's failed run of 2026-12-15, the core reached Flying, fed `Follow`, and raised "Dual Input's WASM module is missing" in one input, and cleared it 19ms later, as it heard the module's first status write.
- The stand-in's module writes its status in its first frame, while ours, running since before the core restarted, writes once a second, so a pilot could read the notification, which says to reinstall Dual Input, for up to about a second.
  We haven't seen it in the sim.
- With the stand-in's frames held for the first second of `Follow`, the case failed on our development machine too.

**Changed:** Missing raises the notification only once the status slot has stayed unheard for 3s spent in Flying, unpaused, with a routine live, the same count Stopped takes, and Differs still raises it at once.
The bench's case holds the stand-in's frames for that second, and a new case in `tools/bench/scenarios/sim-module.ts` has a module that never writes its status raise the notification: not through 4s paused, nor in the 2s after the pause, but within the 2s after those.
Both failed before the change and pass after it.

**Affects:** [03-sim-seam-and-wasm-module](03-sim-seam-and-wasm-module.md)'s last note, on [the module's status](03-sim-seam-and-wasm-module.md#the-modules-status).

## 2026-12-06: Preflight's freeze, sent through SimConnect, holds the aircraft and leaves a pilot on foot free to walk, and lets go when preflight ends, the pilot leaves, or the core dies

**Asked:** since 26977e4e, our module sends preflight's freeze through `SimConnect_TransmitClientEvent` to `SIMCONNECT_OBJECT_ID_USER_AIRCRAFT`.
Does that hold the aircraft while leaving a pilot on foot free to walk, and does every way out of preflight let the aircraft go?
The first note of [03-sim-seam-and-wasm-module](03-sim-seam-and-wasm-module.md) left both unverified.

**Expected:** the flags on through preflight and off after it, as the bench had them, with the walk the open question, since on 2026-12-05 the freeze sent through `fsEventsTriggerKeyEvent` held the avatar still for 341s ([avatars log](../avatars/log.md#2026-12-06-preflights-freeze-held-the-pilots-avatar-on-foot-and-with-no-model-or-seats-to-read-a-pilot-who-sat-down-stayed-a-figure-on-foot)).

**Found:** on MSFS 2024 SunRise 12.2.282174.999, with the user alone at the sim in the streamed C172SP Classic Passengers, on the dev build of 61efccbd.
We read `A:IS LATITUDE LONGITUDE FREEZE ON`, `A:IS ALTITUDE FREEZE ON`, and `A:IS ATTITUDE FREEZE ON` in a cockpit panel through the sim's inspector.

- Seated in preflight, all three read 1.
- On foot in preflight, the user walked around the aircraft, and all three still read 1.
- When the countdown after Ready ended preflight, the core logged "this core holds the aircraft for preflight on=false", all three read 0, and the user walked again.
- In a second session's preflight, all three read 1, and when the user left the session from the EFB, all three read 0.
- In a third session's preflight, we killed the core's process, and all three read 0 at the first read, about 2s later.
  The desktop app started a new core at once, which logged "the core found a session file, so it comes back to the session" with `restart=1`, and held the aircraft for preflight 0.54s after it started, so the flags read 1 again from the next read on.
  The new core started within those 2s, so the reads can't tell whether our module let go when the dead core's connection closed, or the new core did as it started.
- The sim stayed up throughout, so the release at `module_deinit` never ran and is still unmeasured.

**Changed:** nothing in the code.
The first note of [03-sim-seam-and-wasm-module](03-sim-seam-and-wasm-module.md) gives the freeze's route as measured.

**Affects:** [03-sim-seam-and-wasm-module](03-sim-seam-and-wasm-module.md)'s first note.

## 2026-10-24: Our WASM module read none of the core's writes, because its dispatch callback reached its buffer through the context pointer; with a thread's own slot it reads them, and Hold freezes the aircraft

**Asked:** why didn't preflight's `Hold` freeze the aircraft in [stage 9](../build/plan.md#9-the-session)'s sim session, where the core fed it from Ready to fly and a cockpit panel read all three freezes off 10s into the flight?

**Expected:** the freeze through `fsEventsTriggerKeyEvent`, which [the sim seam](03-sim-seam-and-wasm-module.md#wants-and-the-sims-apis) listed as unrun, as the likeliest fault; the user suggested the pilot's walkaround, which the session's run started in.

**Found:** on MSFS 2024 SunRise 12.2.282174.999, in a flight on the ground in the Black Square Baron 58P Professional, with the release core hosting a session alone:

- **p06** fed `Hold` for 50s, with the pilot in the cockpit, then asked to go to walkaround, then back, and a cockpit panel read the freezes off throughout.
  `A:CAMERA STATE` read 2 in every phase, so it didn't show whether the pilot was in walkaround.
- **From a cockpit panel's JavaScript,** the same three `_SET` events froze the aircraft, all three flags 1 a second later, and released it.
- **p07,** a SimConnect client of its own, heard the core write `DUALINPUT_ROUTINE_HOLD` 25 times in 5s, feed 1 and no end mark, under slots hash `b0828a8b3c652b62`, the one our module's status carried.
- **p08,** against our module built with a diagnostic patch, found it running about 30 frames a second and reading the freeze flags 0 times, so no routine ran.
  It heard no client data at all: not the core's writes, not the probe's to two areas of its own, one at ID 3 and one at `0xD000`, and no exception.
- Our module passed its buffer as `SimConnect_CallDispatch`'s context, and its callback dropped a message with a null context, where the modules of [2026-10-08 and 2026-10-09](../architecture/log.md#2026-10-08-a-standalone-module-built-from-rust-with-cargo-msfs-and-packaged-by-our-own-script-runs-on-msfs-2024-and-trades-data-slots-with-a-simconnect-client-once-its-simconnect-handle-is-64-bits-wide), which read a client's writes, passed none.
  With the buffer in a thread's own slot and no context, the module heard 75 writes in 19s, 71 of them `Hold`'s.
  The routine host read each flag as 1.0 after one `fsEventsTriggerKeyEvent` of each, and the panel read all three on.
  When the core stopped, the routine host dropped `Hold` 1s after its last feed and turned the flags off, through `SimConnect_TransmitClientEvent` on the module's own connection, which p08 had switched to, and the panel read them off.
- Whether the sim hands the callback a null context or doesn't call it when given one, the run doesn't tell, since the first builds counted nothing before that check (unverified).
- The bench couldn't catch it, since the stand-in sim runs the routine host without the module's connection.

**Changed:** the module's dispatch callback collects into a thread's own slot, and `fsEventsTriggerKeyEvent` freezes the aircraft, measured.

**Affects:** [the sim seam](03-sim-seam-and-wasm-module.md#wants-and-the-sims-apis)'s table of wants.

**Evidence:** in [experiments/areas/core/results](../../../experiments/areas/core/results), `p06-hold-in-walkaround-2026-10-24-08-32-50.txt`, `p07-hold-slot-2026-10-24-08-38-00.txt`, and `p08-module-freeze-2026-10-24-08-49-09.txt`, `-08-58-01.txt`, and `-09-04-50.txt`, the last with the fix.

## 2026-10-21: Stage 4's core follows the sim through three boots and five loads, and replays all of it, but ending a flight sends no BACK_TO_MAIN_MENU, and a failed open blocks for 4.5s

**Asked:** do the sim seam's cases in the sim and its budgets hold for [stage 4](../build/plan.md#4-the-sim-seam-our-wasm-module-and-our-package)'s release core, with our package installed ([03's cases for the bench](03-sim-seam-and-wasm-module.md#cases-for-the-bench), [03's budgets](03-sim-seam-and-wasm-module.md#budgets), [the sim seam's budgets](../architecture/02-code-map.md#the-sim-seams-budgets))?
And stage 2's other half of the timer budget, with the sim running and the PC busy ([how late a timer wakes](https://github.com/dual-input/memory/blob/main/notes/findings/how-late-does-a-timer-wake-on-windows.md))?

**Expected:** each case as 03 designs it, since the stand-in plays p08's recorded signals and the bench's scenarios passed.

**Found:** on MSFS 2024 1.9.18.0, Steam's edition, with `node tools/sim/sim-seam.ts` running the release core from the tree:

- **Our module** loaded from our `PANEL_PATCH` package, and the core read it as Running 279s after its start, 90s after the sim's open reply, late in the sim's boot; it stayed Running through five flight loads.
  p03, a second client, read the status slot's counter climbing each second, with this build's slots hash and version 0.1.0.
  Developer Mode's WASM Debug window read 0ms for every update, for our module and for p08's alike, so it doesn't time a standalone module's update.
- **The stages:** each load went Loading, Ready to fly, then Flying, with its aircraft.
  The Black Square Baron 58P's path is `SimObjects\Airplanes\bksq-aircraft-baronpropress\aircraft.CFG`, which p04 read from the sim too, a folder with no presets, so its aircraft is `bksq-aircraft-baronpropress`.
  Each of the iniBuilds L-1011's four presets gave a path of its own, such as `inibuilds-l1011/presets/inibuilds/l1011-500-stair`, and `A:TITLE` gave each preset's own title, such as `L1011-500 Cabin w/ Lounge`.
- **Leaving a flight:** the pause menu's End flight sent `Pause_EX1` 8, `FLIGHT_END` 2.9s later, then the main menu's `hangar.flt` loading 8s after that, and no `BACK_TO_MAIN_MENU` (p05).
  So the core read Flying through the main menu until the next `FlightLoaded`, where [stages](03-sim-seam-and-wasm-module.md#stages) enters Menu only on `BACK_TO_MAIN_MENU` or the menu script's page.
  The [interface log](../interface/log.md#2026-10-08-a-pages-websocket-stays-open-after-the-page-is-gone-and-the-commbus-reaches-every-page-we-use-in-the-menu-and-every-cockpit-panel) saw `BACK_TO_MAIN_MENU` with `FLIGHT_END` after the prompt to leave a flight, which this run didn't use.
- **A close:** the sim's window's close button sent the quit message, and the process exited 8.8s later with code 0; the core read Closed on the quit message's own input.
- **A crash:** the sim crashed on its own 46.5s into a boot, before it took connections, exiting with `0xc0000005`; the Windows Application log names `FlightSimulator2024.exe` itself as the faulting module.
  The core read Closed on the exit's input.
- **A kill:** with the platform's connection open and its open reply in, `taskkill /F` reached the core as the process's exit, code 1, with no quit message, lost connection, or failed call before it, and the core read Closed on that input.
- **Failed opens:** as the sim booted, each `SimConnect_Open` returned `E_FAIL` 4.5s after the call went out, so with the 2s retry, opens failed every 6.0s, from 5.95s to 6.06s apart.
  The edge's thread waits inside each failed call.
- **The edge:** a connection's event woke the edge for every message but 3, one in each of 3 minutes, which a wake on the 2ms timer found instead; one event's wake could hand up several messages, so a minute held up to 5 more messages than event wakes.
  The edge handed each message up 8µs to 10µs at p50 and at most 465µs at p99 after its event, the most in the minute our module came up.
- **The timers,** with the sim in a flight and the PC busy, before the session: 1,000 timers came in 217µs late at p50, 1,068µs at p99, and 3,318µs at most.
- **The replay** of the whole run, 11,952 inputs through three runs of the sim, matched all 1,924 of its checkpoints.

**Changed:** the user decided on 2026-10-21 that `FLIGHT_END` enters Menu from Ready to fly or Flying, and that the platform's connection opens within 6.5s of the sim taking connections, the 4.5s a failed open takes plus the 2s to the next try.

**Affects:** [03-sim-seam-and-wasm-module](03-sim-seam-and-wasm-module.md#stages)'s stages and its budget for the platform's connection, the [tentative decision](../architecture/decisions.md#sim-awareness-is-an-engine-whose-stages-each-load-enters-once) on sim awareness, and stage 4's tests in [the build plan](../build/plan.md#4-the-sim-seam-our-wasm-module-and-our-package).

**Evidence:** [results/2026-10-21-stage-4-session.txt](results/2026-10-21-stage-4-session.txt) and [`2026-10-21-stage-4-budgets.txt`](../../../experiments/areas/core/results/2026-10-21-stage-4-budgets.txt); p03, p04, and p05's output in `experiments/areas/core/results/`.

## 2026-10-15: The `Sim` state reads 1 in the main menu and through a load's screen, and a Restart sends `FLIGHT_END` inside its load

**Asked:** can sim awareness tell the main menu from a flight by the `Sim` state when the core connects mid-run, and does `FLIGHT_END` mean the pilot left the flight, for node 6.3 of the [architecture plan](../architecture/plan.md#63-the-sim-seam-and-our-wasm-module)?
The SDK says `Sim` is 1 while the user controls the aircraft and 0 in the menus ([04-02](../../learn/foundations/04-02-events.md#system-events-and-state)), and 6.3's review found sync's p01 probe had recorded both.

**Expected:** `Sim` 0 in the main menu, and `FLIGHT_END` only on leaving a flight.

**Found:** in sync's p01 runs, which subscribed to `Sim` and the flow events (read in `experiments/areas/sync/results/p01-guided-load-2026-10-05-17-29-24.ndjson` and `-16-54-34.ndjson`; seconds from each probe's start):

- **`Sim` in the main menu:** it read 1 as the probe connected, at 1.6s, 15s before a load from the main menu with no `FLIGHT_END` before it, and read 1 again at 17.8s, 1s after that load's `FlightLoaded` and 17s before its `RTC_START`.
- **A Restart from the pause menu,** at 384.0s in the first run: `Sim` 0, `FlightLoaded` at 384.1s, `FLIGHT_END` and `FLT_LOAD` 72ms later, then `RTC_START` at 396.5s and `RTC_END` at 397.6s.
- **The A350's reload,** at 874.3s in the second run, sent `FlightLoaded`, then `FLIGHT_END` 50ms later, then `FLT_LOAD`.

**Changed:** sim awareness tells the menu from a flight while it's starting by the menu script's master page, not by `Sim`, and `FLIGHT_END` moves it to no stage, so a Restart is one load.

**Affects:** [03-sim-seam-and-wasm-module](03-sim-seam-and-wasm-module.md#stages).

**Evidence:** the two `.ndjson` files named above, read on 2026-10-15.

## 2026-10-15: Every sim crash our aircraft harness saw closed SimConnect's connection with no quit message before it

**Asked:** what reaches a SimConnect client when the sim crashes, so the core can tell a crash from the pilot closing the sim, for node 6.3 of the [architecture plan](../architecture/plan.md#63-the-sim-seam-and-our-wasm-module)?

**Expected:** a lost connection with no quit message, since a crashed process sends nothing.

**Found:** the aircraft harness ([aircraft log](../aircraft/log.md#2026-10-01-loading-flights-through-simconnect-works-but-the-sim-crashed-on-5-of-about-30-loads-so-we-canceled-the-unattended-session)) recorded the first of node-simconnect's `quit`, `close`, and `error` as the reason a connection ended, "the sim quit" for `quit` (read in `experiments/areas/aircraft/lib/sim.mjs`, the constructor's handlers and `lost`).
The report of each of the 5 runs in which the sim crashed, each crash with exception `0xc0000005` in the Windows Application log ([crashes.tsv](../../../experiments/areas/aircraft/results/crashes.tsv)), reads "The connection was lost: the SimConnect connection closed." (read in the five `run-*-2026-10-01-*.txt` reports in `experiments/areas/aircraft/results/`).
So in each crash, the connection closed with no quit message before it.

No run of ours has recorded a clean close, which the quit message reports: it "Specifies that the user has exited from Microsoft Flight Simulator 2024" (documented, [SIMCONNECT_RECV_ID](https://docs.flightsimulator.com/msfs2024/retail/programming-apis/simconnect/api-reference/structures-and-enumerations/simconnect_recv_id/)).
fsc-editor logs the two with different reasons and acts the same on both (read in fsc-editor, `src/main/sim/session.ts`, `ready` and `dropped`).

**Changed:** the core takes a sim whose process exits with no quit message before it as crashed.

**Affects:** [03-sim-seam-and-wasm-module](03-sim-seam-and-wasm-module.md#a-crash-and-a-close).

**Evidence:** the five run reports and `crashes.tsv` named above, read on 2026-10-15.

## 2026-10-15: Two of the three `AircraftLoaded` our client heard around a flight load came in the main menu

**Asked:** which of the sim's signals mark a load, so sim awareness raises one moment for it, for node 6.3 of the [architecture plan](../architecture/plan.md#63-the-sim-seam-and-our-wasm-module)?
The [architecture log][flight] reports `AircraftLoaded` three times through the load, which the code map read as three for one load.

**Expected:** three `AircraftLoaded` inside the load.

**Found:** p08's client stamped each signal (read in `experiments/areas/architecture/results/p08-flight-2026-10-09-17-12-31.ndjson`; seconds from the probe's start):

| s | Signal |
| --- | --- |
| 109.9 | `SimConnect_Open` returns `S_OK`, and the client subscribes |
| 163.4 | `TELEPORT_START`, `TELEPORT_DONE` |
| 171.8 | `AircraftLoaded`, the PA-24's preset path, about when the main menu's PA-24 loaded, 16s after the sim's open reply |
| 199.6 | `TELEPORT_START`, `TELEPORT_DONE` |
| 204.5 | `AircraftLoaded`, the same path |
| 220.3 | `FlightLoaded`, `CustomFlight.FLT` |
| 220.4 | `FLT_LOAD` and `FLT_LOADED` for `apron.flt`, then for `CustomFlight.FLT`, then `TELEPORT_START`, `TELEPORT_DONE` |
| 227.1 | `AircraftLoaded`, the same path |
| 236.6 | `FLIGHT_START`, `FLT_LOAD` and `FLT_LOADED` for `apron.flt`, `RTC_START` |
| 294.3 | `RTC_END`, as the pilot pressed Ready to fly |

So two `AircraftLoaded` came in the main menu, 49s and 16s before the flight's `FlightLoaded`, and one inside the load, while `FLT_LOAD` came three times inside the load.

**Changed:** sim awareness starts a load at `FlightLoaded`, takes the aircraft from the `AircraftLoaded` heard while loading, and ignores one heard anywhere else.

**Affects:** [03-sim-seam-and-wasm-module](03-sim-seam-and-wasm-module.md#sim-awareness); the code map's [cases for the bench](../architecture/02-code-map.md#cases-for-the-bench), whose first case reads the run as three in one load.

**Evidence:** the `.ndjson` named above, read on 2026-10-15.

[flight]: ../architecture/log.md#2026-10-09-in-a-flight-a-rust-client-on-simconnectdll-masks-creates-ai-objects-with-liveries-sets-input-events-reads-the-camera-and-follows-the-load-the-rust-module-echoes-raw-input-gets-a-persons-key-and-button-and-the-modules-clock-counts-the-counters-ticks-from-near-the-sims-start
