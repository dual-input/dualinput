---
paths:
  - "docs/**"
---

# Docs writing

```text
Purpose:  What you need to know to write a page in docs/, the docs at docs.dualinput.app.
Covers:   Every page in docs/. The docs have four sections: Pilots, Profile authors,
          How things work, and Contributing.
Loaded:   By Claude Code when a file in docs/ is read. It loads beside writing.md,
          and wins where the two differ.
```

This guide tells you what the code can't: who reads these pages, what we like, and what went wrong when agents wrote pages before.
How to shape each page is up to you, because each page has its own job.
[The docs' tentative decisions](../../record/areas/docs/decisions.md) say what each section covers, and why.

## Who reads these pages

- **Pilots** fly MSFS 2024.
  They want to be flying with their crewmate, not reading.
  They know the sim well, but nothing about networking or code.
  Many come from a link in the app, in the middle of something, and want to get back to it.
- **Profile authors** write the files that tell Dual Input how an aircraft's controls work.
  Some are writing their first profile.
  Others have written many for other shared-cockpit tools, and want to know why ours works differently where it does.
  Some also want to know how Dual Input works inside.
- **Developers** work on Dual Input's code, often through an AI agent of their own.
  They want to know how a part works, and also why we built it that way and what we passed over.
  That's the part they can least often find in the code.

We write `record/` for agents, and it holds far more than a person needs.
A page gives its reader what they need, in an order a person can follow.
It never sends them into `record/` to understand something.

## The test

The reader should get what they came for with as little effort as possible.
Every sentence should move them toward it, and a sentence that doesn't should go.
Effort is the reading and the thinking a page asks for.
Two plain sentences cost less than one packed sentence the reader has to read twice.
Wrong content is worse than long content, so never say anything the sources don't support.

## What we like

- Pages that get to the point.
  The site shows the title and description above the page, so don't repeat them.
  Start with what the reader needs.
- Writing that sounds like a person explaining something to a friend at the next desk.
  Say "you" to the reader and "we" for the Dual Input team, and use contractions.
  Use the tense a person would use, such as "Dual Input will load your flight" for what happens after the reader acts.
- Things named the way the reader names them.
  Say "an error", not "a red box".
  Spell every label exactly as the app shows it.
- English that reads well to someone whose first language isn't English, and that survives the browser's translation.
  So no idioms.
- Screenshots of our apps wherever a picture helps the reader find something or picture it.
  Frame each one to what the reader needs to see, from one button to a whole screen they haven't opened before.
  A picture costs a reader who doesn't need it a glance, and it saves a reader who's lost.
  So give a picture to any step where someone could get lost, even if most readers won't.
- Tables a reader can scan: a few words in each cell.
  If a cell needs a sentence, or a condition such as "while you're the pilot flying", the table needs another shape.
- No stories, personas, or invented scenarios.
  No humor, and no praise of Dual Input.

## What went wrong before

Agents writing pages did these things, and each one cost the page's readers (user, 2026-11-21 and 2026-11-22):

- They wrote down everything their sources hold: every button state, timeout, and code path, every rare case and fallback, and notes meant for whoever edits the code.
  The reader only needed what to do or understand.
- They told readers what they already knew or could see: what was on their screen, how ordinary UI works, such as pointing at a grayed-out button to see why, and prerequisites nobody would miss.
  That included what the app already explains where it shows it.
  For example, the Session tab lists what still works in an aircraft with no profile.
  A writer meets those words only as strings in the code, but the pilot reads them in the app.
  A page is for what the screen can't tell them.
  They also repeated what another page covers, where a link does better.
- They described Dual Input's own model, its roles and states, when the reader thinks about what they and their crewmate do.
  They wrote "The host starts as the pilot flying, and in the session you both fly the aircraft the host loads".
  The host needed "you start the flight, and your crewmate joins you in it".
- They shaped a page after the code or the screen instead of the reader.
  Splitting a task by the app's features made a convenience look required, and a state look like a task.
  A state like preflight needed why it exists, what it does, and its quirks, and got steps for its buttons instead.
  Following the screen's order put the path most readers take last.
  Joining a session led with typing the code, but most joiners have it copied, and only select the empty boxes.
  The page lost track of where the reader was and which pilot was acting.
  Lead with what most readers do.
- They wrote sentences readers had to untangle.
  They wedged an explanation into the middle of one: "If a guard, one of the checks features register on the session crate's `TakeControl` request, denies it".
  They tacked a second fact onto the end of one: "Send your crewmate the code under **Invite code**, which the button beside it copies for you."
  And they used our internal names, such as "the core's loop", before the page explained them.

## Mechanics

- **Front matter** says who the page is for and what it restates.
  Give the reader (`pilot`, `profile-author`, `developer`, or `anyone`), their level (`new`, `experienced`, or `any`), and what they need from the page, in their own words.
  List the sources the page restates, and the build checks that each one exists:

  ```yaml
  title: Hand over or take control
  description: Whoever wants to fly takes control, by holding a button in the EFB app or a key they've bound.
  reader: pilot
  level: any
  need: "Pilot: hand the controls to my crewmate, or take them."
  sources:
    - src/features/take-control/efb/strip.tsx
  ```

  A reviewer checks the page against its sources.
  Sometimes the record and the code disagree about what Dual Input does.
  Pilots get what the code does, so write that, and tell the user the record is different.
- **Labels** from our apps and the sim's menus are bold, and spelled the way the app shows them.
  Put a message the app shows in quotes, worded exactly as it appears.
  Write "select" for anything the reader clicks, taps, or points at, because pilots use a mouse, a touchscreen, or a VR controller.
- **Dual Input's parts** go by the names the apps use: the Dual Input service, the Windows helper, and the tray app.
  The code calls them the core, the core helper, and the desktop app.
  A developer's page gives the code's name once, beside the app's name, and the glossary lists both.
- **`<Term>`** wraps a word from `docs/glossary.yaml`.
  When the reader points at it or taps it, its definition opens.
  It matches the entry's term or one of its `also` forms, ignoring case, and the build fails if the glossary doesn't have the word.
  Use it for a reader who may not know the word.
  Readers land mid-page from search, the table of contents, or a link to a heading, so a popover in an earlier section doesn't mean they've seen it.
  If several pages use a word that a reader may not know, add it to the glossary.
- **`<Ui>`** names a place in our apps from `docs/ui.yaml`, as in `<Ui>Session tab</Ui>`.
  It shows the place's icon beside its name, with the app's label in bold.
  When the reader points at it or taps it, a picture shows where it is.
  Use it for a place a reader may not find, such as the EFB app's tabs, because they show an icon and no words.
  Don't use it for every label, or the underline stops meaning anything.
  A label in a step the reader is already looking at stays plain bold text.
  If several pages name a place, add it to `docs/ui.yaml`.
- **`<Shot>`** shows a screenshot from `docs/screenshots/`.
  `tools/screenshots.ts` keeps those current, so never use one taken by hand.
  `scene` names the screenshot, as in `efb/before-a-session`.
  `focus='button "Host a session"'` crops around one element, by its role and name in the layout file beside the picture, and keeps 48 CSS pixels on each side.
  `crop="row"` widens the crop to the frame's full width, and `crop="none"` keeps the whole frame.
  `ring` draws a red ring around the element.
  Give each one `alt` text under 155 characters, and a `caption`.
  Also say in the text what the picture shows, because a screen reader and the page's Markdown copy for assistants only get the alt text.
- Fumadocs' own components are available, such as `Steps`, `Tabs`, and `TypeTable`.
  A code block takes a `title`, and Shiki's line annotations, such as `# [!code highlight]` at the end of a YAML line.
- Link to another page by its path on the site, as in `/pilots/hand-the-controls-to-your-crewmate`.
- Never include anything from a private study or from decompiled code.
  Never take a position on another developer's license.
- prose-lint flags the words in this table in a page, as well as writing.md's:

<!-- prose-lint: terms -->
| Cut | Why | Instead |
| --- | --- | --- |
| `e.g.`, `i.e.`, `&` | Screen readers misread them | for example, that is, and |
| `easy`, `easily` | What's easy for one reader isn't for another | Delete |
| `please` | A step is an instruction, not a request | Delete |
| `click` | Pilots use a mouse, a touchscreen, or a VR controller | select |
| `the image below`, `the image above`, `the screenshot below`, `the screenshot above` | A reader who can't see the page's layout can't follow it | Name what the image shows |
<!-- prose-lint: end -->

## What writing.md doesn't hold here

- **Evidence markers:** a page carries none.
  Its reader acts on it rather than auditing it, and its `sources` say where each claim comes from.
- **Bold:** every label from our apps and the sim's menus is bold, wherever it appears.
  Nothing is bold just for emphasis.
- **Amendment notes:** when something changes, rewrite the page to its current state.
- **What you'll see:** writing.md's procedures say what you'll see after each step, and a page doesn't have to.
  Say it where the reader needs to know the step worked.
- **Acronyms:** expand an acronym the first time a page uses it, unless the page's reader already knows it.
  A pilot knows MSFS, EFB, VR, and ATC.
  A profile author also knows SimConnect and the sim's variable prefixes, such as `L:`.
  A developer also knows API, SDK, and UDP.
- **Text diagrams:** draw a diagram as SVG, with a text version beside it.

## Finishing a page

1. Check every claim against the page's sources: each label against the app or its screenshots, and each behavior against the code.
2. Read the page once as its reader would, arriving from a link, and cut or fix anything that slows them down.
   For a task page, the `friction-logger` agent does this with fresh eyes.
3. Run the `doc-reviewer` agent, and fix or answer each thing it finds.
4. You're done when prose-lint has nothing to say and the site builds.
