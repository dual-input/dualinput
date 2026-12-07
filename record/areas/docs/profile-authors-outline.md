# Docs: the profile authors' outline

What each page in the profile authors' section is for, and what the user has decided for it.
We write these pages with the user, one at a time ([the docs' decisions](decisions.md#the-profile-authors-pages-are-written-with-the-user-one-at-a-time)), so no writer works from this outline alone.
Each entry says what the page owns, so a neighboring page says a line and links rather than explaining it.
An entry also collects the user's calls for its page as we write it.
The section's scope is in [the docs' decisions](decisions.md#the-profile-authors-section-goes-from-getting-started-to-a-reference).

The section has six parts, each for a different moment in an author's work (user, 2026-12-06):

| Part | The author | Its shape |
| --- | --- | --- |
| Getting started | is setting up, once | read in order |
| How syncing works | needs the idea every entry rests on | one page |
| Finding names | is looking up a control in their aircraft | two pages: the sim's Developer Mode, and our instrument inspector |
| The format | wants to learn what the format can do | a guided tour, read through |
| Advanced techniques | is stuck on a hard control | a catalog of problems and their solutions |
| Reference | is checking one thing mid-work | complete, and built from the code where it can be |

## For every page

- A page covers writing a profile for any aircraft.
  Most authors start from an empty profile for the aircraft they want to fly, so no page tours an existing profile (user, 2026-12-06).
- Examples come from the Cessna 172's profile and the modules it imports, `profiles/aircraft/asobo-c172sp.yaml` and `profiles/modules/`, and from the Baron's only where the C172 has no case (user, 2026-12-06).
- An author's AI tool reads these pages too: the MCP server points it to them and carries no copy of the format ([08-the-mcp-server](../profiles/08-the-mcp-server.md#what-the-ai-is-told)).
  So the tour and the reference are complete and exact, as well as quick to scan.

## Getting started

### Building a profile

The section's landing page, `docs/profile-authors/index.mdx`, written with the user on 2026-12-06.

- **Owns:** what a profile is, in three sentences, and how you build one, at a glance.
- **Decisions** (user, 2026-12-06):
  - It's an overview of the work, not a list of requirements, since an author's setup has nothing that can block them.
    Developer Mode belongs to Finding names, and what to install to Install the tools.
  - Each step is a tile with a picture and one plain sentence, with no links, so a newcomer doesn't open every page at once.
    Hosting a session and the Sync log are left to the pages that teach them.
  - The pictures come from scenes the screenshot tool draws for this page, so nobody updates them by hand, cropped through what surrounds each subject, at the same height.
    Write sync entries shows one simple entry, an `instrument()` read with a toggle write, since a write function looks harder than it is to a newcomer.
  - Publishing is the last tile, a placeholder until the extension's publishing flow exists.
  - "Let an AI tool help" is a tile of its own after the steps, with a robot badge, linking to Use an AI tool.
    Its picture is a real conversation from building the C172's profile, drawn as a chat, trimmed and dimmed so it shows what an agent can do without pulling the eye.

### Install the tools

- **Owns:** installing VS Code and the Dual Input Profiles extension, and getting the profiles onto the PC.
- **Decisions** (user, 2026-12-06):
  - It starts at VS Code, since a profile author already has Dual Input, and says to get VS Code's latest without naming the version the extension needs.
  - The extension's step links its Marketplace page, whose Install opens VS Code.
  - The profiles come from the extension's "Get Dual Input's profiles", as the submission design has it, with no git.
- **Open:** a draft is written, `docs/profile-authors/install-the-tools.mdx`, and waits until the extension can get and submit profiles, to check its labels and take its picture (user, 2026-12-06).

### Your first entry

- **Owns:** a new file in `aircraft\` from the new profile snippet, named by our rule; filling `variants` with Add this aircraft; one entry; hosting a session alone to see its live value; and a save, then a playback with the recorder.
- **Decisions** (user, 2026-12-06, and the title and the `base` variant, 2026-12-07):
  - It's called Your first entry, since the entry is what the page builds toward.
  - The folder's variant is `base`, the ID the extension is to suggest for a profile's first variant when it's a whole folder.
  - The steps say what to do and what follows on the main path, with no sentence for a value that doesn't change, since many causes can stop it.
  - The order is the work's: write the entry, then host a session to see its live value, then save and play it back with the recorder.
  - The example is the beacon, an `A:` read with a `K:` write, since those names work in most aircraft.
  - Run is left out: an author tests with the recorder, saving first, since a save takes a second or two and formats the file.
  - The file's name follows our rule up front, so a submission isn't sent back to rename it.
  - Each step has a screenshot from the screenshot tool, in the C172 Classic Passengers, and none shows `authors:`, which the format is to drop.
  - Videos would show the new file and the live value best, with a play button and no autoplay, but wait until the extension's look settles, since they'd be retaken by hand.

### Test a profile

- **Owns:** testing alone with the recorder, which plays your recorded changes back into your cockpit as a crew member's would arrive; testing with a crew in a test session; the Sync log, for why a change did or didn't land; and `@test` notes in the Testing panel.
- **Open:** whether testing gets a group of its own instead.

### Use an AI tool

- **Owns:** setting up the MCP server from its island in the Dual Input panel, and what an AI tool can do through it.
- **Decisions:** it's a page of its own, last in Getting started, since it assumes the tools are installed, and the landing page's AI tile links to it (user, 2026-12-06).
  It shows the whole gear advisory conversation the landing page's tile opens with.

### Your tools

- **Owns:** a line for each tool, saying the question it answers: Run, whether a write does the right thing; the Sync log, why a change landed or didn't; and so on.
- **Open:** whether the section needs it (user, 2026-12-06).

## How syncing works

### How syncing works

- **Owns:** the state Dual Input keeps for each entry; a write checked against what the sim reads back; the pilot flying's controls, put back on other machines; catching up with values rather than events; why event entries are the exception; and what to leave out of a profile, such as each pilot's own volume and what the aircraft changes itself.
- **Decisions:** the page turns on "make sure X is Y" against "change X to Y" (user, 2026-12-06).
  FS Copilot and YourControls forward each change and apply it once.
  Dual Input keeps the session's value for every entry, makes every cockpit match it, and tells the pilots when one doesn't.
  Events are the exception, sent once and never caught up, so a profile uses a state entry wherever something readable moves.
- **Settled:**
  - Both tools send a variable's new value, as well as events, and YourControls sends a joiner every value after a fixed 3s wait, where FS Copilot sends none (`record/learn/foundations/10-01-fs-copilot.md` and `10-02-yourcontrols.md`).
    So the page says they apply each change once, not that they keep no state.
  - Dual Input makes one attempt at each write and checks what the sim reads back, and a write that doesn't read back within 1.5s ([live sync](../sync/02-live-sync.md#checking-that-a-write-landed)) shows the pilots "Couldn't sync".
    It doesn't retry, since every write that landed in our tests landed the first time, and the one that didn't, the A220's heading, didn't land after 3 retries either ([checking a write](../profiles/01-format-and-delivery.md#checking-a-write)).

## Finding names

### Find a control's names

- **Owns:** Developer Mode's Behaviors window, for a control's input events, its component's path for `O()`, and the `Z:` and `L:` variables it uses; the aircraft's own plain files; and live values to confirm a name, where a box that never moves means a misspelled `L:` or the wrong variable.

### Find a value in a gauge's code

- **Owns:** the instrument inspector, and the path it writes into an `instrument()` read.

## The format

A guided tour an author reads through to learn what the format can do and how, where the reference is for looking up one thing mid-work (user, 2026-12-06).

### The profile

- **A profile file:** `maker`, `name`, `status`, and `authors`; the layout, headings, and the formatter; and `notes`.
- **Variants:** folders and presets, patterns with `*`, a preset inheriting its folder's variant, and `-` to leave a variant out.
- **Modules:** `import` with `variants` and `exclude`; the modules we ship; and fuel and payload, after checking that the aircraft doesn't run its own fuel model.

### Syncing controls

- **Entries:** state and event entries, keys and `name`, `owner: pilot_flying`, `variants` on an entry, and `ignore`.
- **Variables:** `A()`, `L()`, `Z()`, `O()`, and `instrument()`: what each reaches, units, indexes, and component names.
  It takes the account of `O()` from the Component variables page, `docs/profile-authors/component-variables.mdx`, whose button press moves to Advanced techniques.
- **Events:** `K()`, `H()`, and `B()`; where `value` goes; and a `B()` preset that takes a value of its own.
- **The four kinds of write:** Set, Toggle, Steps, and Shadow values, a page each (user, 2026-12-06).
  Steps are a convenience FS Copilot doesn't have, and a shadow value is the last resort, for a control whose state nothing readable holds (user, 2026-12-06).
- **Write functions:** `write()`, `state`, `.repeat()`, `.every()`, an expression on the write line, as the altimeter's `Math.round()`, and the JavaScript a function can use.
  The ELT's event for each position is an example here.
- **`expect()` and `wait()`:** a page each, with what it's for and its pitfalls (user, 2026-12-06).
- **Values that change by themselves:** `tolerance`, as on the gyro's drift and a burning tank.

### Beyond controls

- **Displays:** pointer sync, the display picker, and HTML displays against WASM ones.
- **Figures:** `seats`, `location`, and `deadband`, written with [stage 29](../build/plan.md#29-the-seat-tool-in-the-profile-extension)'s seat tool, since placing a figure's hip and eyes by hand is guesswork.

## Advanced techniques

A catalog of hard problems authors meet, each from a real entry (user, 2026-12-06).
A page opens with the problem as an author sees it in their aircraft, then gives the solution, and links into the tour rather than repeating it.
A technique can belong to one family of aircraft, as long as the problem is real, since an author opens the catalog to solve their problem or to find a way to their own solution.
Each page's title comes last, from its content.

| Problem | Entries it comes from |
| --- | --- |
| State that only a gauge's code holds, read through `instrument()`, with `.fallback()` where the path finds nothing | the clock's and ADF's modes; the IFD's CDI |
| A mode a button cycles through, with the presses worked out from `state` | `clock_top_mode`; `ifd540_tuning` |
| A list of steps, found and stepped between | `gns530_map_range`; `ifd540_tab` |
| A control whose only route doesn't animate it, with its animation synced through `O()` | the G1000's and IFD's bezels; the Component variables page's button press |
| A push button's hold timeout, written as `1000000000` | the G1000's and IFD's bezels; `gear_advisory_acknowledge` |
| Electrical lines and breakers, by component name | `avionics_bus_1`; the `cb_` entries |
| A spring-loaded switch, synced through what it sets while held | `annunciator_test` and `annunciator_dim` ([profiles log](../profiles/log.md#2026-11-29-a-spring-loaded-switch-held-from-another-machine-flickers-unless-its-set-every-frame-and-the-c172s-annunciator-switch-syncs-through-what-it-sets)) |

The magneto key's START stays out, since it didn't sync as the profile writes it (user, 2026-12-06).

## Reference

- **Profile fields:** built from the profile engine's description of each field, the one the editor's hovers show, which needs work of its own first (user, 2026-12-06).
- **Names and functions:** built from the comments in `src/engines/profile-engine/levels/1/declarations.d.ts`, the TypeScript declarations a write function is checked against.
- **Sync log words:** built from the extension's list, `src/apps/profile-extension/src/words.ts`, which its comment says the docs take their glossary from.
- **Errors:** an entry for each code the checker and TypeScript report, since the editor shows the codes.

It leaves out the sim's own variables and events, which the SDK documents; what an author never writes, such as the bundle CI builds from a profile, the bundle's level, and the builder's commands; how Dual Input works inside, which How things work holds; and what isn't built.

## Deferred

- A page on the sim's variables and events, for an author who has never used them, until the release to the broader public (user, 2026-12-06).
  Until then the pages are for the authors we bring in before v1, and assume an author knows them.
- Coming from FS Copilot or YourControls, until the rest of the section is written (user, 2026-12-06).
- Sending a profile, updating one, and our review, until the design of how profiles are sent settles them (user, 2026-12-06).
- A page for each of the extension's tools, such as Run, the Sync log, and the recorder, beyond Getting started's lines on them (user, 2026-12-06).

## Open points

- **The group name Syncing controls:** "Entries" is the other candidate, if the name reads weakly once its pages exist.
- **The errors reference:** the checker's messages live in the code, so an entry's message could be built from it as the fields are, but its cause and fix need writing.
- **A profile file and Entries** may merge into one page once we see how short each is.
