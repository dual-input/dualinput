# Dual Input

Dual Input is a shared cockpit for Microsoft Flight Simulator: two pilots on two PCs flying one aircraft, each seeing the other's switches, knobs, and displays move.
Before writing product code, weigh whether it needs a stage in [the build plan](record/areas/build/plan.md) by what a stage gives: a design that has to be written down before its code, and one place that says where work across several systems or sessions stands.
A change that needs neither is a patch, whatever it's called: it goes straight to code, tests, and the project memory, with a check in the sim when it changes what the sim sees, and where it changes a design, [when building shows a design is wrong](record/areas/build/plan.md#when-building-shows-a-design-is-wrong) still holds.
When you propose a change, say which you'd make it, since the user decides (user, 2026-11-28).
Until a decision in `record/decisions/` picks them, propose a language, framework, or architecture rather than choosing one.

## Layout

- `src/` holds the product's code, in the folders [the workspace](record/areas/architecture/02-code-map.md#the-workspace) lays out, and `tools/` holds what builds, checks, and tests it, so a new part of Dual Input goes in a folder under `src/`, never a new one at the root.
- The live profiles are in their own repository, `dual-input/profiles`, checked out at `../profiles`, so a fix to a profile goes there, pushed only when the user says, since a push publishes it to every pilot.
  `tools/test-profiles/` holds the copies our tests read, which change only when a test needs them, since a test that read the live profiles would fail on a community fix.
- `docs/` holds documentation written deliberately for people: pilots, developers of Dual Input's code, and profile authors.
  Write each page by the docs' writing guide in `.claude/rules/`, and when a change makes a page wrong, correct the page in the same change, which a search of `docs/` for the changed file's path finds, since each page lists its sources.
  Before editing a page, show the user the edit and wait for their approval, since these are the words people read, and the user decides them (user, 2026-12-06).
- The project memory is in its own repository, `dual-input/memory`, checked out at `../dualinput-memory`: small notes that each answer one question with what holds today.
  Everything new goes there, whatever part it's about: a decision, a finding, a change that landed, or anything open (user, 2026-12-17).
  `node tools/memory.ts` lists its lookups, and works from a worktree too.
  Before you write a note, read its `README.md`, and before you finish a change to code it explains, run `node tools/memory.ts file <path>` and fix every note the change made wrong.
- `record/` is the old record, which is moving into the memory a part at a time, so nothing new goes in it.
  For what the memory doesn't say yet, look there, from its map, [record/index.md](record/index.md).
  When something in it stops being true, add a line at the top of its page that says so and names the note that holds now.
  The build plan is the exception, until what's left of it has moved.
- `experiments/` holds probes and prototypes, and their raw results, in `experiments/areas/<area>/`, the same path the area has under `record/`.
  A finding worth keeping goes in the project memory, which names the probe and its results by path.
  `experiments/tools/` drives the sim's inspector on 127.0.0.1:19999, which runs JavaScript in any panel, so a panel probe needs no one to paste it.
  Its `devmode.mjs` reads and clicks Dev Mode's windows with the sim behind another window, and exports every component's path and code from the Behaviors window, so a path needs no one's screenshot.
- `.claude/rules/` holds the conventions agents follow, and Claude Code loads the files there on its own.
  `writing.md` is what you couldn't know about our readers, our words, what stays private, and commit messages, and it loads into every session.
  `chapter-guide.md` is how a learning chapter is written, and it loads when a file in `record/learn/` is read.
- `tools/check-links.mjs` finds broken links in Markdown, and a hook runs it after every edit.
- `.claude/agents/code-reviewer.md` checks product code against its plan stage, its design doc, and the rules below.
  If an agent in `.claude/agents/` isn't available as an agent type, which happens when its definition was added after the session started, run a general-purpose agent told to read that definition and act as that agent, in the background if its front matter says `background: true`.
- `.claude/skills/resume/` picks up work on one area of `record/areas/` from its plan, its log, or both (`/resume <area>`).
- `.claude/skills/learn/` writes one chapter of the learning material (`/learn <course> <part>`), running the `chapter-writer` agent, then the `fact-checker` on full-depth sections.
- `.claude/skills/stage-map/` makes a build stage's map, the page the user reads before the stage's diff (`/stage-map <stage>`).
- `.claude/skills/study-aircraft/` studies one aircraft from every file of it we can open (`/study-aircraft <aircraft> <studies folder>`), into the studies folder the user names, never this repository, since studies stay private.
  Start a background subagent per aircraft and have it invoke the skill, because a study fills a whole context.
  When it reports, commit the aircraft's folder in the studies folder's repository, and mark the aircraft done in the studies folder's `plan.md`.

## Targets

Dual Input supports MSFS 2024 only.
Don't spend effort on MSFS 2020 compatibility, and don't assume a 2020 source holds for 2024.

## Prior work

