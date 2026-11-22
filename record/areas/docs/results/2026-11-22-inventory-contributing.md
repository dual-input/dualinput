# Stage 22e inventory: Contributing

What the docs' Contributing section must cover, for developers and for profile authors who send a pull request, swept from the worktree at `claude/stage-22e-docs-94cd74` on 2026-11-22.
38 items in 7 groups, then three lists: record and code disagree, left out, and open questions.
Paths are from the repository's root.
Status: every build stage before 22 is done, and 22, 22b, 22c, and 22f are done; 22d (the profile extension), 22e (the docs), and 23 (v1's release) are open (`record/areas/build/plan.md`).

Each item: **need** · weight · for · status · sources, then notes.

## A. Setting up

### A1. Developer: "set up a Windows PC to build and test Dual Input"

core · developers · built · `record/areas/architecture/02-code-map.md` ("Building every target", its "On a new PC" steps), `rust-toolchain.toml`, `package.json`, `tools/setup.ts`, `tools/msfs-sdk/src/main.rs`, `msfs-sdk.txt`, `.cargo/config.toml`, `record/areas/build/01-the-build.md` ("The C runtime", "The SDK")

- Windows only: the target is `x86_64-pc-windows-msvc`, and CI runs on Windows runners only, "because Dual Input runs only on Windows" (02-code-map, "CI").
- The steps the code map gives, in order: Visual Studio Build Tools with the C++ workload; rustup, then `rustup toolchain install` in the repository, which reads `rust-toolchain.toml` (1.95.0, rustfmt, clippy, `wasm32-wasip1`); LLVM, for bindgen; Node at `package.json`'s `engines`, `>=22.18.0`; `npm ci`; `node tools/setup.ts`; then `cargo build`, `cargo test`, and `node tools/build.ts`.
- `npm ci` installs two of our own repositories from GitHub, `dual-input/coherent-checks` and `dual-input/msfs-tailwind`, pinned to a commit by the lockfile.
- `node tools/setup.ts` installs cargo-msfs v1.1.0 from navigraph's git, then the SDK version `msfs-sdk.txt` names (1.8.1) into `%APPDATA%\cargo-msfs\data\msfs2024`, unpacked without running its installer; it skips what's installed, so it's safe after every pull.
- Building, checking, and the bench need no MSFS and no SDK installed by hand.
- Never set `RUSTFLAGS`, even to an empty string: it silently replaces `.cargo/config.toml`'s `+crt-static` and cargo-msfs's own link flags, and `dualinput-core` then stops with `dualinput-core must link the C runtime statically: RUSTFLAGS replaced the +crt-static of .cargo/config.toml`.
  The reason: a replay must compute what the run did, so every program carries its own copy of the C runtime's math.
  A newcomer with `RUSTFLAGS` set globally meets this first.
- The toolchain is pinned so every copy of a commit builds with one compiler, since a recording names the rustc that built it and a replay built with another warns.
- When a pull changes `msfs-sdk.txt`, the build stops and names `node tools/setup.ts`.
- Unverified: whether a developer's PC needs `LIBCLANG_PATH`; CI sets it to `C:\Program Files\LLVM\bin` because the runner image sets none (`.github/workflows/ci.yml`).
- The steps give no disk space or time (see open questions).

### A2. Developer: "install the extra tools only some tasks need"

occasional · developers · built · `tools/release.ts`, `tools/lib/stock.ts`, `tools/figure.ts`, `tools/sim/friends.ts`, `tools/screenshots.ts`, `CLAUDE.md` ("Nothing personal in the tree"), `tools/figure-viewer/serve.ts`, `src/engines/aircraft-model/tests/installed.rs`

- The .NET 8 SDK or later: only for `node tools/release.ts pack`, which installs `vpk` into `target/vpk` the first time.
- MSFS 2024's Steam edition: for sessions in the sim, and for the build's check of the sim's stock files, which finds the sim through Steam's `libraryfolders.vdf` and skips the comparison on a PC without it.
- The SDK installed by its own installer, at `MSFS2024_SDK` or `C:/MSFS 2024 SDK`: only for `node tools/figure.ts recompile` (see disagreements, item 7).
- cloudflared, on the PATH or named by `--cloudflared`: only for `tools/sim/friends.ts`.
- Git Bash: for CLAUDE.md's personal-data check (E2).
- The Edge that Windows installs: for `tools/screenshots.ts`, through playwright-core.
- The Black Square Baron 58P installed: for `tools/figure-viewer`, aircraft-model's `installed` test, and several `tools/sim/` scripts; it's payware (`record/areas/docs/decisions.md`).

### A3. Profile author: "check my profile on my own PC before I send it, or send it without a full setup"

core for profile authors · profile authors · built; the extension waits on 22d · `.github/workflows/profiles.yml`, `tools/profile-builder/src/main.rs`, `record/areas/architecture/02-code-map.md` ("Profiles in this repository"), `record/areas/build/01-the-build.md` ("Authoring tools"), `record/areas/profiles/02-units.md`, `src/platform/profile-loader/src/lib.rs`

- CI's profiles job needs no SDK: it installs the toolchain, runs `npm ci`, since the builder compiles in TypeScript 6.0.3's `typescript.js` from `node_modules`, then runs `cargo run --locked -p dualinput-profile-builder -- build profiles`, which fails on any error.
  So a local check takes Build Tools, rustup, Node, and `npm ci`, and that one command; whether it needs LLVM is unverified.
- Without that setup an author sends the pull request and reads CI's check (01-the-build, "Authoring tools").
- The code map designs two lighter paths for "the profiles' contributor documentation": a sparse clone (`git clone --filter=blob:none --sparse https://github.com/dual-input/dualinput.git`, `cd dualinput`, `git sparse-checkout set profiles`) and GitHub's web editor, which forks and opens a pull request.
  A sparse checkout of `profiles/` alone can't run the builder, which builds from the whole workspace (inference).
- A profile is a file in `profiles/aircraft/`, such as `profiles/aircraft/bksq-baronpro.yaml`, the tree's only one; modules go in `profiles/modules/`.
- Testing in a session goes to the profile authors' section: test sessions load bundles from `profiles\local\` in the core's data folder, and `dualinput-profile-builder watch <profile> --out <folder>` builds on each save (see disagreements, item 3).

### A4. Both: "find my way around the repository"

core · both · built · `CLAUDE.md` ("Layout"), `record/areas/architecture/02-code-map.md` ("The workspace", "The units"), `tools/map-check.ts` (its header)

- `src/` holds the product by tier: `engines/` (libraries that know nothing of Dual Input), `platform/`, `features/` (each with `core/`, `routines/`, `panel/`, `efb/` as it needs), `apps/` (`core`, `core-helper`, `desktop`), `sim-package/` (the WASM module, its routines, the pages, the sim's stock files), `packages/` (`ui`, the kit, and `crew`), `backend/`, `relays/`, `docs-site/`.
- `tools/` holds what builds, checks, and tests; `docs/` the pages; `record/` the documents agents write, mapped by `record/index.md`; `experiments/areas/<area>/` the probes; `profiles/` the profiles.
- A new part of Dual Input goes in a folder under `src/`, never at the root.
- The page points to folders and files; it documents no single function (docs decisions).

## B. Building and running

### B1. Developer: "build everything the tree holds"

core · developers · built · `tools/build.ts`, `Cargo.toml`, `tools/lib/pages.ts`, `tools/lib/stock.ts`, `record/areas/build/01-the-build.md`

- `node tools/build.ts` first checks the installed SDK, the stock files, and the banner's compiled panel against its source, then writes the messages' types, builds the desktop app's pages, runs `cargo build` at the root and in `src/apps/desktop`, bundles our code in the sim with esbuild and runs `node --check` and the Coherent GT check on each file, builds the WASM module with cargo-msfs, and lays out our package in `target/sim-package/dualinput`.
- A plain `cargo build` builds the default members, which leave out the WASM module, whose build script needs what cargo-msfs sets.
- `src/apps/desktop` is a Cargo workspace of its own, so `cargo` at the root never reaches it.
- `node tools/build.ts release` builds the release programs and lays out `target/release-folder`, which CI packs.
- On a PC whose Steam sim updated `VCockpit.js` or BlurPage's files, the build stops: run `node tools/stock.ts` and commit what it changed; on a beta branch the build only warns, so a beta's files never reach pilots.

### B2. Developer: "try my build in the sim"

core · developers · built in parts; no general procedure · `tools/build.ts`, `tools/lib/install.ts`, `record/areas/build/01-the-build.md` ("Our package"), `src/apps/core/src/lib.rs`, `src/platform/network/build.rs`, `record/areas/architecture/02-code-map.md` ("Left open"), `tools/sim/clients.ts`

- `node tools/build.ts install` copies the package into each edition's `Community`, found from each `UserCfg.opt` (Steam's in `%APPDATA%`, the Microsoft Store's in `%LOCALAPPDATA%`), through a fresh `dualinput-install-` folder, and refuses while `FlightSimulator2024.exe` runs, before it builds and again before it copies.
- Quit an installed Dual Input first: the installed app rewrites `Community` whenever the development package's version differs from its own.
  A development build of the desktop app never writes `Community`, since only an app running from Velopack's `current\` does.
- A development core takes a data folder of its own: `dualinput-core --data <folder>`, beside the pilot's `%APPDATA%\DualInput\`.
- A development build carries no relay tokens, so its cores reach no relay of ours until a setting names one.
- Gap: no script runs a development core with the sim except the per-case scripts in `tools/sim/` (B6).
  Two cores in sessions on one sim feed the same slots, and nothing guards against it (02-code-map, "Left open"); which core the sim's pages join is what `tools/sim/clients.ts` checks.

### B3. Developer: "work on a screen of the EFB app, the banner, or the desktop window without the sim"

occasional · developers · built · `tools/dev.ts`, `tools/lib/dev-pages.ts`, `.claude/launch.json`, `src/packages/ui/`, `record/areas/interface/decisions.md`, `record/areas/build/01-the-build.md` ("The screenshots")

- `node tools/dev.ts [kit|efb|banner|desktop|welcome]`, or a page's own file, runs the page in a copy of the SDK's CoherentGT Debugger from the folder `tools/setup.ts` fills, reloads after each edit, and prints each build's Coherent GT findings.
- It serves `http://127.0.0.1:5190` to a browser too, but only the debugger's window draws what the sim's engine draws; it matched the sim's EFB on 1,159 of 1,170 CSS items (measured 2026-11-01, its header).
- `POST /eval`, `/shot`, `/click`, `/drag`, `/hover`, `/wheel`, and `/type` drive the window from another shell, which is how an agent looks at it.
- Each dev page runs on a stand-in core whose scenes (`window.DUALINPUT_DEV`, `?scene=`) are every state the screen can show, and a new state gets a new scene, which `tools/screenshots.ts` then pictures.
- `.claude/launch.json` starts `efb-app`, `desktop-window`, `welcome-window`, `docs-site`, and `figure-viewer` for Claude's preview.

### B4. Developer: "fly my development build with a crewmate on another PC"

occasional · developers · built · `tools/sim/friends.ts`, `record/areas/architecture/01-spine.md`, `record/areas/build/01-the-build.md` ("The message crate's hash")

- Run `node tools/bench.ts flight-model` once so `target/bench` holds the relay and published profiles, then `node tools/sim/friends.ts [--cloudflared <program>] [--feed <folder>]`.
- It serves the bench's backend, one relay, and the profiles' site behind Cloudflare quick tunnels, prints the settings both pilots put in `%APPDATA%\DualInput\settings.json` (`network.relays`, `network.backend`, `profiles.site`, and with `--feed`, `desktop.update-feed` for releases `node tools/release.ts pack` wrote), and runs until `q`.
- The tunnels' addresses change at each start, and carry HTTP alone, so the session may stay on the relay.
- Both PCs must run builds of one commit: a core refuses a join whose version or message hash differs, and two development builds that differ by a comment in the message crate refuse each other.

### B5. Developer: "replay a recording to find a bug"

occasional · developers · built · `tools/replay.ts`, `src/apps/core/src/lib.rs`, `record/areas/core/01-loop-and-edge.md` ("Running a replay"), `record/areas/architecture/02-code-map.md` ("Left open")

- `node tools/replay.ts <recording> [--log <level>]` fetches the release the recording names from GitHub into `target/replay/<version>/` and runs its `dualinput-core replay`, which writes beside the recording.
- A development build's recording replays with `dualinput-core replay <recording> [--log <level>]` from a build of its commit; a replay on another commit refuses, naming the commit.
- The reason for the release's own core: its math follows the C runtime it was built with, which CI's runner image doesn't pin.
- A recording replaying on a PC with another CPU is unverified.

### B6. Developer: "check my change in the real sim"

occasional · developers · built · `tools/sim/*.ts`, `tools/sim/inspector.ts`, `tools/sim/profiles/aircraft/`, `CLAUDE.md` ("Batch everything that needs the simulator"), `record/areas/build/02-testing.md` ("In the sim", "Before a release")

- Each system's cases in the sim are a script: `sim-seam`, `clients`, `core-helper` (`desk`, `audio`, `person`, `sim`), `session`, `state-sync`, `flight-model`, `camera`, `handover`, `go-to`.
  Each starts the release core from the tree on its own data folder, often with a bench core playing the second pilot, reads panels through the sim's inspector at `127.0.0.1:19999` with Developer Mode off, speaks each step, takes Page Up and Page Down, and writes `report.txt` in its run's folder.
- They need someone at the sim and named aircraft: the Baron 58P for most, and `state-sync.ts` the Fenix A320, iniBuilds A350 and L-1011, and Synaptic A220, whose profiles sit in `tools/sim/profiles/aircraft/`.
- Batch everything into one session: `SimConnect_FlightLoad` crashed MSFS 2024 on 5 of about 30 loads, so someone stays nearby.
- `tools/sim/core-helper.ts desk` needs nobody and takes about a minute and a half.
- Some scripts apply a patch from `experiments/` and revert it (`camera.ts`), or use a probe's client (`state-sync.ts`).
- No session in the sim checks a release; what only the sim shows is checked at the stages' own sessions.

## C. Checking a change

### C1. Developer: "check my change the way CI will"

core · developers · built · `tools/check.ts`, `record/areas/architecture/02-code-map.md` ("CI")

- `node tools/check.ts` runs 18 checks and stops at the first that fails: Rustfmt; the messages' TypeScript types; Clippy with `-D warnings` on all targets and features; the default members' tests; the desktop app's Rustfmt, Clippy, and tests; the desktop app's lock against `messages::HASH`; the WASM module's build and exports; Clippy on the module; each tsconfig's type check; the stock files; the banner's panel; the figure's sources; the Coherent GT check; the map check; the profile format's level files; the released levels against their tags; the profiles' build; the TypeScript tests.
- Run it before every push (its header).
- It writes generated files again and leaves them in place when they differ, so the next run passes and `git status` shows them to commit (C4).
- A clone with no release tags, such as a fork's, skips the released levels' check; CI fetches the tags.
- It needs the SDK from `tools/setup.ts`, and leaves the bench out.

### C2. Developer: "run the bench, or the scenarios my change touches"

core · developers · built · `tools/bench.ts`, `tools/bench/order.ts`, `tools/bench/budgets.ts`, `tools/bench/scenarios/desktop-app.ts`, `record/areas/build/02-testing.md`, `.github/workflows/ci.yml`

- `node tools/bench.ts` runs all 30 scenarios in `tools/bench/scenarios/`, and `node tools/bench.ts <scenario>...` the ones named.
- It builds the bench build from the tree into `target/bench`, with the `release-with-checks` profile and the core's `stand-in` feature, and runs it by the path Cargo reported, so it never runs another commit's build; a one-file change rebuilt in 6s.
- Two or three real cores run on stand-in sims, with fake pages over the real WebSocket, a stand-in core helper, local relays, a backend on a local D1, and a local profiles' site, and each scenario ends by replaying every core's recording.
- The whole bench took 52 minutes on our development machine on 2026-11-20; CI runs every scenario on each pull request that changes code, so a contributor can run the ones their change touches.
- Timing budgets fail a local run and only print on CI, where `DUALINPUT_BENCH_BUDGETS=report`; a busy PC can fail one, and the variable works locally too.
- The `desktop-app` scenario watches for a stub `FlightSimulator2024.exe`, so no sim and no other scenario may run beside it; an installed Dual Input's app watches for the same name, so quitting it first is likely needed (inference).
- Keep the sim closed: FS Copilot's bench and a running sim collided, every cockpit panel connecting to the bench's instances (02-testing, "In the sim").
- A run's folder is `target/bench/runs/`, a data folder per core with its log and recordings; CI uploads a failed scenario's as `bench-runs-<scenario>` for 7 days.
- A core stops recording when its drive has under 1 GB free (build plan, stage 8).

### C3. Developer: "add tests for my change"

core · developers · built · `tools/check.ts`, `tools/bench/order.ts`, `tools/bench/order.test.ts`, `record/areas/build/02-testing.md` ("The four levels", "What it touches", "Left to each stage"), `tools/bench/aircraft.ts`

- A crate's own tests run in `cargo test`; a TypeScript test is a `*.test.ts` file under `src/` or `tools/`, which `tools/check.ts` finds and runs on Node's test runner.
- A bench scenario is a file in `tools/bench/scenarios/`, whose title and time go in `SCENARIOS` in `tools/bench/order.ts`, or `order.test.ts` fails; CI gives it a job named by its title.
- The bench drives cores only from outside, where a pilot's surroundings reach them, and no development mode skips the real path; a new SimConnect call gets its stand-in in `src/engines/stand-in-sim` beside the edge's call, and a new message reaches the fake pages.
- Each design doc's "Cases for the bench" lists the cases to turn into tests.
- No third-party aircraft's files can be in the tree: avatars' scenarios load our own bench plane, from `tools/bench/aircraft.ts`, and a test on an installed aircraft is `#[ignore]` and run by hand.

### C4. Developer: "commit the files a tool generates or compiles"

occasional · developers · built · `tools/check.ts`, `tools/stock.ts`, `tools/compile-panel.ts`, `tools/figure.ts`, `tools/screenshots.ts`, `tools/icons.ts`, `tools/splash.ts`, `record/areas/build/01-the-build.md` ("The sim's stock files", "Files compiled with the sim", "The screenshots")

- Generated, committed, and checked by `tools/check.ts`: `src/engines/messages/ts/`, the types and `stamp.ts` that `cargo test` writes, and the profile engine's `levels/` and `javascript/javascript.d.ts`.
- The sim's stock files in `src/sim-package/stock/`, with `stock.json`, come from `node tools/stock.ts`, only from Steam's public branch; `.gitattributes` keeps their line ends.
- The banner's panel and the figure are the only files the sim compiles, and no CI runner can, since `fspackagetool` starts the sim: `node tools/compile-panel.ts` and `node tools/figure.ts recompile`, each with the sim closed in full, and CI fails a source changed without its recompile.
- `node tools/screenshots.ts [page] [scene]` writes `docs/screenshots/<page>/<scene>.png` and its `.json`, byte for byte the same for an unchanged screen; nothing checks that pictures are current, but the docs' build fails when a page crops around a label that's gone.
- `node tools/icons.ts` and `node tools/splash.ts` draw the icons and Setup.exe's splash.

## D. Rules a newcomer can't guess

### D1. Developer: "keep the core's loop replayable"

core · developers · built · `clippy.toml`, `Cargo.toml` (`[workspace.lints.clippy]`), `src/apps/clippy.toml`, `tools/clippy.toml`, `src/sim-package/clippy.toml`, `tools/map-check.ts`, `record/areas/architecture/02-code-map.md` ("One loop", "The map check"), `record/areas/build/02-testing.md` ("Replays")

- The core runs one loop that takes every input, stamped, from one queue, so a pilot's recording replays the run exactly; a bug report is that recording.
- The loop's crates are every crate outside `src/apps/`, `src/sim-package/`, `tools/`, the transport, the sim edge, and the stand-in sim.
  On them, Clippy denies reading the clock, starting or sleeping a thread, visiting a `HashMap` or `HashSet` in its order, file I/O, reading the environment, and starting a process, and each reason says what to use instead: `Cx::now`, `Cx::job`, `Cx::timer`, a `BTreeMap`, a setting, an output.
- A loop crate opts in with `[lints] workspace = true`, and the map check fails one that reaches tokio, windows-sys, getrandom, iroh, or another crate on its list, through any dependency.
- Every bench scenario replays each recording and fails at a checkpoint that differs.
- When an engine runs at the edge, give its folder a `clippy.toml` of its own, and change the root `Cargo.toml`'s list, `clippy.toml`, and `EDGE_ENGINES` in `tools/map-check.ts` together.

### D2. Developer: "put my code in the right tier and folder"

core · developers · built · `record/areas/architecture/02-code-map.md` ("Tiers", "The workspace"), `tools/map-check.ts`, `Cargo.toml`, `src/apps/core/src/main.rs`, `CLAUDE.md` ("Group a folder's files")

- Dependencies point down the tiers; no feature uses another feature's code or names its module in the message crate or the profile engine; nothing depends on `src/apps/`, `src/sim-package/`, or `tools/`; only the two edges and `src/apps/core` declare foreign functions; no feature raises a moment of its own.
- Three tests stand in for a definition: deleting a feature leaves everything building and passing, an engine runs outside the core, and the map check (`node tools/map-check.ts`, in `tools/check.ts`).
- A feature keeps all its parts in one folder, and registers in `src/apps/core/src/main.rs`'s list, in order.
- The root `Cargo.toml` names members by globs: the first crate under a new top folder adds its glob, and a TypeScript folder a glob matches goes in `exclude`.
- Past about a dozen files, a folder groups its files by purpose; in Rust, `edges.rs` sits beside `edges/`, never `edges/mod.rs`.

### D3. Developer: "add a dependency"

occasional · developers · built · `package.json`, `Cargo.lock`, `src/apps/desktop/Cargo.lock`, `tools/check.ts`, `record/areas/architecture/02-code-map.md` ("The map check"), `CLAUDE.md`, `record/decisions/018-rust-and-typescript.md`

- `package.json` pins exact versions; Rust's are locked in two lockfiles, the root's and the desktop app's.
- A loop crate's new dependency is reviewed before it's added, since a crate that calls std's file, socket, or clock functions itself passes the map check.
- When the desktop app's lock gives the message crate a package version the root's doesn't, `tools/check.ts` fails and says to `cargo update` in one lock or the other.
- CLAUDE.md has an agent propose a language, framework, or architecture rather than choose one, until a decision picks it.

### D4. Developer: "add or change a message"

occasional · developers · built · `record/decisions/025-messages-in-one-rust-crate.md`, `record/decisions/026-first-message-carries-version-and-hash.md`, `.cargo/config.toml`, `record/areas/build/01-the-build.md` ("The message crate's hash")

- Every message lives in `src/engines/messages`, and ts-rs writes its TypeScript types into `src/engines/messages/ts/` during `cargo test`, which are committed.
- An integer that can pass 2^53, such as an ID, goes as text, since TypeScript reads JSON numbers.
- Each first message carries the version and the message crate's hash, so builds whose messages differ refuse each other.

### D5. Developer: "write code that runs in the sim"

occasional; core for anyone on the apps or the panels · developers · built · `record/areas/architecture/coherent-gt.md`, `record/decisions/030-in-sim-code-es2017-esbuild.md`, `record/decisions/031-coherent-gt-check-tool.md`, `record/areas/build/01-the-build.md` ("The Coherent GT check"), `tools/lib/pages.ts`, `tools/coherent-hook.ts`, `CLAUDE.md` ("Before writing code that runs in a panel")

- MSFS 2024 runs our panels, EFB app, banner, and menu script in Coherent GT, whose user agent says Chrome 49 and whose features match no browser, so go by `coherent-gt.md`'s measured lists.
- A syntax error takes out the whole file: FS Copilot's `VCockpit.js` sat unparseable for two commits.
- Write TypeScript, which esbuild lowers to `es2017`, or JavaScript kept to ES2017's syntax, so no `?.`, `??`, class fields, or object spread by hand.
  In either, the newer regex features break, since esbuild turns each into a `new RegExp(...)` that throws only when it runs, and so do `globalThis`, `Promise.prototype.finally`, `BigInt`, and `Intl`, which the engine lacks or has only in some documents.
- A trap the checks miss: `!await x` in a condition doesn't parse there, and esbuild writes `!(await x)` that way, so put each awaited value in a `const` first.
- The Coherent GT check, `coherent-checks`, runs in `tools/build.ts`, `tools/check.ts`, `tools/dev.ts`, and after each edit in Claude Code, and reports at our TypeScript's line; what it allows lives in its own repository, `dual-input/coherent-checks`.
- CSS passes only what was measured to work; the kit styles with Tailwind 3 through `msfs-tailwind`.
- The build runs `node --check` on every file it ships, which catches only a file that doesn't parse, since Node accepts `?.`.

### D6. Developer: "touch the pilot's input path"

occasional · developers · built · `CLAUDE.md`, `src/platform/panel-bridge/src/locks.ts`, `src/platform/panel-bridge/src/start.ts`

- Anything injected into the pilot's input path fails open: clear suppressing state unconditionally, keep a restore function at a fixed global, and add a deadman timer.
- Ours is `window.DUALINPUT_BRIDGE_UNLOCK()`, which stops every panel module and removes every lock even when the bridge has lost its handles; a held press has a deadman in `locks.ts`.
- The reason: an FS Copilot probe left installed disabled the aircraft's clicks, after the handle to undo it was gone (FS Copilot fork, `record/pointer-forwarding/docs/13-pr-prep.md`).

### D7. Developer: "name something the sim shares"

occasional · developers · built · `CLAUDE.md`, `record/areas/architecture/02-code-map.md` ("Names the sim shares")

- Every name in a namespace the sim shares with other packages, a panel's globals, the CommBus, client data areas, SimObject titles, and `L:` and `Z:` variables, is `DUALINPUT_<KIND>_<NAME>`, as in `DUALINPUT_CORE_ANNOUNCE`.
- The kind is what owns it, from the table's `ROUTINE`, `REPORT`, `MODULE`, `CORE`, `BRIDGE`, `MENU`, `FIGURE`, `UI`, `EFB`, `BANNER`, and `CHECK`, or a probe's ID; a new kind joins the table.
- The reason: every Community package shares these, `FSC_` and `FSCEDITOR_` are taken, and without the kind a routine whose ID was `MODULE` would take the module's own status area.
- Probes from before 2026-10-19 keep `CROSSCHECK_`.

### D8. Developer: "change the backend without breaking released cores"

occasional · developers · built · `record/areas/build/01-the-build.md` ("The backend"), `record/areas/network/02-units.md` ("Its requests"), `.github/workflows/backend.yml`, `tools/backend.ts`

- The backend, `src/backend`, a Cloudflare Worker on D1, deploys whenever CI passes on `main`, apart from releases, so a merged change serves every pilot's core at once.
- Older releases' cores keep calling it, so a released path's request or answer never changes: a change goes on a new path beside it, such as `/v2/lookup`.
- Each path's tests send literal JSON that's never edited once a release serves the path, only added to; they run in `tools/check.ts` on a local D1.

### D9. Developer: "change the profile format"

occasional · developers · built · `record/areas/profiles/01-format-and-delivery.md` ("Levels"), `tools/lib/levels.ts`, `tools/check.ts`, `record/areas/architecture/02-code-map.md` ("Profiles in this repository")

- Levels only add: a release carries the highest level it supports and runs every bundle at that level and below.
- A level's schemas and declarations, generated into the profile engine's `levels/`, freeze once a release ships them, and CI holds them to each release tag from 1.0.0 on.
- A feature's block that a released level holds stays after the feature goes.

### D10. Both: "know what changes we take"

core · both · built, with an open part · `CLAUDE.md` ("Targets", "Working rules"), `record/decisions/001-changing-other-developers-packages.md`, `record/areas/product/03-v1-scope.md`, `record/areas/product/01-aims.md`

- MSFS 2024 only: no effort on 2020, and a 2020 source isn't assumed to hold for 2024.
- Every mechanism is weighed against the simplicity it costs; CLAUDE.md gives partial recording as one that failed the test and the recording's stop under 1 GB free as one that passed.
- Dual Input's own features never change another developer's package, and never ship a file of theirs; a plugin for one aircraft may change its files on the pilot's PC.
- CLAUDE.md asks for a plan stage in `record/` before product code; how that applies to an outside contributor is open.

### D11. Developer: "try an idea in experiments/"

occasional · developers · built · `CLAUDE.md` ("Layout", "Product code never imports from experiments/"), `tools/coherent-hook.ts`, `tools/ci.ts`

- `experiments/areas/<area>/` holds probes, Node `.mjs` and panel `.js` files, with raw output in `results/`; an experiment needs no plan and no language decision.
- Product code never imports from `experiments/`, so a prototype's shortcuts never ship; a prototype reaches the product through a plan stage that rebuilds it; no check enforces this (the map check has no rule for the folder).
- A finding worth keeping goes in the area's log in `record/areas/<area>/`.
- The edit hook gives experiments' panel files the Coherent GT check, and a pull request that changes only `experiments/` runs no check.

## E. Writing

### E1. Both: "title my pull request and its commits"

core · both · built · `.claude/rules/writing.md` ("Commit messages"), `tools/lib/changes.ts`, `record/areas/build/01-the-build.md` ("A release")

- A title is a conventional commit, `type(scope): summary`, because the release reads the types since the last release: `feat` raises the minor version, `fix` and `perf` the patch, and `refactor`, `test`, `docs`, `build`, `ci`, and `chore` nothing.
- A `!` after the scope, or a `BREAKING CHANGE:` trailer, marks a change an older release, a profile, or a plugin can't take, and raises the major, or the minor before 1.0.
- The scope is the area in `record/areas/`, left out for a change across areas; the summary is imperative, lowercase, with no period.
- A change a pilot will notice carries a `Release-Note:` trailer, one sentence for pilots, which becomes a line of the release's notes.
- Pull requests are squash-merged, which takes the title and description as the commit's, so the title keeps these rules and the description carries the trailers.
- Nothing enforces it: a title `tools/lib/changes.ts` can't parse raises no version, and its notes land under Changed.
- `chore(release): <version>` is reserved for the release pull request.

### E2. Both: "keep personal data out of the tree"

core · both · built, as a rule with no CI check · `CLAUDE.md` ("Nothing personal in the tree"), `.claude/rules/writing.md` ("Formatting")

- No file and no commit message may carry a username, a home folder's path, a machine name, or an email address, and deleting one later doesn't help, since an old commit keeps it.
- Before committing, in Git Bash: `git grep -inE --untracked "$(whoami)|$(hostname)|$(git config user.email)"`; no output means none found.
- It can't see inside images or compressed files, so check screenshots by eye; paths in text use placeholders such as `%APPDATA%\` and `<user>`.

### E3. Developer: "write code comments the way this repository does"

core · developers · built · `.claude/rules/writing.md` ("Code comments", "Words and patterns to cut"), `tools/prose-lint.mjs`, `.claude/settings.json`

- A comment says what the code can't: why it's this way, the input that breaks it, the ordering that matters, what was tried; a workaround for sim behavior cites how we know; a value kept in two places says so in both; an instruction for a later change opens with its trigger.
- No history, plan, status, stage numbers, or commented-out code; a TODO names what ends it; a Rust `expect` says what should have held; a lint's reason says what to do instead.
- American English, with the Oxford comma.
- `node tools/prose-lint.mjs <file>...` flags banned words, British spellings, and history words in Markdown and in comments in JavaScript, TypeScript, Rust, C++, JSON, and TOML, and exits 1 on any finding; Claude Code's hook runs it after each edit, and CI doesn't run it.

### E4. Both: "keep the docs true when my change makes a page wrong, or edit a page"

core · both · built in part; the docs' CI job, their deploy, `.github/CONTRIBUTING.md`, and the pages wait on 22e · `CLAUDE.md` ("Layout"), `.claude/rules/docs-writing.md`, `src/docs-site/package.json`, `src/docs-site/prepare.ts`, `.claude/launch.json`, `tools/ci.ts`

- A change that makes a page wrong corrects it in the same change: search `docs/` for the changed file's path, since every page lists the files it restates in its front matter's `sources`.
- A page follows `.claude/rules/docs-writing.md`: front matter with `reader`, `level`, `need`, and `sources`; `<Term>` from `docs/glossary.yaml`; `<Shot>` from `docs/screenshots/`; labels bold and spelled as shown.
- `npm run dev --workspace @dualinput/docs-site` serves the site while pages change (`.claude/launch.json` uses port 5191), and `npm run build --workspace @dualinput/docs-site` builds it; the build fails on a missing source, a term the glossary lacks, or a cropped label that's gone.
- A page is done when its claims match its sources, the `friction-logger` has followed a task page, the `doc-reviewer` has read it, prose-lint finds nothing, and the site builds.
- `tools/ci.ts` counts `docs/` as not code, so a pull request that changes only pages runs no check until the docs' job lands.

### E5. Developer: "find why something is built this way, or change a design"

occasional · developers · built · `record/index.md`, `.claude/rules/writing.md` ("Kinds of document", "Evidence"), `record/areas/build/plan.md` ("When building shows a design is wrong")

- `record/` is written for agents, and `record/index.md` maps it; the Inside Dual Input section restates it for people.
- An area's folder holds its design docs, `NN-<slug>.md`, whose notes at the top override the text below; its `plan.md`, the one place status lives; its `log.md`, newest first; and its tentative decisions, `decisions.md`; numbered decisions in `record/decisions/` are never edited except for a note naming the decision that reverses one.
- When code shows a design is wrong: propose the change first, then log the finding, put a note at the top of the design doc, and write a reversing decision for a numbered one.
- Every MSFS claim carries a source: measured, documented, read in a plain file, or unverified; nothing from decompiled code or a private study enters the record.

## F. Working with an AI agent

### F1. Both: "work in the repository through Claude Code"

core · both · built · `CLAUDE.md`, `.claude/rules/`, `.claude/settings.json`, `.gitignore`, `tools/coherent-hook.ts`

- Claude Code loads `CLAUDE.md` and `.claude/rules/writing.md` into every session, `docs-writing.md` when a file in `docs/` is read, and `chapter-guide.md` for `record/learn/`.
- After every Write or Edit, `.claude/settings.json` runs `tools/prose-lint.mjs --hook` and `tools/coherent-hook.ts`, whose findings come back to the agent as context and never block the edit; the second rebuilds our bundles in the sim in about 0.3s and needs `npm ci` done.
- `.claude/settings.local.json` is gitignored, for a contributor's own settings.
- An agent follows CLAUDE.md literally, so a contributor meets its working rules through their agent: it asks before a code review, commits at checkpoints, and proposes deletions.

### F2. Both: "pick the right agent or skill for the job"

core · both · built · `.claude/agents/*.md`, `.claude/skills/resume/SKILL.md`, `CLAUDE.md`, `.claude/rules/writing.md` ("Finishing a document")

- `doc-reviewer`: after writing or substantially changing a document in `record/`, `CLAUDE.md`, a Markdown file in `.claude/`, or a page in `docs/`.
- `code-reviewer`: product code against its plan stage, its design doc, CLAUDE.md's rules, and writing.md's code comments; given no files, it reviews the uncommitted changes outside `experiments/`.
- `fact-checker`: every MSFS, SDK, aircraft, and networking claim in a document, against its cited source and our records.
- `friction-logger`: follows one task page in `docs/` as its reader and logs where it slowed down.
- `/resume <area>`: picks up an area of `record/areas/` from its plan and log, and says where it stands.
- All four agents run in the background; when one isn't available as an agent type, CLAUDE.md has a general-purpose agent read its definition and act as it.

### F3. Both: "work through an agent other than Claude Code"

occasional · both · designed only: nothing in the tree serves other agents · `CLAUDE.md` ("Prior work"), `.claude/settings.json`, `.claude/agents/`

- There's no `AGENTS.md` or other agent's instruction file; `CLAUDE.md`, `.claude/rules/writing.md`, and the agents' definitions are plain Markdown another agent can be pointed at.
- The hooks are Claude Code's, so prose-lint and the Coherent GT check run only by hand: `node tools/prose-lint.mjs <file>...`, `node tools/check.ts`, `node tools/build.ts`, `node tools/dev.ts`.
- CLAUDE.md's Prior work sends agents to sibling checkouts (`../fsc/`, `../fsc-editor/`, `../fsc-exerciser/`), which an outside contributor's clone doesn't have.

### F4. Both: "follow the git rules CLAUDE.md gives agents"

occasional · both · built, as rules · `CLAUDE.md` ("Never delete as a side effect", "Commit only the changes you made", "Never create a merge commit")

- Stage by explicit path, never `git add -A` or `git add .`, after `git status --short`, since several sessions may share one working tree.
- No merge commits: rebase onto `origin/main` and push with `--force-with-lease`; no `git merge`, no `git pull` without `--rebase`, and not the Claude app's `sync_with_base_branch`, which merges.
- Deleting a file, `git checkout`, `restore`, `stash`, or `reset` on a path, `git clean`, and `Remove-Item` are each a proposal to the user first.
- These were written for our own sessions in shared worktrees, and hold for a contributor's agent too.

## G. Getting merged and shipping

### G1. Both: "open a pull request and read its checks"

core · both · built; the docs' job waits on 22e; a fork's run is untried · `.github/workflows/ci.yml`, `.github/workflows/profiles.yml`, `tools/ci.ts`, `record/areas/build/01-the-build.md` ("CI"), `record/areas/build/02-testing.md` ("What keeps CI green"), `record/areas/architecture/02-code-map.md` ("Budgets for the workspace")

- "What changed" (`node tools/ci.ts changes`) counts a change as code unless every file is in `profiles/`, `record/`, `docs/`, `experiments/`, or `.claude/`, or is Markdown.
- Code runs "Checks: format, lint, types, unit tests" (`node tools/check.ts`), "Build the programs the scenarios run", and one "Scenario: <title>" job per scenario, longest first; with warm caches a pull request's CI took 19 minutes 12 seconds, and 47 minutes cold (2026-11-21).
- A change to `profiles/` alone runs the profiles' job, which builds every profile and needs no SDK.
- "All checks passed" fails when any job failed or was canceled, and is the one check `main`'s branch protection requires.
- A new push cancels the run still going; a failed scenario reruns alone, and its run folder is the `bench-runs-<scenario>` artifact.
- On CI a missed timing budget prints and passes, while behavior fails.
- A pull request's build needs no secrets: it carries no relay tokens, and the network's tests use local relays with a test token.
- No run from a fork's pull request appears in the record, so how one behaves is unverified.

### G2. Both: "get my pull request reviewed and merged"

core · both · designed only, for profiles; not designed for code · `record/areas/build/plan.md` ("How the stages are ordered"), `record/areas/architecture/02-code-map.md` ("Profiles in this repository"), `record/areas/build/01-the-build.md` ("A release"), `record/areas/docs/decisions.md`

- `main` requires a pull request for every change, and only its admins push past it, as the core team does with each build stage's commits.
- Pull requests are squash-merged, the title and description becoming the commit (E1).
- Nobody outside the core team gets write access; the core team reviews and merges every profile's pull request, and the people a profile's `authors` names may review it, without their approval counting toward a merge; there's no `CODEOWNERS`.
- Who reviews an outside pull request that changes code, and how, isn't designed.
- `.github/CONTRIBUTING.md`, a one-line link to the docs' Contributing section, waits on 22e; `.github/` holds no pull request or issue templates.

### G3. Profile author: "know when pilots get my profile"

core for profile authors · profile authors · built · `.github/workflows/profiles.yml`, `tools/ci.ts` (`publish-profiles`), `record/areas/profiles/02-units.md` ("Publishing"), `record/decisions/021-profiles-and-plugins-apart-from-releases.md`, `record/areas/profiles/01-format-and-delivery.md` ("Levels")

- Every push to `main` builds every profile and adds each new bundle, at a level a release supports, to the `pages` branch, which serves `profiles.dualinput.app`, so a merged profile reaches pilots without a Dual Input release.
- The branch only adds files, since a session may pin any bundle ever published.
- CI works out each bundle's level, so no author writes one; a bundle at a level no release supports yet waits for one.
- The page of supported aircraft, generated from `profiles/` at released levels, waits on 22e.

### G4. Developer: "know how my merged change reaches pilots"

occasional · developers · built · `.github/workflows/release-pr.yml`, `.github/workflows/release.yml`, `.github/workflows/backend.yml`, `tools/release.ts`, `tools/lib/changes.ts`, `record/areas/build/01-the-build.md` ("A release", "The backend", "The docs")

- On each push to `main`, `release-pr.yml` keeps a release pull request open with the next version, from the conventional titles since the newest tag, and the notes, from the `Release-Note:` trailers grouped as New, Fixed, and Changed; with no `feat`, `fix`, or `perf`, there's nothing to release.
- An admin merges it, CI runs on the merged commit, and `release.yml` then builds, packs, and publishes the release, tagged with the bare version, such as `0.1.0`, and publishes the profiles.
- No session in the sim checks a release first.
- The backend deploys whenever CI passes on `main` (D8), and the docs will deploy on every push to `main` once `docs.yml` lands with 22e.
- 0.1.0 was published on 2026-11-21; v1's release is stage 23.

## Record and code disagree

1. **The license.** `record/areas/product/01-aims.md` says "The license will be open, and we pick it before the repository goes public"; the repository went public on 2026-11-20 (`record/areas/build/plan.md`) and the tree has no license file.
2. **The docs' workflows.** `record/areas/build/01-the-build.md` ("CI", "The docs") and `record/areas/architecture/02-code-map.md` ("The workspace", "CI") describe `docs.yml` and `ci.yml`'s docs' job as present; `.github/workflows/` has neither, and `tools/ci.ts` counts `docs/` as not code, so a docs-only pull request runs no check. Stage 22e builds them.
3. **Testing a profile in your own core.** `record/areas/build/01-the-build.md` ("Authoring tools"), `record/areas/architecture/decisions.md` (the profile builder's tentative decision), and `record/areas/profiles/02-units.md` say it waits for the IDE, and that v1 ships no authoring tool; the code has test sessions loading from `profiles\local\` (`src/platform/profile-loader/src/lib.rs`, stage 22b) and the builder's `watch --out` (`tools/profile-builder/src/main.rs`), and stage 22d adds an extension. 01-the-build also calls the builder "for the core team", where its `Cargo.toml` says "for authors and CI".
4. **A routine's name.** `record/areas/architecture/02-code-map.md`'s table lists `DUALINPUT_ROUTINE_H_EVENTS`; the code builds `DUALINPUT_ROUTINE_NAMED_EVENTS` (`src/engines/messages/src/state_sync.rs`, `src/engines/messages/src/module.rs`). A note at the doc's top says so, and the table was left as it was.
5. **What the naming rule covers.** `CLAUDE.md` lists panel globals, CommBus events, client data areas, and `L:` variables; `02-code-map.md` adds SimObject titles and `Z:` variables, which the code uses (`DUALINPUT_FIGURE_PILOT`, `Z:DUALINPUT_FIGURE_`).
6. **The Coherent GT check's home.** `record/areas/build/01-the-build.md`'s "Left open" still asks the check's name and whether `package.json` takes it from npm or its repository; `package.json` installs `github:dual-input/coherent-checks`, as the same doc's "Where it lives" says.
7. **Which SDK `fspackagetool` comes from.** `tools/compile-panel.ts` takes it from the SDK `tools/setup.ts` unpacks, while `tools/figure.ts` needs the SDK's own installer, at `MSFS2024_SDK` or `C:/MSFS 2024 SDK`; `01-the-build.md` ("Files compiled with the sim") names neither. Code against code.
8. **Commit scopes.** `.claude/rules/writing.md` says the scope is an area in `record/areas/` and gives `bench` as an example, which isn't an area folder there.
9. **Shipping another developer's file.** `record/decisions/001-changing-other-developers-packages.md` says "Dual Input never ships a file of another developer's"; our package ships changed copies of the sim's `VCockpit.js` and BlurPage, from `src/sim-package/stock/`, which `01-the-build.md` ("The sim's stock files") explains. For the user to weigh; the pages take no position.

## Left out

- `/stage-map` and its `template.html`: our own step at a stage's close.
- `/study-aircraft`, its fetched `bin/` tools, and the studies: private, and built on decompiled code.
- `/learn`, `chapter-writer`, `chapter-guide.md`, and `record/learn/`: our own learning course.
- "Working a stage" beyond its checks: designs agreed with the user, the stage's sim session, budgets logged, the map, the Done line, and the push are the core team's stage process.
- `node tools/bench.ts load`: an hour on our development machine, measuring the loop's budgets at chosen stages.
- `tools/bench/droplet` and `src/relays/deploy.ts`: they need our droplets, root SSH, and the private `dual-input/relay-tokens`.
- `tools/backend.ts deploy`, the Cloudflare token, and D1's creation: maintainers and CI.
- The release's inner steps (`vpk` download, pack, upload, the draft's check, a stuck release's empty commit, the workflow-token limit): G4 needs only the outline.
- CI's internals: caches, pinned action commits, concurrency groups, why one check is required.
- `tools/icons.ts` and `tools/splash.ts` beyond a line, and uploading the avatar and social preview: our accounts' graphics.
- `tools/figure-viewer`: tunes avatars' figure by eye in an installed Baron 58P.
- `tools/profile-author`: measures a profile's seats and locations in the sim, "for the core team" by its header; it belongs to the profile authors' section if it opens to authors.
- `tools/sim/desk`, `guide.ts`, `inspector.ts`, and `desktop.ts`: the sim scripts' own parts.
- The stand-in sim's model and the fake pages' protocol: the bench's insides, for Inside Dual Input.
- The stages' history and Done lines.
- `.claude/launch.json`'s experiment entries, `figure-dev` and the style benches.
- The measurements behind the C runtime, the SDK listing, and the stock files: reasons behind rules the items state.
- `tools/msfs-sdk`'s adapted license header: pages take no license position.

## Open questions

1. **Outside pull requests.** Who reviews one that changes code, whether a maintainer runs the `code-reviewer` on it, and who approves CI for a first-time contributor's fork, if the repository asks for that.
2. **A plan stage first.** CLAUDE.md allows no product code until a plan in `record/` has a stage for it, and has design changes proposed to the user: does an outside bug fix need a stage, who writes it, and where does an outsider propose a change (an issue, the pull request, Discord)?
3. **The license, and the terms of a contribution.** No license is in the tree, and nothing says whether contributions need a sign-off or an agreement.
4. **Where contributors talk.** GitHub issues, discussions, or our Discord server: nothing is designed.
5. **Agents other than Claude Code.** Add an `AGENTS.md`, or tell contributors to point their agent at `CLAUDE.md`; and what an outside agent does with CLAUDE.md's Prior work, whose checkouts it lacks.
6. **The sim scripts and friends sessions.** Whether Contributing documents `tools/sim/` and `tools/sim/friends.ts` for outsiders, or keeps them to the core team, since most need payware aircraft and someone at the sim.
7. **Disk and time.** The tree gives no figure for a clone's build, `tools/check.ts`, or the bench, only that a core stops recording under 1 GB free; the user's own notes hold figures the tree doesn't.
8. **Local budgets.** Whether to tell contributors to set `DUALINPUT_BENCH_BUDGETS=report`, since a busy PC fails timing budgets that CI only prints.
9. **Checks that run only in Claude Code.** prose-lint and the personal-data grep reach no contributor who works without Claude Code's hook; whether CI should run them is a mechanism the user weighs.
