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
  The site shows the title and description above the page, and a card for the sidebar's next page below it, so a page repeats neither.
  Start with what the reader needs.
- A description that gives the page's gist in one sentence, since search results and the next-page card show it to a reader deciding whether to open the page: "Host a session or join someone else's."
  It doesn't walk through the page's steps, and it doesn't restate the title.
- Writing that sounds like a person explaining something to a friend at the next desk.
  Say "you" to the reader and "we" for the Dual Input team, and use contractions.
  A person says why a rule holds, in a few words from the reader's side, and stops before how it works inside: "Dual Input is built on what only MSFS 2024 offers, such as apps in the sim's EFB, so it doesn't support MSFS 2020."
  They recommend what concerns the reader's own PC and choices, "We recommend turning off Smart App Control to use Dual Input.", where an order reads as us overruling them, and a step stays an instruction.
- Things named the way the reader names them.
  Say "an error", not "a red box".
  Spell every label exactly as the app shows it.
- English that reads well to someone whose first language isn't English, and that survives the browser's translation.
  So no idioms.
- Screenshots of our apps wherever a picture helps the reader find something or picture it, framed to what they need to see, from one button to a whole screen they haven't opened before.
  A picture costs a reader who doesn't need it a glance, and saves one who's lost, so any step where someone could get lost gets one.
  Where a page has pictures, the main path's comes first: Preflight pictured Go without, the exception, before the banner a pilot sees in every preflight.
- Tables a reader can scan: a few words in each cell.
  If a cell needs a sentence, or a condition such as "while you're the pilot flying", the table needs another shape.
- No stories, personas, or invented scenarios.
  No humor, and no praise of Dual Input.

## What went wrong before

Agents writing pages made four kinds of mistake, and each one cost the page's readers (user, 2026-11-21 to 2026-11-23).
Each comes with what to aim for instead.

- **They wrote what their sources hold, not what the reader needs.**
  Aim for what the reader needs and the screen can't tell them.
  The code, the record, and the inventory hold every state, timeout, and rare case, and every string the app already shows the pilot, and pages copied them.
  Pages also explained what any app teaches, such as pointing at a grayed-out button to see why, and repeated what another page covers, where a link does better.
  And they described Dual Input's own model, its roles and states: "The host starts as the pilot flying", where the host needed "you start the flight, and your crewmate joins you in it".
- **They shaped a page after the code or the screen, not the reader.**
  Aim to lead with what most readers do, to explain a state such as preflight by what it's for, and to divide a page one way the reader can predict.
  Following the app's features and the screen's order made a convenience look required, turned preflight into steps for its Ready button, and led joining with typing a code most joiners have already copied.
  One page divided itself by thing, by state, and by event at once, so a display's lock got a section apart from the displays it belongs to.
  Pages also lost track of where the reader was and which pilot was acting.
- **They wrote sentences the reader had to untangle.**
  Aim for sentences a person would say aloud.
  They wedged an explanation into the middle of one: "If a guard, one of the checks features register on the session crate's `TakeControl` request, denies it".
  They tacked a second fact onto the end with "which": "Send your crewmate the code under **Invite code**, which the button beside it copies for you."
  And they used our internal names, such as "the core's loop", before explaining them.
- **They described what the app does from part of the code that does it.**
  Aim to read the whole function behind what you describe, and who it reaches, then write what the pilot meets.
  Preflight's clock warning has a wording for a date and one for a time, and the page gave only the first.
  It called a line about a streamed copy yours, though every pilot in the crew sees it.
  And it said figures stop reaching for controls when one PC can't read the aircraft's model, where only that PC's pilot's figure does.

## Mechanics

- **Front matter** says who the page is for and what it restates.
  Give the reader (`pilot`, `profile-author`, `developer`, or `anyone`), their level (`new`, `experienced`, or `any`), and what they need from the page, in their own words.
  List the sources the page restates, and the build checks that each one exists:

  ```yaml
  title: Who flies
  description: Whoever wants to fly takes control, by holding a button in the EFB app or a key they've bound.
  reader: pilot
  level: any
  need: "Pilot: take control, or hand it to my crewmate."
  sources:
    - src/features/take-control/efb/strip.tsx
  ```

  A reviewer checks the page against its sources.
  Sometimes the record and the code disagree about what Dual Input does.
  Pilots get what the code does, so write that, and tell the user the record is different.
