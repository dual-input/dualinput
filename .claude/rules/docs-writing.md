---
paths:
  - "docs/**"
---

# Docs writing

```text
Purpose:  What you need to know to write a page in docs/, the docs at docs.dualinput.app.
Covers:   Every page in docs/, in its four sections: Pilots, Profile authors,
          How things work, and Contributing.
Loaded:   By Claude Code when a file in docs/ is read, beside writing.md, which this
          file overrides where the two differ.
```

This guide holds what you can't learn from the code: who reads these pages, what we like, and what went wrong when agents wrote them before.
How to shape a page is yours to judge, since each page has its own job.
What each section covers, and why, is in [the docs' tentative decisions](../../record/areas/docs/decisions.md).

## Who reads these pages

- **Pilots** fly MSFS 2024, and want to be flying with their crewmate, not reading.
  They know the sim well, and nothing of networking or code.
  Many arrive from a link in the app, in the middle of something, and want to get back to it.
- **Profile authors** write the files that tell Dual Input how an aircraft's controls work.
  Some are writing their first profile, and some have written many for other shared-cockpit tools, so they want to know why ours works as it does where it differs.
  Some also want to know how Dual Input works inside.
- **Developers** work on Dual Input's code, often through an AI agent of their own.
  Besides how a part works, they want why it's built that way and what we passed over, which is what they can least often find in code.

`record/` is written for agents, and holds far more than a person needs.
A page restates what its reader needs, in an order a person can follow, and never sends them into `record/` as the explanation.

## The test

The reader gets what they came for in the least reading.
Each sentence moves them toward it, or goes.
Wrong content is worse than long content, so a page says nothing its sources don't support.

## What we like

- Pages that get to the point.
  The site shows the title and description above the body, so the body starts with what the reader needs, not a restatement of them.
- Writing that sounds like a person: "you" for the reader, "we" for the Dual Input team, contractions, and the tense a person would use, such as "Dual Input will load your flight" for what follows the reader's action.
- Things named as the reader names them, such as "an error" rather than "a red box", and every label exactly as the app shows it.
- English that reads well to someone whose first language isn't English, and survives the browser's translation, so no idioms.
- Screenshots of our apps wherever a picture helps the reader find something or picture it, framed to what they need to see, from one button to a whole screen they haven't opened before.
  A picture costs a reader who doesn't need it a glance, and saves one who's lost, so a step where someone could get lost gets one, even when most readers won't.
- No stories, personas, or invented scenarios, no humor, and no praise of Dual Input.

## What went wrong before

Agents writing pages did these, and each cost the page's readers (user, 2026-11-21 and 2026-11-22):

- They wrote down everything their sources hold, where the reader needed what to do or understand: every button state, timeout, and code path, every rare case and fallback, and notes meant for whoever edits the code.
- They told readers what they already knew or could see: what was on their screen, how ordinary UI works, prerequisites nobody would miss, and what another page covers, which a link does better.
- They described Dual Input's own model, its roles and states, where the reader thinks in what they and their crewmate do: "The host starts as the pilot flying, and in the session you both fly the aircraft the host loads", where the host needed "you start the flight, and your crewmate joins you in it".
- They shaped a page after the code rather than the reader: splitting a task by the app's features made a convenience look required and a state look like a task, and the page lost track of where the reader was and which pilot was acting.
- They made readers untangle sentences, with an explanation wedged into the middle of one, as in "If a guard, one of the checks features register on the session crate's `TakeControl` request, denies it", or our internal names, such as "the core's loop", before the page explained them.

## Mechanics

- **Front matter** names the page's reader (`pilot`, `profile-author`, `developer`, or `anyone`), their level (`new`, `experienced`, or `any`), what they need from the page in their own words, and the sources it restates, which the build checks exist:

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
  Where the record and the code disagree on what Dual Input does, pilots get what the code does, so write that, and tell the user the record differs.
- **Labels** from our apps and the sim's menus are bold, spelled as shown, and a message the app shows goes in quotes, worded as it is there.
  Write "select" for anything clicked, tapped, or pointed at, since pilots use a mouse, a touchscreen, or a VR controller.
- **Dual Input's parts** go by the apps' names: the Dual Input service, the Windows helper, and the tray app.
  The code calls them the core, the core helper, and the desktop app, which a developer's page gives once beside the apps' names, and the glossary maps both.
- **`<Term>`** wraps a term from `docs/glossary.yaml`, and opens its definition when the reader points at or taps it.
  It matches the entry's term or one of its `also` forms, ignoring case, and a term the glossary lacks fails the build.
  It's for a reader who may not know the word, and readers land mid-page from search, the table of contents, or a link to a heading, so a popover in an earlier section is no sign they've seen it.
  A term that several pages use, and that a reader may not know, gets an entry: add it.
- **`<Ui>`** names a place in our apps from `docs/ui.yaml`, as in `<Ui>Session tab</Ui>`: it shows the place's icon beside its name, with the app's label in bold, and a picture of it in place when the reader points at it or taps it.
  It's for a place a reader may not find, such as the EFB app's tabs, which show an icon and no words, and every one underlined would make the underline mean nothing, so a label in a step the reader is already looking at stays bold text.
  A place several pages name gets an entry: add it.
- **`<Shot>`** shows a screenshot from `docs/screenshots/`, which `tools/screenshots.ts` keeps current, so never use one taken by hand.
  `scene` names it, as in `efb/before-a-session`; `focus='button "Host a session"'` crops around an element, keeping 48 CSS pixels on each side, by its role and name in the scene's layout file beside the picture; `crop="row"` widens that crop to the frame's full width, and `crop="none"` keeps the whole frame; and `ring` draws a red ring around the element.
  Give it `alt` text under 155 characters, and a `caption`.
  Say in the text what a picture shows, since a screen reader and the page's Markdown copy for assistants get only the alt text.
- Fumadocs' own components, such as `Steps`, `Tabs`, and `TypeTable`, are available, and a code block takes a `title` and Shiki's line annotations, such as `# [!code highlight]` at the end of a YAML line.
- Link a page in `docs/` by its path on the site, as in `/pilots/hand-the-controls-to-your-crewmate`.
- A page includes nothing from a private study or from decompiled code, and takes no position on another developer's license.
- prose-lint flags the words in this table in a page, beside writing.md's:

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

- **Evidence markers:** a page carries none, since its reader acts on it rather than auditing it, and its `sources` say where each claim comes from.
- **Bold:** every label from our apps and the sim's menus is bold wherever it appears, and nothing is bold for emphasis.
- **Amendment notes:** a page is rewritten to its current state.
- **What you'll see:** a step needn't say what the reader will see when it worked, as writing.md's procedures do; say it where the reader needs the confirmation.
- **Acronyms:** expand one at its first use on a page unless the page's reader knows it.
  A pilot knows MSFS, EFB, VR, and ATC; a profile author also knows SimConnect and the sim's variable prefixes, such as `L:`; and a developer also knows API, SDK, and UDP.
- **Text diagrams:** a diagram is SVG, with a text equivalent beside it.

## Finishing a page

1. Check every claim against the page's sources: each label against the app or its screenshots, and each behavior against the code.
2. Read the page once as its reader, arriving from a link, and cut or fix whatever slows them down.
   For a task page, the `friction-logger` agent does this with fresh eyes.
3. Run the `doc-reviewer` agent, and fix or answer each finding.
4. You're done when prose-lint has nothing to say and the site builds.
