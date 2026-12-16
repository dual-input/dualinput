# Docs: the profile authors' outline

What each page in the profile authors' section is for, and what the user has decided for it.
We write these pages with the user, one at a time ([the docs' decisions](decisions.md#the-profile-authors-pages-are-written-with-the-user-one-at-a-time)), so no writer works from this outline alone.
Each entry says what the page owns, so a neighboring page says a line and links rather than explaining it.
An entry also collects the user's calls for its page as we write it.
The section's scope is in [the docs' decisions](decisions.md#the-profile-authors-section-goes-from-getting-started-to-a-reference).

The section has these parts, each for a different moment in an author's work, and pages in no part at its end (user, 2026-12-06 and 2026-12-07; Profile overview, Entries, Displays, and Submitting, 2026-12-13; Testing, 2026-12-14):

| Part | The author | Its shape |
| --- | --- | --- |
| Getting started | is setting up, once | read in order |
| Profile overview | is starting a profile for their aircraft | read in order the first time: the file, the aircraft it covers, and what it imports |
| Entries | is writing entries | read in order the first time: reading and writing, finding what to read and write, the fields that change how an entry syncs, and Advanced techniques, a page of hard problems for when an author is stuck |
| Displays | is syncing the aircraft's screens | one page for now, and a part so each way to sync a display gets a page as it comes, as figures may get a part of their own |
| Testing | is checking that their entries sync | one page, Testing, read again when needed |
| Submitting | is sending a profile to every pilot | one page for now, Submit your profile |
| Reference | is checking one thing mid-work | complete, and built from the code where it can be |

Profile overview, Entries, and Displays replaced one part, Writing a profile, so that "Reading and writing" and the pages after it read as entry pages under an Entries heading, with no need to say "entry" in their titles (user, 2026-12-13).
Testing and Advanced techniques were parts of their own until later that day, when the Testing page joined Getting started and Advanced techniques became one page under Entries, since the sidebar is crowded enough (user, 2026-12-13).
Testing became a part again the next day, between Displays and Submitting, as its section below says (user, 2026-12-14).
Submitting sits above Reference, as we proposed, where the user left above or below open (2026-12-13).

Use an AI tool sits after Reference in no part, under the sidebar's unnamed separator, `---` in `meta.json`, where other pages apart can join it (user, 2026-12-13).
Profile overview and Entries explain what the format can do while the reference lists it, with no part that walks through the whole format between them, for the reasons [the docs' decisions](decisions.md#the-profile-authors-section-goes-from-getting-started-to-a-reference) give (user, 2026-12-07).
The sidebar has no When something's wrong part or link to Send a bug report, since it's crowded already and the docs' home page shows that page (user, 2026-12-13).

A page in the sidebar that isn't written yet holds `<ComingSoon />`, with a working title and description until it's written with the user: Testing, Side effects, Advanced techniques, Submit your profile, and Use an AI tool got theirs on 2026-12-13.

## For every page

- A page covers writing a profile for any aircraft.
  Most authors start from an empty profile for the aircraft they want to fly, so no page tours an existing profile (user, 2026-12-06).
- Examples come from the Cessna 172's profile and the modules it imports, `aircraft/asobo-c172sp.yaml` and `modules/` in `dual-input/profiles`, and from the Baron's only where the C172 has no case (user, 2026-12-06).
  A page lists them in `sources` by their address on GitHub, since the profiles live in their own repository.
- An author's AI tool reads these pages too: the MCP server points it to them and carries no copy of the format ([08-the-mcp-server](../profiles/08-the-mcp-server.md#what-the-ai-is-told)).
  So Profile overview, Entries, and the reference are complete and exact, as well as quick to scan.
- A page calls what an entry reads and writes the sim's variables and events, as simmers and the SDK's docs do, and never "names", which is our own word for them (user, 2026-12-07).
- A page calls a JavaScript instrument an instrument, never a gauge, as the sim's own code does in `html_ui/Pages/VCockpit/Instruments/`, `BaseInstrument.js`, and `registerInstrument`, and as our `instrument()` does (user, 2026-12-07).
  The glossary's entry for instrument, added when a page first uses the word, gives gauge as another word for it, since `panel.cfg` lists each as an `htmlgauge`, and C++ modules are gauges.

## Getting started

How syncing works comes right after Your first entry, since once it holds only the idea it explains what the reader just saw happen to the beacon they wrote (user, 2026-12-13).
How syncing works closes the part (user, 2026-12-14), where Testing closed it from 2026-12-13, and before that the part ended at Your first entry (user, 2026-12-07).

### Overview

The section's landing page, `docs/profile-authors/index.mdx`, written with the user on 2026-12-06.

- **Owns:** what a profile is, in three sentences, and how you build one, at a glance.
- **Decisions** (user, 2026-12-06, and the title, 2026-12-14):
  - It's called Overview, since it gives how the whole process goes, and What to expect promised what the work asks of you, such as learning some JavaScript, which the page doesn't say.
    Its first title, Building a profile, read as a second name for Writing a profile, the part after Getting started (user, 2026-12-07).
  - It's an overview of the work, not a list of requirements, since an author's setup has nothing that can block them.
    Developer Mode belongs to Find variables and events, and what to install to Install the tools.
  - Each step is a tile with a picture and one plain sentence, with no links, so a newcomer doesn't open every page at once.
    Hosting a session and the Sync log are left to the pages that teach them.
  - The pictures come from scenes the screenshot tool draws for this page, so nobody updates them by hand, cropped through what surrounds each subject, at the same height.
    Write sync entries shows one simple entry, an `instrument()` read with a toggle write, since a write function looks harder than it is to a newcomer.
  - Publishing is the last tile, and its picture is the C172's submission waiting for approval, its progress from Submitted to Live, starting under the panel's divider (user, 2026-12-09).
    Its words stay "Submit it from the VS Code extension. Dual Input takes care of getting it to every pilot.", with approval left to the submitting page (user, 2026-12-09).
  - "Let an AI tool help" is a tile of its own after the steps, with a robot badge, linking to Use an AI tool.
    Its picture is a real conversation from building the C172's profile, drawn as a chat, trimmed and dimmed so it shows what an agent can do without pulling the eye.

### Install the tools

- **Owns:** installing VS Code and the Dual Input Profiles extension, and getting the profiles onto the PC.
- **Decisions** (user, 2026-12-06):
  - It starts at VS Code, since a profile author already has Dual Input, and says to get VS Code's latest without naming the version the extension needs.
  - The extension's step links its Marketplace page, whose Install opens VS Code.
  - The profiles come from the extension's "Get Dual Input's profiles", as the submission design has it, with no git.
  - Get the profiles opens a new window and selects **Get Dual Input's profiles** in its Explorer, since that button shows in any window with no folder open until the profiles are on the PC, while the extension's walkthrough opens on install only when VS Code's walkthroughs are already running, as for someone who just installed VS Code ([profiles log](../profiles/log.md#2026-12-09-vs-code-opens-an-extensions-walkthrough-on-install-only-where-its-walkthroughs-already-run)) (user, 2026-12-09).
    The extension keeps its walkthrough for those newcomers, and the page doesn't mention it, so it gives one way (user, 2026-12-09).
    The picture is the extension's bench's drawing of a new window's Explorer, from VS Code 1.148's own welcome lines.
- **Open:** its labels were checked against stage 25f's extension on 2026-12-09; the page as a whole hasn't been read with the user since its draft.

### Your first entry

- **Owns:** a new file in `aircraft\` from the new profile snippet, named by our rule; filling `variants` with Add this aircraft; one entry; hosting a session alone to see its live value; and a save, then a playback with the recorder.
- **Decisions** (user, 2026-12-06, and the title, the `base` variant, and the ending, 2026-12-07):
  - It's called Your first entry, since the entry is what the page builds toward.
  - The folder's variant is `base`, the ID the extension is to suggest for a profile's first variant when it's a whole folder.
  - The steps say what to do and what follows on the main path, with no sentence for a value that doesn't change, since many causes can stop it.
  - The order is the work's: write the entry, then host a session to see its live value, then save and play it back with the recorder.
  - The example is the beacon, an `A:` read with a `K:` write, since those names work in most aircraft.
  - Run is left out: an author tests with the recorder, saving first, since a save takes a second or two and formats the file.
  - The file's name follows our rule up front, so a submission isn't sent back to rename it.
    Its example is the C172's, `asobo-c172sp.yaml`, as on What's in a profile, so both pages show one aircraft, though the C172's two packages, which start `fs24-`, show the rule less plainly than the Baron's one; an early profile named wrongly gets a fix suggested in review, until enough profiles show the pattern (user, 2026-12-07).
  - Each step has a screenshot from the screenshot tool, in the C172 Classic Passengers.
  - Videos would show the new file and the live value best, with a play button and no autoplay, but wait until the extension's look settles, since they'd be retaken by hand.
  - It ends at the recorder, with no list of where to go next, since the pages after it in the sidebar teach the rest in order.
  - A new profile's `status` stays `experimental` until a crew can fly with it, by [the statuses' meanings](../interface/decisions.md#the-profile-format-gains-a-name-a-status-and-an-entrys-notes).

### How syncing works

- **Owns** (user, 2026-12-13): the idea alone, on the beacon's entry from Your first entry, opening "Instead of simply syncing changes, Dual Input maintains awareness of the aircraft's current state": Dual Input sends a change, and each cockpit compares and writes to match; then, right after the steps with no heading, what keeping state buys, since the steps alone read as forwarding changes (user, 2026-12-13): a cockpit set straight to the current state when preflight ends, on a late join, and after a sim or Dual Input restart; and what can't be caught up, events and a display's page, as the reason reading beats listening, linking to Reading and writing's event entries.
  No example of a catch-up, no word on checking its writes, and no pointer to the pilots' Catching up, since those aren't worth the words (user, 2026-12-13); the replay after a short drop, the order of the writes, and "Couldn't sync" stay off the page too.
  Its Reading, Writing, and When nothing can be read moved to Reading and writing as they were, with no paragraph left behind on why reading beats listening, since Reading and writing's event entries say it, since how to read and write is Reading and writing's job, and the decisions below on those sections hold there (user, 2026-12-13).
- **Owned until 2026-12-13:** what an entry's `read` and `write` are for, and `on` for an event entry, so the pages on variables and events can say what each is for (user, 2026-12-07); the state Dual Input keeps for each entry; a write checked against what the sim reads back; the pilot flying's controls, put back on other machines; catching up with values rather than events; why event entries are the exception; and what to leave out of a profile, such as each pilot's own volume and what the aircraft changes itself.
- **Decisions:** the page turns on "make sure X is Y" against "change X to Y" (user, 2026-12-06).
  FS Copilot and YourControls forward each change and apply it once.
  Dual Input keeps the session's value for every entry, makes every cockpit match it, and tells the pilots when one doesn't.
  Events are the exception, sent once and never caught up, so a profile uses a state entry wherever something readable moves.
- **Settled:**
  - Both tools send a variable's new value, as well as events, and YourControls sends a joiner every value after a fixed 3s wait, where FS Copilot sends none (`record/learn/foundations/10-01-fs-copilot.md` and `10-02-yourcontrols.md`).
    So the page says they apply each change once, not that they keep no state.
  - Dual Input makes one attempt at each write and checks what the sim reads back, and a write that doesn't read back within 1.5s ([live sync](../sync/02-live-sync.md#checking-that-a-write-landed)) shows the pilots "Couldn't sync".
    It doesn't retry, since every write that landed in our tests landed the first time, and the one that didn't, the A220's heading, didn't land after 3 retries either ([checking a write](../profiles/01-format-and-delivery.md#checking-a-write)).
- **Framing** (user, 2026-12-08), which replaces the draft of 2026-12-06: Dual Input maintains awareness of the aircraft's state through each entry's `read`, sends a change to the other cockpits, and each compares it with its own and uses the `write` to match, in the user's own words as the page's opening.
  Then the beacon followed through those steps; values, not actions, shown by a pilot whose sim crashes, since a link cut of up to 30 minutes replays every change, events included ([catch-up](../sync/03-catch-up.md#which-catch-up-runs-when)); reading in a line; writing, where the space goes, with toggle and steps as the writes that turn the shared state into presses, and write functions in a line; and when nothing can be read, event entries first, then shadow values, each with its caveat.
  Best practices, "Couldn't sync", who may move a control, and what to leave out stay off the page; recommended ways to write an entry get a page of their own later.
- **Decisions** (user, 2026-12-08): the beacon's walk-through is four one-sentence Steps under its entry, with values in teal; drawings of it were tried and dropped. Values, not actions is cut. Reading is short: find a variable, write it with the function for its kind, a few examples, a pointer to finding variables, and a box on why names are functions, not calculator code. The preference for reading state over events goes where event entries come in, with why they're second best.
- **Decisions** (user, 2026-12-09): Writing gives each kind of write a small heading, Writing directly, Toggling, Stepping, and Writing with a function, each opening with when to use it and what Dual Input does with it, and wrap's details stay off the page.
  Stepping shows the Baron's decision height, for its `step: 10`.
  Writing with a function shows the Baron's ignition key, which holds a spring-loaded key at start, then the IFD 550's tab, cut to FMS's branch, as the complex one; neither example's read may be `instrument()` alone, so write functions don't read as tied to it, and a value-to-event switch such as the ELT's waits for a simpler mechanism.
  When nothing can be read has two small headings, Event entries and Shadow values. Shadow values' example is an unnamed map range in zoom steps, with no word that it's imaginary, and a late joiner shows what it does that an event entry can't; the Preflight Checklist asks crew members to check each default, since the checklist is to become every pilot's.
  The description is "How profile entries keep every cockpit in step.", in the style of the other "How" pages' descriptions, which answer the title's question in a few words.
  Open: "JavaScript" in Writing with a function beside the IFD example's TypeScript `: any`.

## Profile overview

The part reads in the order an author works: the file, the aircraft it covers, and what it imports (user, 2026-12-07 and 2026-12-13), with the idea every entry rests on, How syncing works, at the end of Getting started (user, 2026-12-13).
Each page's title comes from its content once it's written.

### What's in a profile

`docs/profile-authors/whats-in-a-profile.mdx`, written with the user on 2026-12-07.

- **Owns:** a profile file at a glance: where it lives and how it's named, said again for a reader who skimmed Your first entry; `maker`, `name`, and `status`, with what each status means; variants, in a few sentences; `import`, in a sentence that links to Modules; `displays` and `state`, a sentence each; `seats`, as a feature still being built, with no page yet; and the layout the formatter writes on save, with headings (user, 2026-12-07).
- **Decisions** (user, 2026-12-07):
  - It's called What's in a profile, since The profile format would promise the whole format, which the pages after it and Reference hold.
  - It opens with a trimmed C172 profile in one block, and a table of the top-level keys in the file's order, each linking to its page.
  - An entry's `notes` stays out, as [Entries](#entries) says, and the profile's `notes` block gets a row and a line, as `checklist` does.
  - A heading's case is the author's: the examples take the C172's headings as written.

### Variants

`docs/profile-authors/variants.mdx`, drafted with the user on 2026-12-08.

- **Owns:** how a profile applies to aircraft, in full: folders and presets, patterns with `*`, an aircraft carrying every variant that covers it, so a preset gets its folder variant's entries as well as its own, and `-` to leave a variant out (user, 2026-12-07); and the filter's lens.
- **Decisions** (user, 2026-12-08):
  - Each form an aircraft comes in is a configuration, never a version, which reads as an update's number, as 1.0.3.
  - It opens on the idea in general words, analog gauges or a glass cockpit, wheels, skis, or floats, before any C172 name, and says one profile file can cover them all, since an author may give configurations that differ a lot files of their own.
  - It runs from simple to complex on the C172: variants as names for configurations, with the C172's two folders; entries tagged with one, the other, or none; adding a variant with Add, pictured with the editor beside the panel; folders vs. presets, from the folder in to the preset; one variant for many presets with a `*`; several paths; how variants apply; other things you can tag, imports and displays, where seats and `location` go once they have pages; exceptions; the filter.
  - "Load the aircraft" and "click" where nothing needs telling apart, and no tour of the Add panel's choices.
  - A `*` "doesn't cross a `/`", and nothing more of the folder rule: the extension explains it to an author who runs into it, and why it exists is our concern (user, 2026-12-08).
  - Preset is the SDK's word for a configuration in an aircraft's `presets` folder ([Modular SimObject Project Structure](https://docs.flightsimulator.com/msfs2024/html/5_Content_Configuration/Modular_SimObjects/Modular_SimObject_Project_Structure.htm)), so the glossary defines it.
  - The pictures fill the page's width, with the window around them.
  - A variant is a tag put on entries; the page speaks of variants applying, never of a configuration doing something.
  - A `*` is introduced by the problem it solves, the IFD's six presets listed one by one, shown as a diff that collapses them into one line; "pattern" is named once, since the panel uses it.
  - Exceptions lead with the GNS 530's case.
  - The filter's section is about what the editor shows, not what loads; ticking every variant marked **current aircraft** shows what loads in the loaded one.
  - It takes two pictures of the filter, its list and the folded editor, which wait for the extension's dev page to draw VS Code's quick pick and folds.
  - `<Lens icon="filter">` draws the filter's lens, and no page calls it a lens.

### Modules

`docs/profile-authors/modules.mdx`, drafted on 2026-12-08 from a framing the user agreed before its outline.

- **Framing** (user, 2026-12-08): the reader is about to write entries for an instrument or a system many aircraft have; a module is entries you don't have to write, which you import, adjust where your aircraft differs, or write for others. It follows the author's questions: is there one, how do I use it, it doesn't quite fit, there's none.
- **Decisions** (user, 2026-12-08): modules read as anyone's work, not ours, since many will come from the community, so the page says "available modules" and "you can write them once"; overriding is leaving an entry out and syncing it yourself; an aircraft that runs its own fuel model is that profile's problem, not the page's; writing a module gives what one holds, when to write one, and two recommended conventions, keys starting with the instrument's name and the file named after the instrument's file, and nothing the checker already enforces or a reader would do anyway.
- **Owns:** what a module is, a profile with no `aircraft` for an instrument or system several aircraft share; importing one; limiting an import to some variants with `variants`; leaving out or replacing its entries with `exclude`; the modules we ship, so an author doesn't write a G1000 that has a module; leaving out the fuel module when the aircraft runs its own fuel model; and writing a module of your own (user, 2026-12-07).

### Notes

`docs/profile-authors/notes.mdx`, drafted on 2026-12-16 from a framing and an outline the user agreed.

- **Framing** (user, 2026-12-16): notes are for anything pilots should know about flying the aircraft together, and pilots read them on the EFB app's Session tab before a session.
- **Decisions** (user, 2026-12-16):
  - It's called Notes, and it comes right before Preflight checklist.
  - It doesn't say which of the two a line belongs in: each page says what its block is, and the author picks.
  - It says "the aircraft", never "your aircraft", since a profile's author writes for an aircraft someone else makes.
  - Each block of profile text sits above a picture of what pilots see of it, in one frame, both the page's full width, since sentences need the room and fill the slip.
    The first picture starts halfway down the boxes for a session's code, so a reader sees where notes show, and the second is the slip alone.
    The whole screen was too far zoomed out.
  - The second example holds the `notes` block and two entries' notes together, so a reader doesn't take them for one or the other.
  - Each example is about syncing, since notes aren't for general advice on the aircraft.
    They read as a profile's author would write them, one of them saying why something doesn't sync, and a paragraph broken over two lines shows what the page says of line breaks.
  - It has no section on seeing the notes in the app, since the opening says where they show.
- **Owns:** the `notes` block and an entry's `notes`, a module's entries' among them, and the formatting both take.
  The text of its two examples is `PAGE_FIRST` and `PAGE_SECOND` in `src/platform/efb-shell/dev/notes-sample.ts`, which its pictures' scenes, `authors-notes-short` and `authors-notes-short-with-controls`, show, so the page and that file change together.

### Preflight checklist

`docs/profile-authors/preflight-checklist.mdx`, drafted on 2026-12-15 from a framing and a plan the user agreed.

- **Framing** (user, 2026-12-15): the checklist is for anything pilots should do before they start flying, to have the best possible experience. Our first framing, what Dual Input can't sync, was too narrow.
- **Decisions** (user, 2026-12-15):
  - The page doesn't say when to write an item or what makes a good one, and gains guidance only once a need shows.
  - Each block of profile text sits beside a picture of the checklist it makes, in one frame.
  - Dual Input's own items are shown through a shadow value, Reading and writing's map range.
- **Owns:** the `checklist` block, an item's `description` and `variants`, that a module can hold one, and the items Dual Input adds.
  The two pictures' scenes, `preflight-authors-items` and `preflight-a-shadow-value`, hold the page's items, so the page and the scenes change together.

## Entries

The part runs from how an entry reads and writes, to finding what to read and write, to the fields that change how it syncs, a page each, to Advanced techniques (user, 2026-12-13).
Half of each field's page is to catch an author's eye with something they can do, and the other half is how it works (user, 2026-12-13).
The part stays titled Entries, not State entries after the `state:` block, since that block holds event entries too, which the glossary's "state entry" sets apart, and Reading and writing and Side effects teach them (user, 2026-12-13).
The rest of an entry's fields get no page:

- `name`, since every example shows it.
- `notes`, since [Notes](#notes) covers an entry's with the profile's own.
- `variants` on an entry, since [Variants](#variants) opens with it (user, 2026-12-13).

Other fields, a page listing an entry's fields besides its read and write, was drafted and deleted on 2026-12-13, once each field worth explaining had a page, and git keeps it as `docs/profile-authors/other-fields.mdx`.
Its framed `<Fields>` list stays in the site's components for a later page (user, 2026-12-13).

### Reading and writing

`docs/profile-authors/reading-and-writing.mdx`, drafted on 2026-12-10 under the title Sync entries, and done (user, 2026-12-13).

- **Story** (user, 2026-12-10, and the parts, 2026-12-13): after Profile overview's What's in a profile, Variants, and Modules, Entries runs Reading and writing, Find variables and events, Ownership, Tolerance, Side effects, and Advanced techniques, and Displays is a part of its own.
  How syncing works sat between Modules and Reading and writing until it moved to the end of Getting started (user, 2026-12-13).
  It replaces the five pages planned that morning under the name Reading and writing, and the Variables and events part, since How syncing works already says what each kind of read and write is, and a page apart for the sim's variables and events left Writing a profile stopping after the idea.
  Reading and Writing can split into two pages later, if the page grows too long, without changing the story (user, 2026-12-10).
- **Owns,** in its sections (user, 2026-12-13):
  - *Sim variables and events:* what they are, as Microsoft and simmers know them, with no word on how an entry writes them: a sentence on what a sim variable is, each prefix under the SDK's name from its [Reverse Polish Notation page](https://docs.flightsimulator.com/msfs2024/retail/programming-apis/reverse-polish-notation/)'s variable types, and links to the SDK's lists.
    `Z:` is a scoped local variable, the SDK's name for `L:1:`, which is the same variable ([profiles log](../profiles/log.md#2026-11-27-l1-is-z-msfs-2024s-own-templates-keep-their-state-in-it-and-the-format-gains-z)), since the SDK's "Custom SimVar" for `Z:` reads as `A:`; and `K:` is a key event, as the SDK's index of them is titled, where its table says Key Event ID.
    A table of two columns, each prefix with its name, then a sentence or two as you'd tell a friend, since the names alone meant nothing to a newcomer, and a list of them was hard to parse (user, 2026-12-13): `Z:` is scoped to the aircraft that uses it where an `L:` is shared with everything in the sim, also written `L:1:`; `K:` events often take a value; `B:` input events are presets some controls come with, and a readable value isn't promised, since input events are the newer way and many aircraft use them little; "the SDK lists them", not "all".
  - *Reading, Writing, and When nothing can be read:* How syncing works' sections, moved as they were, with the box on calculator code, and Reading's list in the SDK's names; Writing gains the box on why every entry needs a `write:` line (user, 2026-12-10).
    A value-to-event switch, such as the ELT's, isn't an example here, since a simpler mechanism may replace it (user, 2026-12-09).
    Writing directly says Dual Input adds the shared value to the end of a `write:` line, by showing one line becoming the other, Inline operations converts the value on the line and places it, with the altimeter, and Writing with a function says what `state` is after the IFD 550's example, the first to use it, then that a value a function needs takes an entry with `write: none`, the docs' one example of such an entry (user, 2026-12-15).
  - Each function's details, its units, index, path, keys, `.fallback()`, values, and presets, are Reference's, on its Functions page, where `on:`'s rises from 0 sit for now; `tolerance` is Tolerance's.
  - Counting reads, and `expect()` and `wait()`, are Reference's, and the fields that change how an entry syncs have pages of their own (user, 2026-12-13).
  - `pace` gets no line in the docs' pages, only the editor's hover and maybe Reference, since an author rarely needs it, and one who does will be asking why an entry doesn't work, which a reply on Discord answers (user, 2026-12-13).
- **Decisions** (user, 2026-12-10):
  - It's titled Reading and writing, since it covers only how an entry reads and writes, and the fields that change how an entry syncs have pages of their own (user, 2026-12-13).
    It was titled Sync entries from 2026-12-10, after drafts as Writing entries and Reading and writing, while it was to cover every part of an entry.
  - The page after it is titled Find variables and events, spelled out where the user said "vars" (user, 2026-12-10).
  - The page defines each part of an entry on its own, as if for the first time, rather than leaning on How syncing works, which uses reads and writes to explain the system.
  - Every field's exact syntax goes to Reference; this page explains what an author needs to understand to use each part well.
  - The Component variables page, which held `O()`'s account, was deleted on 2026-12-10, since nobody reads the docs yet, and git keeps it as `docs/profile-authors/component-variables.mdx`; finding a component's path goes to Find variables and events, and its button press to Advanced techniques.

### Find variables and events

- **Owns:** Developer Mode's Behaviors window, for a control's input events, its component's path for `O()`, and the `Z:` and `L:` variables it uses; the aircraft's own plain files; live values to confirm one, where a box that never moves means a misspelled `L:` or the wrong variable; and, in a section of its own, the instrument inspector and the path it writes into an `instrument()` read, which had a page of its own in this outline until 2026-12-09 (user, 2026-12-09).
- **Framing** (2026-12-09), as the user and we left it when the page was set to wait, and open to change when it's written:
  - The reader is the least experienced author, since one who knows how to find a control's variables won't open it (user, 2026-12-09).
  - The idea: the aircraft already says what each control reads and does, Developer Mode's Behaviors window shows it, and the live value in VS Code confirms the pick before the entry is written.
  - The flow, by the author's questions: open Behaviors and select the control; take the variable its code sets or its animation follows for the read, its input event or the events it fires for the write, and its component's path for `O()`; in an aircraft that ships its model as plain XML, such as the Baron, read the same in its files; and put the variable on a `read:` line and move the control, where a value that never moves is a misspelled `L:`, which reads 0, or the wrong variable.
  - One C172 control followed from the cockpit to its entry, the sim's labels in bold as it shows them, a few hand-taken pictures of the Behaviors window, and no tour of Developer Mode's other windows.
  - Open: whether an author opens a control's behavior by hovering it and pressing Ctrl+G, which FS Copilot's wiki says, or from the window's list, which is all our record has.
- **Framing of the section on a value inside an instrument** (2026-12-09), proposed and set aside with the page:
  - The reader has a control whose state no variable or event holds, since the instrument keeps it in its own code, as the C172 ADF's ANT/ADF mode and its clock's display mode; it's new even to an experienced author.
  - The idea: `instrument()` reads a value inside an instrument's code, and the inspector shows the instrument's fields with live values, so you flip the control, watch which field changes, and select it.
  - The flow: when you need it; finding it with "Pick from the cockpit" above a `read: instrument(...)` line or from the suggestions inside `instrument(`, the cockpit's instruments listed with the one you're in outlined, a field that changes as you flip the control, and "Select value", which writes the `instrument()`; what it wrote, the instrument's name, or its full key where two share it, and a dotted path; and what can go wrong, a value not there yet, which `.fallback()` covers, a path through a list's position such as `entries.12`, which can move, and the hidden common fields.
  - The C172's ADF entry as Overview's tile shows it, the inspector's dev-page scenes redrawn for the C172, and a line that `instrument()` is never written, so a write goes through events; nothing on how the inspector walks an instrument, or on the MCP server's tool.
- **Decisions** (user, 2026-12-09):
  - The page waits, right after Reading and writing (user, 2026-12-13), since the authors we bring in first know how to find a control's variables, and until then it shows that it's coming soon.
  - Its section on a value inside an instrument waits with it, since an experienced author will likely find the inspector plain from the lens, and the few authors we start with can ask us directly.

### Ownership

`docs/profile-authors/ownership.mdx`, drafted on 2026-12-13 from the outline the user agreed; its title and Tolerance's are working titles until the user's read.

- **Outline** (user, 2026-12-13): the C172's throttle with its `owner` line highlighted; what happens when the pilot flying moves it, when anyone else does, even with their own throttle hardware, as [putting back](../sync/04-order-and-recovery.md#putting-back) names, and when control passes; and a section on values the aircraft moves on its own, trim under the autopilot and gyro drift, where `pilot_flying` keeps every cockpit on the pilot flying's aircraft, and a shared entry trips the [driven-entry test](../sync/04-order-and-recovery.md#entries-the-aircraft-drives-itself) after 30s and shows "Couldn't sync".
  A line on Run refusing an owned entry without control was outlined and left out, since no page introduces Run yet; it goes to Testing.
- **Decisions** (user, 2026-12-13): the description is "Set who can move a control."; the page opens on the default, anyone in the session, with `shared` in its color, then `owner` set to `pilot_flying`, the throttle, and the three points; the sentence on leaving `owner` out, and the section on values the aircraft moves on its own, are cut.
- **Owns:** `owner`: with `pilot_flying`, the pilot flying's moves sync to everyone and a move in anyone else's cockpit is put back; with `shared`, the default, anyone moves the control; and when control passes, the new pilot flying's cockpit is set to each such control's last shared value where it differs, toggles aside (`sync-engine/src/state.rs`, `took_control`) (user, 2026-12-13).
- **Framing** (proposed 2026-12-13): for controls only the pilot flying should move, such as the throttle, and it opens with the C172's throttle, whose entry has `owner: pilot_flying`.

### Tolerance

`docs/profile-authors/tolerance.mdx`, drafted on 2026-12-13 from the outline the user agreed: the idea, part of the C172's gyro drift entry with `tolerance: 0.5` highlighted and its write function left as `# ...`, since no page covers `expect()` yet, and the sentence on matching cockpits, for the user to keep or cut.

- **Decisions** (user, 2026-12-13): the description is short and plain, "Skip tiny changes.", where the user's "Suppress frequent changes" would have named frequency, though a tolerance filters by size, and "ignore" is a field of its own.
  The page gives before and after in numbers: up to 20 times a second without a tolerance, as often as a state entry is sent ([profiles log](../profiles/log.md#2026-11-29-the-c172s-heading-indicator-keeps-its-setting-as-the-gyros-drift-which-moves-on-its-own-so-a-state-entry-gains-a-tolerance)), and with 0.5°, about every 4 minutes, from the C172's gyro drifting about 7° an hour in that entry's one run with the engine idling.
  The page gives the example's gyro drift per second, about 0.002°, from the log's 0.009° or 0.010° every 5s, as more relatable than per hour or per frame, and never calls it the C172's; its opening names no example (user, 2026-12-13).
  Its last sentence says only that cockpits within the tolerance count as matching.
- **Owns:** `tolerance` (user, 2026-12-13).
- **Framing** (user, 2026-12-13): for values that change in tiny steps all the time, such as gyro drift.
  Without a tolerance, Dual Input would send a change at nearly every reading; with `tolerance: 0.5`, a reading less than 0.5 from the last value it counted isn't a change, so the gyro syncs once for each half degree it moves (`sync-engine/src/state.rs`, `same_within`).
  - The page gives the idea and how it works, and no advice on picking a number, since authors can judge when to use it (user, 2026-12-13).
  - Gyro drift is named plainly, neither as the C172's nor as every aircraft's (user, 2026-12-13).

### Side effects

`docs/profile-authors/side-effects.mdx`, drafted on 2026-12-13 from the outline below, and done (user, 2026-12-13), with the autopilot and the flight director as event entries on `K:AP_MASTER` and `K:TOGGLE_FLIGHT_DIRECTOR`.
Its sentence that Dual Input ignores the flight director's event in every cockpit rests on the sync engine starting an entry's `ignore` wherever it writes the entry, as well as where the change was made, which the patch e8db19bd added on 2026-12-13 at the user's ask, once this page showed the replaying cockpit sending the event back.

- **Owns:** `ignore`: what a pilot's change of a control sets off, such as the autopilot master turning on the flight director, which another entry would send as a press of its own.
  In the code, an entry's `ignore` starts when its PC sends its own change of the control, and the next occurrence of each name it lists within 1s is that change's consequence (`sync-engine/src/events.rs`, `start_ignores`), so it isn't about Dual Input's writes, as the title the user first named said.
- **Outline** (proposed 2026-12-13): the problem, a control that sets off another when both have event entries and Dual Input's write of the first sets off the second in the other cockpits too; `ignore`, and how it works; and that a second control with a state entry needs none, since a cockpit already where it should be gets no write.
- **Decisions** (user, 2026-12-13): the example is made up, since a page's examples don't have to be real.
  No profile in `dual-input/profiles` uses `ignore`, and the record's case, the Bonanza's autopilot click firing the director's toggle too ([01-format-and-delivery](../profiles/01-format-and-delivery.md#event-entries)), comes from the click's own code, so a replayed `K:AP_MASTER` wouldn't turn the other cockpit's director on, and `ignore` there would leave it off.
  A made-up example still has to work as the page says: Dual Input's write of the first control sets off the second in the other cockpit too, as an input event that runs the control's own code would.
  On the draft (user, 2026-12-13): the description is "Controls that set other controls.", which describes the case the page is for rather than what the field does;
  one control "may set off" another; "event entries (as opposed to entries reading values)"; the `ignore` sentence ends at "within 1s of the autopilot's"; and the paragraph on a state entry needing no `ignore` is cut.

### Advanced techniques

`docs/profile-authors/advanced-techniques.mdx`, the last page under Entries, written with the user on 2026-12-14.
Its description is the user's "Techniques for syncing some of the more challenging controls.", and its opening the user's fuller "a collection of techniques that worked to sync some of the more challenging controls", which says the techniques worked somewhere and may help.
`<Problem>` and `<Technique>` draw its problems and techniques (user, 2026-12-14): a gray roadblock and the label "Problem" in sentence case on a card, and a yellow light bulb and rule, the site's blue being everywhere else; a technique's title is a heading with its own anchor, so a reader can link to one technique, and the page's table of contents lists only the problems.
Each example's code is written for a reader who doesn't know JavaScript: a comment on each step, the prose in plain words with no code in it, and made-up entries where a real one's quirks hid the technique.

One page that lists the techniques, a section each (user, 2026-12-13), where each technique was to have a page of its own in a part of its own (user, 2026-12-06).
A catalog of hard problems authors meet, each from a real entry (user, 2026-12-06).
A section opens with the problem as an author sees it in their aircraft, then gives the solution, and links into Profile overview and Entries rather than repeating it.
A technique can belong to one family of aircraft, as long as the problem is real, since an author opens the catalog to solve their problem or to find a way to their own solution.
So the page gives each solution as what worked in one aircraft, never as the way to solve that kind of problem: another aircraft may not set the same values while a switch is held, or may need another wait (user, 2026-12-14).
The page isn't about the C172: it's a collection of techniques that worked for some aircraft, whichever it was, and may help with the one an author is syncing, so each section speaks of the problem and the technique in general words, with a real entry as its example (user, 2026-12-14).
A section says what its technique depends on only where a reader couldn't assume it, as that a held switch's effects stay set while it's held, and not what every control does, as a switch staying where it's set (user, 2026-12-14).
The animation section is about syncing animations and sounds, as the user named it, since a button's animation variable plays its press and its click ([profiles log](../profiles/log.md#2026-12-02-a-simconnect-write-to-a-buttons-o_buttonanimvar-by-its-component-path-plays-its-press-and-click-with-no-input-event)) (user, 2026-12-14).
Sections run from the problem authors meet most often to the rarest (user, 2026-12-14).
Each section's heading comes last, from its content.

The outline (user, 2026-12-14): a line or two that the page collects techniques that worked for some aircraft, then a section per problem, its problem in a box, the technique in general words, and a real entry as its example.

| Problem | Technique | Example |
| --- | --- | --- |
| State that only an instrument's code holds | Read it with `instrument()`, and write through the event the control fires | `adf87_ant_mode` |
| An entry syncs what a knob or button does, but not its animation and sound | First, where only this control changes the value, the write also sets the animation variable, a button's to 1 for one press and click ([profiles log](../profiles/log.md#2026-12-02-a-simconnect-write-to-a-buttons-o_buttonanimvar-by-its-component-path-plays-its-press-and-click-with-no-input-event)); or, where something else changes the value too, as the G1000's two NAV volume knobs do, a second entry for the animation variable (user, 2026-12-14) | `adf87_ant_mode` with a press added, whose component path is made up, since no profile does it yet; `g1000_nav_volume_knob_pfd_anim` |
| A mode a button cycles through | Count the presses from the cockpit's mode to the target, wrapping, and repeat the press | `clock_top_mode` |
| A list two buttons step through | Find the current and target values in the list, and press the difference | A made-up map range over whole nautical miles, in place of `gns530_map_range`, whose feet ranges and their fractions hid the technique (user, 2026-12-14), with a sentence linking Reading and writing's IFD tab for a list over pages |
| A control held in one cockpit springs back in the other, even while it's held, the problem box naming no cause, since the cause may differ by aircraft (user, 2026-12-14) | Three techniques (user, 2026-12-14): hold the timeout far ahead while it's held; wait a frame or two first, where the control's own code resets it just after the write, keeping the wait short since it holds the crew's other changes; or sync what it sets, where that stays set while it's held | The Baron's `ignition_1`, in place of the G1000's bezel buttons, whose press and release in one write and long paths read as confusing; `gear_advisory_acknowledge` for the wait, which mixed two problems while it was the first technique's example (user, 2026-12-14); `annunciator_test` and `annunciator_dim` ([profiles log](../profiles/log.md#2026-11-29-a-spring-loaded-switch-held-from-another-machine-flickers-unless-its-set-every-frame-and-the-c172s-annunciator-switch-syncs-through-what-it-sets)) |

One problem can have several techniques, as the last row's two, and more will come as authors find them (user, 2026-12-14).
`.fallback()` belongs to the functions, not this page, and a section says nothing a reader can assume, such as that an `instrument()` read needs the instrument's code to hold the state (user, 2026-12-14).
The magneto key's START stays out, since it didn't sync as the profile writes it (user, 2026-12-06).
Electrical lines and breakers by name stay out too: it's how to sync one kind of thing, which other profiles show, not a technique (user, 2026-12-14).

## Displays

A part of its own, so each way to sync a display gets a page as it comes, such as WASM displays, as figures and seats may get a part of their own (user, 2026-12-13).

### Displays

`docs/profile-authors/displays.mdx`, drafted on 2026-12-13 at the user's ask while they read Ownership and Tolerance, with no framing agreed first.

- **Picture** (user, 2026-12-13): the picker beside the editor, full width as Your first entry's pictures are, over Your first entry's new C172 profile with `displays:` just typed, since a new profile is where an author picks displays; the flight is the C172 IFD Passengers, with its two IFDs, `wt-ifd_1` and `wt-ifd_2`, ticked, since the GNS 530 and 430 aren't touchscreens, in a list made up from the C172 Classic's instruments as the inspector read them ([profiles log](../profiles/log.md#2026-11-28-an-instruments-own-fields-are-those-its-base-classes-dont-assign-and-the-instrument-inspector-lists-them-flat-with-big-groups-closed)) with the IFDs in the GNS units' place; it showed the Baron's profile and panels until then.
- **Draft** (2026-12-13): screens that keep what they show in their own code, so Dual Input syncs their presses, worded as the pilots' What syncs words it; the C172's `displays` block; that a display's page can't be caught up for a pilot who joins late; Picking displays, with the picker's picture cropped to its panel, since its editor shows an older form of the profile, the palette command for a profile with no `displays:`, and identifiers against full keys in a sentence; and WASM displays, which sync or not by how the aircraft builds them, tested with the crew member's cursor on another display and their sim in front ([profiles log](../profiles/log.md#2026-11-26-a-wasminstrument-display-loads-and-ticks-like-any-other-and-its-profiles-author-tests-whether-it-syncs)).
- **Decisions** (user, 2026-12-13): the description is "Sync clickable displays."; the page opens on what the feature is, listing a display you click in `displays`, with the C172's IFD screens as a plain list, then what a press does, then `variants` as a second block, its point first and the C172's case in a sentence of its own, since the variant isn't the point; the page limit goes to a Known limits section at the end, where Dual Input "simply" repeats each press, the user's word for how plain the mechanism is, which prose-lint flags and the page keeps, with why catch-up can't bring a display back and that a replay after a drop of under 30 minutes does ([04-order-and-recovery](../sync/04-order-and-recovery.md)); Picking displays says the aircraft must be loaded with a Dual Input session running, "click", that Dual Input lists the aircraft's panels, and that hovering one outlines it, as two sentences; ticking, the palette command, and identifiers against full keys are cut; and WASM panels get one sentence, that some may not sync because of how the aircraft builds them, with no testing advice, in a section of their own rather than in Known limits.
- **Owns:** pointer sync, the display picker, and HTML displays against WASM ones, small for now and growing if display sync gains more, as for WASM instruments (user, 2026-12-10).
- **Decisions:** figures, `seats`, `location`, and `deadband`, get no page while seats are still being built, since what an author writes for them is likely to change (user, 2026-12-07), and come with [stage 29](../build/plan.md#29-the-seat-tool-in-the-profile-extension)'s seat tool, since placing a figure's hip and eyes by hand is guesswork.

## Testing

A part of its own, between Displays and Submitting, with one page, since testing is no part of setting up, and the sidebar then reads write, test, submit, as Overview's tiles do (user, 2026-12-14).

### Testing

`docs/profile-authors/testing.mdx`, the Testing part's one page (user, 2026-12-14), done (user, 2026-12-14), drafted on 2026-12-14 from the outline below, and reworked the same day from the user's read: no opening, since the description says it; a picture as wide as the page for Run, for the recorder with the Sync log below it, and for the test notes, each a docs scene of the C172 in the extension's `dev/scenes.ts` (`testing-run`, `testing-recorder`, `testing-notes`), since the bench's scenes show the Baron in the format before `state:`; the recorder "restores the cockpit state", saving changes keeps the recording, and a changed `read:` line needs a new one; the Sync log as "a panel that shows what Dual Input's sync engine did with each change"; "Invite someone to your session"; and test notes as a section of their own, a sentence and the picture.
A second read the same day: Run shows "while the sim is running and you have a Dual Input session active", since an author testing isn't flying, and runs the write "in the sim", without the line on saved or not; saving "does not erase the recording"; the Sync log gets a picture of its own, `testing-sync-log`, a flight with Ana filtered with `-trim` and the throttle's put-back opened; the notes picture shows the C172's own note on the magnetos, "Does the starter hold more than 2.7s", and a made-up one on the standby battery, since a plain `A:` variable isn't what an author tests live; and `@test` takes its own color in a sentence, from the role `test` (user, 2026-12-14).
It was first a part of its own after Advanced techniques (user, 2026-12-07), then the last page of Getting started (user, 2026-12-13).
It's titled Testing, since "Test your profile" reads as an order, and "Testing your profile" didn't match Submit your profile (user, 2026-12-13).

- **Owns:** testing alone with the recorder, which plays your recorded changes back into your cockpit as a crew member's would arrive; testing with a crew in a test session; the Sync log, for why a change did or didn't land; `@test` notes in the Testing panel; and Run refusing an entry the pilot flying owns when you don't have control, cut from Ownership.
- **Framing** (user, 2026-12-14): a list of the ways to test, each said for what it does rather than walked through as steps, since each tool is plain to use and its own words explain it; the page stands on its own for a reader who skipped Your first entry, so it names each tool before using it; and the other pilot is "someone else", since "crew" reads oddly for a test.
- **Outline** (user's notes, 2026-12-14), its headings working ones:
  - *Opening:* Dual Input has tools to test your profile by yourself while you build it, or you can fly with someone else to test it live.
  - *Run:* the Run link above an entry runs its write with a value you give, for a quick check of one write ([04-the-extension-in-the-sim](../profiles/04-the-extension-in-the-sim.md#run)); it comes before the recorder, so the recorder's difference, changes arriving as another pilot's, reads against it (user, 2026-12-14).
  - *The recorder:* it records what you do in the cockpit, and Play puts the cockpit back as it was, then plays your changes in the same order as if another pilot made them, so they go through the whole path a received change takes, where Run only runs the write ([05-the-recorder](../profiles/05-the-recorder.md#playback)); a save keeps the recording, so you can play it again after a fix. A picture of the recorder.
  - *The Sync log:* what it is and where it is, in VS Code's bottom panel, a sentence on what it holds, a row for each change with what Dual Input did with it, and the tip that hovering a word with a dotted underline explains it, since the log explains its own words ([06-the-sync-log](../profiles/06-the-sync-log.md#what-an-author-sees)). A picture of the Sync log.
  - *Testing with someone else:* host a session with your unpublished profile, and Dual Input sends it to the other pilot, and each save reloads it for everyone, so you can change an entry and try it again in seconds ([02-units](../profiles/02-units.md#test-sessions)); and a by-the-way box, that a comment starting `@test` in an entry lists in the Testing panel as a list of what to test, checked off as each passes ([profiles log](../profiles/log.md#2026-11-29-a-comment-starting-test-lists-in-a-testing-panel-beside-the-sync-log-and-the-checks-are-a-file-on-the-pc-so-the-mcp-server-reads-and-checks-the-same-notes)), with no picture.
  - Left out (user, 2026-12-14): steps for each tool; what to test alone and what with someone else, which is the author's call; the recorder's rules, alone only and your controls moving nothing while it plays, and what putting back leaves out; the Sync log's words, which its hovers explain; and Run as the pilot monitoring, which Ownership's cut line was for, since the Run link itself says "pilot flying only" (proposed).

## Submitting

A part of its own, above Reference (2026-12-13), with one page for now; a profile that changes while you work gets a page beside it only if authors run into it, since the panel's own words cover it (user, 2026-12-14).

### Submit your profile

`docs/profile-authors/submit-your-profile.mdx`, titled by the user on 2026-12-13, done (user, 2026-12-14), drafted on 2026-12-14 from the outline below, with a picture of the C172's page written, `submit-written`, a docs scene of its own, and Overview's `building-publishing` for its progress.
On the draft (user, 2026-12-14): a change note reads as a person writes one, "Fixed flaps not syncing"; the first time, the page "will ask" to link Discord, and the author picks "a contributor name", with no line on where it shows; What happens next opens on the bot creating a post for a new profile and replying in an existing profile's post with an update, over a picture of such a post, a drawing of Discord's post pane in the dev page `discord` rather than a screenshot of the live server, so it can be tuned, its approval line naming the Reviewer role as the bot's does; changing a submission is "Edit the file and submit again"; and withdrawing works from the panel's ⋯ menu or the card's ⋯ on Discord.
The paragraph on approval is the user's: automated checks make sure the newest release of Dual Input can load your profile, a new profile needs an approval by a reviewer, and an update can be approved by a reviewer or those who have previously contributed to it, including the original author (user, 2026-12-14).

- **Owns:** sending a profile, updating one, and our review, as [09-getting-and-submitting](../profiles/09-getting-and-submitting.md) settled them with stage 25f on 2026-12-09.
- **Framing** (user, 2026-12-14): the reader has a profile that syncs and wants every pilot to fly it, and needs a Discord account but no git or GitHub; the page holds the main path alone.
- **Outline** (proposed 2026-12-14), its headings working ones:
  - *Send it:* the Dual Input panel's "Your changes", a file's page, a line on what you changed under "What did you change?", and "Submit"; the first time, "Link Discord" in the field's place, a contributor name, and the MIT license's line under it.
  - *What happens next:* the submission's card in the profile's post on Dual Input's Discord, where people talk it over; its progress, from "Running automated checks" through "Waiting for approval" to live; who can approve, anyone with a change already in the profile, or a reviewer, named in passing with no account of the role (user, 2026-12-14), and the profile's first submitter for their own changes; and that pilots get it the next time they start the sim.
  - *Change or withdraw it:* "Submit" again with what changed since, and "Withdraw submission" in the page's menu.
  - Pictures from the extension's changes scenes, such as a file's page with the field and "Submit", and one with its progress.
  - Left out (user, 2026-12-14): a profile that changed while you worked, since it's rare, "Bring in" merges on its own, and the panel's note and its clash buttons say what to do; someone else's waiting submission, since the panel's note says only one can wait for a profile at a time and links its post, and authors on one profile meet in its post anyway; how the bot, CI, and the server's roles work; and following a profile with the bell.
    The page waits for neither case's link: [09-getting-and-submitting](../profiles/09-getting-and-submitting.md)'s note planned one from the notice after "Bring in" and from the `conflict` error, and neither holds one, so neither needs a section to land on; if the cases come up, the docs gain one.

## Reference

One page for now, Functions, and the other four wait (user, 2026-12-15): Profile fields for its descriptions, Variables, events, and functions for the direction below, Sync log words since the log explains its own words on hover, and Errors since the editor shows each error's message.

### Functions

`docs/profile-authors/functions.mdx`, which Reading and writing's Writing with a function links to, drafted again from nothing on 2026-12-15 from the outline below, as the user asked (2026-12-14), and done the same day (user, 2026-12-15).
The page before it was written by hand on 2026-12-13 from Reading and writing's sections on each function, so nothing written was lost when those sections went to Reference.
It was split into Reading, Listening, and Writing, so `B()` was explained in two places, and much of it repeated Reading and writing.

- **Framing** (user, 2026-12-15):
  - The reader saw an entry somewhere, in someone else's profile or their own, and comes to see what each part of it is for, the big picture first and then the details they want; they already know how an entry reads and writes.
  - One page holds every function, those a write function uses included, since the two are used together, as in `write(K('GYRO_DRIFT_SET'), turn)`, and the sidebar stays short.
  - A short entry for each function stands on its own: what it does, a full example, then each piece of the example with what it is, in one frame, `<Parts>`, and a sentence under it for what the example doesn't show.
    Bullets under the example sent the reader back to search the code for what each was about (user, 2026-12-15).
    The user picked this over three other formats tried beside it: labels hung from the code by lines, which got confusing where one piece does several things; a line of code for each thing an author may want to do, which repeats the example and gives more to read; and comments in the code.
  - Two groups, variables and events, then what a write function uses, with a table at the top that links to each entry.
  - It leaves out JavaScript itself, how to find a variable, and the techniques on Advanced techniques.
- **Outline** (user, 2026-12-15), no opening, since the description says what the page is for:
  - *Variables and events:* a table of where each one works, `read:`, `write:`, or `on:`, then `A()`, the mixture; `L()`, the annunciator dimming; `Z()`, the cargo door; `O()`, the grapple hook, written through an event; `K()`, the pitot cover; `H()`, the ADF's mode; `B()`, the attitude indicator, with the common presets, and that they depend on the control and the aircraft; `instrument()`, a made-up display's page; and `.fallback()`, that display's tab, whose write function shows what the fallback is for.
  - *In a write function:* `state`, the APR mode; `write()`, the standby battery; `.repeat()`, the clock's mode; `.every()`, made up, since no live profile uses it; `expect()`, a made-up temperature knob, which says why the value can differ from the one written and both things that go wrong without it, since the gyro's drift needed a tolerance and a turn worked out first (user, 2026-12-15); and `wait()`, the autopilot's BARO button held.
- **Decisions** (user, 2026-12-15):
  - Each entry opens on what the thing is, with no "by its name and a unit" and no "Here's an entry for…", since the example stands by itself and saying what it's for is one more thing to read.
  - An optional piece, such as a unit or `'string'`, is in the example with a row that says it's optional, rather than in a second line of code under it.
  - A row or a line explains only the function it's under, so `H()` links to `toggle:` rather than defining it, and nothing covers a case no reader has, such as reading text with `A()`.
  - A value in a sentence, such as "reads as 0" or a scale's ends, takes a value's color as plain text, since a box around each made the sentence busy, and a number that isn't a value, such as an engine's, takes none.
  - Calculator code's reversed values are said in a sentence with an example, for a reader who doesn't know them, and no deeper, since the functions are there so nobody has to.
  - A component's name among a `K()`'s values is left out, since it read as shoehorned in.
  - Each entry's heading is the function in the code font and the heading's own color, with no box and more room above it, picked from four tried on a page: a box around each was busy, and colored names read as links and fought with the examples' colors.
  - How the shared value reaches a `write:` line, and converting it there, are Reading and writing's, since they're about the line whichever function is on it, and `K()`'s row links there.
  - `.fallback()`'s reason is that Dual Input doesn't write to an entry it can't read, as when an IFD 550 stayed on its FREQ page ([profiles log](../profiles/log.md#2026-12-04-an-instrument-ending-in-fallback-reads-its-value-where-its-path-meets-null-or-undefined-and-a-020-core-refuses-the-bundle)).
  - A `B()` with a number of its own goes only in `toggle`, `inc`, `dec`, and `write()`, which the checker's `own-value` error holds to, where the page written on 2026-12-13 put it on a `write:` line.

### The SDK's lists

Under Functions, the sidebar links to three pages of the SDK, its simulation variables, units, and key events, each marked "(SDK)" and opening in a new tab (user, 2026-12-15).

- **Decisions** (user, 2026-12-15):
  - Units get no page of their own, since the SDK's page groups every unit by kind and describes each one.
  - The links are in the sidebar rather than a sentence on Reading and writing, where the units' link was easy to miss.
  - No page says which unit to pick.

### The pages that wait

- **Profile fields:** built from the profile engine's description of each field, the one the editor's hovers show, which needs work of its own first (user, 2026-12-06).
- **Variables, events, and functions:** built from the comments in `src/engines/profile-engine/levels/1/declarations.d.ts`, the TypeScript declarations a write function is checked against.
- **Sync log words:** built from the extension's list, `src/apps/profile-extension/src/words.ts`, which its comment says the docs take their glossary from.
- **Errors:** an entry for each code the checker and TypeScript report, since the editor shows the codes.

It leaves out the sim's own variables and events, which the SDK documents; what an author never writes, such as the bundle CI builds from a profile, the bundle's level, and the builder's commands; how Dual Input works inside, which How things work holds; and what isn't built.

- **Decisions** (user, 2026-12-10):
  - Reference is the book an author looks things up in, which the user called a rulebook: organized by the thing, each entry standing on its own, with what it does, when to use it, how it's written, a short example, and its traps, where How syncing works teaches in sequence.
  - One reference covers the newest level, with no version picker or archived copies, since a field taken out of the format would come with migrating every profile, so no author needs an older level's page.
- **Direction**, from the user's question, to design when Reference is built (2026-12-10): the words live only in the docs, in a structured file as `docs/glossary.yaml` is, and the extension's hovers take each entry's first line, while the engine keeps the facts, each field's name, type, and default, and a check fails the build where the two disagree.
  The level files' descriptions, in `profile.json` and `declarations.d.ts`, would then come out, since from 1.0 CI freezes a level's files at each release and a sentence there couldn't improve.
  It touches the language server, the extension's build, and the docs site, so it goes into Reference's stage rather than a patch.

## Use an AI tool

`docs/profile-authors/use-an-ai-tool.mdx`, which Overview's AI tile links to, written on 2026-12-14 from the outline below, with a picture of the MCP server's island set up and ringed, `ai-set-up`, a docs scene of the C172.

- **Owns:** setting up the MCP server from its island in the Dual Input panel, and what an AI tool can do through it.
- **Framing** (user, 2026-12-14): the reader uses an AI tool and wants its help writing and testing entries.
  The opening says why they'd use it, what the AI can test for them, rather than how the server works, and names no AI tool.
  A sentence says that with the right setup the AI can also work out how an aircraft's instruments work, vague on how, as the open point on what an AI tool is told says.
- **Outline** (user, 2026-12-14), its headings working ones:
  - *Set it up:* the Dual Input panel's MCP server section and its **Set up** button, then a sentence for an author using Claude Code and one for anything else, since the reader may not use Claude Code; a picture of the section ringed, in a docs scene of the C172.
  - *What it can do:* a short list in plain words, which names the recorder by the author's control movements, played back as another pilot's changes, since the AI can't make up a crew member's change ([left out](../profiles/08-the-mcp-server.md#left-out)); and that anything touching the sim needs a session, as it does for the author.
  - Left out: how the server works and stays on the core's release, and an example conversation, which the user cut once the page was drafted.
- **Decisions:** it's a page apart after Reference, in no part, not part of Getting started, for the reason the docs' decisions give (user, 2026-12-07 and 2026-12-13).
  Whether the landing page keeps its AI tile is an open point.

## Deferred

- Coming from FS Copilot or YourControls, until the rest of the section is written (user, 2026-12-06).
- A page for each of the extension's tools, such as Run, the Sync log, and the recorder, beyond what Testing says of them (user, 2026-12-06).

## Links to add once their pages exist

A page names a page that isn't written yet without linking it, since the link would lead to a missing page, so each of these gets its link when its target is written.
Reading and writing's Reading names no page for finding a variable, since the user cut that line (user, 2026-12-13).
A page in the sidebar with a coming-soon box can take its link sooner (user, 2026-12-13):

| Page | Where | Links to |
| --- | --- | --- |
| What's in a profile | The parts table's `displays` and `state` rows, linked from the part's name as `aircraft` and `import` are | Displays, and Reading and writing |
| What's in a profile | Displays, state, and seats: the `displays` line | Displays |
| Your first entry | Write one entry, for a reader whose aircraft the beacon's names don't fit | Find variables and events |
| Reading and writing | Reading's box, "Why functions like A() and L(), and not calculator code?", which gets a closing link to the reasons in full (user, 2026-12-08) | Reference, wherever the reasons land |
| Reading and writing | When nothing can be read: event entries and shadow values | Their entries in Reference |

These rows sat on How syncing works until its Reading, Writing, and When nothing can be read moved to Reading and writing (user, 2026-12-13).
Before adding them, weigh one link to the reference over one per kind of read or write: links scattered through the lists can make the page look messy (user, 2026-12-10).

## Open points

- **Who sets `flawless`:** an author sets every status themselves, and whether `flawless` should take more than the author's word waits for a later design, so What's in a profile says nothing of it (user, 2026-12-07).

- **The landing page's AI tile:** whether "Let an AI tool help" stays on Overview, since the section otherwise offers an AI tool only after Reference.
- **What an AI tool is told about an aircraft's files** (user, 2026-12-14): the user wants the MCP server to give an AI tool what it needs to work out how an aircraft's instruments work: how to connect to the sim's Coherent GT debugger and what it can do there, where an aircraft's files usually are, and that Marketplace aircraft ship encrypted.
  Use an AI tool stays vague about how, naming neither the files nor the debugger, and an author who asks can be told (user, 2026-12-14).
  [The MCP server's design](../profiles/08-the-mcp-server.md#what-the-ai-is-told) gives the AI a link to these docs and none of their content, so it could go in Find variables and events, which owns the aircraft's own files, with the server's lines pointing the AI there; which way is the user's call.
- **The errors reference:** the checker's messages live in the code, so an entry's message could be built from it as the fields are, but its cause and fix need writing.