- **Labels** from our apps and the sim's menus are bold, and spelled the way the app shows them.
  Put a message the app shows in quotes, worded exactly as it appears.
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
  A profile extension picture also has a light copy, which the site shows in its light theme, so after adding a `<Shot>` of a profile extension scene, run the tool for that scene, which takes it.
  `scene` names the screenshot, as in `efb/before-a-session`.
  `focus='button "Host a session"'` crops around one element, by its role and name in the layout file beside the picture, and keeps 48 CSS pixels on each side.
  `focus='button "Ready", button "Go without"'` crops around several together, and `margin="12"` keeps 12 CSS pixels instead of 48.
  `crop="row"` widens the crop to the frame's full width, and `crop="none"` keeps the whole frame.
  `crop="corner"` crops from the element's top-left corner to the frame's edges, for a tile's picture, and its margin can give two numbers, across and down, each negative to start inside the element: `margin="26 -42"`.
  `size="853 250"` stops a corner crop at that width and height, for a picture in a page's text rather than a tile's, such as Your first entry's steps.
  Crop through what surrounds the subject, such as the middle of a row of icons or a line of text, rather than along an element's edge, so the picture frames its subject and the eye doesn't rest on the edge.
  `ring` draws a red ring around the element.
  `wide` fills the page's width, for a picture that opens a page, and `sky` gives a banner's picture the sky around it, as a pilot sees it.
  `inline` sets a button's picture in a sentence, at the height of a line, with its name as the alt text, as in "Click [Record]" on Overview, the profile authors' first page.
  A scene made for one page, such as the profile extension's `building-*` scenes, can narrow the window, close a panel, or blur a part the picture takes in but isn't about.
  Give each one `alt` text under 155 characters, and a `caption` when it says what the text around it doesn't, such as which state the picture shows.
  Also say in the text what the picture shows, because a screen reader and the page's Markdown copy for assistants only get the alt text.
- **Our components** each hold one shape of content, and most of a page is prose: two boxes back to back read as clutter.
  - `<Cards>` holds a few parallel items, a line each, such as Requirements' requirements.
    Each `<Card icon="Plane" title="…">` names an icon from `src/docs-site/lib/icons.ts`, `<Card wide>` spans the row, and `<Cards optional>` draws its cards dashed, to set what's recommended apart from what's required.
  - `<Fields>` around `<Field id="owner" takes="pilot_flying or shared">` lists fields to look up in a frame, each field's first line its name alone, `` `owner{:.field}` ``, since a name shown with a value reads as neither a name nor an example, and its lines after it what it does, with room for an example; `takes` says in a few words what it takes, `<Field required>` marks one every entry needs, and `id` is its anchor.
  - `<Question title="…">` answers a side question a reader may have, in a few sentences, beside what it's about.
    A title holding profile text in its colors goes in as the answer's first line in bold instead, with no `title`.
    It has no anchor, so something another page links to is a section with a heading.
  - `<Differences>` around `<Difference level="error" title="…">` lists lines an app shows, each with the app's icon for its level, `error`, `warning`, or `info`, and under it what the line means.
  - `<SupportedAircraft>` draws the list of supported aircraft, and `<SeatBubbles />` the Figures tab's drawing of how seats work.
  - `<Problem>` boxes one of Advanced techniques' problems under its label and a roadblock, and each `<Technique title="…">` after it sets one way that solved it apart with a yellow light bulb and a rule down its left, so a problem holds several techniques without a section heading for each.
    A technique's title has an anchor of its own, made from its words, so a reader can link straight to it, and `id` gives another where two titles on a page match.
  - `<Parts>` around a code block, then a `<Part>` for each piece of it worth explaining, sets the pieces right under the code in its frame, each beside what it is, so a reader never goes back to the code to find what a sentence is about, as Functions' entries do (user, 2026-12-15).
    A part's first line is the piece as the code has it, in its color, and its lines after it say what it is.
    What the code doesn't show goes in a sentence under the frame, with a line of code of its own where it needs one.
  - `<SideBySide>` around a code block and a `<Shot>` sets profile text beside what pilots see of it in one frame, as Preflight checklist's items are (user, 2026-12-15).
    Keep its lines to 35 characters, since the code gets less than half the page's width and a window 1280 CSS pixels wide cuts off the rest, and crop the picture with `crop="row"`.
  - `<Stacked>` sets the two one above the other in the same frame, each its full width, for profile text that holds sentences, as the Notes page's examples do (user, 2026-12-16).
    Keep its lines to 78 characters, since a window 1280 CSS pixels wide cuts off the rest.
  - `<Placeholder>what it will show</Placeholder>` holds the place of a picture nobody has taken yet.
  - `<ComingSoon />` holds a page we've placed in the sidebar but haven't written, and `<ComingSoon>The rest of this page is coming soon.</ComingSoon>` the rest of one with a section written.
  - `<Photo src="c172-panel.webp" alt="…" />` shows a picture from inside the sim, which the screenshot tool can't draw, from `docs/photos/`, cropped from a screenshot to show nothing personal and stored at twice the size it shows at.
  - `<Tiles>` around `<Tile title="…">` shows a whole process at a glance, a numbered tile to a step, each with a few words on its left and a picture on its right, anchored at its top-left and running off the tile's edges, as the steps on Overview, the profile authors' first page, are.
    A tile's `<Shot>` takes `crop="corner"` and `size="600 200"`, the most a tile shows, so its file holds nothing a reader can't see.
    `<Tile badge="ai" href="…">` sets one apart from the steps, with a robot in place of its number, and links the whole tile.
  - `<Chat>` draws a conversation with an AI tool in the look of Claude's desktop app: `<Said by="you">` for the author's message, `<Said by="claude">` for the agent's, and `<Did>` for the tools it used, with the part to notice in `**…**`, as in "Ran a command, **used dualinput 2 times**".
    Its text is a real conversation's, trimmed and lightly edited, with nothing personal in it, and `offset` moves it off center in a tile.
  - `<Lens icon="add">Add &lt;aircraft&gt;</Lens>` sets one of the profile extension's lenses in a sentence, in the gray VS Code draws them in, with its icon, `add`, `play`, `inspect`, or `filter`.
    It's text, since a picture of a lens's small words blurs at a sentence's height.
    A page names it by its words, as in "**Showing all entries** appears above `variants:`", never as a lens, a word few readers know (user, 2026-12-08).
  - `<Caution />` at the start of a sentence draws an amber warning sign, for one thing a reader should watch out for, without a box.
  - `<Check />` draws a green check mark in a table cell whose answer is yes, and a screen reader reads it as "Yes".
  - `<Hint>the note</Hint>` after a few words draws a question mark whose note opens on hover or a tap, for the why behind a short cell or line.
  - Markdown can't merge a table's cells, so a table that needs to is written as HTML inside `<Table>`, which frames it as the site frames a Markdown table, and `<Merged rows={2} cols={2}>` is a cell spanning two rows and two columns, as What syncs' "Depends on the profile" is.
