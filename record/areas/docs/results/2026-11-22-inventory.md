# Stage 22e: what the docs must cover

The four sections' inventories, merged, 2026-11-22.
Each row is a topic, and the needs in it are the reader's; each section's own file holds every item with its sources, the apps' labels and messages, and the screenshots that could picture it.
Almost everything is built, so the pages describe what ships; "Waits" names what isn't.

| Section | Items | File |
| --- | --- | --- |
| Pilots | 47 | 2026-11-22-inventory-pilots.md |
| Profile authors | 56, plus a table of every error the check reports and every log line a test flight shows | 2026-11-22-inventory-profile-authors.md |
| Inside Dual Input | 72 | 2026-11-22-inventory-how-things-work.md |
| Contributing | 38 | 2026-11-22-inventory-contributing.md |

## Pilots

| Topic | Core needs | Occasional needs | Waits |
| --- | --- | --- | --- |
| What it is | what Dual Input does; what both of us need (same aircraft and version, multiplayer off, same scenery, voice chat of our own); which aircraft are supported | do I install anything per aircraft | the supported-aircraft page's generator (22e) |
| Installing and updating | install it (SmartScreen, unsigned); the welcome window (firewall, tray, EFB); first-time setup in the EFB (system check, name and color); updating | the firewall prompt and a blocked connection; uninstall or repair | where pilots download it |
| What runs on my PC | the tray app and what it costs | quitting it or turning off Start with Windows; the service and the helper; our Community package and add-ons that replace `VCockpit.js`; what's on disk | |
| In the sim | opening the EFB app; the banner | the EFB app's service screens | |
| A session | hosting; joining with a code; getting into the pilot flying's flight (Join); preflight and Ready; differences between our setups; the crew rows; taking control; binding a key; what moves in both cockpits; figures; pause, rate, time, and date; a dropped connection; a crewmate leaves or crashes; leaving | pressing a display, and display locks; sharing traffic; sharing ATC audio; the output device; joining late; a test session | |
| When something's wrong | the header's warnings; every notification; problems by what I see | sending a bug report | |
| Reference | | the EFB app's tabs; the tray app; known limits; VR; the Microsoft Store edition | |

## Profile authors

| Topic | Core needs | Occasional needs | Waits |
| --- | --- | --- | --- |
| A profile | what a profile tells Dual Input and what it works out itself; where profiles live; getting set up; how a merged profile reaches pilots | | the authoring loop, everyone's way to build on save (22d) |
| The sim's names | the kinds of names (`A:`, `L:`, `B:`, `K:`, `H:`, `instrument()`); units, and reading in one scale and writing in another; finding a control with Developer Mode; writing the cause, not the readout | indexed and named-component variables; a gauge's JavaScript and the panels' debugger; reading an aircraft's own files | |
| Naming the aircraft | variants; `maker`, `name`, `maturity`, `authors` | | |
| State entries | a switch; a toggle; read one name, write another; a stepping knob (`inc`, `dec`, `wrap`, `range`); a selector with three or more positions; a write function; `owner: pilot_flying`; leaving out what the aircraft changes itself; keys and names | a returned value for a control the aircraft rounds; repeating and pacing; `write: none`; counting events into a shadow value; `ignore`; `only` for variants | |
| Event entries | a button with no state | when an `L:` pulse or an `H:` event can be missed | |
| Gauges, displays, figures | | `instrument()`; `displays:`; seats; hand locations | |
| Modules, layout, levels | the file's layout | modules; levels; an aircraft-wide pace | the formatter (22d) |
| Checking | reading the builder's report; looking up an error (about 60 messages) | | the extension's link to each error (22d) |
| Testing | a test flight with a crewmate; which version each PC runs; why a control didn't sync (the log's lines) | what a reload costs | |
| Publishing | sending a pull request | updating a published profile | |
| Coming from FS Copilot | `get:`/`set:` to `watch:`/`write:`; calculator code to calls; the toggle guard and step setters; `master:`, `skp:`, `include:`, `ignore:` | | |
| Coming from YourControls | the entry types; categories, includes, the host's definition | converting an existing file | |
| Inside, at an author's depth | | echo and conflicts; catch-up; what no profile can sync in v1 | |

## Inside Dual Input

Its readers go to different depths, so the column is who reads each, not how often.