Before Dual Input we worked on FS Copilot, another shared-cockpit app, and on tools around it.
Before designing a probe or planning a sim session, search their records, because they hold measured answers to many of the questions we'll have.
They're sibling checkouts on the development machine.
Read and run them, but don't edit their files, commit, or switch branches there, because each has its own work in progress.
Build output and logs from running them are fine.

| Path | What's there | Cite as |
| --- | --- | --- |
| `../fsc/src/record/` | Findings from our FS Copilot work: pointer forwarding, WASM displays, traffic and ATC, the exerciser, and a self-hosted relay. `conventions.md` holds the rules that work followed. | FS Copilot fork |
| `../fsc/src/` | The FS Copilot fork, on one `main` branch: a C# desktop app, a WASM bridge module, a JavaScript panel bridge, and a relay. | FS Copilot fork |
| `../fsc/profiles/` | FS Copilot aircraft profiles, architecture notes in `docs/`, and MSFS simulation-variable reference pages as PDFs in `docs-msfs/`. | FS Copilot profiles |
| `../fsc-editor/` | A profile editor with its own SimConnect link (`src/main/sim/`), WASM module (`link/`), and relay (`relay/`). `docs/sim-vars/build/v1-log.md` is our most detailed record of how the sim behaves. | fsc-editor |
| `../fsc-exerciser/` | A test bench that plays the second pilot on the same machine. | fsc-exerciser |

