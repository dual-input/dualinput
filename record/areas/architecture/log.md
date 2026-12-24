# Architecture: log

What our experiments found for the [architecture plan](plan.md)'s nodes, newest entry first.
The probes and their raw output are in [experiments/areas/architecture](../../../experiments/areas/architecture), with the results in its `results/` folder.
Its entries on Coherent GT, SimConnect, and our module inside the sim moved into the [project memory](https://github.com/dual-input/memory) on 2026-12-24, under [Coherent GT](https://github.com/dual-input/memory/blob/main/parts/sim/coherent-gt.md), [SimConnect](https://github.com/dual-input/memory/blob/main/parts/sim/simconnect.md), and [our code in the sim](https://github.com/dual-input/memory/blob/main/parts/architecture/in-the-sim.md), so a link to one of them finds no heading here.

## 2026-10-23: A review against the simplicity rule cut eight guards, and kept every designed feature it questioned

**Asked:** which mechanisms in the designs fail CLAUDE.md's rule of 2026-10-23, that every rule, mechanism, or special case is weighed against the simplicity it costs, and added only for a failure likely enough or bad enough to matter?

**Expected:** a handful of guards against failures a sensible crew doesn't meet.

**Found:** four agents read the designs of every area but recording, about 8,500 lines, and named 22 candidates, which the user judged one by one (user, 2026-10-23):

- Eight were guards, and go, as **Changed** says.
- Two were guards worth their cost, and stay: signed backend requests, the groundwork for the signed report uploads after v1 ([a bug report](../recording/01-recording-and-bug-reports.md#a-bug-report)), and the map check's rule that a platform or engine crate depends only on the lines below its own, against a sideways dependency that Cargo, which refuses only a cycle, lets through.
- Twelve were features we designed, groundwork for a later pick, or state other units read, and stay: shadow values, `ignore`, the filter for an input event reported twice, the driven-entry test, catch-up's order from each entry's history, the hand reaching for a change made without a click, traffic's 15s staleness timer, the restart count, which receivers and the sync engine key every sender by, the internet check while a link is lost, the masking group, the firewall rule, and the profile cache's cleanup.
  That scope is in the rule now: it weighs guards, fallbacks, and special cases, not a designed feature, groundwork, or state other code reads.
- About ten designs carry dated notes that overturn so much of their body that a reader can't tell what holds, so [writing.md](../../../.claude/rules/writing.md) has such a design rewritten to its current state.

**Changed:** the user decided on 2026-10-23:

1. The sandbox's time limit counts the interrupt checks QuickJS-ng makes, one every 10,000 ticks of its own counter, where it stops a call at 100ms by the clock ([decision 047](../../decisions/047-sandbox-time-limit-counts-interrupt-checks.md)).
   A replay stops a call at the same check with nothing recorded, so a recording holds no sandbox's stops, and the loop reads no clock at all.
   A runaway call on a slower PC holds the loop longer than 100ms before it stops.
2. An aircraft counts as settled 30s after Ready to fly, with no quiet window, no 1.5-minute cap, no rule that drops an entry changing more than 5 times from the check, and no window of its own for a profile that loads late: six aircraft's switches, the PMDG 777's and the Fenix A320's among them, last changed 1.6s to 12.1s after Ready to fly, and the rule called each settled at its 30s floor ([sync log](../sync/log.md#2026-10-05-every-aircraft-restores-its-switches-within-15s-of-ready-to-fly-and-settling-timed-from-fly-misleads)).
   A restore after 30s syncs like a pilot's change, the trade of 2026-10-04 ([decision 048](../../decisions/048-settled-30s-after-ready-to-fly.md)).
3. The sim service doesn't search other packages for files that override ours, or check our own package on disk: ours won over FS Copilot's `VCockpit.js` on 2026-10-22, against the alphabet the check assumed ([install log](../install/log.md#2026-10-22-our-vcockpitjs-won-over-fs-copilots-though-fscopilot-bridge-sorts-after-dualinput-with-the-same-order-hint)), the clients crate's notification when no cockpit panel connects within 10s of the profile loading names another package's `VCockpit.js` as the likeliest cause, and the module's Missing and Differs cover our own package.
   The pilot learns of a conflict once a profile loads, without the package's name.
4. A flight-model sample carries no control generation, and a following machine drops one whose sender isn't the session's PF or whose stamp isn't newer than the last it took.
   A sample delayed across two handovers that hand control back to its sender can draw one stale point.
5. The core keeps no window to hear Windows end the pilot's session, so a shutdown or sign-out ends the core with no quit, and the crew sees a lost link where the user's call of 2026-10-11 had them see a leave.
6. The bench runs once on a pull request and once in the release's build job: its run on each merge and the release's second run go, since the setting they ran with went with partial recording.
7. Our module that stops with a routine live still raises Stopped and its notification, and the core lifts the freeze when the last routine that holds it ends, as its pilot takes control or leaves, where it lifted it the moment the module stopped, which handed the pilot a flying aircraft unasked; a stopped module can't lift the freeze itself, so the core's lift stays.
   Each routine says whether it holds the freeze, and the core sends the three unfreeze events in the input that ends the routine, with no read of the flags first, so a quit's exit, which takes no input after it, still carries them out (stage 8's code review, 2026-10-23).
8. A connection with no first message stays open until it closes: the bench never saw the 10s timeout fire, since a core that sends no first message closes its own connection first ([network log](../network/log.md#2026-10-22-on-the-bench-two-cores-join-in-11s-lose-the-link-50s-into-each-outage-and-get-it-back-01s-to-30s-after-and-every-channel-runs-within-8ms-of-the-others-through-a-lossy-relay)).
   Only a bug of ours sends heartbeats and never a first message.

**Affects:** [decision 046](../../decisions/046-sandbox-runtimes-and-limits.md), which [decision 047](../../decisions/047-sandbox-time-limit-counts-interrupt-checks.md) changes, and [decision 040](../../decisions/040-catch-up-first-final-value-order.md), which [decision 048](../../decisions/048-settled-30s-after-ready-to-fly.md) changes; [the code map](02-code-map.md), this area's [tentative decisions](decisions.md), and [the spine](01-spine.md); [plugins and the sandbox](../plugins/01-plugins.md) and [01-format-and-delivery](../profiles/01-format-and-delivery.md); [03-catch-up](../sync/03-catch-up.md), [04-order-and-recovery](../sync/04-order-and-recovery.md), and [the sync units](../sync/05-units.md); [03-sim-seam-and-wasm-module](../core/03-sim-seam-and-wasm-module.md) and [01-loop-and-edge](../core/01-loop-and-edge.md); [installing and updating](../install/01-installing-and-updating.md) and [the apps](../interface/01-apps.md); [flight-model sync](../flight-model/01-flight-model-sync.md); [01-between-machines](../network/01-between-machines.md) and [the network's units](../network/02-units.md); [the session's units](../session/02-units.md); [testing](../build/02-testing.md); [01-recording-and-bug-reports](../recording/01-recording-and-bug-reports.md); and stages 9, 12, and 15 of the [build plan](../build/plan.md).

## 2026-10-16: Reading traffic only as it changes, within 50km, once a second, and the flight model and camera at their send rates, would shrink p10's recording from 45 to 13 MB an hour

**Asked:** p10's 45 MB an hour ([below](#2026-10-16-a-flying-machine-that-hosts-traffic-at-egll-takes-in-285-mb-of-inputs-an-hour-45-mb-with-zstd-mostly-traffic-and-one-loop-carries-them-at-05-of-a-core-and-replays-them-exactly)) is too much to upload after every flight and to keep several flights of (user, 2026-10-16); how much smaller would the recording be if the core read less, since a replay needs every input it read?

**Expected:** the most from traffic, which was 87% of the raw bytes.

**Found:** [p10-lean](../../../experiments/areas/architecture/p10-lean.mjs) dropped from p10's capture the inputs each leaner read would never have taken in, and compressed the rest with zstd at level 3 ([results](../../../experiments/areas/architecture/results/p10-lean-2026-10-16-13-52-24.txt)):

| Read | Inputs a second | MB an hour, raw | MB an hour, zstd |
| --- | --- | --- | --- |
| As p10 read it | 521.2 | 285.1 | 45.4 |
| Each input's time, kind, and length as varints, in place of 14 fixed bytes | 521.2 | 266.5 | 42.5 |
| Traffic only as it changes, by FS Copilot's change gate | 191.4 | 107.0 | 39.3 |
| Traffic once a second | 292.5 | 161.7 | 31.1 |
| AI aircraft within 100km | 519.3 | 284.1 | 45.1 |
| AI aircraft within 50km | 445.5 | 244.2 | 31.0 |
| The flight model at most 20 times a second and the camera 10 | 491.0 | 268.1 | 37.9 |
| The gate, the varints, and the flight model and camera at those rates | 161.3 | 84.4 | 30.9 |
| Those, and aircraft within 50km | 85.6 | 46.2 | 17.3 |
| Those, and traffic once a second | 60.2 | 33.4 | 13.1 |
| None of traffic's positions, the flight model, or the camera, with traffic's identities kept | 11.1 | 6.8 | 0.9 |

- FS Copilot's change gate passes a state when position moves 0.1m, altitude 0.5ft, an angle 0.1°, or ground speed 0.5kt, or any switch changes, and when its 5s heartbeat is due, sending the last suppressed state first when motion resumes (FS Copilot fork, `record/traffic-atc/docs/01-design.md`, "Rate"); p10-lean added 50ft/min of vertical speed and left out the heartbeat and the suppressed state, so its gated rows run a little small.
  It cut ground vehicles from 166.8 records a second to 2.9, and aircraft from 291.2 to 125.3, but the parked objects it dropped had compressed to little anyway.
- The flight model's 20 a second is the rate its samples go out at ([01-between-machines](../network/01-between-machines.md#softening-a-short-gap)), and the camera's 10 is p10-lean's own choice, with no rate in the record behind it.
- Nearly all of the traffic was within 100km of EGLL, so a radius only cut much at 50km.
- The flight model's cap kept 13.4 records a second of the 26.0, since frames came about 38ms apart.

**Changed:** with every input it read kept for a replay, a recording shrinks only by the core reading less: with traffic read only as it changes, within 50km, once a second, the flight model and camera at 20 and 10 reads a second, and the varint header, this capture's 2 hours would be about 26 MB in place of 91 MB (arithmetic).
These are reads that [6.10](plan.md#610-flight-model-sync), [6.13](plan.md#613-avatars), and [6.14](plan.md#614-traffic-and-atc) design, and v1's scope gives traffic a 200km radius by default ([traffic sync](../product/03-v1-scope.md#traffic-sync)).
The last row is what [6.6](plan.md#66-recording-and-bug-reports) records instead: those samples left out of the recording, and nothing a pilot feels changed.

What we haven't run: SimConnect gating each object's reads itself, through a request for each object with its changed flag and each value's epsilon, which the gate stands in for; and the traffic a following machine receives over the network instead.

**Affects:** [6.6](plan.md#66-recording-and-bug-reports), and the reads of 6.10, 6.13, and 6.14.

## 2026-10-16: A flying machine that hosts traffic at EGLL takes in 285 MB of inputs an hour, 45 MB with zstd, mostly traffic, and one loop carries them at 0.5% of a core and replays them exactly

**Asked:** how many bytes an hour a recording of every input a flying machine's core takes in comes to, raw and compressed, which [6.6](plan.md#66-recording-and-bug-reports) needs to size what each PC keeps and what a bug report uploads; and does one loop carry that load and replay it, which [node 7](plan.md#7-testing) measures (both raised by 5.1)?

**Expected:** tens of MB an hour compressed: fsc-editor's capture of every `L:` variable of a PA-24 came to about 56 MB an hour as gzipped NDJSON ([5.1.1's entry](#2026-10-14-a-core-replays-a-whole-run-when-one-ordered-loop-owns-its-state-and-takes-every-input-stamped-through-one-queue-as-sans-io-cores-lmax-and-tigerbeetle-run-and-neither-actors-nor-simulation-runtimes-can-replay-a-run-from-a-pilots-pc)).

**Found:** on MSFS 2024, whose program is version 1.9.18.0 (read in Windows' Application log for the same day's crash, [crashes.tsv](../../../experiments/areas/aircraft/results/crashes.tsv)), in the Black Square Baron 58P, bksq-aircraft-baronpro 0.1.1, at EGLL with AI traffic on, while the user taxied and flew around the airport for 600s (user, 2026-10-16):

- p10's capture subscribed as the core of a flying machine that also hosts traffic would: the flight model and the camera every sim frame, 298 of the 309 names FS Copilot's 58P profile watches, as they change, AI aircraft within 200km and ground vehicles within 5km every 500ms, and p08's module's slot.
  The sim ran at 22.5 to 29.8 fps, with 142 to 153 aircraft and 0 to 248 ground vehicles around ([its console](../../../experiments/areas/architecture/results/p10-console-2026-10-16-13-52-24.txt)).
- It took in 312,702 inputs, 47.5 MB raw, 285 MB an hour: 7.57 MB with zstd at level 3, 45.4 MB an hour, and 6.79 MB at level 19, 40.7 MB an hour.

  | Inputs | A second | Raw, an hour | With zstd at level 3, of the 600s |
  | --- | --- | --- | --- |
  | AI aircraft | 291.2 | 157.2 MB | 3.61 MB |
  | Ground vehicles | 166.8 | 90.0 MB | 0.20 MB |
  | Flight model | 26.0 | 20.8 MB | 1.84 MB |
  | Camera | 26.0 | 10.3 MB | 0.42 MB |
  | Traffic identities | 1.7 | 3.7 MB | 0.01 MB |
  | Module slot | 4.9 | 1.8 MB | 0.07 MB |
  | Profile entries | 4.5 | 1.2 MB | 0.02 MB |

  Each kind was compressed apart, and the 14 bytes each input carries for its time, kind, and length take the rest of the 7.57 MB.
- Storing each record as its XOR with the last record of the same kind and object, and each time as its gap from the one before, shrank the whole by 1.07x at level 3 and 1.09x at level 19, and every byte came back ([p10-delta](../../../experiments/areas/architecture/p10-delta.mjs)).
- p10's loop ran the capture at its own pace for 600s, with made-up inputs at a session's rates beside it: 20 cockpit changes, 30 avatar poses, 10 panel messages, 50 ATC frames, 6 cursor reports, and 5 timer firings a second, a heartbeat each second, 19 job results, and 9 plugin calls stopped at their 100ms limit.
  Each flight-model input ran p04's 100 write functions in QuickJS-ng.
  - It took 385,929 inputs, 643 a second, and was busy 0.5% of the time.
  - An input waited in the queue 11µs at the median, 92µs at p99, 53.7ms at p99.9, and 100ms at most, the stops at the plugin's limit holding back the inputs behind them.
  - A flight-model input took 98.7µs on average to handle, and 2.97ms at most.
  - Its recording came to 12.95 MB with zstd at level 3, 77.7 MB an hour, more than the capture alone because the made-up inputs' bytes are random (read in `recording/loop/src/main.rs`, `Noise::bytes`).
  - It replayed that recording twice, in 1.8s and 1.9s, 331 and 324 times faster than it ran, and both replays put out 1,929,091 outputs whose hash matched the live run's.

**Changed:**

- A flying machine that hosts traffic in a busy area records about 45 MB an hour with zstd, and traffic is most of it: 87% of the raw bytes, and half of the compressed.
  So the reading radius and rate that traffic sync's design picks ([6.14](plan.md#614-traffic-and-atc)) set a recording's size more than its encoding does.
- The flight model and the camera come every sim frame, so at the 89 updates a second of p08's flight in a PA-24 they would take about 3 times the bytes they took at 26 fps (arithmetic, unmeasured).
- Plain zstd stays: storing records as differences gained under 10%.
- One loop carried a busy flying machine's load at 0.5% of a core, and replayed it exactly, an hour in about 11s at this rate, against the budgets of 20% of a core ([02-code-map](02-code-map.md#budgets)) and an hour in under 6 minutes ([01-loop-and-edge](../core/01-loop-and-edge.md#budgets)).

What we haven't run: a following machine, whose inputs are the crew's messages rather than the sim's flight model and traffic; a flight longer than 10 minutes; a frame rate near 89; and an area with little traffic.

**Affects:** [6.6](plan.md#66-recording-and-bug-reports)'s and [node 7](plan.md#7-testing)'s items raised by 5.1, 02-code-map's [left open](02-code-map.md#left-open) items on how much of the queue a recording keeps and whether one loop meets its budgets, and [recording and bug reports](../product/03-v1-scope.md#recording-and-bug-reports)' open question of how big a flight's recording is.

**Evidence:** [the capture's report](../../../experiments/areas/architecture/results/p10-recording-2026-10-16-13-52-24.txt), the capture itself compressed with zstd as `results/p10-capture-2026-10-16-13-52-24.bin.zst`, [p10-delta's output](../../../experiments/areas/architecture/results/p10-delta-2026-10-16-13-52-24.txt), and [the loop's report](../../../experiments/areas/architecture/results/p10-loop-2026-10-16-13-52-24/p10-loop-run.txt).

## 2026-10-15: Cargo refuses two crates of one name in a workspace, and p10's loop reaches no crate that does I/O

**Asked:** can the platform's `helper` crate and the helper's program share a name in one workspace, and does p10's loop, which embeds QuickJS-ng, reach any crate on the map check's list of crates that do I/O (node 5's map)?

**Expected:** no to the first; and no to the second, since rquickjs and zstd build their C code themselves.

**Found:** on our development machine, with Cargo 1.95.0 ([results](../../../experiments/areas/architecture/results/map-checks-2026-10-15.txt)):

- A workspace with two members both named `helper` failed `cargo metadata` with "two packages named `helper` in this workspace".
- p10's loop has 11 crates besides itself among its normal dependencies, rquickjs 0.14.0 and zstd 0.13.3 among them, none of them tokio, a Windows crate, or `getrandom`.

**Changed:** each crate in `apps/` is named `crosscheck-` and its folder, and the I/O list holds the Windows crates and `getrandom`.

**Affects:** [02-code-map](02-code-map.md#the-units).

## 2026-10-15: Cargo takes globs in `default-members` too, and esbuild's metafile leaves out a type-only import

**Asked:** can the root `Cargo.toml` name its members and default members by globs, so deleting a feature's folder needs no edit there, and can the map check read one feature's import of another's types from esbuild's metafile (node 5.4)?

**Expected:** yes to the first, since Cargo documents globs in `members`; and no to the second, as node 5.4's review had found in a scratch run.

**Found:** on our development machine, with Cargo 1.95.0 and esbuild 0.28.2 ([p12](../../../experiments/areas/architecture/p12-map-inputs.mjs), [results](../../../experiments/areas/architecture/results/p12-map-inputs-2026-10-15-13-42-40.txt)):

- A workspace naming `features/*/core` in both `members` and `default-members` built both features' crates and the program that lists them, and left out a member named only in `members`, whose build script would have failed.
- A file whose only import of another feature's file was `import type` got a metafile listing no import, while a file importing a value from it got one.

**Changed:** the map check reads TypeScript imports through the TypeScript compiler rather than esbuild's metafile, and the workspace names its members by globs.

**Affects:** [02-code-map](02-code-map.md#the-workspace).

## 2026-10-14: A core replays a whole run when one ordered loop owns its state and takes every input stamped through one queue, as sans-IO cores, LMAX, and TigerBeetle run, and neither actors nor simulation runtimes can replay a run from a pilot's PC

**Asked:** how do current designs run an app's core and its extensions, on one ordered loop or as concurrent tasks, so that deleting an extension leaves the rest whole, a run replays exactly from its recorded inputs, order holds at the sim's frame rate, and plugins in QuickJS-ng reach a subset of the same hooks (node 5.1.1)?

**Expected:** one ordered loop, carrying to every input of the core what fsc-editor's replay did for sim events alone, which "swaps the source of events and changes nothing else" (fsc-editor, `src/main/sim/replay.ts`).

**Found:** a research read, on 2026-10-14, of each design's documentation and source ([results](results/2026-10-14-host-research.txt)), where we read the lines marked checked ourselves:

- **One loop, with I/O at its edges.**
  noq-proto, the QUIC core under iroh 1.3, "contains no networking code and does not get any relevant timestamps from the operating system", and takes the time as an argument (read in noq-proto 1.3.0, `src/lib.rs`; checked).
  str0m "never calls `Instant::now()` itself" (documented, [str0m](https://github.com/algesten/str0m)).
  LMAX runs its business logic on one thread, rebuilds its state by replaying its input events, and ends a slow external call "with an output event", because on one thread it "will halt the entire order processing machine" (documented, [Fowler, 2011-07-12](https://martinfowler.com/articles/lmax.html)).
  TigerBeetle's core is single-threaded (documented, [ARCHITECTURE.md](https://github.com/tigerbeetle/tigerbeetle/blob/main/docs/ARCHITECTURE.md)), and Polar Signals writes each component as synchronous calls that run to completion (documented, [Subiotto, 2025-07-08](https://blog.polarsignals.com/blog/posts/2025/07/08/dst-rust)).
- **Replaying a run from the field.**
  On Age of Empires, "a game recording gave us a great way of passing around repro cases for bugs" (documented, [Bettner and Terrano, GDC 2001](https://www.gamedeveloper.com/programming/1500-archers-on-a-28-8-network-programming-in-age-of-empires-and-beyond)).
  Riot replayed each frame's recorded packets into League of Legends' server, recorded "above our low-level network system", after fixing five kinds of divergence: six clock APIs, several random number generators, uninitialized variables, containers ordered by pointer, and differences between operating systems (documented, [Riot, 2017-06-20](https://www.riotgames.com/en/news/determinism-league-legends-implementation)).
  So our core records the messages iroh delivers, and iroh's own I/O stays out of the replay.
- **Simulation runtimes**, madsim, turmoil, and shuttle, reproduce a simulated run from a seed, with mocked I/O and a virtual clock (documented, [turmoil 0.7.2](https://docs.rs/turmoil/0.7.2/turmoil/), [madsim](https://github.com/madsim-rs/madsim), [shuttle](https://github.com/awslabs/shuttle)).
  Nothing simulates a pilot's sim, crew, and panels, so none of them replays a run from a pilot's PC; they fit a bench of two cores on one PC.
- **Actors on tokio,** one per feature, leave the order between features to the scheduler, so two features answering one moment could write to the sim in either order, and a replay would need every delivery recorded (inference).
  A QuickJS `Runtime` is `Send` only with rquickjs's `parallel` feature (read in rquickjs-core 0.14.0, `src/runtime/base.rs`), so a plugin actor would need a thread of its own.
- **Registering a feature.**
  Zed's own features are crates, each started by one call in `main`, such as `editor::init(cx)` (read in Zed's main branch on 2026-10-14, `crates/zed/src/main.rs`).
  Bevy registers a plugin through `Plugin::build(&mut App)`, but "systems run in parallel by default whenever possible", and a message race is possible "If no ordering is applied" (documented, [Bevy 0.20.0](https://docs.rs/bevy/0.20.0/bevy/app/trait.Plugin.html), [quick start](https://bevy.org/learn/quick-start/getting-started/ecs/), [Messages](https://docs.rs/bevy/latest/bevy/ecs/message/struct.Messages.html)).
  VS Code's activation events and contribution points match a plugin that loads with its profile and a profile block (documented, [activation events](https://code.visualstudio.com/api/references/activation-events), [contribution points](https://code.visualstudio.com/api/references/contribution-points)).
- **What breaks a replay on our stack.**
  - QuickJS-ng reads the wall clock when it makes a context, seeding `Math.random` and its hash seed (read in rquickjs-sys 0.14.0, `quickjs/quickjs.c`, `JS_NewContextRaw`; checked), and again in `Date.now` (same file, `js_Date_now`; checked), in `new Date()` and `Date()` (same file, `js_date_constructor`; checked), and in `performance.now` (same file, `js_perf_now`; checked).
    Our 100ms limit runs on the clock too, while QuickJS-ng calls the interrupt handler once every 10,000 ticks of its own counter (same file, `JS_INTERRUPT_COUNTER_INIT`; checked).
  - A `HashMap`'s iteration order is randomly seeded (documented, [std](https://doc.rust-lang.org/std/collections/struct.HashMap.html)).
  - The x64 Universal C Runtime picks its FMA3 math by CPU, and "Differences may also be observable between computers" (documented, [`_set_FMA3_enable`](https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/get-fma3-enable-set-fma3-enable)); whether Rust's `f64` functions reach it on our target is unverified.
  - tokio's RNG takes a seed only behind `tokio_unstable` (read in tokio 1.53.2, `src/runtime/builder.rs`, `Builder::rng_seed`).
- **Size,** unmeasured for our core.
  fsc-editor's 115s capture of a PA-24, with every `L:` variable watched, holds 243,858 changes in 1.8MB of gzipped NDJSON (read in fsc-editor, `src/main/sim/fixtures/README.md`, "pa24-many-controls", and the file's size; checked), about 56MB an hour (arithmetic).

**Changed:** 5.1's answer starts from one ordered loop, as the research recommends.
Edge tasks for SimConnect, iroh, the WebSocket clients, and the helper's pipe, and a pool for slow work, stamp each input with its time and queue it.
The loop owns the host's state, every feature, and the QuickJS-ng runtimes, runs synchronous handlers in the order features registered, and never reads a clock or does I/O itself; slow work leaves as an output and comes back as an input.
Recorded with a header holding the build and the profile's hash, the queue replays the core exactly on the same build.
Its costs come with it:

- A multi-step flow, such as catch-up, is a state machine written out, not an `async` function.
- A slow handler delays every input behind it: at 89 sim updates a second, one plugin call at its 100ms limit holds back about 9 updates, in order, none lost (arithmetic).
- The loop's crates keep these rules: no iterating a `HashMap`, no `Instant::now`, no random number generator the operating system seeds, no threads, and no `.await`.
  Clippy's [`disallowed_methods`](https://rust-lang.github.io/rust-clippy/master/index.html#disallowed_methods) fails a build that calls a listed function, and its `iter_over_hash_type` one that loops over a `HashMap`, but no lint catches `.await` or I/O, so keeping tokio and every crate that does I/O out of the loop's crates is what stops them.
- QuickJS-ng's `Math.random` and `Date.now` become host functions on the loop's time and a recorded seed, and its time limit becomes a count of interrupt calls, recorded where it fired.

**Affects:** node 5.1 of the [architecture plan](plan.md#51-the-platforms-interface); and [recording and bug reports](../product/03-v1-scope.md#recording-and-bug-reports)' open question of how big a flight's recording is, since the loop's inputs are what a recording would keep.

**Evidence:** [results/2026-10-14-host-research.txt](results/2026-10-14-host-research.txt), the research agent's report, and the four lines marked checked, read on 2026-10-14.

## 2026-10-09: ts-rs, with 64-bit integers set to numbers, generates TypeScript that matches what serde_json sends; specta needs two opt-ins, typeshare can't express our messages, and the data slots keep one layout on x86_64 and wasm32

**Asked:** which of ts-rs, specta, and typeshare generates TypeScript types from a Rust crate of messages that match what serde_json sends; do the same messages reach TypeScript running in QuickJS-ng through rquickjs; and do the data slots' structs keep one layout on x86_64 and wasm32 (node 1.4.1)?

**Expected:** all three would generate usable types, each needing an opt-in for 64-bit integers, since Coherent GT has no `BigInt`.

**Found:** on our development machine, Windows 10.0.26200, rustc 1.95.0, with serde 1.0.229, serde_json 1.0.151, uuid 1.27.0, ts-rs 12.0.1, specta 2.0.0-rc.25 with specta-typescript and specta-serde 0.0.12, typeshare 1.0.5 with typeshare-cli 1.13.4, rquickjs 0.14.0 (QuickJS-ng 0.16.2), TypeScript 7.0.2, and esbuild 0.28.2.
The crate's messages cover an internally tagged enum with struct variants, an adjacently tagged enum with newtype variants, a unit enum, an `Option` sent as `null` and one left out when empty, a `Vec`, a map, a UUID sent as text, and a time in µs as a `u64`.
TypeScript's compiler, under `--strict`, checked 5 sample messages and their 5 replies as serde_json wrote them against each generator's types, 5 deliberately wrong messages that each had to fail, and a plugin that answers each message; typeshare's types, with the replies' enum left out, faced the 5 messages and 4 of the wrong ones.

- **ts-rs** wrote types on its defaults, but typed each `u64` as `bigint`, so the 2 sample messages carrying a time and their 2 replies failed with "Type 'number' is not assignable to type 'bigint'", and the plugin's `sentAtUs + 1` failed with "Operator '+' cannot be applied to types 'bigint' and '1'".
  With its large-integer setting at `number`, every sample, reply, and the plugin passed, and each wrong message failed.
- **specta** refused twice: its `Format` refused the field left out when empty ("`skip_serializing_if` requires `PhasesFormat`"), and `PhasesFormat` refused the `u64` ("Specta forbids exporting BigInt-style types").
  With `PhasesFormat` and each `u64` field marked `specta_typescript::Number`, every check passed.
  It typed each `f32` and `f64` as `number | null`, and wrote `Notice`, the type with the field left out when empty, twice, as `Notice_Serialize` and `Notice_Deserialize`, which came out the same here.
- **typeshare** refused the `u64` ("Unsupported type"), and with each one marked `U53`, refused the internally tagged enum: "Serde content attribute needs to be specified for algebraic enum ToCore".
  With that enum left out, 3 of the 5 samples failed, because it typed `flying` as optional where serde_json sends `null`, and made `Level` a TypeScript `enum`, which rejects the `"warning"` and `"error"` that serde_json sends and is code that runs rather than only a type.
  Its file also failed on its own, naming `BTreeMap`, which TypeScript doesn't have.
- **QuickJS-ng**, handed each sample as an object through its own JSON parser, ran the plugin compiled by esbuild, and 4 of the 5 replies came back equal to what Rust expected.
  The fifth carried a time of 2^53 + 1µs, 9,007,199,254,740,993, which JavaScript held as 9,007,199,254,740,992, so its reply came back 2µs short.
  2^53µs is about 285 years, so a time in µs since boot fits a JavaScript number, and a 64-bit ID doesn't.
- **The data slots' structs** compiled with their size and offset assertions for both x86_64 and wasm32-wasip1, and read back from each build the same layout: the control slot 32 bytes, aligned to 8, with its fields at offsets 0, 4, 8, and 16, and the pose 48 bytes, with `lat` at 8 after 4 bytes the compiler added.
  A struct holding a `usize` took 16 bytes with that field at 8 on x86_64, and 8 bytes with it at 4 on wasm32.

**Changed:** ts-rs does what 1.4 needs with one setting; specta does with two opt-ins, on a release candidate; and typeshare takes a `u64` once each is marked, but can't express an internally tagged enum without changing the messages themselves.
A 64-bit integer reaches TypeScript exactly only up to 2^53, so an ID crosses as text, and a struct in a data slot holds only fixed-width fields.

What we haven't run: the types in Coherent GT itself, which never sees them, since types erase when compiled and the messages arrive as JSON; a check in CI that the generated files match the crate; and Tauri's commands between the desktop app's pages and its Rust side, whose calls tauri-specta types (documented, [tauri-specta](https://docs.rs/tauri-specta/2.0.0-rc.21/tauri_specta/)), while ts-rs types only the messages they carry.

**Affects:** node 1.4's answer.

**Evidence:** `results/p07-types-2026-10-09-12-06-44.txt`.

## 2026-10-08: Embedded in Rust, QuickJS runs 100 write functions a frame in 75µs, idles under 1 MB, and holds its memory and time limits, while V8's memory limit failed until TurboFan was off

**Asked:** what do QuickJS and V8, embedded in a Rust program, cost to start, hold idle, and call, running a plugin and 100 profile write functions compiled from TypeScript, and do their memory and time limits stop a runaway script without taking the program down (node 1.3.5)?

**Expected:** both engines well under a millisecond a frame, and both limits holding in both engines.

**Found:** on our development machine, Windows 10.0.26200, with p04's hosts built by rustc 1.95.0: QuickJS-ng 0.16.2 through rquickjs 0.14.0, V8 15.2.124.1 through the `v8` crate 152.2.0, and Node v22.23.1's `vm` module as a baseline.
A hypothetical plugin, 100 write functions, and runaway scripts were compiled from TypeScript by esbuild 0.28.2.
Each frame called all 100 write functions, each crossing once into a host function, 60 times a second for 10s.
Limits were 64 MB of memory and 100ms of time.
Other builds were running on the machine, so the p99 and CPU figures are noisy; the means of two runs agreed within about 10%.

| Engine | Startup in the process | Memory idle, private working set and working set | A frame of 100 calls, mean and p99 | CPU, share of one core |
| --- | --- | --- | --- | --- |
| QuickJS | 1.7ms | 0.9 MB and 5.2 MB | 75µs and 155µs | 0.55% |
| V8 | 5.5ms | 3.4 MB and 13.1 MB | 81µs and 221µs | 0.76% |
| V8 with `--no-turbofan` | 5.7ms | 3.4 MB and 13.1 MB | 87µs and 336µs | 0.74% |
| Node `vm` | 2.4ms | 12.1 MB and 37.4 MB | 82µs and 300µs | 0.92% |

- In every engine, all 60,000 calls arrived and their checksums matched.
- QuickJS's memory limit stopped endless allocation in 88ms with "InternalError: out of memory", and its interrupt handler stopped an endless loop at 100ms; the host caught both and ran the next 10 frames correctly.
- V8's watchdog stopped an endless loop in 104ms through `TerminateExecution`.
  Its near-heap-limit callback asked for termination 17 times while endless allocation went on, and the process died at the 1 GB cap with "Fatal JavaScript out of memory".
  With `--no-turbofan`, the same callback stopped the allocation in 50ms, and the host ran on; the probe's agent read a failure with `--no-maglev` alone in a run whose output wasn't saved, so that TurboFan rather than Maglev is the cause is unverified.
- V8's heap limit doesn't count ArrayBuffers: 256 MB of them passed the 64 MB limit until the host gave V8 an allocator that counted them.
- Node's `vm` stopped an endless loop with its `timeout`, after 114ms, but has no memory limit: under `--max-old-space-size=64`, endless allocation ended the whole process.
  A worker thread with `resourceLimits` ended alone and the main thread ran on in both runs, but in the first run the 10 frames after it didn't match their checksums, and in the second they did.
- Endless recursion ended with a RangeError in every engine, and every host ran on.

**Changed:** either engine runs a profile's write functions every frame for under 0.1ms, so the engine's cost doesn't decide the core's language.
QuickJS held both limits as built, with the smallest footprint; V8 holds its memory limit only with TurboFan off and with an allocator that counts ArrayBuffers; Node's `vm` holds no memory limit, so a Node core would sandbox write functions in a worker thread or an embedded engine.

What we haven't run: a real profile's write functions and a real plugin, and the engines inside a core that's doing everything else at the same time.

**Affects:** node 1.3's answer, and the sandbox for write functions in [step 7 of the product plan](../product/plan.md#7-tech-stack-and-architecture).

**Evidence:** `results/p04-embedded-engine-2026-10-08-20-01-09.txt` and `-20-03-54.txt`.

## 2026-10-08: A Tauri 2 window takes 72.3 MB of memory over seven processes against Electron's 66.5 MB over four, its program is 8.0 MB against 347.4 MB, and its Rust side's WebSocket sends no Origin

**Asked:** what does a Tauri 2 window cost in memory against an Electron window showing the same page, and what `Origin` does a WebSocket send from a Tauri page and from Tauri's Rust side (node 1.3.6)?

**Expected:** Tauri lighter in memory as well as on disk, since its pages run in the system's shared WebView2 rather than a Chromium of its own.

**Found:** on our development machine, Windows 10.0.26200, while MSFS 2024 was starting, with p05's two apps each showing one static page: Tauri 2.12.1 on WebView2 Runtime 154.0.4258.62, built by rustc 1.95.0 with no Tauri CLI, and Electron 43.4.0.
Memory is the private working set, which Task Manager's Memory column shows, at the end of 60s idle after 15s to settle, summed over each app's processes:

| App | Processes | Memory | Working set | Private bytes | CPU over the 60s | On disk |
| --- | --- | --- | --- | --- | --- | --- |
| Tauri 2 | 7: the app and WebView2's browser, GPU, renderer, network, storage, and crash handler | 72.3 MB | 334.7 MB | 151.7 MB | 0.16% of one processor | 8.0 MB |
| Electron 43 | 4: main, GPU, renderer, and network | 66.5 MB | 274.3 MB | 147.0 MB | 0.18% of one processor | 347.4 MB |

- The Tauri app's own process took 3.9 MB, and WebView2's browser process 26.5 MB of the rest.
  WebView2's runtime takes 861.2 MB on disk, shared by every app that uses it and installed with Windows 11, so we wouldn't ship it.
- Tauri's page sent the `Origin` `http://tauri.localhost`, Tauri's Rust side, through tokio-tungstenite 0.30.0, sent none, and Electron's page sent `file://`.
- Each app ran once, and the Tauri app had run once for 10s before, so its WebView2 data folder already existed.

**Changed:** Tauri saves disk, not memory: its window took 5.8 MB more than Electron's.
A Tauri desktop app passes the core's `Origin` check by connecting from its Rust side, as an Electron one does from its main process.

What we haven't run: a second run of each, and a real interface rather than a static page.

**Affects:** node 1.3's answer, and the tentative decision on [the core's `Origin` check](decisions.md#the-core-accepts-a-websocket-only-with-the-sims-origin-or-none).

**Evidence:** `results/p05-tauri-window-2026-10-08-19-40-06.txt`.

## 2026-10-08: A Rust program captures one process's audio, plays on a device it looks up by name, and receives keyboard and HID input through Raw Input in sink mode, and builds with Visual Studio's linker

**Asked:** can a Rust program do the native work the core's helper would do, which is to capture one process's audio through WASAPI's process loopback, capture a microphone, play on an output device it picks, and read input through Raw Input in sink mode, and does it build without Visual Studio (node 1.3.3)?

**Expected:** yes to each job, since the `wasapi` crate 0.25 has `new_application_loopback_client` and `windows-sys` has Raw Input, and a build for Rust's GNU target linking with Rust's own MinGW tools.

**Found:** on our development machine, Windows 10.0.26200, with p02's helper built by rustc 1.95.0 on `wasapi` 0.25.0 and `windows-sys` 0.59.0:

- One copy played a 440Hz tone at −26dBFS peak on "Speakers (Focusrite USB Audio)", the default output device, which it looked up by that name among the output devices; it didn't try a device other than the default.
  A second copy captured the first's process tree through process loopback at 48,000 frames a second, and read −29.0dBFS RMS and −26.0dBFS peak each second, the tone's own level.
- The default input device, "Analogue 1 + 2 (Focusrite USB Audio)", gave 48,000 frames a second at about −65dBFS RMS; whether a microphone was connected to it is untested, and the three devices named as microphones weren't tried.
- Registered in sink mode for keyboards, joysticks, and gamepads, the helper received all three presses and releases of F24 that another copy sent, from device 0, which marks input a program sent, while its own window never had the focus.
  In the same 4s it received 1,447 HID reports from four devices nobody touched, which nothing identified.
- The build for the default target, x86_64-pc-windows-msvc, linked with Visual Studio 2022's linker, in 17s, to 238,592 bytes.
- The build for x86_64-pc-windows-gnu failed.
  With the target added to the MSVC toolchain, rustc found no `dlltool.exe`.
  With Rust's GNU toolchain, 1.99.0, its own `dlltool.exe` failed at `CreateProcess`, which we take to be the assembler it calls and Rust doesn't ship (unverified).
  The `windows` crates need it to build their import libraries.
  The probe's saved output says only that the GNU build wasn't there; these two failures were read in the build's console.

**Changed:** Rust does each job the helper needs, through crates that already wrap them.
On Windows, the helper's build takes a C toolchain besides Rust: the MSVC target linked with Visual Studio 2022's linker, and rustup documents Visual Studio's "Desktop Development with C++" workload for it, and says the Build Tools edition, without the IDE, needs a license to Visual Studio's Community, Professional, or Enterprise edition ([rustup](https://rust-lang.github.io/rustup/installation/windows-msvc.html)); a full MinGW for the GNU target is untried.

What we haven't run: Raw Input with the sim in front, which the take-control input's [tentative decision](decisions.md#the-core-catches-the-take-control-key-and-buttons) leaves open; a key a person pressed rather than one a program sent; which devices the HID reports came from; a microphone; and an output device other than the default.

**Affects:** node 1.3's answer, and the tentative decisions on [the take-control input](decisions.md#the-core-catches-the-take-control-key-and-buttons) and [the audio](decisions.md#the-core-runs-dual-inputs-audio).

**Evidence:** `results/p02-rust-helper-2026-10-08-17-14-54.txt`.

## 2026-10-08: A tray icon alone costs 1.0 MB of memory in Rust, 1.6 MB in .NET Native AOT, 5.1 MB in WinForms, and 39.7 MB over three processes in Electron

**Asked:** what does a process that shows only a tray icon cost, idle, in each runtime the watcher could run in (node 1.3.1)?

**Expected:** Electron well above the others, since its executable took 35 MB running as plain Node (measured on our development machine, 2026-10-06, with Node 22.23.1).

**Found:** on our development machine, Windows 10.0.26200 with 16 logical processors, p01 started each program, waited 15s after its icon appeared, then left it idle for 60s.
Memory is the private working set, which Task Manager's Memory column shows, summed over the program and every process it started:

| Runtime | Processes | Memory | Working set | Private bytes | On disk |
| --- | --- | --- | --- | --- | --- |
| Node v22.23.1, no tray icon, for comparison | 2, with `conhost` | 11.0 MB | 38.4 MB | 16.7 MB | 83.0 MB |
| Electron 43.4.0's main process | 3 | 39.7 MB | 165.9 MB | 104.7 MB | 347.4 MB |
| .NET 9 WinForms, self-contained single file | 1 | 5.1 MB | 33.3 MB | 8.1 MB | 107.7 MB |
| .NET 9 Native AOT, calling `Shell_NotifyIconW` | 1 | 1.6 MB | 11.3 MB | 3.3 MB | 1.1 MB |
| Rust 1.95.0, calling `Shell_NotifyIconW` | 1 | 1.0 MB | 9.6 MB | 1.4 MB | 0.1 MB |

- None of them used any processor time that Windows recorded in the 60s.
- Electron started two processes beside its main one, of 15.4 MB and 6.3 MB.
- Node's working set, 31.3 MB for `node` itself, agrees with the 29 MB measured on 2026-10-06.
- The Native AOT build linked with Visual Studio 2022's `link.exe`, and found it only once the Visual Studio Installer's folder was on `PATH`.

**Changed:** a watcher in Rust costs the pilot about 1 MB all day, a tenth of an idle Node process, and one in Electron about 40 MB.

**Affects:** node 1.3's answer, and the watcher's row in [01-spine](01-spine.md#components).

**Evidence:** `results/p01-tray-runtimes-2026-10-08-17-12-53.txt`.