| Part | Subjects | Read by |
| --- | --- | --- |
| The parts and how they talk | what runs on the PC, in the sim, and off it; why the core decides everything; why a separate helper; why a program runs from login and the core starts with the sim; what runs with no session; how a page, the tray app, the WASM module, and the helper each find the core; how the core notices a piece stopped; what the cockpit does if Dual Input stops mid-flight | everyone, to the depth they want |
| From the cockpit in | hosting and joining by code; direct or relayed, and why iroh; a dropped connection; roles and control; one aircraft per session; preflight; joining late; session keys; how a profile reaches the core; why YAML with JavaScript names; why no plugins in v1; a switch moving in the other cockpit; two pilots on one control; controls only the pilot flying sends; controls the aircraft drives; echoes; `H:` events and presets; a press on a display; the figures; the following aircraft; clocks; a handover; traffic; ATC audio; pause, rate, and time; Join; taking control; the key outside the sim's bindings; recordings and replays; installing and updating; the code's map | curious pilots and profile authors to the idea, developers to the code |
| The architecture | the core's one loop; timers, jobs, and random IDs that replay; a panic, and the core's math; budgets; engines, platform, and features; what a feature registers; the message crate; versions and the hash; IDs and time; the sim seam; a connection per feature; routines and panel modules; links and connections; channels; the backend and relay; the cockpit stream's order; replay against catch-up; catch-up's order; the sandbox; what a recording holds; one repository, one release; testing without a second sim | developers |
| Not in the decisions' outline | what leaves the PC; what v1 leaves room for; other add-ons; the apps' names for the parts against the code's; a walk through the architecture for a newcomer | as listed |

## Contributing

| Topic | Core needs | Occasional needs | Waits |
| --- | --- | --- | --- |
| Setting up | a Windows PC that builds and tests; finding my way around the repository; a profile author's lighter setup | the extra tools some tasks need | |
| Building and running | building everything | trying my build in the sim; working on a screen without the sim (`tools/dev.ts`); flying my build with a friend; replaying a recording; the sim scripts | |
| Checking | `tools/check.ts`, as CI runs it; the bench; adding tests | committing generated files | |
| Rules nobody can guess | keeping the core's loop replayable; the tiers and folders; what changes we take | dependencies; messages; code in the sim (Coherent GT); the pilot's input path; names the sim shares; the backend's released paths; the profile format's levels; experiments | |
| Writing | pull request and commit titles; nothing personal in the tree; code comments; keeping the docs true | finding why something is built this way | the docs' CI job and `CONTRIBUTING.md` (22e) |
| Working with an AI agent | Claude Code in this repository; which agent or skill for which job | an agent other than Claude Code; the git rules | |
| Getting merged and shipping | opening a pull request and reading its checks; getting it reviewed and merged; when pilots get my profile | how a merged change reaches pilots | review of an outside pull request that changes code: not designed |

## Questions before the outline

Each has a recommendation; the rest of the inventories' questions are for when a page is written, and stay in their files.

1. **Profile authors before 22d.** Building a profile today takes the whole workspace's setup and `cargo run`.
   Recommendation: the teaching pages wait for the extension and your 172 profile, as the decisions say, and the pages that don't teach the loop go now: the sim's names and tools, the errors, testing with a crewmate, and Coming from FS Copilot or YourControls.
2. **The 58P in examples.** Some forms only the 58P's profile has, such as `instrument()`, a returned value, and `.repeat()`.
   Recommendation: show the 58P's real entries, named as the 58P's, rather than made-up ones, since a made-up name is a specific nobody can check; the 172 stays the one a reader follows along.
3. **A page two sections need.** Recommendation: a test session lives with the profile authors, and the pilots' session page gives the crewmate a line and a link; a profile's pull request lives with the profile authors, and Contributing links to it.
4. **The errors' grain.** Recommendation: one entry per code with its messages under it, since the report prints the code and the extension can link by it.
5. **One word for one thing.** The apps say "Dual Input service", "Windows helper", and "tray app"; the code says core, core helper, and desktop app.
   Recommendation: every page uses the apps' words, and a developer's page gives the code's name once beside it, with the glossary mapping both.
6. **Naming FS Copilot as an earlier approach.** Many of Inside's reasons are "FS Copilot did X, which failed Y".
   Recommendation: say it as our own earlier work, "in our FS Copilot work, X failed because Y", factual and kind.

Answered by the user on 2026-11-22: 1, every profile authors' page holds until 22d lands; 2, waits until the 172 profile shows what it lacks; 3 to 5, as recommended; 6, FS Copilot isn't our work (our fork added a few features, sent as pull requests never merged), so the recommendation changes to describing each passed-over alternative on its own terms, and naming FS Copilot only where the reader knows it, never as failing.

## Gaps outside the docs

These aren't 22e's to fix, but some shape what a page can say.
The missing license is intentional for now (user); #6 and #7 on the Task Board cover the superseded decisions and the transparent avatar.

- **An outside pull request that changes code** has no review or merge path, CLAUDE.md's rule of a plan stage before product code has no answer for an outsider's bug fix, and nothing says where contributors talk.
- **Fifteen numbered decisions** describe mechanisms the code no longer has (the watcher, the control slot, one switch for traffic and ATC, the tray app's socket to the core), with no note naming what reversed them, and seven design docs have notes that overturn their body; a writer who reads a body without its notes gets the old design.
- **The Figures tab** tells pilots to "Pick the Dual Input transparent avatar", which our package doesn't ship.
- **prose-lint and the personal-data check** run only in Claude Code's hook, so a contributor without it never meets them.
- **The check's code `module-only`** fires for a profile's field in a module, the name reading backward.

The record-and-code disagreements, 47 across the four files, are in each file's own list.
