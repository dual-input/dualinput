# Stage 22e inventory: profile authors

What the Profile authors section must cover, item by item, for the lead session to merge into an outline.
Paths are from the worktree's root unless they start with `../`, which names a sibling checkout.

**Status as of this worktree (2026-11-22):** stage 22b has landed, against the brief: the build plan marks it "Done on 2026-11-21" and `960a92e6 feat(profiles): reload a profile mid-session from an author's local folder` is in the history.
22c is done too.
Only 22d, the VS Code extension, is open, and the plan gives it a headline alone, so nothing about it is designed.

**Status key:** built (the code has it), designed only (the record has it, the code doesn't), waits on 22d (needs the extension).

**Worked example:** the user's Cessna 172 profile doesn't exist yet.
Items marked **[172]** are ones its walk-through would carry.
Items marked **[58P]** use a form the 58P's profile has and a 172 likely won't, so the outline has to decide whether a payware aircraft's entry may illustrate it (see open questions).

---

## A. What a profile is and where it lives

### A1. "Profile author: know what a profile tells Dual Input, and what Dual Input works out for itself"
- core · anyone · built
- Sources: `record/areas/sync/01-profile-entries.md` (opening, "State entries", "Event entries"), `record/areas/sync/02-live-sync.md` ("Values, not events"), `record/areas/profiles/01-format-and-delivery.md` (opening, "State entries"), `docs/glossary.yaml` (profile, state entry, event entry)
- A profile lists an aircraft's cockpit controls in two blocks: `state:` for controls Dual Input can read a value of, `events:` for things it can only see happen.
- The author says where a value is read and what changes it; the engine decides how to sync it (record: "an author never has to know, for example, that an absolute setter beats a toggle").
- A state entry crosses as its value, so a click, a key binding, and a home-cockpit switch all sync the same way.
- What a profile leaves out: the yoke, rudder, and toe brakes travel in the flight model's samples, and the aircraft's position never goes in a profile (01-format, "State entries", `owner` bullet).
- Settled pages to restate rather than send readers into `record/`.

### A2. "Profile author: find the profile for an aircraft, and know where mine goes"
- core · anyone · built
- Sources: `record/areas/profiles/01-format-and-delivery.md` ("The repository"), `profiles/aircraft/bksq-baronpro.yaml`, `tools/profile-builder/src/main.rs` (`profiles`)
- Profiles live in `profiles/aircraft/`, modules in `profiles/modules/`, one file per aircraft, named developer prefix then aircraft as the developer's packages carry it: `bksq-aircraft-baronpro` → `bksq-baronpro.yaml`.
- The builder refuses a profile file that isn't in a folder named `aircraft`, and finds imports from that folder's parent: message "`<path>` isn't in a folder named aircraft".
- Find one by browsing `profiles/aircraft/` or searching the repository for the aircraft's SimObjects folder.
- The tree holds one profile today, the 58P's; no module exists yet.
- **[172]** the 172's file name follows the rule from its package's prefix.

### A3. "Profile author: get set up to build and check a profile on my PC"
- core · anyone · built for the core team's path; waits on 22d for everyone else
- Sources: `record/areas/build/01-the-build.md` ("Authoring tools"), `record/areas/profiles/02-units.md` ("The builder program", "TypeScript 6.0.3 inside QuickJS-ng"), `tools/profile-builder/src/main.rs`, `tools/profile-builder/Cargo.toml`, `.github/workflows/profiles.yml`, `record/areas/product/plan.md` (line 72, the extension's pick)
- Today: `dualinput-profile-builder` runs from a clone with `cargo run -p dualinput-profile-builder -- build <profile or folder> [--out <folder>]` or `watch <profile or folder> --out <folder>`, which rebuilds on each save (it polls every 300ms).
- It needs the workspace's whole setup, including `npm ci`, because it embeds TypeScript 6.0.3's `typescript.js` from `node_modules`; 01-the-build says "a pilot who writes YAML won't have" that setup.
- Without it, an author sends a pull request and reads CI's check, which runs `cargo run --locked -p dualinput-profile-builder -- build profiles`.
- The extension (22d) is picked to give "completion and checks from the format's schema, the builder's errors on save, an outline from section headings, snippets, formatting, and building on save into the local folder" (product plan); none of it is designed, so every page about the authoring loop waits on 22d.
- The schemas an editor's YAML support can use already exist: `src/engines/profile-engine/levels/1/profile.json` and `module.json`, picked by the file's folder.

### A4. "Profile author: know how a profile reaches pilots once it's merged"
- core · anyone · built
- Sources: `record/areas/profiles/01-format-and-delivery.md` ("Delivery", "Levels"), `record/areas/profiles/02-units.md` ("Publishing", "Fetching", "The pin"), `.github/workflows/ci.yml` (`profiles` job), `.github/workflows/profiles.yml`
- CI builds every profile into one bundle (modules merged in), publishes it under its hash at `profiles.dualinput.app`, and keeps every bundle for good.
- A pilot's Dual Input fetches new bundles each time it starts, which is at each sim start, so a merged change reaches a pilot at their next sim start.
- A session flies the pilot flying's pinned bundle for its whole length, so a fix published mid-session waits for the next session.
- A profile carries no version or date: the hash and CI's publish date stand in, "so neither can be forgotten or wrong".
- Nothing is signed; a profile's script can't reach files or the network.

---

## B. The sim: finding a control's variables and events

### B1. "Profile author: know the sim's kinds of names, and which a profile can use"
- core · anyone · built (the format's side); the sim's side is the sim's
- Sources: `record/areas/profiles/01-format-and-delivery.md` ("Names"), `src/engines/profile-engine/src/names.rs`, `record/learn/foundations/03-01-units-and-variables.md`, `record/learn/foundations/03-02-events-and-other-namespaces.md`, `record/learn/foundations/03-03-reading-and-writing.md`, `../fsc-editor/docs/sim-vars/02-namespaces.md`; SDK: [Simulation Variables](https://docs.flightsimulator.com/msfs2024/html/6_Programming_APIs/SimVars/Simulation_Variables.htm), [Key Events](https://docs.flightsimulator.com/msfs2024/html/6_Programming_APIs/Key_Events/Key_Events.htm), [Input Events](https://docs.flightsimulator.com/msfs2024/html/6_Programming_APIs/SimConnect/API_Reference/InputEvents/Input_Events.htm), [Reverse Polish Notation](https://docs.flightsimulator.com/msfs2024/html/6_Programming_APIs/Reverse_Polish_Notation.htm)
- The calls: `L(name, unit)`, `A(name, unit)`, `B(name)`, `K(name, ...values)`, `H(name)`, `instrument(key, path[, 'string'])`, and `none`.
- What each is, in one line each: `A:` the sim's documented variables, many indexed or settable; `L:` named numbers any aircraft or add-on creates, global to the sim; `B:` the aircraft's input events (watched: its value; written: the preset its name gives, such as `_Toggle`); `K:` the sim's fixed list of commands with integer parameters; `H:` signals to JavaScript instruments with no value; `instrument()` a value inside a gauge's JavaScript.
- Which a state entry may watch (a variable, an input event, an `instrument()`), which an event entry may watch (`K:`, `H:`, `B:`, or an `L:` as a pulse), and that `instrument()` is never written.
- The format names no `Z:`, `O:`, `I:`, or `E:` variable, and no aircraft client data such as the PMDG 777's; client data waits for plugins (01-format, "Names"); the record gives no reason for `Z:`/`O:`/`I:` (open question).
- A profile author already knows the sim's prefixes (docs-writing.md, "Acronyms"), so this is a reference page, not a primer; FS Copilot and YourControls authors know most of it.

### B2. "Profile author: pick the right unit, and read in one scale and write in another"
- core · anyone · built
- Sources: `record/areas/profiles/01-format-and-delivery.md` ("Names", unit bullets), `src/engines/profile-engine/src/names.rs` (`build`), `record/learn/foundations/03-01-units-and-variables.md` ("Units"), `profiles/aircraft/bksq-baronpro.yaml` (`elevator_trim`, `throttle_1`, `flaps`); SDK: [Simulation Variable Units](https://docs.flightsimulator.com/msfs2024/html/6_Programming_APIs/SimVars/Simulation_Variable_Units.htm)
- `A()` takes a unit every time, since the unit sets the scale; a unit on `B()`, `K()`, or `H()` is an error; `L()` defaults to `Number`; a string unit reads text.
- Both pilots run the same profile, so a unit that disagrees with the SDK's still works (549 of 2,464 FS Copilot lines disagree, 01-format).
- `K:` events take scaled integers documented per event (`K:FLAPS_SET` 0 to 16383), so an entry can watch `A:FLAPS HANDLE PERCENT` in `Position 16k` and write `K('FLAPS_SET')`, or convert in a write function, as the 58P's `elevator_trim` does.
- Traps from 03-01: a `Bool` can read 100 or -1 (the stock C172 G1000's `B:LANDING_GEAR_PARKINGBRAKE` read 100), and `Position 16k`'s documented top doesn't match the key events'.
- **[172]** flaps and trim.

### B3. "Profile author: find what a switch reads and writes with the sim's Developer Mode"
- core · anyone · built (the sim's tool)
- Sources: `record/learn/foundations/02-03-the-running-sim.md` ("Developer Mode tools"), `record/learn/foundations/03-02-events-and-other-namespaces.md` (`B:` section), `../fsc/profiles/wiki/Finding-Simulation-Variables-in-Microsoft-Flight-Simulator.md` (community, a lead); SDK: [Behaviors Debug](https://docs.flightsimulator.com/msfs2024/html/2_DevMode/Menus/Tools/Behaviours_Debug/Behaviors_Debug.htm), [Behavior Tabs](https://docs.flightsimulator.com/msfs2024/html/2_DevMode/Menus/Tools/Behaviours_Debug/Behavior_Tabs.htm)
- Developer Mode, turned on in the sim's General options, adds the Behaviors window (Tools menu), whose Input Events view shows each input event's value, the calculator code its `<Inc>`, `<Dec>`, and `<Set>` run, and its bindings, key event bindings in blue.
- FS Copilot's wiki says hovering a control and pressing Ctrl+G opens its behavior; our record doesn't have that, so it's a lead to check before a page states it.
- The Behaviors window can't show parameters for behaviors inside `<CompileBehaviors>`.
- The menu path wording ("Settings → General → Advanced Options → Developer Mode") is the wiki's, unverified by us.
- A probe of what changes after a click is noisy: 195 `L:` variables changed within 400ms of one knob turn (01-profile-entries, "What the IDE does with a profile"), which argues for reading the behavior rather than watching what moves.
- The page needs hand-taken screenshots of the sim's windows (decisions: "Screenshots of the cockpit and of the sim's menus ... are taken by hand, and stay few").
- **[172]** the worked example finds each control this way.

### B4. "Profile author: write the cause, not the readout, and check that a variable can be written"
- core · anyone · built (rule) 
- Sources: `record/areas/sync/02-live-sync.md` ("Values, not events", mixture paragraph), `record/areas/sync/01-profile-entries.md` ("Writing a value": "Dual Input never falls back to writing an entry's `watch` variable"), `record/learn/foundations/03-01-units-and-variables.md` (`A:` section, Settable), `record/areas/sync/02-live-sync.md` ("Checking that a write landed", second case)
- An entry writes the variable the aircraft computes the control from; the 58P rewrites the stock mixture from `L:BKSQ_MixtureLeverPosition_n` at 2 Hz, so its entry reads and writes the `L:`.
- The SDK marks each `A:` variable settable or not; a read-only one is read, and written through its event (FS Copilot's PA-24: `A:GENERAL ENG FUEL PUMP SWITCH:1` read, `K:ELECT_FUEL_PUMP1_SET` written).
- A write that sets a readout but not the cause reads back right while the system stays wrong: the L-1011's fuel pump needs `H:FUEL` beside `L:SWITCH_FUEL_PUMP_1_1`, and Dual Input's check can't catch it.

### B5. "Profile author: handle indexed and named-component variables, and `K:` events with indexes"
- occasional · anyone · built for indexes; the named-component form is unverified in our engine
- Sources: `record/learn/foundations/03-01-units-and-variables.md` (`A:` section), `record/learn/foundations/03-02-events-and-other-namespaces.md` (`K:` section), `record/areas/profiles/01-format-and-delivery.md` ("Names", `K()` bullet), `profiles/aircraft/bksq-baronpro.yaml` (breakers, `pitot_heat_1`), `../fsc/profiles/definitions/ASOBO_C172SP_G1000.yaml` (a lead)
- An index goes in the name: `A('GENERAL ENG THROTTLE LEVER POSITION:1', 'Position 16k')`.
- `K()`'s values go after the value a write passes: `K('KOHLSMAN_SET', 2)` meant to set altimeter 2 only; `value` marks the place when the written value goes later.
- MSFS 2024 names a component instead of a number, `A:LINE BREAKER PULLED:'BUS_1_To_FuelPump'_n`; FS Copilot's stock-C172 profile uses it 50-odd times. Our `A()` passes the name as a string (quote with `"…"` or `\'`), but no run of ours has read one, so a page can't promise it until the 172 tries.
- Some variables need another set first (`A:BUS LOOKUP INDEX` before `A:CIRCUIT CONNECTION ON:n`), which the 58P's profile skips, syncing only breakers with an `L:`.
- **[172]** the 172's breakers and electrics likely meet the named form.

### B6. "Profile author: find a value that lives only in a gauge's JavaScript, with the panels' debugger"
- occasional · anyone · built
- Sources: `record/learn/foundations/06-02-apis-debugger-and-injection.md` ("The Coherent debugger on port 19999"), `record/areas/plugins/01-plugins.md` ("The 58P's state in its gauges", "The instrument name", "What a path reaches"), `record/areas/core/02-clients-and-panel-bridge.md` ("Cockpit panels and their modules", instrument key), `CLAUDE.md` (inspector on 127.0.0.1:19999); SDK: [Coherent GT Debugger](https://docs.flightsimulator.com/msfs2024/html/6_Programming_APIs/JavaScript/Coherent_GT_Debugger.htm)
- While the sim runs, it serves a WebKit inspector at `127.0.0.1:19999` listing every panel document, titled `VCockpitNN - <instrumentIdentifier>`, with Developer Mode on or off; the SDK's `Debugger.exe` is in `<SDK_ROOT>\Tools\CoherentGT Debugger\`.
- An instrument's key is its identifier (or tag name) plus `|` and its URL's query, as `KAS297B_1|Index=1`; `instrument()` takes that key and a dotted path of the gauge's own data fields.
- How an author installs the SDK isn't in our record (open question).
- **[58P]** the 172 likely has no such gauge state.

### B7. "Profile author: read an aircraft's own files to find names"
- occasional · anyone · built (the sim's)
- Sources: `record/learn/foundations/02-02-aircraft.md` (model behaviors, SimObjects, presets), `record/areas/profiles/01-format-and-delivery.md` (each "read in" citation), `.claude/rules/docs-writing.md` ("A page includes nothing from a private study or from decompiled code")
- Model behavior XML, `panel.cfg`, `aircraft.cfg` (`ui_type`), and a gauge's plain JavaScript name the variables and events a control uses.
- Pages point at plain files only; FS Copilot's wiki suggests deobfuscating gauge JavaScript, which our docs must not repeat (see Left out).

---

## C. Naming the aircraft

### C1. "Profile author: say which aircraft and variants my profile covers"
- core · anyone · built
- Sources: `record/areas/profiles/01-format-and-delivery.md` ("The aircraft and its variants"), `src/engines/profile-engine/src/check.rs` (`aircraft`), `record/learn/foundations/02-02-aircraft.md` ("How an aircraft is identified")
- `aircraft: variants:` maps a short ID to a SimObjects folder, or to presets below `SimObjects\Airplanes\` written with `/`; a map even with one variant.
- A bare folder covers every preset in it; the core matches folder and preset from the path the sim reports, ignoring case.
- Errors: a path with `\`, one covered twice, no `variants`; CI fails when two profiles cover one folder or preset.
- Pilots fly together only in the same folder and preset; versions and liveries don't stop them; a profile lists no versions (and why).
- Once a profile has a second variant, the aircraft picker asks which to load by each `aircraft.cfg`'s `ui_type` (01-format note, stage 22c).
- **[172]** the stock 172's folder and presets; which presets the sim ships isn't in our record.

### C2. "Profile author: give my profile the names pilots see"
- core · anyone · built
- Sources: `src/engines/profile-engine/src/check.rs` (`top`, the `required` loop), `src/engines/profile-engine/src/blocks.rs` (`TOP`), `record/areas/interface/decisions.md` ("The profile format gains a name, a maturity, and an entry's description", supported aircraft popup at line 497), `src/platform/efb-shell/src/session/aircraft-picker.tsx`, `src/platform/efb-shell/src/session/start-side.tsx`, `record/areas/docs/decisions.md` (pilots' generated supported-aircraft page)
- `maker` and `name` (the model alone) show apart on the EFB app's tiles; `maturity` is `stable` or `experimental`, shown as a badge "Stable" or "Experimental"; `authors` is free text shown where the profile is credited, the docs' supported-aircraft page included.
- A profile without `maker`, `name`, or `maturity` fails: "A profile needs `maker`, which the EFB app's list of supported aircraft shows".
- What makes a profile `stable` isn't in the record (open question).
- **[172]**.

---

## D. State entries

### D1. "Profile author: make a switch sync"
- core · anyone · built
- Sources: `record/areas/profiles/01-format-and-delivery.md` ("State entries", "Writing"), `src/engines/profile-engine/src/blocks.rs` (`STATE_ENTRY`), `profiles/aircraft/bksq-baronpro.yaml` (lights, `fuel_pump_1`)
- An entry: a key, `name`, `watch`, `write`; the simplest writes the name it watches, `write: L('X')`.
- `write` is required on every entry, and a name on its own is a set.
- **[172]** the first entry of the walk-through, a light switch.

### D2. "Profile author: sync a switch whose only command flips it"
- core · anyone · built
- Sources: 01-format ("Writing"), `record/areas/sync/01-profile-entries.md` ("Writing a value", `toggle` paragraph), `src/engines/sync-engine/` (the engine's `toggle`), `profiles/aircraft/bksq-baronpro.yaml` (`battery`, `ap_master`)
- `write:` with `toggle: K('…')` on the line below: the engine compares the wanted value with the local reading and flips only if they differ.
- Why it's built in: "common enough"; and on the 58P a bare `B:ELECTRICAL_Battery_1` write changed nothing while `_Toggle` flipped it.
- `toggle` takes an event, never an `L:` or `A:` variable (`name-kind`).
- A toggle whose lamp lights after 1.5s is flagged once, never flipped twice.
- **[172]** battery or alternator, if its stock command is a toggle.

### D3. "Profile author: sync a control I read in one place and set in another"
- core · anyone · built
- Sources: 01-profile-entries (opening split: 9,673 of FS Copilot's setters write a different name than they read, against 701 the same), `profiles/aircraft/bksq-baronpro.yaml` (`propeller_1`, `cowl_flap_1`, `gear`, `com1_active`)
- Watch an `A:` or `L:`, write a `K:` or `B:` preset that takes the value: `watch: A('NAV ACTIVE FREQUENCY:1', 'Hz')`, `write: K('NAV1_RADIO_SET_HZ')`.
- **[172]** radios, flaps, parking brake.

### D4. "Profile author: make a knob that steps, such as a heading bug"
- core · anyone · built
- Sources: 01-format ("Writing", heading sketch and bullets; "Counting into a shadow value" last line), `record/areas/sync/05-units.md` ("Writing": a stepping write counts from its own steps), `src/engines/profile-engine/src/check.rs` (`write`, `finish_write`), `profiles/aircraft/bksq-baronpro.yaml` (`hsi_course`, `decision_height`)
- `inc`, `dec`, `step` (default 1), `wrap`, `range`, optional `pace`.
- `wrap` is required and has no default, and the error asks the question: "Does this control go from its top straight back to its bottom, like a heading (`wrap: true`), or stop at its ends (`wrap: false`)?"; `wrap: true` needs `range`, and the engine steps the shorter way round (359 to 0 is one step).
- The engine steps from the receiving aircraft's own reading, counting its own steps, so a lagging reading never makes it step again; a new value mid-steps re-aims.
- `wrap` and `range` appear nowhere else.
- Why `wrap` has no default isn't in the record (open question).
- **[172]** heading bug and OBS course.

### D5. "Profile author: sync a selector with three or more positions"
- core · anyone · built
- Sources: `profiles/aircraft/bksq-baronpro.yaml` (`fuel_selector_1`, `ignition_1`, `audio_source_knob`), 01-format ("Write functions"), D4's sources
- Three shapes, by what the aircraft offers: write the position variable itself; a stepping write with `wrap: false`; or a write function mapping each value to its event (the 58P's fuel selector: 0 → `K:FUEL_SELECTOR_OFF`, 19 → `LEFT_MAIN`, 20 → `RIGHT_MAIN`).
- The brief's example need belongs here.
- **[172]** fuel selector and magnetos (a spring-loaded start position is the 58P's ignition trick, `starterKnobReturnTime_L`).

### D6. "Profile author: write a function for a control that needs two writes or a condition"
- core · anyone · built
- Sources: 01-format ("Write functions", its notes at the top), `record/areas/sync/05-units.md` ("Write functions"), `src/engines/profile-engine/src/program.rs` (types per variant), `src/engines/profile-engine/levels/1/declarations.d.ts` (end of file: names, `write`, `Chain`, `Pace`), `src/engines/sync-engine/src/script.rs`, `record/areas/profiles/log.md` (2026-10-24, sandbox globals), `docs/glossary.yaml` (write function)
- A `|` block holding `(value) => { … }`, TypeScript-checked against the level's declarations, compiled to JavaScript.
- `state.<key>` reads this cockpit's current values, never a name; `write(target)` or `write(target, value)` hands the engine one action, in call order; nothing else writes.
- `write(L(…))` with no value fails the type check; `K('X', 3, value)` takes the function's value where `value` stands.
- It runs only on the receiving machine, once per value, live or in catch-up, never again when an entry it read changes.
- What a function can use: the JavaScript the sandbox runs, past ES2020, without `JSON`, `Map`, `Set`, `Date`, `Promise`, `Math.random`, or any clock; it gets about 100ms and 64 MB.
- A run that writes nothing still counts as a write, so a deliberate skip is flagged when the reading never matches (05-units).
- A function hitting the limit stops its entry on that machine for the rest of the load.
- The writes go in order; whether an aircraft's code sees two different targets in the order sent is untested.
- **[172]** one function if the 172 has a control that needs a condition; else **[58P]**.

### D7. "Profile author: sync a control the aircraft rounds when it's set"
- occasional · anyone · built
- Sources: 01-format note 3 (top), `record/areas/sync/05-units.md` note (return value), `src/engines/profile-engine/src/program.rs` (`(value: T) => T | Chain | void`), `src/engines/sync-engine/src/script.rs` (`reads`), `profiles/aircraft/bksq-baronpro.yaml` (`heading_bug` and its comment)
- A state entry's function may return the value the entry will read once the write lands; the engine waits for that reading instead.
- Without it, a reading that matches no write counts as the pilot's own change and goes back to the crew (the 58P's heading bug read 1° back as 1.0107°).
- **[58P]**.

### D8. "Profile author: send an event several times, and space a burst out"
- occasional · anyone · built
- Sources: 01-format ("Write functions" chain bullet, "Pace"), `src/engines/sync-engine/src/script.rs` (`repeat`, `every`, their errors), `profiles/aircraft/bksq-baronpro.yaml` (`kas_armed_vs`, `adf_mode`, `radar_track`)
- `write(H('X')).repeat(steps)`, `.every('2 frames')`; a pace is `1 frame`, `<number> frames`, or `<number>ms`.
- TypeScript passes some paces the format refuses, such as `'0ms'`; the engine fails that write at run time.
- **[58P]**.

### D9. "Profile author: keep a value I only want to compare, or read from a function"
- occasional · anyone · built
- Sources: 01-format ("Writing", `none`), `record/areas/sync/02-live-sync.md` ("Values, not events", watch-only paragraph), `src/features/state-sync/core/src/carry.rs` ("a watch-only entry differs"), `profiles/aircraft/bksq-baronpro.yaml` (`pms50_apga_running`, `gns530_disabled`)
- `write: none`: every machine watches it and compares; a difference goes in the run's log at info.
- Its other use in the 58P: a value another entry's function reads in `state` as a guard.

### D10. "Profile author: sync a control no variable shows, by counting its events"
- occasional · anyone · built
- Sources: 01-format ("Counting into a shadow value"), `record/areas/sync/01-profile-entries.md` ("Keeping a shadow value"), `src/engines/profile-engine/src/check.rs` (`count`, `default` errors), `src/features/state-sync/core/src/lib.rs` (`checklist`), `record/areas/interface/decisions.md` ("The checklist takes any entry an author writes"), `record/areas/profiles/02-units.md` ("Test sessions", known limits)
- A `watch` map of `inc`/`dec`/`set`/`count`, with `wrap`, `range`, and a `default`; the stepping write takes the count's `wrap` and `range` and gives neither.
- The last resort: nothing can check a shadow, one missed event keeps it wrong, and the PF's wrong shadow spreads.
- `default` and the entry's `name` (and `description`) go on the PF's preflight checklist, since the shadow is right only if the PF's aircraft starts there; the shadow resets at each aircraft load and each test-session reload.
- The 58P's profile has none, so a page has no real example in the tree.

### D11. "Profile author: say which controls only the pilot flying moves"
- core · anyone · built
- Sources: 01-format ("State entries", `owner` bullets), `record/areas/sync/04-order-and-recovery.md` ("Putting back", "A change of control", note at top), `record/areas/sync/05-units.md` note (PF-owned writes unchecked on following machines), `profiles/aircraft/bksq-baronpro.yaml` (engine levers and trims)
- `owner: pilot_flying` for the engine levers and trim; `shared` is the default.
- A following machine puts back its own pilot's change at once, so a PM's throttle hardware doesn't move their engine.
- At a handover the new PF's levers stay at the old PF's values until they move their hardware.
- Known limit: a following machine's own systems can move a PF-owned entry (the 58P's autopilot trims), and its writes to PF-owned entries go unchecked.
- **[172]** throttle, mixture, trim.

### D12. "Profile author: stop one click from applying twice when it fires two names"
- occasional · anyone · built
- Sources: 01-format ("State entries", `ignore` bullet; "Event entries" example), `record/areas/sync/01-profile-entries.md` ("Ignoring a consequence"), `src/engines/profile-engine/src/check.rs` (`ignore-watched`)
- `ignore` names what the entry's action also fires; the next occurrence of each within 1s on that machine is dropped.
- A consequence that's a readable state entry needs none, and the checker warns `ignore-watched`.
- The record's example is the Bonanza's autopilot master firing `K:TOGGLE_FLIGHT_DIRECTOR`; the 58P's profile has no `ignore`.

### D13. "Profile author: leave out what the aircraft changes on its own"
- core · anyone · built
- Sources: `record/areas/sync/04-order-and-recovery.md` ("Entries the aircraft drives itself"), `record/areas/plugins/01-plugins.md` (ADF elapsed seconds), `src/features/state-sync/core/src/carry.rs` (`Out::Stop` reasons)
- Timers, blinking lights, and events a gauge fires on a timer don't belong in a profile.
- Dual Input stops a shared entry that every machine's own aircraft keeps changing for 30s (each 3s window), logs "an entry stopped syncing" with reason "the aircraft keeps changing it on every machine", and shows "Couldn't sync …".
- PF-owned entries aren't caught; the record says only the IDE would show those, and no IDE is in v1.

### D14. "Profile author: name entries so pilots and functions can find them"
- core · anyone · built
- Sources: 01-format ("State entries" `name` row, key bullet), `src/engines/profile-engine/src/check.rs` (`key-form`, `key-twice`), `src/features/state-sync/core/src/notices.rs`, `record/areas/sync/02-live-sync.md` note 1 (no article), `record/areas/interface/decisions.md` (checklist rows: "Names and values read as written, with the first letter a capital")
- A key is lowercase snake_case starting with a letter, unique across the profile and its modules, because a function reads it as `state.battery_1`.
- `name` shows in notifications ("Couldn't sync Beacon"), the checklist, and the recording; it reads with no article.
- `description` shows under the name on the checklist, which in v1 lists only counted entries, so on any other entry it shows nowhere yet.

### D15. "Profile author: cover variants that differ in one profile"
- occasional · anyone · built
- Sources: 01-format ("State entries", `only` bullet), `src/engines/profile-engine/src/check.rs` (`variant-unknown`, `watch-twice` per variant), `src/engines/profile-engine/src/program.rs` (one TypeScript file per variant)
- `only: <variant>` on an entry; two entries with different keys cover a control that differs (the base Baron's stock mixture against the 58P's `L:`).
- A function is type-checked once per variant, so reading a key one variant lacks fails, with "(on …)" naming the variants.

---

## E. Event entries

### E1. "Profile author: sync a button that has no state to read"
- core · anyone · built
- Sources: 01-format ("Event entries", notes at top), `record/areas/sync/01-profile-entries.md` ("Event entries"), `src/engines/profile-engine/src/check.rs` (`write` on events), `src/engines/profile-engine/src/blocks.rs` (`EVENT_ENTRY`), `profiles/aircraft/bksq-baronpro.yaml` (`events:`)
- `watch` a `K:`, `H:`, `B:`, or `L:` pulse; `write` what the other machines run, usually the same name.
- Events go live, best effort, and catch-up never repeats them, so a pilot who joins late misses them.
- An event entry's write is a name or a function; `none`, `toggle`, and stepping maps fail, with the reasons in their messages.
- A function gets the event's value, if it carried one.
- Prefer a state entry whenever something readable moves; controls whose meaning is their sequence belong here (the A380 refuel selector example).
- Two pilots firing the same toggle event at once flip it twice.
- **[172]** transponder ident or a volume knob.

### E2. "Profile author: know when an `L:` pulse or an `H:` event can be missed"
- occasional · anyone · built
- Sources: `record/areas/sync/01-profile-entries.md` ("Event entries", pulse paragraphs), `record/areas/sync/05-units.md` (`H:` events, "Hearing them"), `record/areas/plugins/01-plugins.md` (known limits)
- A pulse set and cleared within one frame is missed; where a pulse moves something readable, watch that and write through the pulse.
- `H:` events are heard in one cockpit panel, so they need the panels connected; the banner's "Cockpit screens aren't syncing" covers that (screenshot `docs/screenshots/banner/notification-cockpit-screens-arent-syncing.json`).

---

## F. Gauges, displays, and figures

### F1. "Profile author: sync a setting inside a gauge's JavaScript"
- occasional · anyone · built
- Sources: `record/areas/plugins/01-plugins.md` (whole), 01-format note 4 (`'string'`), `src/engines/profile-engine/src/names.rs` (`instrument`), `src/features/state-sync/panel/src/instrument-reads.ts`, `src/features/state-sync/core/src/carry.rs` ("an instrument() path didn't read"), `profiles/aircraft/bksq-baronpro.yaml` (`kas_arm`, `adf_*`, `radar_*`)
- `watch: instrument('KR87A', 'bfoMode')` reads a number (`true`/`false` as 1/0); add `'string'` for text; read every 250ms.
- Written only through the gauge's own `H:` events, usually in a function that checks the mode that makes an event safe.
- A path is names and whole numbers joined by dots, no method calls; a wrong path reads as an error the first time the profile loads, with "Couldn't sync …".
- A panel reloaded through Developer Mode resets gauge fields, which then go out as the pilot's change; the record says Dual Input doesn't support Developer Mode (unverified, 01-plugins known limits).
- **[58P]**.

### F2. "Profile author: let crewmates press on a glass display"
- occasional · anyone · built
- Sources: 01-format ("Displays"), `src/engines/profile-engine/src/features/pointer_sync.rs`, `src/engines/profile-engine/src/names.rs` (`key_names`), 01-format ("Checking a write", the tablet bullet)
- `displays:` lists instrument identifiers (every panel carrying it, across liveries) or full keys (one panel); unlisted panels get no presses.
- HTML displays only; `WasmInstrument` fails (`displays-wasm`).
- A display that mirrors settings to `L:` variables the profile also syncs can have a press undone by the synced variable (the 58P's tablet, an open bench case).
- **[172]** whether the 172's displays are HTML instruments the format can list is unknown to our record.

### F3. "Profile author: place the figures' seats"
- occasional · anyone · built; the tool is for the core team
- Sources: 01-format ("Seats"), `src/engines/profile-engine/src/features/avatars.rs`, `tools/profile-author/src/main.rs`, `tools/profile-author/src/seats.rs` (`HELP`), `tools/profile-author/Cargo.toml`, `record/areas/build/01-the-build.md` ("Authoring tools"), `docs/screenshots/efb/figures-no-seats.json`
- A seat: key (its ID), `name`, `hip` [x, y, z], `knees`/`feet`/`eye` [up, forward] from the hip, optional `facing`, `take_radius` (0.4m default), `only`.
- `cargo run -p profile-author -- seats <profile>` seeds seats from SimConnect's seat objects, then the model's `PILOT_` nodes, and writes each change into the file; it needs the sim in a flight and the SDK.
- Without seats a profile still syncs; the EFB's Figures tab shows the "no seats" case.

### F4. "Profile author: give controls a location for the figure's hand"
- occasional · anyone · built; the tool is for the core team
- Sources: 01-format ("State entries", `location` and `deadband` bullets), `tools/profile-author/src/locations.rs` (`HELP`), `src/engines/profile-engine/src/features/avatars.rs`, `record/areas/avatars/decisions.md` (linked from 01-format)
- `location` only on entries a pilot moves with hardware or a key and the aircraft never moves; `deadband` on an axis.
- `cargo run -p profile-author -- locations <profile> [<entry key>...]`: point at each control, Page Down marks, Page Up skips, a typed number sets the deadband; a key rather than a click, so walking changes nothing in the cockpit.
- The 58P's profile has no `location`.

---

## G. Modules, layout, and levels

### G1. "Profile author: share entries between aircraft with a module"
- occasional · anyone · built (no module in the tree yet)
- Sources: 01-format ("Modules"), `src/engines/profile-engine/src/source.rs`, `src/engines/profile-engine/src/blocks.rs` (`profile_only` fields), `src/engines/profile-engine/levels/1/module.json`
- A module is a file in `profiles/modules/` without `aircraft:`; `import: modules/gns-430` (no `.yaml`).
- A module can't hold `maker`, `name`, `maturity`, `aircraft`, `seats`, `only`, or `location`; its entries get no hand location.
- A missing module, an import cycle, or a key defined in two files fails; a module for an add-on a pilot doesn't have loads and does nothing.

### G2. "Profile author: lay out the file the way reviewers expect"
- core · anyone · designed only (no formatter yet; waits on 22d)
- Sources: 01-format ("Layout", "A profile" comment paragraph), `profiles/aircraft/bksq-baronpro.yaml`, `../fsc-editor/docs/profile-format.md`
- Top-level order `maker`, `name`, `maturity`, `authors`, `aircraft`, `import`, `displays`, `seats`, `state`, `events`; 2-space indent; maps on their own lines; scripts as `|` blocks.
- Section headings `# ═══ TITLE` and `# ── Title`, fsc-editor's convention, which the loader ignores and the extension's outline is picked to read.
- A UTF-8 byte-order mark is skipped (PowerShell 5.1's `Set-Content -Encoding utf8` writes one); CRLF builds the same bundle as LF.

### G3. "Profile author: know what a level is and why my new field doesn't reach pilots yet"
- occasional · anyone · built
- Sources: 01-format ("Levels"), 02-units ("Publishing", "Levels"), `src/engines/profile-engine/src/lib.rs` (`LEVEL = 1`)
- CI works out the lowest level each bundle needs; authors write none.
- A profile using a field a release hasn't shipped merges and publishes when that release ships; pilots on an older Dual Input keep the older bundle, bug included.
- Only level 1 exists, so `above-level` can't fire yet.

### G4. "Profile author: set a pace for an aircraft that drops fast commands"
- occasional · anyone · built
- Sources: 01-format ("Pace", "The aircraft and its variants"), `record/areas/sync/01-profile-entries.md` ("What a profile says once per aircraft")
- `aircraft: pace: 2 frames` for the whole aircraft, a map's `pace`, or `.every()`; the A350 takes at most one command every 2 frames.
- An accelerating knob syncs better as one write to a variable that holds a value than as steps.

---

## H. Checking a profile

### H1. "Profile author: read the builder's report"
- core · anyone · built
- Sources: `src/engines/profile-engine/src/report.rs` (`Display`), `src/engines/profile-engine/src/program.rs` (`place`), `src/engines/profile-build/src/lib.rs` (`build`), `tools/profile-builder/src/main.rs` (`print`), `src/engines/profile-engine/src/tree.rs` (every bracketed map at once)
- Each line: `<file>:<line>:<column>: error <code>: <message>` or `warning`, file from `profiles/`; then `<path>: level <n>, <hash>` or `<path>: failed`.
- TypeScript's errors carry `TS<number>` codes at the YAML's own line and column, once per message, suffixed "(on <variants>)" when the profile has several variants.
- The checks run in stages, so an author may meet YAML errors first, then the format's, then TypeScript's, then QuickJS-ng's.
- Every bracketed map in a file is reported at once, "so an author converting a profile sees them all in one build".

### H2. "Profile author: look up an error and fix it"
- core · anyone · built; the extension's link to each entry waits on 22d
- Sources: the table below
- One docs entry per code; several codes carry several messages, so an entry is per code with its messages listed, or per message (outline's call).

#### The check's errors and warnings, as the code words them

Placeholders in `<angle brackets>`; `<what>` is the field the message is about, such as `` `name` `` or "An entry".

| Code | Message | Cause |
| --- | --- | --- |
| `yaml` | "The YAML doesn't parse: `<parser's words>`" | YAML syntax, a key repeated in one map among it (`tree.rs`) |
| `yaml` | "A profile is one YAML document, so it can't hold a second after `---`" | A `---` with more after it |
| `yaml` | "The YAML doesn't parse here" | A node saphyr can't represent |
| `yaml` | "A profile uses no YAML tags, anchors, or aliases" | `!tag`, `&anchor`, `*alias` |
| `yaml` | "A bundle is UTF-8 text" | A non-UTF-8 file read as a bundle (core's local folder only; `lib.rs` `read`) |
| `map-form` | "A map in a profile goes on its own lines, since YAML splits a map in `{…}` at its commas: write `<entry>` on the line below its key" | A bracketed map, as `write: {toggle: K('X', 2, 6)}`; variants name two entries ("write `a` and `b` below its key, each on a line of its own"), several, an empty one ("so an empty one, `{}`, is left out: delete its key"), or one running past its line ("write each of its entries on a line of its own, below its key") |
| `key-form` | "Each key in a profile is text" | A map key that's a number, a boolean, or null |
| `key-form` | "`<key>` is an entry's key, so it's lowercase snake_case starting with a letter, as `battery_1`" | An entry key with capitals, a hyphen, or a leading digit |
| `module-missing` | "`<path>` doesn't exist" / "`<path>` isn't UTF-8 text" | An import naming a missing or non-UTF-8 file (`source.rs`) |
| `module-missing` | "`<name>` is a module's path from profiles/ without .yaml, as `modules/gns-430`" | An import with `\`, `:`, a leading `/`, `.` or `..`, or an empty part |
| `import-cycle` | "Importing `<name>` here makes a cycle: `<a>, then <b>` imports it again" | A module importing one of its importers |
| `unknown-block` | "`<key>` isn't a block the format knows; the ones there are `maker`, `name`, …" | A misspelled or other tool's top-level key, such as `master:`, `shared:`, `include:` |
| `unknown-field` | "`<key>` isn't a field of an entry the format knows; the ones there are …" (also "a field of `aircraft`", "of a counting `watch`", "of a `toggle` map", "of a stepping `write`", "of a seat") | A misspelled field, or `get:`, `set:`, `skp:` |
| `above-level` | "`<key>` came in at level `<n>` of the format, above this level, `<m>`" | A field newer than the level checked; can't fire while `LEVEL` is 1 |
| `module-only` | "A module can't hold `<key>`, which belongs to each profile" | `maker`, `name`, `maturity`, `aircraft`, `seats`, `only`, or `location` in a module (the code's name for the code reads backward; worth asking whether to rename before docs fix it) |
| `required` | "A profile names the aircraft it covers under `aircraft:`; a file without it is a module, which a profile imports" | No `aircraft:` in a file under `aircraft/` |
| `required` | "A profile needs `<maker \| name \| maturity>`, which the EFB app's list of supported aircraft shows" | Missing top-level field |
| `required` | "`variants` names at least one variant" / "`aircraft` names its `variants`" | Empty or missing `variants` |
| `required` | "`<key>` needs `name` and `watch` and `write`" (the missing ones) | An entry missing required fields |
| `required` | "A counting `watch` counts at least one of `inc`, `dec`, `set`, or `count`" | An empty counting map |
| `required` | "A stepping `write` names both `inc` and `dec`" | A stepping map with one of them |
| `required` | "The seat `<key>` needs `<hip>` and …" | A seat missing `name`, `hip`, `knees`, `feet`, or `eye` (`avatars.rs`) |
| `type` | "`<what>` is a map, not `<kind>`" / "is text, not …" / "is a number, not …" / "can't be empty" | A field of the wrong YAML kind; `<kind>` reads "nothing", "true or false", "a number", "text", "a list", or "a map" |
| `type` | "`step` is a number above 0" / "`wrap` is `true` or `false`" | Bad `step` or `wrap` |
| `type` | "`write` is a name, a map, a function, or `none`, not `<kind>`" | `write:` holding a number, list, or nothing |
| `type` | "`<what>` is a name, such as `L('X')`, not `<kind>`" | A field that takes a name given something else |
| `type` | "`take_radius` is a number of meters above 0" / "`deadband` is a change of the entry's number, 0 or above" | Out-of-range seat or entry number |
| `maturity` | "`maturity` is `stable` or `experimental`" | Any other value |
| `owner` | "`owner` is `pilot_flying`, or `shared`, the default" | Any other value |
| `import` | "A bundle has its modules merged in, so it has no `import`" | A file with `import` read as a bundle (a source file dropped into the local folder) |
| `variant-path` | "Write `<path>` with `/`, as the core compares it" | A preset path with `\` |
| `variant-path` | "`<path>` is covered by another variant too, at line `<n>`" | The same folder or preset under two IDs, ignoring case |
| `variant-unknown` | "`<id>` isn't one of this profile's variants: `<ids>`" | `only`, a seat's `only`, or a `location` map naming an unknown ID |
| `pace` | "`<text>` isn't a pace: write `1 frame`, `<number> frames`, or `<number>ms`" | A bad `pace` value in YAML |
| `default` | "A counting `watch` needs a `default`, the value the shadow starts from, which goes on the pilot flying's preflight checklist" | Counting `watch` without `default` |
| `default` | "`default` goes only with a `watch` that counts events into a shadow value" | `default` on any other entry |
| `wrap` | "A counting `watch` needs `wrap` and `range`, so the count stops, or goes round, where the aircraft's does" | Counting map missing either |
| `wrap` | "A counted entry's write steps by the count's `wrap` and `range`, so it gives neither" | Stepping write on a counted entry repeating them |
| `wrap` | "Does this control go from its top straight back to its bottom, like a heading (`wrap: true`), or stop at its ends (`wrap: false`)?" | Stepping write without `wrap` |
| `range` | "`range` is the bottom and the top, as `[0, 359]`" | Not two numbers, low below high |
| `range` | "With `wrap: true`, `range` gives the bottom and the top, so the steps go the shorter way round" | `wrap: true` without `range` |
| `write` | "An event entry's `write` says what the other machines do, so it can't be `none`" | `write: none` on an event entry |
| `write` | "An event entry's `write` sends its event as a name on its own, such as `write: K('TOGGLE_BEACON_LIGHTS')`, since an event has no value to compare before a toggle" | `toggle` on an event entry |
| `write` | "An event entry's `write` can't step, since an event has no value to step from: …" | `inc`/`dec` on an event entry |
| `name` | "`<text>` isn't a name" / "`<call>` isn't a name" | Unknown call letter, or no `(` |
| `name` | "`<text>` needs a comma or `)` after each value" / "`<text>` has more after its `)`" | Malformed arguments |
| `name` | "`<call>()` takes the name first, in quotes" | First argument not a quoted string |
| `name` | "`<call>()` takes a name and a unit, in quotes" / "`<call>()` takes no unit" / "`<call>()` takes only its name" / "`K()` takes no unit" | Wrong arguments for `L`/`A`, or a unit on `B`/`H`/`K` |
| `name` | "`A()` takes a unit every time, since the unit sets the scale" | `A()` without a unit |
| `name` | "`value` goes in a name at most once" | `K('X', value, value)` |
| `name` | "`instrument()` takes the instrument's key and a dotted path, each in quotes, and `'string'` for a value that's text" / "`instrument()` takes `'string'` after its path, for a value that's text, and nothing else there" | Wrong `instrument()` arguments |
| `name` | "`<path>` is a path of names and whole numbers separated by dots, such as `config.range`" | A path with a method call, empty part, or other characters |
| `name` | "A quoted name never ends" / "In a name's quotes, `\` goes only before `\`, `'`, or `"`" / "`<text>` isn't a number" / "A name's values are text in quotes, numbers, or `value`, not `<word>`" | Quoting and value syntax |
| `name-kind` | "`<what>`: a state entry watches a variable, an input event, or an instrument() value, and `<name>` is an event, which an event entry watches" | State entry watching `K:` or `H:` |
| `name-kind` | "`<what>`: an event entry watches a K:, H:, or B: event, or an L: variable as a pulse, and `<name>` isn't one" | Event entry watching `A:` or `instrument()` |
| `name-kind` | "`<what>`: instrument() can be watched but never written or ignored; write the gauge through its H: events" | `instrument()` in `write` or `ignore` |
| `name-kind` | "`<what>`: this takes an event, K(), H(), or B(), and `<name>` isn't one" | A variable in `toggle`, `inc`, `dec`, or counting `set` |
| `name-kind` | "`<what>`: this takes a variable, L() or A(), and `<name>` isn't one" | An event in counting `count` |
| `value-place` | "Only a `write` that's a name takes `value`, the place the written value goes" | `value` in a watch, `toggle`, `inc`, `ignore` |
| `key-twice` | "`<key>` is defined twice, first in `<file>` at line `<n>`, and an entry's key is unique across the profile and its modules" | Same key in two blocks or files |
| `watch-twice` | "`<first>` already watches `<name>`[ on `<variants>`], and one entry whose function writes several targets covers what two would" | Two entries watching one name on a variant, units ignored |
| `point` | "`<what>` is `<n>` numbers, `<[x, y, z] or [up, forward]>`, in meters" | Bad `hip`, `knees`, `feet`, `eye`, or `location` |
| `displays-wasm` | "`<display>` is a WASM instrument, and pointer sync plays presses into HTML displays only" | A `WasmInstrument` key in `displays` |
| `TS<n>` | TypeScript's own message | A write function that fails to type-check, such as one reading a `state` key its variant lacks or calling `Date` |
| `quickjs` | "QuickJS-ng can't parse this script once it's compiled: `<error>`" | Compiled output the sandbox can't parse (`profile-build/src/lib.rs`) |
| `compiler` | "the compiler's answer didn't read: …" / "compiled script `<i>` lost its wrapping: …" | The builder's own fault |
| `bundle` | "The bundle written from this profile failed its own level's checks, a fault of the builder's" | The builder's own fault |
| warning `ignore-watched` | "A state entry watches `<name>`, so it needs no `ignore`: a value written twice stays the same" | `ignore` naming a variable a state entry watches; the only warning the engine has |

Builder messages outside the report (`tools/profile-builder/src/main.rs`, `publish.rs`): "`<path>` isn't in a folder named aircraft", "couldn't list `<folder>`: …", "Some profiles have errors", "`--out` is needed" with the usage, and in CI "Some profiles have errors, so nothing is published" and "Two profiles can't cover one folder or preset, so nothing is published:" with "`<v>` and `<o>` overlap, in `<path>` and `<other>`".

#### What a test flight's log says about a profile

Not the check's errors, but what an author reads in `%APPDATA%\DualInput\recordings\<run's UTC start>\log.txt` (`record/areas/recording/01-recording-and-bug-reports.md`, "The files") when a control doesn't sync.
Each comes with the banner's "Couldn't sync `<name>`" or "Couldn't sync `<n>` controls", detail "Yours may differ from `<pilot>`'s.", once per entry per load (`src/features/state-sync/core/src/notices.rs`; screenshots `docs/screenshots/banner/notification-couldnt-sync-beacon.json`, `…-3-controls.json`), except where noted.

| Log line (`src/features/state-sync/core/src/carry.rs`, `watch.rs`; `src/engines/sync-engine/src/state.rs`, `events.rs`, `script.rs`) | Cause |
| --- | --- |
| "a write never landed", with `entry`, `wanted`, `reading`, `retries = 0` | The reading didn't match within 1.5s: a wrong name, a read-only variable, a readout that lags more, or a function that skipped |
| "an entry stopped syncing", reason "the aircraft keeps changing it on every machine" / "its write function reached the sandbox's limit" / "its write function didn't compile" | The driven-entry test, the 100ms or 64 MB limit, or a compile failure |
| "a write function failed, so its write made nothing", with an `error` such as "write() sets a variable to a value, and got none", "repeat() takes a whole number of times, not `<n>`", "a chain's pace reads as `1 frame`, `<n> frames`, or `<n>ms`, not `<text>`", "a write function returns the value its entry will read, a number or a text, or nothing", "a K: event with `value` among its values needs a value, and the function was given none" | A function that threw or wrote something the engine refuses; flagged after 1.5s if its value never reads |
| "an instrument() path didn't read", with an error such as "nothing at `<step>`", "no data property `<step>`", "it reads text, and its entry reads a number, unless its instrument() ends in 'string'", "its text is too long" | A wrong `instrument()` path or kind |
| "the sim refused a variable a profile watches" / "the sim couldn't read what a profile watches" | A name SimConnect rejects, such as a misspelled `A:` variable |
| "a value was too large to send" | A value over 4 KB |
| "a watch-only entry differs" (no notification) | A `write: none` entry reads differently on two PCs |

---

## I. Testing with a crewmate

### I1. "Profile author: test my profile in a flight with a crewmate, changing it as we fly"
- core · anyone · built (22b); the extension's build-on-save waits on 22d
- Sources: `record/areas/profiles/02-units.md` ("The local folder", "Writing a bundle there", "Test sessions", "The pin"), 01-format ("Testing an edit"), `record/areas/product/03-v1-scope.md` ("Test sessions"), `src/platform/profile-loader/src/local.rs` (`FOLDER`), `src/platform/profile-loader/src/test_sessions.rs` (`offer`, `offered`), `record/areas/profiles/log.md` (2026-11-21, stage 22b)
- Build into the local folder, `%APPDATA%\DualInput\profiles\local\`: today `watch <profile> --out "%APPDATA%\DualInput\profiles\local"`, later the extension; only a bundle that built reaches the folder, so a save that fails changes nothing.
- No setting turns a test session on; the first save during a session makes it one.
- The PF's Dual Input pins the newest save from any member, after preflight too; every PC reloads it; a crewmate needs none of the author's files, and a pilot who joins late gets it from the PF.
- About 3s from the save's write to a synced cockpit, plus up to 2s to build.
- Not in the record, from the code: a follower's file already in their folder before the session is never offered; only a file that changes during the session is. At a session's start only the PF's own local bundle pins. So an author who isn't flying saves once after joining, or hosts (a host starts as PF). Pages need this.
- Two authors take turns; the newest save replaces the whole bundle.
- Testing alone isn't possible (decisions: "Leaves out: testing alone").
- **[172]** the walk-through's test loop.

### I2. "Profile author: tell which version of my profile each PC runs"
- core · anyone · built
- Sources: `record/areas/interface/decisions.md` ("A test session shows the bundle each PC runs"), `src/platform/efb-shell/src/session/session-side.tsx` (`TestLine`, `RunsChip`), `src/platform/profile-loader/src/test_sessions.rs` (banner notice), `src/platform/profile-loader/src/lib.rs` (`compare`), `docs/screenshots/efb/test-session.json`, `docs/screenshots/efb/test-session-a-save-loading.json`
- The session card reads "Unpublished profile `<7 hex digits>`, saved by `<you | name>`"; each crew row shows that PC's short hash, "Loading", or "No profile".
- The banner says once "Your profile edit is loaded on both PCs" (or "`<name>`'s profile edit", "every PC"), detail "Profile `<short hash>`", landing on the Session tab.
- Match-check lines a test meets: "`<name>`'s profile for this aircraft is unpublished, so you don't have it", "`<who>` don't have your unpublished profile for this aircraft", "No profile for this aircraft", "The pilots loaded different profiles".

### I3. "Profile author: know what a test reload costs"
- occasional · anyone · built
- Sources: 02-units ("Test sessions", known limits), `record/areas/product/03-v1-scope.md` ("Test sessions", rules), `record/areas/interface/decisions.md` (preflight: "Avoid unnecessary cockpit interactions until the flight starts, as some may not sync.")
- Each reload resets counted shadows to `default`, makes the crew's figures go and come back, and loses a change made while a PC reloads (catch-up then moves that control to the PF's).
- The aircraft keeps following the PF's and traffic stays.
- Changes before the flight starts don't sync; preflight's end catches every cockpit up, so a test of a switch starts after Ready.
- An entry stopped by its write function's limit syncs again after the next save.

### I4. "Profile author: find out why a control didn't sync"
- core · anyone · built
- Sources: `record/areas/sync/02-live-sync.md` ("Checking that a write landed"), `record/areas/sync/05-units.md` ("Checking a write", "Ready, notifications, log lines"), the log table above
- One write attempt, flagged after 1.5s; the notification and the log line; what the check can't see (shadows; a readout written without its cause).
- The checker can't tell a name the aircraft doesn't have: a misspelled `L:` is created at 0 silently (03-01), and the warning for unknown names is the IDE's, not built.

---

## J. Publishing

### J1. "Profile author: get my profile published"
- core · anyone · built
- Sources: 01-format ("The repository"), `.github/workflows/ci.yml` (`profiles`), `.github/workflows/profiles.yml`, `record/areas/docs/decisions.md` (Contributing covers how a change gets merged), `CLAUDE.md` (commit rules, nothing personal in the tree)
- Send a pull request; CI checks the profiles (alone when the PR changes nothing else); the core team reviews and merges, and the profile's authors can review too; nobody outside the core team gets write access, so no `CODEOWNERS`.
- Once merged, CI publishes at the released level.
- Overlaps Contributing's "how a change gets merged"; the outline decides which section holds it.

### J2. "Profile author: update a profile that's already published"
- occasional · anyone · built
- Sources: 01-format ("The repository", "Delivery"), 02-units ("Publishing", "The pin")
- A profile's latest version is always at its one path; git keeps the rest; a pinned bundle stays for a running session; every old bundle stays fetchable by its hash.

---

## K. Coming from FS Copilot or YourControls

### K1. "FS Copilot author: map `get:` and `set:` to `watch:` and `write:`"
- core · FS Copilot · built
- Sources: `../fsc-editor/docs/fscopilot-behavior.md` ("The four setter kinds", "How writes reach the sim"), `../fsc-editor/docs/profile-format.md`, `record/learn/foundations/10-01-fs-copilot.md`, `record/areas/sync/01-profile-entries.md` (opening statistic; "Dual Input never falls back to writing an entry's `watch` variable"), 01-format ("Writing")
- Their entry without `set:` writes `value (>GET, Units)`, a setter implied from the getter; ours writes every `write` out, and `write: none` is the watch-only entry.
- Reason in the record: 9,673 of their setters write a different name than they read, against 701 the same; and an implied setter writes `A:` variables the SDK marks read-only (32 variables in 119 lines, unmeasured whether they take, 03-01). The record states the rule, not a fuller reason; restate these two facts as the reason.
- Their entries are an unnamed list keyed by `get:`; ours have a key and a `name`, because the name shows in notifications, the checklist, and the recording, and the key is how a function reads `state` and how duplicates are caught.
- A repeated `get:` is two subscriptions in FS Copilot (197 exact copies, pressing twice); ours fails `watch-twice`.

### K2. "FS Copilot author: replace calculator code and JavaScript setters"
- core · FS Copilot · built
- Sources: 01-format ("Names", last paragraph: user, 2026-11-21), `record/areas/sync/01-profile-entries.md` ("The writer API": the engine can't pace, order, or recognize a write hidden in calculator code; 60% of their entries write through generated calculator code), `../fsc-editor/docs/fscopilot-behavior.md` (JavaScript kind, Jint, `value`/`current`)
- Their `set:` is RPN, or JavaScript that returns RPN text; ours names things with calls and acts only through `write()`, which never runs calculator code.
- Reason: "an author never meets RPN's pitfalls, and Dual Input can check each call and add protections around it"; and the engine sees each action, so it can mark its own echo, pace, order, and check names.
- `current` in their JavaScript is `state.<key>` in ours; ours is type-checked.
- Their multi-parameter `K:2:EVENT` stack order becomes `K('EVENT', 2)` with the written value first.

### K3. "FS Copilot author: map the toggle guard and step setters"
- core · FS Copilot · built
- Sources: `../fsc-editor/docs/fscopilot-behavior.md` ("The toggle guard"), `../fsc/profiles/definitions/Aerosoft_CRJ_1000.yaml` (`value > current ? …INC : …DEC` setters, a lead), 01-format ("Writing"), 05-units ("Writing")
- Their toggle guard is a substring test: an expression containing "TOGGLE" and `>K:` or `>B:` skips when values match, and the first apply after connecting is never guarded; ours is the explicit `toggle:` map.
- Their step setters send one `INC` or `DEC` per change; our `inc`/`dec` map counts the whole difference from the receiving aircraft's own reading, the shorter way round with `wrap: true`, and asks for `wrap` explicitly.

### K4. "FS Copilot author: map `master:`/`shared:`, `skp:`, `include:`, `ignore:`/`pointer:`, and `# Updated:`"
- core · FS Copilot · built
- Sources: `../fsc-editor/docs/fscopilot-behavior.md` (shared vs master, `skp:`, `ignore:`, header date), `../fsc-editor/docs/profile-format.md` (`skp:` takes a variable name; 24 profiles write `skp: true`), 01-format ("State entries" `owner`, "Displays", "Modules", "Delivery"), `record/areas/sync/04-order-and-recovery.md` ("Putting back": "FS Copilot put nothing back")
- `master:` → `owner: pilot_flying`, which also puts back a following pilot's change; `shared:` → the default.
- `skp:` → `ignore`, on the entry that fires, within 1s, naming what the action also fires; our own echo needs nothing.
- `include:` → `import:`; ours fails on a missing module or a cycle, where FS Copilot logs and skips (2 of its 125 includes name missing files).
- `ignore:` (instruments not to send) and the fork's `pointer:` → `displays:`, an opt-in list of the same identifiers; nothing to list for panels to leave out.
- `# Updated:` → nothing; the hash and publish date stand in.
- Their profile is picked by the aircraft folder; ours lists folders and presets under `variants`, since MSFS 2024 keeps variants as presets of one folder.
- Their `H:` "blind mirror" of gauge buttons (the user's 58P comment: "If ever desynched, won't self-resync") → `instrument()` reads the gauge's state and writes through its `H:` events.
- Their section-heading comments carry over unchanged.

### K5. "YourControls author: map the entry types"
- core · YourControls · built
- Sources: [YourControls `definitions.rs`](https://github.com/YourControls/yourcontrols/blob/main/src/yourcontrols/src/definitions.rs) (main branch, fetched 2026-11-22; our chapter reads commit 31b1706), `record/learn/foundations/10-02-yourcontrols.md` ("Aircraft knowledge", "Replication is a hybrid")
- `VAR` → a state entry writing the name it watches; `EVENT` → an event entry; `TOGGLESWITCH` → `toggle`; `NUMSET` with `multiply_by`/`add_by` → a name, or a function doing the arithmetic; `NUMINCREMENT` (`up_event_name`, `down_event_name`, `increment_by`) → `inc`/`dec`/`step`; `CUSTOMCALCULATOR` (`get`/`set` RPN) → a function, with no RPN; `condition` → a function reading `state`.
- `NUMDIGITSET`, `LOCALVARPROXY`, `RESETWHENEQUALS`, `MULTIPLYDIFFERENCELOCALVAR`: no direct form; a function or a stepping write may cover each, unverified case by case.
- `PROGRAMACTION` (`TakeControls`, `TransferControls`) → nothing in a profile: taking control is Dual Input's own key and button.
- `interpolate`, `unreliable`, `update_every` → nothing: flight-model sync carries position and primary controls apart, and the cockpit stream sends an entry's newest value at most 20 times a second (02-live-sync).
- `cancel_h_events`: meaning not checked; a lead to read before mapping it to `ignore`.

### K6. "YourControls author: map categories, includes, and the host's definition"
- core · YourControls · built
- Sources: `definitions.rs` as above, 10-02 ("Authority lives with the host", "Aircraft knowledge is the host's definition")
- `shared:` → shared; `master:` → `owner: pilot_flying`; `server:` (from the host) and `init:` (only in the join snapshot) → no equivalent; our catch-up brings every state entry. The record gives no reason for leaving those two out (open question).
- `include:` → `import:`; top-level `ignore:` (names never synced) → nothing, since only listed entries sync.
- Their host picks a definition and sends it to every joiner; ours is picked by the loaded aircraft's folder and preset, and the PF's pinned bundle is the one every PC loads, published or from a test session.

### K7. "FS Copilot or YourControls author: convert an existing file"
- occasional · both · built (the checks); no converter
- Sources: `src/engines/profile-engine/src/tree.rs` (every bracketed map at once), `record/areas/docs/decisions.md` ("never that their format is worse"), `CLAUDE.md` (profiles are leads), `.claude/rules/docs-writing.md` (no license positions)
- No tool converts a file, and the record says nothing about one (open question).
- A converted entry is a lead to check in the sim, since the sim's behavior differs by aircraft and a 2020-era file may not hold in 2024.
- Copying another author's profile raises credit and permission, which pages must not take a license position on; raise it with the user, not in a page.

---

## L. Inside Dual Input, at an author's depth

### L1. "Profile author: understand echo, conflicts, and why the format is shaped this way"
- occasional · anyone · built
- Sources: `record/areas/sync/02-live-sync.md` ("When two pilots change one entry", "Checking that a write landed", "Keeping a change from applying twice"), `record/areas/sync/05-units.md` ("Its own echo", "The conflict rule")
- A written value is pending until a reading equals it, so the engine tells its own write from a pilot's change without a time window; two pilots changing one shared entry end on the same value on every machine.
- Links to Inside Dual Input rather than restating; the cockpit's "how a profile says what to sync" page is the natural target.

### L2. "Profile author: know what catch-up does with my entries"
- occasional · anyone · built
- Sources: `record/areas/sync/03-catch-up.md`, `record/areas/sync/05-units.md` ("Catch-up's order", "Settling and the driven-entry test"), `record/decisions/048-settled-30s-after-ready-to-fly.md`
- A late or returning pilot gets each state entry once at its final value, in the order the PF's cockpit first took each, after their aircraft settles 30s after Ready to fly; events aren't caught up.
- Why sequence-sensitive controls go under `events:` and why a shadow's `default` matters.

### L3. "Profile author: know what no profile can sync in v1"
- occasional · anyone · built (as limits)
- Sources: `record/areas/sync/01-profile-entries.md` ("Known limits"), 01-format ("Plugins", "Deferred"), `record/areas/plugins/01-plugins.md` ("No plugins in v1")
- State in display or FMS code, values each aircraft computes, presses whose meaning is their duration, rate knobs, client data, and settings held on following machines; plugins come after v1.

---

## Record and code disagree

Pages follow the code.

- **Required top-level keys.** `record/areas/profiles/01-format-and-delivery.md`'s "A profile" example and top-level table lack `maker`, `name`, and `maturity`; `src/engines/profile-engine/src/check.rs` (`top`) fails a profile without them. A note at the doc's top adds them.
- **Bracketed maps.** 01-format's "Writing" table (`write: {toggle: …}`) and `record/areas/plugins/01-plugins.md`'s sketch use `{…}`; `src/engines/profile-engine/src/tree.rs` refuses them (`map-form`). Notes at both docs' tops cover it.
- **A write function's return.** 01-format's "Write functions" says it "returns nothing"; `src/engines/profile-engine/src/program.rs` types a state entry's function `(value: T) => T | Chain | void` and `src/engines/sync-engine/src/script.rs` uses the returned value. Note 3 at the top covers it.
- **Event entries' `write`.** 01-format's "Event entries" table allows "any form but `none`"; `check.rs` (`write`) refuses `toggle` and stepping maps. Note 1 covers it.
- **Warnings.** 01-format's "What fails a load" lists four warnings; `check.rs` reports only `ignore-watched`. Unknown names, entries changing on their own, and a 359-to-0 turn on `wrap: false` are IDE behaviors nothing builds.
- **`only` on a display.** 01-format lists it as an error; `src/engines/profile-engine/src/features/pointer_sync.rs` has no such check, since a display is a text item and a map fails as `type`.
- **`take_radius`.** 01-format says "no check limits a radius"; `src/engines/profile-engine/src/features/avatars.rs` refuses 0 or below.
- **Seat tool's mark.** 01-format's "Seats" says the tool seeds "then a click on the cushion"; `tools/profile-author/src/seats.rs`'s help says "Page Down in the sim puts the selected seat's hip where the cursor points".
- **What a module holds.** 01-format's "Modules" lists `authors`, `state`, `events`, and `displays`; `src/engines/profile-engine/src/blocks.rs` also lets a module hold `import`, and an entry's `deadband` (not profile-only) while `location` is refused.
- **Builder commands.** `record/areas/profiles/02-units.md`'s "The builder program" lists `build`, `watch`, `publish`; `tools/profile-builder/src/main.rs` also has `levels`, and `publish` takes `--released`, `--pages`, `--profiles` (logged in `record/areas/profiles/log.md`, 2026-10-24, not carried into 02-units).
- **Which member's save starts a test.** 02-units' "Test sessions" and 03-v1-scope say any member's save goes to the crew; `src/platform/profile-loader/src/test_sessions.rs` (`offer`) offers only files that changed during the session, so a follower's existing file at session start isn't offered. The record is silent rather than wrong, but a page must say it.
- **The couldn't-sync notification.** `record/areas/sync/02-live-sync.md`'s text and note give "Couldn't sync Beacon"; `src/features/state-sync/core/src/notices.rs` adds the detail "Yours may differ from `<pilot>`'s." and groups names within 6s as "Couldn't sync `<n>` controls" with a list.
- **Plugins in the entry shape.** `record/areas/sync/01-profile-entries.md`'s tables still offer `plugin.state.<name>` and `plugin.write.<name>(…)` with no note; 01-plugins and the code have no plugins in v1.
- **Panels or instruments.** 01-format calls `displays` "the panels pointer sync replays presses into"; `pointer_sync.rs` calls them instruments, and a panel can hold several. Pages need one word.

## Left out

- A bundle's byte layout, its SHA-256, saphyr over serde, and TypeScript inside QuickJS-ng (02-units): Inside Dual Input's, not an author's task.
- `index.json`'s shape, the `pages` branch, `.nojekyll`, the cache's deletion rules, and ETags (02-units): delivery internals; an author needs only "merged reaches pilots at their next sim start".
- The pin's key, the `BUNDLES` channel's priority, vector clocks, and the tie-break rules (02-units, 02-live-sync): Inside Dual Input.
- The sandbox's interrupt counting, stack pinning, and why `Math.random` and `Promise` are deleted (01-plugins): an author needs only what a function can call and its limits.
- The input event double-fire filter and event tokens (02-live-sync): the engine handles them, and no field controls them.
- SimConnect's legacy and `_EX1` transmit calls (01-format, "Which call sends an event"): a profile says nothing about them; only a later level's aircraft-wide field would.
- The builder's `levels` command and `publish --released --pages --profiles`: CI's alone.
- The `profiles.local` development setting (02-units): bench cores use it, and "no app shows the setting".
- `tools/msfs-sdk`: installs the SDK our builds compile against, not a tool for authors.
- `../fsc/profiles/docs-msfs/` PDFs: copies of SDK pages; link the SDK, as writing.md asks.
- FS Copilot's wiki's advice to deobfuscate a gauge's JavaScript: the docs cite only plain files (docs-writing.md, writing.md's Evidence).
- fsc-editor's Activity view and setter tooling: not ours; only its measured finding (B3's 195 variables) is worth a line.
- The record's IDE behaviors (live state object, two-instance write test, automatic `dec`/`wrap`/`range` fill-in): no IDE in v1; the extension's features come with 22d.
- Deferred format items (settings on following machines, request field, libraries, client data, module locations): one line in L3, no pages.
- Budgets, bench cases, and the stage history in the logs: development records.
- The 58P's breaker, radar, and PMS50 quirks as subjects: payware; usable only as illustrations of a form (open question).

## Open questions

1. **Authoring path before 22d.** Do pages teach outside authors the `cargo run` builder with the workspace's whole setup, or do the teaching pages wait for the extension and mention the builder only in Contributing? The decisions already have the teaching pages wait for the 172 profile, which the user writes with the extension.
2. **`maturity`.** What makes a profile `stable`, and who decides, the author or the core team at review? The record gives no criteria.
3. **Reasons the record doesn't give,** for the "Coming from" page and the format pages: why `wrap` has no default; why the format names no `Z:`, `O:`, `I:`, or `E:` variable; why YourControls' `server:` and `init:` have no equivalent; why event entries have no `owner`; why there's no converter.
4. **58P examples.** May pages illustrate forms the 172 lacks (`instrument()`, a returned value, `.repeat()`, write functions with guards) with the 58P's entries, given it's payware and the decisions cut a Baron-based sample for that reason? The alternative is hypothetical sketches, labeled as such.
5. **A following author.** Should pages tell an author to host, or to save once after joining, or should the loader offer a follower's existing local bundle at session start? The record says any member can be the author; the code needs a save during the session.
6. **Developer Mode during a test.** The record says Dual Input doesn't support Developer Mode (unverified), yet authors find names with it. What do pages say about testing with it on?
7. **The `'Component'_n` form.** Should pages show `A()` with MSFS 2024's named components before a run of ours reads one? The 172 likely needs it.
8. **The error reference's grain.** One entry per code (some codes, like `required`, `type`, and `name`, hold up to ten messages) or per message? And does `module-only`, which fires for a profile-only field in a module, get renamed before the docs fix its name?
9. **Runtime log lines.** Do the docs list the log lines an author meets in `log.txt` (the second table), beside the check's errors, for 22d to link too?
10. **Profile authors and Contributing.** Does the pull-request flow for a profile live in Profile authors or in Contributing, which already covers how a change gets merged?
11. **The SDK.** How an author installs the MSFS 2024 SDK for the Coherent GT debugger isn't in our record; a page needs a source for it.
12. **Ctrl+G and the Developer Mode menu path.** Both come from FS Copilot's community wiki; a hand-taken screenshot session would confirm them for MSFS 2024.