- Fumadocs' own components are available, such as `Steps`, `Tabs`, and `TypeTable`.
  A code block takes a `title`, and Shiki's line annotations, such as `# [!code highlight]` at the end of a YAML line.
  `# [!code --]` and `# [!code ++]` show lines removed and added, and `# [!code ++] [!code word:-ifd:1]` marks one line added with the word that changed boxed in it, as Variants' exception does.
- A code block of profile text is fenced as `profile`, which colors it as the profile extension colors it in VS Code.
  Start it at the block its lines sit in, such as `state:`, since an entry's key takes its color from the block above it.
- A piece of profile text in a sentence takes the same colors from a role written after it, as `` `variants:{:.field}` ``: `top` for a key at a line's start, such as `maker`, `entry` for an entry's key, `field` for a key inside a block or an entry, such as `read:`, `kind` for a name's kind, such as `A`, or `A()` and `.fallback()` with their dot and parentheses in the call's muted color, `name` for a name inside its quotes, `argument` for what follows the name in a call, such as the unit `'Percent'`, `variant` for a variant's ID, `word` for one of the words a field takes, such as `partial` for `status`, `number` for a value, such as the beacon's `1`, `plain` for a value said in a sentence, such as "reads as 0", which takes the value's color as plain text with no box, `test` for a test note's `@test`, and `given` for what Dual Input gives a write function, `value`, or `state` with an entry's key, as `state.clock_top_mode{:.given}`.
  A piece of a write function takes `script`, as `` `.repeat(presses){:.script}` ``, and so does a call on its own, as `` `K('COVER_SET'){:.script}` ``, since the grammar needs the function around it to color it.
  A piece of notes for pilots takes `note`, as `` `**bold**{:.note}` ``.
  A whole line of an entry takes `line`, as `` `variants: [skis, floats]{:.line}` ``, which colors it as a code block does.
  In a heading, write it as plain inline code with no role, since the site shows it in the heading's own color with no box, and color there reads as a link or a stray piece of code.
  Give a role to profile keys and names only, not to paths, file names, or what the reader types, so a paragraph doesn't fill with colors.
- Link to another page by its path on the site, as in `/pilots/who-flies`.
- Never include anything from a private study or from decompiled code.
  Never take a position on another developer's license.
- prose-lint flags the words in this table in a page, as well as writing.md's:

<!-- prose-lint: terms -->
| Cut | Why | Instead |
| --- | --- | --- |
| `e.g.`, `i.e.`, `&` | Screen readers misread them | for example, that is, and |
| `easy`, `easily` | What's easy for one reader isn't for another | Delete |
| `please` | A step is an instruction, not a request | Delete |
| `crewmate`, `crewmate's` | It sounds casual, not professional | crew member |
| `the image below`, `the image above`, `the screenshot below`, `the screenshot above` | A reader who can't see the page's layout can't follow it | Name what the image shows |
<!-- prose-lint: end -->

## What writing.md doesn't hold here

- **Tense:** writing.md puts how things work in the present, and a page does too for a general rule: "when everyone has selected **Ready**, a 3s countdown runs".
  What the reader's own action will lead to goes in the future, as a person would say it: "load a flight, and Dual Input will move you to your crewmate", not "Dual Input moves you".
  A result that holds only when many parts the reader can't see all work takes "should": "its value beside the `read:` line should change", since a wrong name, a missing session, or a fault in Dual Input can each stop it (user, 2026-12-07).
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
