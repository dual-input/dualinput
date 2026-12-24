# Dual Input

Dual Input is a shared cockpit for Microsoft Flight Simulator: two pilots on two PCs flying one aircraft, each seeing the other's switches, knobs, and displays move.
Before writing product code, weigh whether it needs a stage in [the build plan](record/areas/build/plan.md) by what a stage gives: a design that has to be written down before its code, and one place that says where work across several systems or sessions stands.
A change that needs neither is a patch, whatever it's called: it goes straight to code, tests, and the project memory, with a check in the sim when it changes what the sim sees, and where it changes a design, [when building shows a design is wrong](record/areas/build/plan.md#when-building-shows-a-design-is-wrong) still holds.
When you propose a change, say which you'd make it, since the user decides (user, 2026-11-28).
Until a decision in `record/decisions/` picks them, propose a language, framework, or architecture rather than choosing one.

## Layout

- `src/` holds the product's code, in the folders that [where does each piece of our code live?](https://github.com/dual-input/memory/blob/main/notes/how-it-works/where-does-each-piece-of-our-code-live.md) lists, and `tools/` holds what builds, checks, and tests it, so a new part of Dual Input goes in a folder under `src/`, never a new one at the root.
  `node tools/check.ts` runs all repo checks (format, lint, types, tests, Coherent GT, Markdown links), and `node tools/dev.ts <page>` runs a local dev server for UI pages (`desktop`, `welcome`, `efb`, `profile-extension`, `bot`).
- The live profiles are in their own repository, `dual-input/profiles`, checked out at `../profiles`, so a fix to a profile goes there, pushed only when the user says, since a push publishes it to every pilot.
  `tools/test-profiles/` holds the copies our tests read, which change only when a test needs them, since a test that read the live profiles would fail on a community fix.
- `docs/` holds documentation written deliberately for people: pilots, developers of Dual Input's code, and profile authors.
  Read [docs/AGENTS.md](docs/AGENTS.md) before editing any page in `docs/`, and when a change makes a page wrong, correct the page in the same change, which a search of `docs/` for the changed file's path finds, since each page lists its sources.
  Before editing a page, show the user the edit and wait for their approval, since these are the words people read, and the user decides them (user, 2026-12-06).
- The project memory is in its own repository, `dual-input/memory`, checked out at `../dualinput-memory`: small notes that each answer one question with what holds today.
  Everything new goes there, whatever part it's about: a decision, a finding, a change that landed, or anything open (user, 2026-12-17).
  `node tools/memory.ts` lists its lookups, and works from a worktree too.
  In Claude Code and Antigravity, hooks show relevant notes as you open files; in any other tool (or before changing a subsystem), run `node tools/memory.ts file <path>` or `search` yourself.
  Before you write a note, read its `README.md`, and before you finish a change to code it explains, run `node tools/memory.ts file <path>` and fix every note the change made wrong.
- `record/` is the old record, which is moving into the memory a part at a time, so nothing new goes in it.
  For what the memory doesn't say yet, look there, from its map, [record/index.md](record/index.md).
  When something in it stops being true, add a line at the top of its page that says so and names the note that holds now.
  The build plan is the exception, until what's left of it has moved.
- `experiments/` holds probes and prototypes, and their raw results, in `experiments/areas/<area>/`, the same path the area has under `record/`.
  A finding worth keeping goes in the project memory, which names the probe and its results by path.
  `experiments/tools/` drives the sim's inspector on 127.0.0.1:19999, which runs JavaScript in any panel, so a panel probe needs no one to paste it.
  Its `devmode.mjs` reads and clicks Dev Mode's windows with the sim behind another window, and exports every component's path and code from the Behaviors window, so a path needs no one's screenshot.
- `tools/check-links.mjs` finds broken links in Markdown; `node tools/check.ts` runs it on all tracked Markdown outside `record/`.
- `tools/coherent-hook.ts` checks panel JavaScript in `experiments/` against Coherent GT (`node tools/coherent-hook.ts <file>...`); `node tools/check.ts` checks product panel code.
- `.agents/roles/` holds read-only subagent briefs:
  - [code-reviewer.md](.agents/roles/code-reviewer.md) checks product code against its plan stage, its design doc, and the rules below.
  - [friction-logger.md](.agents/roles/friction-logger.md) walks a `docs/` task page with fresh eyes.
  - [fact-checker.md](.agents/roles/fact-checker.md) verifies MSFS, SDK, aircraft, and networking claims against sources.
  To run one, spawn a fresh read-only subagent told to read its file in `.agents/roles/` and follow it (in Claude Code, `.claude/agents/` also registers them as named agent types).
- `.agents/skills/` holds reusable workflows:
  - [release-notes](.agents/skills/release-notes/SKILL.md) drafts release notes for pilots and profile authors from commits since the last release.
  - [study-aircraft](.agents/skills/study-aircraft/SKILL.md) studies one aircraft from every file of it we can open, into the studies folder the user names, never this repository, since studies stay private.
    Start a background subagent per aircraft and have it follow the skill, because a study fills a whole context.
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