When a note uses one of their findings, restate it and cite it as [how we know something](.claude/rules/writing.md#how-we-know-something) describes, using the names in the last column.

Some of these records contradict each other.
Prefer the one anchored in source code or a measurement, and say which you used.
FS Copilot's aircraft profiles come from community contributors with varying experience of each aircraft, so treat a profile's claim as a lead to check, not as evidence.

## Working rules

**Weigh every mechanism against the simplicity it costs.**
Each rule, mechanism, or special case is one more thing every developer and agent after us has to learn, and can miss.
Add one only for a failure likely enough or bad enough to matter, and cover it with the simplest mechanism that does.
This weighs guards, fallbacks, and special cases, not a feature we designed, groundwork a later feature needs, or state other code reads: cutting those moves the work to later or breaks a reader.
Before leaving a failure uncovered, or taking out a mechanism once a decision has taken its reason away, ask the user, and name a gap they accept in the design's known limits.
Partial recording, which left a feature's high-rate inputs out of the replay log, failed this test: four rules every platform crate had to keep, to save disk space we didn't need, and stage 4's review found three bugs where a crate broke one ([why a recording keeps every input](https://github.com/dual-input/memory/blob/main/notes/decisions/why-does-a-recording-keep-every-input.md)).
A recording that stops when the drive has under 1 GB free passes it: one check, against filling the pilot's system drive mid-flight.

**Batch everything that needs the simulator into one deliberate session.**
Getting MSFS into a flight with the right aircraft and panel takes a person minutes.
Write each probe to answer as much as it can in one run, and print a report that stands on its own.
`SimConnect_FlightLoad` can switch the aircraft without a person, but MSFS 2024 crashed on 5 of about 30 such loads ([measured](https://github.com/dual-input/memory/blob/main/notes/findings/can-a-program-load-a-flight-with-nobody-at-the-sim.md)), so plan on someone nearby to relaunch it.

**Product code never imports from `experiments/`.**
A prototype that works reaches the product through a plan stage that rebuilds it, so a prototype's shortcuts never ship.
An experiment needs no plan and no decision on language: run it, and write down only what's worth keeping.
Probes are Node `.mjs` files and panel `.js` files.

**Group a folder's files by what they're for once the plan shows it growing past about a dozen.**
Name each group's folder, and each file, for what it holds, as in `edges/timer.rs` and `data_folder.rs`, and in Rust put `edges.rs` beside `edges/` rather than an `edges/mod.rs`.
`src/apps/core/src` reached 17 flat files, among them `data.rs` and `built.rs`, which hid what belonged together, while a folder made for files that won't grow only adds nesting.

**Name everything the sim shares `DUALINPUT_<KIND>_<NAME>`.**
That covers panel globals, CommBus events, client data areas, and `L:` variables.
Every package in the Community folder shares these namespaces, and FS Copilot's `FSC_` and fsc-editor's `FSCEDITOR_` are already in use there.
The kind is what owns the name, from the list in [02-code-map](record/areas/architecture/02-code-map.md#names-the-sim-shares), or a probe's ID such as `P08`, so a reader can tell a routine's slot from the module's own, and names of two kinds never collide.
Probes from before 2026-10-19 keep `CROSSCHECK_`, the product's earlier name, as [writing.md](.claude/rules/writing.md#our-words) says.

**Never delete as a side effect.**
Deleting a file, or running `git checkout`, `restore`, `stash`, or `reset` on a path, is its own proposal: ask first, and say why.
Uncommitted work these discard can't be recovered, so anything else that discards it, such as `git clean` or `Remove-Item`, is a proposal too.

**Commit only the changes you made.**
Other sessions edit files in this working tree too, so `git add -A` would put their unfinished work in your commit.
Before you commit or rebase, run `git status --short`.
Stage by explicit path, never with `git add -A` or `git add .`, and tell the user which changes you left out.
If a change you didn't make is in a file you're about to edit, stop and ask.

**Land finished work on local `main`, as a fast-forward.**
Work is done once it's on local `main`, which the user builds and tests from, so a worktree starts from local `main` and rebases onto it before it lands (user, 2026-11-29).
It lands with `git merge --ff-only <branch>`, run in the main checkout, which can't make a merge commit, since a merge commit turns the history into a graph, which `git log` and `git bisect` read worse than a line.
If the fast-forward stops because the user's uncommitted edits touch a file it changes, ask the user, and leave their edits as they are.
Push only local `main`, and only when the user says to, so `origin/main` never runs ahead of it, and the user decides when work goes out (user, 2026-11-29).
If the tree holds changes you didn't make, stop and ask before rebasing, because git won't rebase over them without a stash.
Don't run `git merge` without `--ff-only`, or `git pull` without `--rebase`.
The Claude desktop app's `sync_with_base_branch` tool merges too, so don't use it.

**Once a worktree's work has all landed, archive its session, which removes the worktree.**
A built worktree holds its own build output, 30 GB for stage 25c's, and finished worktrees filled the disk until the user cleared them by hand (user, 2026-11-30).
A session in its own worktree does this after its last report, once the work it was started for is on local `main`, and a session kept for a run of requests, such as a patches loop, does it when the user says the run is over.
Run each step in the worktree's root, and none needs an ask, since they delete only build output:

1. If `git log --oneline main..HEAD` prints anything, or `git status --short` shows any path but `src/apps/mcp-server/target/`, the work hasn't all landed, so ask the user and stop.
2. Unlink a `node_modules` junction with `cmd /c rmdir node_modules`, before any recursive delete, so no delete follows it into the main checkout.
3. Delete `src/apps/mcp-server/target` and `target`, each with `cmd /c rmdir /s /q "\\?\<the worktree's full path>\<folder>"`, the path written out in full: the app keeps a worktree whose `git status --short` shows anything, and git's own removal stops on long paths.
4. Call `archive_session` with `session_id` set to `self`, which stops the session and has the Claude app remove the worktree.

**Ask before a code review, except at a build stage's close.**
After writing or substantially changing product code, ask the user whether to run the `code-reviewer` agent, because the user decides which changes are worth a review.
A build stage's close runs it without asking, alongside the bench, as [working a stage](record/areas/build/plan.md#working-a-stage) says, so the review doesn't wait for the bench (user, 2026-10-24).
Experiments get none.

**Commit at any checkpoint without asking.**
Commits are checkpoints, and the next rule's check, run before each one, is what keeps them safe in a history that stays public.

**Nothing personal in the tree.**
Removing a file later doesn't take it back, because an old commit still holds it.
No file in the tree, and no commit message, may carry a username, a home folder path, a machine name, or an email address.
Before committing, run this in Git Bash.
No output means it found none of your account name, machine name, or email address:

```bash
git grep -inE --untracked "$(whoami)|$(hostname)|$(git config user.email)"
```

It can't see inside images or compressed files, so check screenshots and captures by eye before adding them.

## Before writing code that runs in a panel

MSFS 2024 runs panel code in Coherent GT, whose user agent says Chrome 49 while its features match no browser, so go by [its measured limits](record/areas/architecture/coherent-gt.md), not a browser version.
A syntax error there takes out the whole file rather than one line: FS Copilot's `VCockpit.js`, the one file loaded into every panel, sat unparseable for two commits (FS Copilot fork, `record/conventions.md`).
So write TypeScript compiled to `es2017`, or JavaScript, and in either keep to ES2017's syntax, which the reference shows the engine parses, because a compiler leaves ES2018's regex features broken.
Use no built-in or web API it lists as missing or as filled in only in some documents, such as `globalThis` and `Promise.prototype.finally`.

Run `node --check` on every panel file before packaging it.
It catches a file that doesn't parse at all, but not newer syntax such as `?.`, which Node accepts, so check hand-written panel JavaScript against the reference's syntax table.

Anything injected into the pilot's own input path must fail open.
In our FS Copilot work, a probe that wrapped a sim API to suppress input was left installed and disabled the aircraft's clicks, and the handle to undo it had already been deleted (FS Copilot fork, `record/pointer-forwarding/docs/13-pr-prep.md`, "13 · Dead ends").
So clear suppressing state unconditionally, expose a restore function at a fixed global that survives losing every other handle (FS Copilot's is `window.fscUnlock()`), and add a deadman timer that uninstalls the injection on its own.
