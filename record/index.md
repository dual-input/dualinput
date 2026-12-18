# Record

Nothing new goes here.
What's here is moving into the [project memory](https://github.com/dual-input/memory) a part at a time, and everything new goes there (user, 2026-12-17).
A page that another one links to and that isn't here has moved already: `node tools/memory.ts search <words>` finds what it said.

The documents agents write for Dual Input live here, in the kinds [writing.md](../.claude/rules/writing.md) describes.
Documentation written deliberately for people lives in `docs/` instead: for pilots, developers of Dual Input's code, and profile authors.

- [learn/foundations/outline.md](learn/foundations/outline.md): the foundations course, the concepts we need to build Dual Input, in the order we'll learn them, with the depth each one gets.
- [areas/commbus/log.md](areas/commbus/log.md): what our experiments found about reading an aircraft's CommBus traffic from panel JavaScript, on the Synaptic A220, the A2A PA-24, and the iniBuilds A350, and listening and publishing on the avionics framework's `wt.eb.evt`.
- [areas/control/01-take-control.md](areas/control/01-take-control.md): how a bound key or button, or a button in the apps, takes control, as a single or a long press, what a refused press and a pass show, and how a pilot binds the key.
- [areas/control/log.md](areas/control/log.md): what we found about passing control between pilots, such as the research on recognizing the voice phrases on the pilot's PC, which left v1 for Soon.
- [areas/pointer-sync/01-pointer-sync.md](areas/pointer-sync/01-pointer-sync.md): how a press or drag on a synced display reaches the crew's displays as it happens and plays there, and when a display takes no press because it can't sync one.
- [areas/interface/log.md](areas/interface/log.md): what's left of the interface log once the rest moved into the memory: what the tray app's window costs while it's open, and whether its memory figure matches Windows'.
- [areas/interface/decisions.md](areas/interface/decisions.md): what the apps' design settled about other parts of Dual Input, such as Join, take control, traffic, the tray app's screens, and the profile format, and on what findings.
- [areas/network/01-between-machines.md](areas/network/01-between-machines.md): what's left of the network's design once the rest moved into the memory: the session channel's keys and their stamps, how control travels, what a session does while a link is lost, what a leaving PF does, and softening a short gap.
- [areas/avatars/log.md](areas/avatars/log.md): what our experiments found about reading the pilot's avatar and showing a figure in its place on the other machine, with its hand where the pilot clicks.
- [areas/traffic-atc/log.md](areas/traffic-atc/log.md): what we found about carrying one pilot's AI traffic and ATC audio to the other pilots' machines, from our FS Copilot fork's code, the SDK, and our probes.
- [areas/traffic-atc/01-traffic-and-atc.md](areas/traffic-atc/01-traffic-and-atc.md): how the traffic host's AI traffic appears as frozen copies drawn every frame on the other machines, and how the ATC host's ATC app plays in the crew's headsets.
- [areas/plugins/log.md](areas/plugins/log.md): what we found reading the Baron 58P's gauges for the settings only their JavaScript holds, and QuickJS-ng for what a replay can't repeat.
- [areas/plugins/01-plugins.md](areas/plugins/01-plugins.md): why v1 has no plugins, how a profile reads a gauge's JavaScript through `instrument()` and writes it through the gauge's `H:` events, and the sandbox's rules for profiles' scripts.
- [areas/session/01-roles-and-members.md](areas/session/01-roles-and-members.md): who is in a session, the table of roles with the PF and the traffic and ATC host, and how each role moves.
- [areas/profiles/08-the-mcp-server.md](areas/profiles/08-the-mcp-server.md): the MCP server through which an AI tool helps a profile's author, and how `authoring` serves several clients at once.
- [areas/profiles/09-getting-and-submitting.md](areas/profiles/09-getting-and-submitting.md): how an author gets the profiles and submits a change with no git, and the submission bot that carries it from Discord to live.
- [areas/profiles/bot-setup.md](areas/profiles/bot-setup.md): everything the submission bot depends on outside this repository, and how to make or redo each piece.
- [areas/profiles/log.md](areas/profiles/log.md): what our experiments and the build found about the tools for writing profiles: the profile extension's tools in the sim, the recorder, the Sync log, the MCP server, and the submission bot.
- [areas/product/plan.md](areas/product/plan.md): Dual Input's master plan, the steps from ideas to a released v1, and where each one stands.
- [areas/product/01-aims.md](areas/product/01-aims.md): who Dual Input is for, what it aims at, what it won't do, and its relay and license commitments.
- [areas/product/02-users.md](areas/product/02-users.md): the kinds of pilots Dual Input is designed for, and the problems each runs into.
- [areas/product/03-v1-scope.md](areas/product/03-v1-scope.md): what each v1 feature does, where v1 stops, and the rules for its behavior.
- [areas/product/04-room-for-later.md](areas/product/04-room-for-later.md): what each feature after v1 needs from what v1 builds, and what v1 builds so it slots in without rework.
- [areas/product/log.md](areas/product/log.md): what we found about Dual Input as a whole, such as what it costs the PC that runs the sim against FS Copilot.
- [decisions/006-core-catches-take-control-input.md](decisions/006-core-catches-take-control-input.md): The core catches the take-control key and buttons.
- [decisions/007-core-runs-audio.md](decisions/007-core-runs-audio.md): The core runs Dual Input's audio.
- [decisions/009-sim-pages-find-core-over-commbus.md](decisions/009-sim-pages-find-core-over-commbus.md): The sim's pages find the core over the CommBus and talk to it over a WebSocket.
- [decisions/011-cockpit-panels-connect-only-in-session.md](decisions/011-cockpit-panels-connect-only-in-session.md): Cockpit panels connect only in a session, and only the ones in use stay.
- [decisions/015-watcher-reads-files-core-writes.md](decisions/015-watcher-reads-files-core-writes.md): The watcher reads what its jobs need from files the core writes.
- [decisions/017-core-writes-control-slot-every-200ms.md](decisions/017-core-writes-control-slot-every-200ms.md): The core writes the WASM module's control slot every 200ms.
- [decisions/018-rust-and-typescript.md](decisions/018-rust-and-typescript.md): Dual Input is written in Rust, and in TypeScript where an engine runs it.
- [decisions/020-plugin-code-runs-only-in-core.md](decisions/020-plugin-code-runs-only-in-core.md): Plugin code runs only in the core.
- [decisions/022-random-uuids-as-text.md](decisions/022-random-uuids-as-text.md): Sessions and pilots are named by random UUIDs, carried as text where JSON or TypeScript reads them.
- [decisions/023-pilot-id-and-restart-count.md](decisions/023-pilot-id-and-restart-count.md): A pilot keeps their ID through a core restart, and the core counts its restarts.
- [decisions/025-messages-in-one-rust-crate.md](decisions/025-messages-in-one-rust-crate.md): Messages are defined in one Rust crate: JSON typed by ts-rs for TypeScript, fixed-width structs in data slots, and length-prefixed binary to the helper.
- [decisions/028-desktop-pages-react-vite-tailwind.md](decisions/028-desktop-pages-react-vite-tailwind.md): The desktop app's pages are React, built with Vite and styled with Tailwind.
- [decisions/030-in-sim-code-es2017-esbuild.md](decisions/030-in-sim-code-es2017-esbuild.md): Our code in the sim is type-checked against ES2017 and bundled by esbuild at es2017.
- [decisions/031-coherent-gt-check-tool.md](decisions/031-coherent-gt-check-tool.md): A tool of our own checks every file we ship into the sim against Coherent GT's measured limits.
- [decisions/036-control-is-one-value.md](decisions/036-control-is-one-value.md): Control is one value, a generation and the PF's pilot ID.
- [decisions/037-while-a-link-is-lost.md](decisions/037-while-a-link-is-lost.md): While a link is lost, the PF flies on, a PM that lost the flying machine locks, and any pilot can take control.
- [decisions/044-table-of-roles.md](decisions/044-table-of-roles.md): v1's table of roles holds the PF and the traffic and ATC host, whom a pilot chooses by hand.
- [decisions/049-docs-fumadocs-site-on-cloudflare.md](decisions/049-docs-fumadocs-site-on-cloudflare.md): The docs are a Fumadocs site at docs.dualinput.app, served by a Cloudflare Worker, and deployed on every push to `main`.
- [decisions/050-desktop-app-does-watchers-jobs.md](decisions/050-desktop-app-does-watchers-jobs.md): Dual Input has no watcher, and the desktop app does its jobs.
- [decisions/054-each-routine-has-its-own-slot.md](decisions/054-each-routine-has-its-own-slot.md): Each routine in our WASM module has a slot of its own, and the module never learns the session's state.
- [decisions/057-traffic-and-atc-are-two-roles.md](decisions/057-traffic-and-atc-are-two-roles.md): Traffic and ATC audio are two roles, each a session key taken by a switch of its own.
- [decisions/059-control-changes-only-through-its-key.md](decisions/059-control-changes-only-through-its-key.md): Control changes only through its session key, and a flight-model sample carries nothing of it.
- [decisions/060-restarted-core-rejoins-without-asking.md](decisions/060-restarted-core-rejoins-without-asking.md): A restarted core rejoins without asking whether it's still in, and makes control itself when nobody holds it.
- [decisions/062-gestures-go-as-they-happen.md](decisions/062-gestures-go-as-they-happen.md): A press on a display goes to the crew as it happens, part by part.
- [decisions/063-v1-builds-no-plugins.md](decisions/063-v1-builds-no-plugins.md): v1 builds no plugins, and a profile reads a gauge's JavaScript through `instrument()`.
- [areas/product/ideas.md](areas/product/ideas.md): the ideas for what Dual Input might do, how viable each looked, and the ones we left out.
- [areas/architecture/plan.md](areas/architecture/plan.md): how we design Dual Input's v1 architecture, step 7, and v1's code map, systems, tests, and build order, step 8, as a tree of questions that goes a level deeper only when the work shows a need, and where each question stands.
- [areas/architecture/01-spine.md](areas/architecture/01-spine.md): the spine every other part of Dual Input rests on, one section for each child of the architecture plan's node 1.
- [areas/architecture/02-code-map.md](areas/architecture/02-code-map.md): the units of Dual Input's code in three tiers, the platform, engines, and features, every unit with its folder and what it may depend on, how the platform runs its features on one loop, what a feature registers with it, where the core's code meets the sim, how a feature adds work to our WASM module and the panel bridge, and where each unit lives and how one repository builds every target.
- [areas/architecture/map.html](areas/architecture/map.html): v1's whole architecture on one page to open in a browser, drawn from decisions 001 to 046 on 2026-10-14: a clickable map of the components, the systems, each component's lifecycle, the links and channels, and one change traced end to end.
- [areas/architecture/v1-design-map.html](areas/architecture/v1-design-map.html): v1's whole design as node 6 left it, on one page to open in a browser, drawn on 2026-10-18: what runs where and how it connects, every code unit by tier, eight end-to-end flows, and the build.
- [areas/architecture/decisions.md](areas/architecture/decisions.md): what the architecture's nodes settled, and on what findings, with those numbered as decisions 002 to 046 and 050 to 069 linked to them.
- [areas/architecture/log.md](areas/architecture/log.md): what our experiments found for the architecture plan's nodes.
- [areas/architecture/coherent-gt.md](areas/architecture/coherent-gt.md): the syntax, built-ins, and web APIs Coherent GT has, as measured, which our code in the sim keeps within.
- [areas/core/03-sim-seam-and-wasm-module.md](areas/core/03-sim-seam-and-wasm-module.md): how the core reaches the sim and knows what it's doing, how it tells a crash from a close, and how our WASM module runs the routines features feed it.
- [areas/core/log.md](areas/core/log.md): what's left of what we found about the core once the rest moved into the memory: how it reaches the sim and our WASM module, such as how it tells a crash of the sim from a close.
- [areas/session/log.md](areas/session/log.md): what we found building and testing the session, such as its bench cases and budgets.
- [areas/session/02-units.md](areas/session/02-units.md): the session crate's members, keys, control, session file, joining and leaving, preflight, and match check, who is in the flight, and how rate and pause, Go to, and the menu script work.
- [areas/install/01-installing-and-updating.md](areas/install/01-installing-and-updating.md): how the desktop app runs from login as a tray icon in place of a watcher, how Velopack installs and updates Dual Input for the pilot's own account, when an update applies, and how our Community package gets written and the firewall rule added.
- [areas/install/log.md](areas/install/log.md): what we found about installers and updaters for Dual Input, Windows' firewall, Smart App Control, and notifications, and how MSFS 2024 names and mounts its packages.
- [areas/build/01-the-build.md](areas/build/01-the-build.md): what a release holds, how every program links its C runtime and which SDK it builds against, where the sim's stock files live, our package's name and order, the Coherent GT check, the message crate's hash, and how CI builds, checks, and publishes each release.
- [areas/build/02-testing.md](areas/build/02-testing.md): how Dual Input is tested at four levels, what CI keeps green, the bench and what it touches, the stand-in sim and core helper, replays, the loop under load, and what runs at a stage's end.
- [areas/build/plan.md](areas/build/plan.md): the stages that build v1, in the order they're built, what each builds, needs, and tests, its exit, and where each stands.
- [areas/docs/decisions.md](areas/docs/decisions.md): what the docs' design has settled so far: four sections and what each covers, one guide with a section per reader, the rules it takes from measured findings, what it works out for two pilots, what it leaves out, and how pages are tested.
- [areas/docs/log.md](areas/docs/log.md): what we found about writing Dual Input's docs: how little evidence the frameworks have, and what the few measured studies, the style guides, and seven docs sites agree on.
- [areas/build/log.md](areas/build/log.md): what we found about building Dual Input: the sim's stock files on disk, what `fspackagetool` compiles, older SDKs, a static C runtime through Cargo's config, the check's building blocks, and how `vpk` publishes.
