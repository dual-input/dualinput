---
paths:
  - "docs/**"
---

# Docs writing

```text
Purpose:  How the pages in docs/ are written, the docs at docs.dualinput.app.
Covers:   Every page in docs/, in its four sections: Pilots, Profile authors,
          Inside Dual Input, and Contributing.
Loaded:   By Claude Code when a file in docs/ is read, beside writing.md.
```

A page in `docs/` is for a person who wants to do something or understand something, and who may have arrived from a link in the middle of a task.
[writing.md](writing.md) holds for these pages, except where this guide overrides it, which [what writing.md doesn't hold here](#what-writingmd-doesnt-hold-here) lists.
Where both are silent, follow [Google's developer documentation style guide](https://developers.google.com/style), so that no agent invents its own answer.
The reasons behind these rules, and the research they come from, are in [the docs' tentative decisions](../../record/areas/docs/decisions.md).

## The test

A reader who lands on any page from a link, knowing nothing of the pages around it, can tell from its first screen whether it's for them, and can act on it correctly.
When a rule below disagrees with this test, the test wins.

## Before drafting

1. Write the page's front matter, naming its reader (`pilot`, `profile-author`, `developer`, or `anyone`), their level (`new`, `experienced`, or `any`), the one thing they need from the page in their own words, and the sources it restates:

   ```yaml
   title: Hand the controls to your crewmate
   description: Let your crewmate fly, and see who's flying.
   reader: pilot
   level: new
   need: "Pilot, mid-flight: let my crewmate fly for a while."
   sources:
     - record/areas/control/01-take-control.md
   ```

   A reviewer checks the page against its `sources`: the record's documents, the code, and the vendor pages it restates.
2. Give the page one need.
   A sentence that doesn't serve it goes to the page whose need it serves, or goes.
3. Read the sources before the first sentence, and write no label, key, path, or behavior you haven't read in the app, its screenshots, the record, or the code.
   An invented label sends a pilot looking for a button that isn't there.

## Opening a page

- The first sentence says the situation the reader is in, and what the page lets them do.

  ```text
  ✗  Take control lets pilots transfer the role of pilot flying.
  ✓  When you want your crewmate to fly, they hold their take-control key, or the bar
     under the EFB app's tabs that reads "Hold to take control", and from then on the
     aircraft flies by their yoke, rudder, and engine levers.
  ```

- A page the app links to opens with what the pilot just saw there, in the app's words.
- Start each heading with the words a reader would search for: a task's heading with its verb, as in "Join a session", and a concept's with its name.
- Where a page needs something to be true first, list it before the first step, each item linking to the page that makes it true.
- A section that only some readers need names them in its heading, such as "If you fly in VR", and comes after the sections everyone needs.
  Don't call a section optional: readers decide for themselves what they skip.

## Steps

- Number the steps, give each one action, and start each with where, then what: "On the **Session** tab, select **Host a session**."
- Something the reader must do first gets its own earlier step, never a clause after the verb, since readers act on the first verb they meet.
- After a step whose result the reader can check, say what they should see: "You should see the invite code, with a copy button beside it."
- After a step that often fails, say inside the step what the reader sees instead, and what to do.
- End each stage of a task with what the reader has now and how to see it on each PC, then, under "If you don't see it", the checks from cheapest to dearest.
- In a task both pilots take part in, start each step with who does it, and say what the other pilot sees meanwhile:

  ```md
  1. You: on the **Session** tab, select **Host a session**.
     You should see the invite code, with a copy button beside it.
  2. You: send your crewmate the code, which the copy button puts on your clipboard.
  3. Your crewmate: on the **Session** tab, enter the code.
  4. Your crewmate: select **Join**.
     You should both see the other pilot's name in the session.
  ```

- Keep a procedure to about one screen, and split a longer one into stages, each under its own heading.
- Use "you should see" for what the reader checks, and the present tense for how things work: "Dual Input sends the change to every cockpit."

## Explaining how something works

- State the rule in the first paragraph, then follow one running example through the page, changing one thing at a time, such as one flap lever moved in one cockpit.
- Show the mechanism from where the reader sits: what a pilot sees, for a pilot, and the internal mechanism, for a developer.
- Where a mechanism has states, give a table with one row per state: what puts it there, what the pilot sees, and what happens next.
- A task page carries the one or two sentences of concept its steps depend on, and links to the page that explains the rest.

## Reference entries

- Give every entry the same fields in the same order, and order the entries as the thing they describe is ordered, so that an author holding a profile finds a key's entry by its place in the file.
- An entry for a profile's key gives its type, whether it's required, its default, a real example, what it's for and when you'd use it, and what Dual Input does when the value is missing or wrong, with the message the author sees, copied exactly.
- An entry for a message gives the message exactly, what causes it, and what to do next.

## Troubleshooting

- Head each entry with the symptom in the pilot's words, or with the exact message: "My crewmate's switches don't move", never "Sync problems".
- Give the cause in one sentence, then the fixes from cheapest to dearest, each saying on which PC it happens.
- End every troubleshooting page with what to send us when nothing worked: which files, where they are, and what a useful screenshot shows.

## Words

- Write to the reader as "you", and use "we" only for the Dual Input team.
  Call the other pilot "your crewmate", or by their role, the pilot flying or the pilot monitoring, spelled out.
- Keep each of the three interfaces' own words:
  - **Our apps:** a label in bold, spelled and capitalized as the app shows it, as in "select **Host a session**".
    An icon button with no text goes by what it does, as in "the copy button".
    Write "select" for anything clicked, tapped, or pointed at, since pilots use a mouse, a touchscreen, or a VR controller; "turn on" and "turn off" for a switch; and "enter" for typing into a field.
  - **The sim's menus:** each label in bold, with an arrow between the steps of a path.
  - **The cockpit:** a control by the label printed on its panel, with the verb the hand makes: set, turn, push, or pull.
  - **Keys:** as printed on the key, such as `Tab`, and a binding by the name the sim's controls settings give it.
- Keep each term's definition in the glossary file, and wrap the term in `<Term>` at its first use in each section, so a reader who lands mid-page can open it.
- Where the reader can't follow the page without knowing what a term means, also say it on the page: in a few words beside the term, as in "the core, Dual Input's main program", or in a sentence of its own before the sentence that uses it.
  A long definition inside a sentence was the main reason even lawyers recalled legal text worse than plain text.
- Expand an acronym at its first use on a page, unless the page's reader knows it:
  - A pilot knows MSFS, EFB, VR, ATC, and AI traffic.
  - A profile author also knows SimConnect and the sim's variable prefixes, such as `L:`.
  - A developer also knows API, SDK, and UDP.
- Write for readers whose first language isn't English, and for the browser's translation: no idioms, a single verb where a phrasal verb would do ("remove", not "take out"), "that" kept where it starts a clause, and the noun named where "it" or "this" could mean two things.
- Leave out humor, anecdotes, trivia, and praise of Dual Input: details that interest without serving the task lowered learning across 58 studies, and a pilot trusts a fact over a compliment.
- Leave out the words in this table, which prose-lint flags in a page beside writing.md's:

<!-- prose-lint: terms -->
| Cut | Why | Instead |
| --- | --- | --- |
| `e.g.`, `i.e.`, `&` | Screen readers misread them | for example, that is, and |
| `easy`, `easily` | What's easy for one reader isn't for another | Delete |
| `please` | A step is an instruction, not a request | Delete |
| `click` | Pilots use a mouse, a touchscreen, or a VR controller | select |
| `the image below`, `the image above`, `the screenshot below`, `the screenshot above` | A reader who can't see the page's layout can't follow it | Name what the image shows |
<!-- prose-lint: end -->

## Examples and commands

- An example is real: a profile's example comes from a real profile and names its aircraft and the control, so an author can load that aircraft and watch it work.
- A command works as typed, alone in its block, and its output goes in a block of its own.
- Show a wrong example under a caption saying it fails, with the real message or behavior it produces, copied from a real run, then the fix.
- A tutorial that grows a file shows the whole file once, then only the lines each step adds or changes, and links to the finished file.

## Images

- Add a screenshot wherever it helps the reader picture what the text describes, and keep every fact it shows in the text too, so a reader who can't see it, or an assistant reading the page's Markdown copy, loses nothing.
- Show our apps through `<Shot>`, from the screenshots in `docs/screenshots/`, and never through one taken by hand: the whole frame by default, and `focus` to point at one element, as in `focus='button "Host a session"'`.
  `focus` takes the element's role and accessible name as the scene's layout file beside its picture lists them, such as `docs/screenshots/efb/before-a-session.json`; the EFB's tabs are buttons there, and an icon button the app hasn't named can't be pointed at until the app names it.
- Give each screenshot a caption naming what to look at, and alt text under 155 characters saying what it shows.
  Never refer to an image by its position, as in "the image below".
- Take a screenshot of the cockpit or the sim's menus by hand only where words can't place a control, and show enough around the control to find it.
- Draw a diagram as SVG, with a text equivalent beside it.
- Never show text, code, or a log as an image.

## Callouts

- Use three kinds, each for one purpose: a warning, only before a step whose mistake the reader can't undo; a note, for context the step doesn't need; and a collapsed example.
- A warning says what goes wrong and how to avoid it, writes "do not" in full, and is never collapsed:

  ```text
  ✓  Do not quit the tray app during a session: you leave the session, and the
     EFB app stops working.
  ```

- Anything the reader needs to succeed goes in the step, never in a callout, since readers skip boxes that look set apart from the text.

## Accessibility

- Give each page one top heading, its title, and never skip a heading level.
- Introduce each table with a sentence saying what it compares.
- Never let color, position, or shape alone carry meaning: write "the **Host a session** button", not "the blue button" or "the button on the right".
- Say when a link leaves the site or downloads a file.

## Each section

### Pilots

- Assume a simmer who knows MSFS 2024, and nothing of networking or programming.
- Most tasks take both pilots, so [the two-pilot rule](#steps) holds on most pages.
- A page goes a level deeper than its EFB tab's "How it works" text, and never repeats it.

### Profile authors

- Say near the top whether a page is for a new author or an experienced one, and put the other level's help on a page of its own, linked.
- Reference follows the profile format's own nesting.

### Inside Dual Input

- Each page goes from the idea, in what a pilot notices from their seat, to how it works, to where it lives in the code, each under its own heading, so a reader stops once they've had enough.
- "Where it lives in the code" names folders and files, linked on GitHub, and never documents a single function, which its code comments do.
- An architecture page ends with "Why it's built this way": the alternatives we passed over and why, from the numbered decisions.
- A page about a subject links to the architecture page it rests on, at its own depth, and an architecture page links back to the subjects that use it.
- Restate the record for a person, in an order a person can follow, and never send a reader into `record/` as the explanation, since it's written for agents and holds far more than a person needs.

### Contributing

- Say what each of our tools for agents is for and when a contributor uses it, never what its instructions say, since its own file is the source and changes often.
- Leave out the tools only our own workflow uses, such as the stage maps and the aircraft studies.
- State the rules a newcomer can't guess as plain instructions, such as how names the sim shares are spelled, and that code in the pilot's input path must fail open.
  Don't describe the folder tree, which the repository shows for itself.
- Include nothing from a private study or from decompiled code, and take no position on another developer's license.

## What writing.md doesn't hold here

- **Evidence markers:** a page carries none, since its reader acts on it rather than auditing it.
  A page still states sim behavior only where the record measured it or a vendor documents it, and its `sources` name where.
- **The record's kinds of document, and amendment notes:** a page is rewritten to its current state.
- **Bold:** every label from our apps and the sim's menus is bold wherever it appears, whatever writing.md's one phrase per paragraph says, and nothing is bold for emphasis.
- **Text diagrams:** a diagram is SVG, as [images](#images) says.
- **"Should" as a recommendation:** in a step's check, "you should see" says what the reader expects, and a recommendation says "we recommend".
- **Main clause first:** every sentence that tells the reader to act puts its condition or goal first, wherever it sits: "To hand over the controls, ...".
- **The acronyms every reader knows:** each reader knows different ones, as [words](#words) lists.

## Finishing a page

1. Check every claim against its sources: each label against the app or its screenshots, each behavior against the record, and each command by running it.
   Wrong content costs a reader more than rough prose.
2. If the page is a task, run the `friction-logger` agent on it, which follows the page with only the page and its links, and fix or answer each place it marks.
3. Run the `doc-reviewer` agent on the page, and fix or answer each finding.
4. You're done when prose-lint has nothing to say and the site builds.