When a note uses one of their findings, restate it and cite it as [how we know something](#how-we-know-something) describes, using the names in the last column.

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
The kind is what owns the name, from [the list of kinds](https://github.com/dual-input/memory/blob/main/notes/how-it-works/what-names-does-dual-input-share-with-the-sim.md), or a probe's ID such as `P08`, so a reader can tell a routine's slot from the module's own, and names of two kinds never collide.
Probes from before 2026-10-19 keep `CROSSCHECK_`, the product's earlier name, as [Our words](#our-words) says.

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

**Once a worktree's work has all landed, remove the worktree.**
A built worktree holds its own build output, 30 GB for stage 25c's, and finished worktrees filled the disk until the user cleared them by hand (user, 2026-11-30).
A session in its own worktree does this after its last report, once the work it was started for is on local `main`, and a session kept for a run of requests, such as a patches loop, does it when the user says the run is over.
Run each step in the worktree's root, and none needs an ask, since they delete only build output:

1. If `git log --oneline main..HEAD` prints anything, or `git status --short` shows any path but `src/apps/mcp-server/target/`, the work hasn't all landed, so ask the user and stop.
2. Unlink a `node_modules` junction with `cmd /c rmdir node_modules`, before any recursive delete, so no delete follows it into the main checkout.
3. Delete `src/apps/mcp-server/target` and `target`, each with `cmd /c rmdir /s /q "\\?\<the worktree's full path>\<folder>"`, the path written out in full: git's own removal stops on long paths.
4. Remove the worktree through your session tool or `git worktree remove`.

**Ask before a code review, except at a build stage's close.**
After writing or substantially changing product code, ask the user whether to run [code-reviewer](.agents/roles/code-reviewer.md), because the user decides which changes are worth a review.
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

## Writing

Write for someone capable who wasn't here.
How you do that is up to you.
This section holds only what you couldn't know.

### Who reads it

| What you write | Who reads it |
| --- | --- |
| The docs, in `docs/` | Pilots, people who write aircraft profiles, and developers |
| The project memory | Developers and AI agents, in the middle of a task. Other people follow along too, technical or not: some are new to Dual Input, and some fly with it and look in to see how it's coming along |
| A comment in code | Whoever changes that code next, who hasn't read the memory |
| A commit message | Developers, and whoever writes the release notes, which come from the commits alone |

### Our words

- The product is **Dual Input**. Where a space can't go, it's `dualinput` in lowercase names, `DUALINPUT` in names the sim shares, and `DualInput` in types and Windows folders. GitHub's organization is `dual-input`.
- The people in a shared flight are a crew, and each is a **crew member**, never a crewmate. The one flying is the **pilot flying**.
- Our **users** are pilots, and the people who write aircraft profiles.
- FS Copilot is another developer's app. What we worked on was our fork of it.
- Dual Input was called Crosscheck until 2026-10-19, and `experiments/` keeps that name where it records what ran.
- We write American English.

### How we know something

A wrong claim about the sim or an aircraft fails in a flight weeks later, far from the sentence that made it.
So say how we know each one:

- **Measured:** the sim's version, the day, the aircraft, and where the results are.
- **Read in files:** the package, its version, and the file.
- **Documented:** a link to the page.
- **Unverified:** what would settle it.

### What stays out

Everything here is public, and so is its whole history.

- Nobody's name, account, or email address, no PC's name, and no path to a home folder, in files, pictures, or commit messages.
- Nothing from our private record.

### Commit messages

`type(scope): summary`, where the scope is the area, such as `sync`. The next version is read from the types since the last release:

| Type | For | Raises |
| --- | --- | --- |
| `feat` | Something users couldn't do, and now can | The minor version |
| `fix`, `perf` | Something that went wrong, or is faster now | The patch |
| `refactor`, `test`, `docs`, `build`, `ci`, `chore` | Everything else | Nothing |

- A `!` after the scope marks a change that an older release, a profile, or a plugin can't take.
- When users would notice the change, the body says what they met before. The release notes can't say it otherwise.
- `chore(release): <version>` belongs to the release's own pull request.

## Before writing code that runs in a panel

MSFS 2024 runs panel code in Coherent GT, whose user agent says Chrome 49 while its features match no browser, so go by its measured limits, for [JavaScript](https://github.com/dual-input/memory/blob/main/notes/findings/what-javascript-does-coherent-gt-run.md) and for [CSS](https://github.com/dual-input/memory/blob/main/notes/findings/what-css-does-coherent-gt-keep.md), not a browser version.
A syntax error there takes out the whole file rather than one line: FS Copilot's `VCockpit.js`, the one file loaded into every panel, sat unparseable for two commits (FS Copilot fork, `record/conventions.md`).
So write TypeScript compiled to `es2017`, or JavaScript, and in either keep to ES2017's syntax, which the reference shows the engine parses, because a compiler leaves ES2018's regex features broken.
Use no built-in or web API it lists as missing or as filled in only in some documents, such as `globalThis` and `Promise.prototype.finally`.

Run `node --check` on every panel file before packaging it.
It catches a file that doesn't parse at all, but not newer syntax such as `?.`, which Node accepts, so check hand-written panel JavaScript against the reference's syntax table (or run `node tools/coherent-hook.ts <file>`).

Anything injected into the pilot's own input path must fail open.
In our FS Copilot work, a probe that wrapped a sim API to suppress input was left installed and disabled the aircraft's clicks, and the handle to undo it had already been deleted (FS Copilot fork, `record/pointer-forwarding/docs/13-pr-prep.md`, "13 · Dead ends").
So clear suppressing state unconditionally, expose a restore function at a fixed global that survives losing every other handle (FS Copilot's is `window.fscUnlock()`), and add a deadman timer that uninstalls the injection on its own.
