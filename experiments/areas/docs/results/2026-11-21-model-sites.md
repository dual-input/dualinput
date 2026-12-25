# How model docs sites write their pages

Research for Dual Input's docs-writing guide, read 2026-11-21.
These notes cover how single pages are written on seven sites, which patterns transfer to Dual Input, and what a rule in our guide could say.
Site organization is left out, except where a site's choice changes how one page is written.

## Method and how far to trust these notes

We read 45 pages, index pages included, across Stripe, FlyByWire, Tailwind CSS, the Rust Book, the rustc dev guide, Obsidian Help, and Synaptic Simulations' A220 docs, plus one Linear page to choose between Linear and Obsidian and one Fumadocs page on its Markdown output.
Stripe serves its pages to automated readers as raw Markdown, so its notes come from the full page text.
Every other page came through a fetch tool that summarizes the page with a small model, so those notes are a reading of a reading.
Two limits follow from that:

- Visuals are undercounted on pages whose images the text extraction drops, so "no screenshots" on a FlyByWire or Synaptic page means none in the extracted text, not none on the page.
- Typos and broken markup the summaries report may partly be extraction artifacts, such as tab labels run together.

Where a claim matters to a rule below, we checked it with a second, narrower fetch: Obsidian's style guide on lists and screenshots, the rustc dev guide's date-check syntax, the Rust Book's code markers, and Fumadocs' Markdown output for AI readers.

## What our writing.md already covers

These sites confirm several rules `.claude/rules/writing.md` already has, so the notes don't report them as new:

- Lead with the answer, and no Overview or Summary heading.
- Each procedure step is one action, says what you'll see, and puts its condition first.
- Quote error messages exactly, and code runs as shown or is labeled a sketch.
- Headings name the content, in sentence case, and link text names its target.
- Concrete over vague, and never invent a specific.
- Dates as "as of" for facts true only for now.
- Delete an empty template section.
- Plain voice, no exclamation marks, no rhetoric.

writing.md was written for the internal record, whose reader is a developer or agent.
The public docs add readers writing.md doesn't plan for: a pilot arriving from a link in the app, a profile author who has never read `record/`, and a developer whose AI coding agent reads the page for them.
Most of the transferable patterns below serve those three.

## The sites, one by one

### Stripe (docs.stripe.com)

**What it is:** API and product docs for paying developers, plus some no-code guides.

**What it can do that we can't:** a large technical-writing team, its own docs platform (Markdoc), code samples in about eight languages kept working, a two-pane quickstart whose code panel highlights the lines each step adds, and sample code that fills in the signed-in reader's own test keys.
Its readers integrate Stripe as paid work, so they'll read a 3,000-word guide.

**Pages read:**

- [Get started](https://docs.stripe.com/get-started) (getting started).
  A hub of links, each with one sentence saying what you'll do there, grouped by goal (build, common use cases, more resources).
  It routes by the reader's situation, such as a SaaS startup selling subscriptions, not by product name.
- [Accept a payment, Stripe-hosted variant](https://docs.stripe.com/payments/accept-a-payment?payment-ui=checkout&ui=stripe-hosted) (task).
  The bare URL is only an index of seven variants (hosted page, embedded page, Elements, iOS, Android, React Native), each a separate rendering of the page.
  The variant opens with a one-line purpose, a small card rating integration effort (2 out of 5) and customization, and a link to a runnable quickstart.
  Every section heading carries tags for where its code runs, `Client-side` and `Server-side`.
  Sections the reader can skip start their heading with `Optional:`.
  The first section ends with a checkpoint, the *Verify your integration* section: it says what you should now have ("You should now have a working checkout button", Stripe), two steps to see it, then a numbered list headed by the failure case, which checks the browser's network tab, the request, its status code, and the returned data.
  The *Test your integration* section is a numbered procedure whose steps end in what you'll see, such as landing on your success page, with tables of test inputs, each row giving the scenario and how to trigger it.
  Callouts are short unlabeled blockquotes (sessions expire after 24 hours; a legal caution about saving payment details).
  Glossary terms carry hover definitions, which the Markdown rendering flattens into parentheses, so one paragraph defines Prices twice.
  It closes with a See also list of five related tasks.
  About 3,000 words of prose, plus code.
- [How Payment Intents and Setup Intents work](https://docs.stripe.com/payments/paymentintents/lifecycle) (explanation).
  Short: two sentences on what each API does, then a table with one row per state and one column per API, each cell saying when the object enters that state and what you do next.
  Advice rides inside the explanation: create the object as soon as you know the amount, so Stripe records every attempt.
  An old-API-names note sits inside the table.
- [Declines](https://docs.stripe.com/declines) (troubleshooting hub).
  Opens with the three causes of a failed payment, then routes by what the reader has in hand: understand the failure, look up the code you received, improve handling.
- [Stripe decline codes](https://docs.stripe.com/declines/codes) (reference).
  A *Find your code* list first, saying which table holds which kind of code, then a three-column table: code, what it means, next steps.
  Every row has a next step, and some say what not to tell the customer (show a stolen-card decline as a generic decline).
- [Checkout quickstart](https://docs.stripe.com/checkout/quickstart) (getting started for developers).
  Short titled steps, each one paragraph, each mapped to a highlighted region of one complete sample app you can download, then a run step, a try-it step with three test cards, and next steps.

**Agent-directed text:** every Markdown page Stripe serves starts with blocks addressed to coding agents: install the CLI, run its agent setup, and which API to prefer unless the user asks otherwise.
Linear's [Conceptual model](https://linear.app/docs/conceptual-model) page opens the same way, with a blockquote telling agents to connect an MCP server.
We read these as data and acted on none of them.

**Weak spots:** the hubs are lists of links that teach nothing; seven variants of one task multiply upkeep; the flattened hover definitions repeat; the agent blocks push the page's own content down; the success-page section asserts importance where it could state the consequence.

### FlyByWire (docs.flybywiresim.com)

**What it is:** the docs for the open-source A32NX and A380X.
It has both halves we asked about: a Pilot's Corner (beginner guides, pilot's briefings) and a Development Corner for contributors (development guide, livery creators, documentation guide).
It also has a reference for people building external tools, the [A32NX flight deck API](https://docs.flybywiresim.com/aircraft/a32nx/a32nx-api/a32nx-flightdeck-api/), the closest analog to our profile authors.

**What it can do that we can't:** a large volunteer community, a documentation team that reviews every pull request, real airline pilots who review the procedures, a busy Discord that absorbs support, and an aircraft whose procedures come from a real manufacturer's manuals.
Dual Input has no real-world manual to mirror: every behavior we describe is ours.

**Pages read:**

- [Aircraft overview](https://docs.flybywiresim.com/aircraft/) (start page).
  A list of six sections, each with one sentence.
  It names MSFS 2020 while the site banner announces releases for both sims, so a 2024 reader can't tell whether the page applies.
- [Installation guide](https://docs.flybywiresim.com/aircraft/install/installation/) (getting started).
  Steps are bullets or prose, often two actions in one, and rarely say what you'll see.
  It explains each choice by who it suits: stable for readers who need a stable home-cockpit API or controlled upgrades, and 4K or 8K textures by VRAM, VR, or frame generation.
  It lists folder paths per MSFS edition (Store, Steam, boxed).
  The troubleshooting part shows how to find the Community folder through developer mode, but not what to do when the folder is right and the aircraft still doesn't load.
  Warnings are short and blunt, and some use capitals.
- [Preparing the MCDU](https://docs.flybywiresim.com/pilots-corner/a32nx/a32nx-beginner-guide/preparing-mcdu/) (task, part of a gate-to-gate tutorial).
  Opens with its purpose and a sample route, then prerequisites as a list, each linking to the page that gets you there: aircraft powered, ADIRS in NAV, a flight plan, an IFR clearance.
  Steps sit under one heading per MCDU page or field, as imperative bullets naming the key to press, mostly without saying what changes.
  About 17 screenshots of MCDU pages, some highlighted, with file names for alt text and text that points at images by their position on the page.
  The reasons behind steps live in callouts with a different label each time (Disclaimer, Info, Important Info, Wind Requests, Flex Temp), plus collapsible version notes.
  It ends with a link forward to the next phase.
  About 4,000 words, including a large struck-through block left on the page.
- [A32NX Beginner's Guide overview](https://docs.flybywiresim.com/pilots-corner/a32nx/a32nx-beginner-guide/overview/) (tutorial index).
  Ten phases in flight order, a simulation-only disclaimer, and an accuracy claim: each page was "reviewed by an A320 type rated pilot" (FlyByWire).
- [A32NX flight deck API](https://docs.flybywiresim.com/aircraft/a32nx/a32nx-api/a32nx-flightdeck-api/) (reference for tool builders).
  Grouped by cockpit panel, in roughly the order a cold-and-dark start visits them, each panel linking to its pilot page.
  Every table has the same columns: function (the control's label), API usage (variable or event), values, read/write, type (custom L-var, SimConnect variable or event, H-event), and remark.
  Remarks carry the warnings an author needs: deprecated, removed, a momentary button the tool must reset to 0, an action that can't be undone without restarting the flight.
  It says nothing about how a tool connects to the sim, and it opens by admitting the table may lag development.
- [Support guide](https://docs.flybywiresim.com/aircraft/support/) (troubleshooting).
  An escalation ladder from cheap checks to expensive ones: known issues, reproduce it, try another aircraft, empty the Community folder, clean reinstall, turn off third-party tools, and only then report.
  The report section lists what to collect and where each file lives, with paths per MSFS version and store.
  It specifies a useful cockpit screenshot: the camera position, the tool, the resolution, and what must be in frame (every screen and the FCU).
  Its tone is stern: capitals, pleading emphasis, and a warning that thin reports may be closed unanswered.
- [Reported known issues](https://docs.flybywiresim.com/aircraft/support/known-issues/) (troubleshooting).
  A STOP gate, then mostly links out; one on-page issue states a required step without its symptom.
- [Development Corner](https://docs.flybywiresim.com/dev-corner/) and its [documentation guide](https://docs.flybywiresim.com/dev-corner/documentation-guide/writing-documentation/) (contributors).
  The contributor half covers process (fork, draft pull request, review by the docs team) and Markdown tooling, not how the code works.
  Its writing rules are about mechanics: PNG at display size under about 100 kB, annotate where it helps, draft headings first, ICAO Annex 5 units with a non-breaking space between number and unit.
  On voice it says only to write for the page's audience, and it says nothing on callout types or alt text, and the pages show it.

**Weak spots:** callouts with no fixed meaning; screenshots with file-name alt text; struck-through and stub text published; MSFS 2020 framing on pages a 2024 pilot reads; terms such as ADIRS, ZFWCG, and FOB never expanded on the page that uses them; a stern support tone.

### Tailwind CSS (tailwindcss.com/docs)

**What it is:** docs for a CSS framework, for web developers.

**What it can do that we can't:** its output is HTML, so every example can render live beside its code at no cost.
It was selling a contested approach, which is why its concept pages argue.

**Pages read:**

- [Installation using Vite](https://tailwindcss.com/docs/installation/using-vite) (getting started).
  Six numbered steps with short titles, one instruction and one labeled code block each (Terminal, `vite.config.ts`, CSS, HTML).
  No prerequisites, no version named although the syntax works only in v4, no "what you'll see" at the end, and a file the last step links that no step created.
  Its only help for failure is a closing paragraph linking to framework guides.
  About 300 words.
- [Styling with utility classes](https://tailwindcss.com/docs/styling-with-utility-classes) (explanation).
  The first sentence states the idea and shows a rendered card with its markup.
  It names the reader's objection as a heading, a question asking whether this is inline styles, and answers with three concrete differences.
  Each subsection follows one shape: a one-line claim, a rendered demo, the HTML, sometimes the generated CSS, then a link to the reference.
  It ranks remedies for duplication in order of preference.
  About 2,000 words.
- [Padding](https://tailwindcss.com/docs/padding) (reference).
  A one-line description, a class-to-CSS table, then examples (basic, one side, horizontal, vertical, logical properties, custom value, responsive), then theme customization.
  Each example is one sentence, a demo, and the code, and the shape repeats across utility pages.
  About 400 words of prose.
- [Detecting classes in source files](https://tailwindcss.com/docs/detecting-classes-in-source-files) (how it works, with failure cases).
  States the mechanism in prose (source files are scanned as plain text), then shows wrong and right usage stacked: a caption, "Don't construct class names dynamically" (Tailwind), the code, the consequence, then the fix under a caption telling you always to write class names in full.
  The examples escalate from a template string to a lookup map.
  It never lists what the scanner matches, and it overclaims, promising correct output every time.
- [Upgrade guide](https://tailwindcss.com/docs/upgrade-guide) (migration).
  Browser requirements first, an automated upgrade tool next, then one heading per breaking change with what changed, why, before and after code, and the replacement, plus tables for bulk renames.
  It doesn't mark which changes hit every project and which hit few.

**Weak spots:** the install page has no success check and no prerequisites; promotional phrases on the install page; no troubleshooting page at all.

### The Rust Book (doc.rust-lang.org/book) and the rustc dev guide (rustc-dev-guide.rust-lang.org)

**What they are:** a learning path read in order, and a contributors' guide to the compiler's internals.

**What they can do that we can't:** the Book had years of authorship and a print edition with professional editing (No Starch Press), and its readers commit to a book-length sequence.
Its central teaching device, showing real compiler errors, works because rustc's messages were designed to be read.
The dev guide's readers are expert programmers, and it links into generated API docs for a large codebase.

**Rust Book pages read:**

- [Introduction](https://doc.rust-lang.org/book/ch00-00-introduction.html).
  Says who the book is for (people who've programmed in some language) and sends complete beginners elsewhere.
  Splits chapters into concept chapters and project chapters.
  Defines three icons on code listings: one for code that doesn't compile ("This code does not compile!", the Rust Book), one for code that panics, and one for code that runs but misbehaves.
- [Installation](https://doc.rust-lang.org/book/ch01-01-installation.html) (getting started).
  One command per platform, the success line you'll see, a version check with a placeholder for the output, and a troubleshooting section that checks the version, says what success looks like, and gives per-shell commands to inspect PATH.
  It shows how to look at PATH but not how to fix it, and the Windows section sends readers off-site.
  A short section explains the command-line notation the whole book uses.
  About 850 words.
- [Programming a guessing game](https://doc.rust-lang.org/book/ch02-00-guessing-game-tutorial.html) (tutorial).
  Builds one program in increments, running it after most of them with the full terminal transcript.
  Shows a warning and a type-mismatch error on purpose, explains each, then fixes it.
  Defers concepts with enough to continue and a pointer: the one fact you need now about references, then the chapter that covers them.
  Repeats the whole file at each step with snipped regions, which buries the lines that changed.
  About 4,000 words.
- [What is ownership?](https://doc.rust-lang.org/book/ch04-01-what-is-ownership.html) (explanation).
  The first sentence defines ownership.
  One running example (`s1` and `s2`) changes one thing at a time, so the reader watches one new behavior per step.
  Five captioned memory figures with alt text that describes the layout, including one of the approach Rust rejects.
  Margin comments narrate when each variable comes into and goes out of scope.
  The failing code and its real error appear after the prose has predicted it.
  A 650-word stack-and-heap section comes before the rules themselves.
  About 3,000 words.

**rustc dev guide pages read:**

- [Getting started](https://rustc-dev-guide.rust-lang.org/getting-started.html) (contributors).
  Mostly a router; sets no expectations for build time, disk, or review time; publishes an empty placeholder section.
- [Overview of the compiler](https://rustc-dev-guide.rust-lang.org/overview.html) (internals explanation).
  Walks the pipeline in order, a few sentences per stage, each component linked to its API docs or source, then defers detail to its own chapter.
  Dates one time-sensitive claim with "as of" and a month.
  No diagram and no running example through the stages.
- [How to build and run the compiler](https://rustc-dev-guide.rust-lang.org/building/how-to-build-and-run.html) (task).
  Quotes the exact PowerShell execution-policy error and its fix, but gives two disk-space figures that disagree (10 to 15 GB, and about 100 GB) and sample output from a release years old.
- [Contributing to the guide](https://rustc-dev-guide.rust-lang.org/contributing-to-guide.html) (its writing rules).
  A time-sensitive claim carries a marker, `<!-- date-check --> Jul 2026` when the date shows or `<!-- date-check: Jul 2026 -->` when it doesn't, and a CI workflow reports every marker older than 6 months each month.
  The writer must give a reason the claim may go stale.
  Semantic line breaks (one sentence per line), sentence-case titles, and relative `.md` links enforced in CI.

**Weak spots:** the Book's warmth runs to exclamations and stretched analogies; its full-file listings hide changes; the dev guide's stale figures and placeholders show what happens to an internals guide without date markers on every claim.

### Obsidian Help (obsidian.md/help)

**Why Obsidian over Linear:** Linear's [Conceptual model](https://linear.app/docs/conceptual-model) is about 900 words of definitions with one screenshot, no examples, and an agent-directed preamble, and its lines often say little ("projects help teams track progress").
Obsidian's help is written for everyday users on desktop and mobile, its source is open with community contributors, and it publishes a [style guide](https://obsidian.md/help/Contributing+to+Obsidian/Style+guide), which makes it closer to our situation.

**What it can do that we can't:** a small paid team that owns the app's own UI text, so it can push explanation into the app; translations by volunteers.
Its readers are on one machine; ours are two pilots on two PCs.

**Pages read:**

- [Style guide](https://obsidian.md/help/Contributing+to+Obsidian/Style+guide) (its writing rules).
  Fixed interaction words: *select* for click and tap, *tap* only for touch, *perform* for commands.
  UI labels in bold, menu paths with an arrow (**Settings → Community plugins**), and a key named before its character in parentheses.
  Shortcuts written without spaces (`Ctrl+Z`), with both OS forms where they differ.
  Desktop and mobile get separate subheadings only when the steps differ much; otherwise an inline note.
  A setting goes in Help only when it needs depth, is often misused or asked about, or changes the experience a lot; otherwise the app's own text describes it.
  Realistic examples over placeholders.
  Images only when they clarify the text; for a modal, "the image should show the entire Obsidian application window" (Obsidian); large images in a folded callout.
  Four callout types, each with a fixed meaning and default fold state: tip (collapsed), info (open), warning (open, never collapsed, for risks such as data loss), and example (collapsed).
  Every page has a description of 150 characters or fewer.
  Link a term once per page, only when the target adds context.
- [How Obsidian stores data](https://obsidian.md/help/data-storage) (explanation).
  The first sentence says where notes live and in what format; then what's in the settings folder, what lives globally, paths per OS, and four short callouts placed beside the text they qualify.
  About 600 words.
- [Create a vault](https://obsidian.md/help/Getting+started/Create+a+vault) (getting started).
  About 150 words, two numbered procedures with bold UI labels, nothing on what you'll see, and a step that uses *click*, which its own style guide rules out.
- [Set up Obsidian Sync](https://obsidian.md/help/sync/setup) (task).
  Opens with a purpose line and a three-item routing list: first-time setup, adding a device, changing settings.
  Prerequisites as a list, each item linking to how to meet it.
  Numbered steps with bold labels and arrow paths, some ending in the button you'll see next.
  Ends with next steps.
- [Troubleshoot Obsidian Sync](https://obsidian.md/help/sync/troubleshoot) (troubleshooting).
  Headings are symptoms in the user's words, such as a note deleted right after creating it on two devices, each followed by its cause and fix.
  A conceptual section explains how conflicts resolve, by file type.
  No escalation path: it never says what to do when the fix fails, or what to send support.
- [Basic formatting syntax](https://obsidian.md/help/syntax) (reference).
  Each element is the raw Markdown, then the rendered result, with one or two sentences of explanation.

**Weak spots:** pages drift from the style guide; the troubleshooting page dead-ends; some escaping examples are unreadable.

### Synaptic Simulations A220 (docs.synapticsim.com)

**What it is:** the docs site for a commercial MSFS airliner, built on Fumadocs, which the user liked the look of.

**What it can do that we can't:** a paying customer base and a Discord and email support channel; it hands tutorials to a community YouTube playlist and a community PDF flight guide, so the site carries only setup and reference.

**Pages read:**

- [Troubleshooting](https://docs.synapticsim.com/ref/troubleshooting).
  A one-line opener, then one symptom heading (screens black on first load), its cause in one sentence (the systems WASM module isn't running), and fixes as bold paragraphs in order of cost: remove mods, restart the flight, check that `systems.wasm` is in the package.
  It ends with Discord and email, and what to have ready (the email the reader registered with, so staff can find logs).
  About 400 words; terms such as WASM module go unexplained.
- [Synaptic Toolbox](https://docs.synapticsim.com/pilots/toolbox) (setup).
  A one-line definition, a light-mode and a dark-mode screenshot side by side with descriptive alt text, a download button, and a table of file locations.
  A note that the log is cleared each time the Toolbox starts sits in plain text where a reader will miss it.
  No prerequisites or "what you'll see".
- [SimVars](https://docs.synapticsim.com/pilots/simvars) and [Inputs](https://docs.synapticsim.com/pilots/inputs) (reference for tool builders).
  Grouped by aircraft system; rows give name, unit or type, and a fragment of description.
  Read/write isn't a column, ranges sit in prose or nowhere, near-duplicate events come with no word on which to use, and several hundred rows repeat stock phrases.
  Neither page says how to use the variables from a tool.
- [Livery configuration](https://docs.synapticsim.com/liveries/config) (author's task).
  A callout scoping the page to MSFS 2024 comes before anything else.
  One complete example config, then only the value the author must change; no key-by-key reference, no defaults, no error behavior, and an example XML with snipped regions that can't be used as shown.
  One file format is "coming soon".

**What this means for us:** the look the user liked comes from Fumadocs' default theme, not from the writing.
Synaptic's pages are terse and start without preamble, which works, but they leave out the contract a tool builder or author needs.

### Fumadocs, where it changes how a page is written

Fumadocs serves each page as Markdown at `<page>.md`, plus `llms.txt` and `llms-full.txt`, and by default MDX components appear in that Markdown as JSX ([Fumadocs, AI and LLMs](https://fumadocs.dev/docs/integrations/llms)).
So a developer's coding agent reads our tabs, callouts, and steps as raw component syntax unless we render them, and content that lives only in an image, a hover, or a hidden tab may not reach it.
The FlyByWire install page shows the same failure in a human-facing extraction, where its tab labels run together into one string.

## Patterns

Each pattern gives what it is, the pages that show it, whether it transfers, and what our guide could say.

### P1. Every stage of a task ends in a checkpoint with a failure branch

- **Pattern:** after the steps that build something, the page says what the reader now has, how to see it, and what to check, in order, when they don't see it.
- **Pages:** Stripe's [Accept a payment](https://docs.stripe.com/payments/accept-a-payment?payment-ui=checkout&ui=stripe-hosted) (its verify section, then the failure list); the Rust Book's [Installation](https://doc.rust-lang.org/book/ch01-01-installation.html) troubleshooting; the Rust Book's [guessing game](https://doc.rust-lang.org/book/ch02-00-guessing-game-tutorial.html) running the program after each increment.
  Tailwind's [Vite install](https://tailwindcss.com/docs/installation/using-vite) shows the cost of leaving it out: no step confirms the install worked.
- **Transfers:** yes.
  writing.md already makes each step say what you'll see; the new part is the failure branch at the end of a stage, which a pilot connecting to a crewmate needs most, because a session that doesn't connect has several causes on two PCs.
- **Rule:** "End each stage of a task with a checkpoint: what you have now, how to see it on each PC, and, under a line starting 'If you don't see it', the checks in order from cheapest to most expensive."

### P2. Name which pilot, or which PC, does each step

- **Pattern:** each section of a task is tagged with where its work happens.
- **Pages:** Stripe's `Client-side` and `Server-side` tags on every section heading of [Accept a payment](https://docs.stripe.com/payments/accept-a-payment?payment-ui=checkout&ui=stripe-hosted).
- **Transfers:** with changes.
  Stripe's two places map to our two pilots, and a step that one pilot does while the other waits is the commonest way a two-person procedure goes wrong.
  writing.md's "name who does it" covers sentences about components, not the reader's steps.
- **Rule:** "In a task both pilots take part in, say at the start of each step or section which pilot does it, by role, and what the other pilot sees meanwhile."

### P3. A reference entry gives the whole contract, including what to do

- **Pattern:** each row of a reference table carries every field the reader needs to act, including the next step or the consequence of getting it wrong.
- **Pages:** Stripe's [decline codes](https://docs.stripe.com/declines/codes) (code, meaning, next steps, on every row); FlyByWire's [flight deck API](https://docs.flybywiresim.com/aircraft/a32nx/a32nx-api/a32nx-flightdeck-api/) (function, variable, values, read/write, type, remark with reset and irreversibility warnings).
  Synaptic's [SimVars](https://docs.synapticsim.com/pilots/simvars) and [livery config](https://docs.synapticsim.com/liveries/config) show the failure: no read/write, no ranges, no defaults, no error behavior.
- **Transfers:** yes, for the profile format and any setting or message reference.
- **Rule:** "A reference entry for a profile key gives its type, whether it's required, its default, a realistic example, and what Dual Input does when the value is missing or wrong, with the exact message the author sees.
  An entry for an error message gives what caused it and what the reader does next."

### P4. Show the failure on purpose, marked, with the real output

- **Pattern:** a tutorial or explanation shows code that fails, marks it as failing, shows the exact output, then fixes it.
- **Pages:** the Rust Book's [Introduction](https://doc.rust-lang.org/book/ch00-00-introduction.html) (three markers for code that doesn't compile, panics, or misbehaves), its [ownership chapter](https://doc.rust-lang.org/book/ch04-01-what-is-ownership.html) and [guessing game](https://doc.rust-lang.org/book/ch02-00-guessing-game-tutorial.html) (real errors after the prose predicts them); Tailwind's [Detecting classes](https://tailwindcss.com/docs/detecting-classes-in-source-files) (a Don't caption, the code, the consequence, then the Always version).
- **Transfers:** with changes.
  It works for the Book because rustc's messages are good enough to teach from.
  For profile authors it works only where our validator or the core's log gives a message worth showing, and every shown message must be copied from a real run (writing.md's "quote exactly").
  A pilot page can use the same move with what the pilot sees, such as a switch that springs back.
- **Rule:** "When authors commonly get something wrong, show the wrong version under a caption saying it fails, the exact message or behavior it produces, and then the fix.
  Mark failing examples the same way on every page, so a reader who copies from the middle of a page can tell."

### P5. Troubleshooting starts from what the reader has in hand

- **Pattern:** entries are headed by the symptom in the reader's words, or by the exact message, then give the cause and the fix, ordered cheapest first, and end with what to collect when nothing worked.
- **Pages:** Obsidian's [Troubleshoot Obsidian Sync](https://obsidian.md/help/sync/troubleshoot) (symptom headings, cause then fix); Synaptic's [Troubleshooting](https://docs.synapticsim.com/ref/troubleshooting) (one symptom, one cause, fixes by cost, then support and what to have ready); FlyByWire's [Support guide](https://docs.flybywiresim.com/aircraft/support/) (escalation ladder, the files to collect with their paths, a spec for a useful screenshot); Stripe's [Declines](https://docs.stripe.com/declines) and [decline codes](https://docs.stripe.com/declines/codes) (look up by the code you received).
  Obsidian's page shows the gap: no path when the fix fails.
- **Transfers:** yes.
  Our recording and log files make the last step concrete: the page can say which files to send and where they are.
- **Rule:** "Head each troubleshooting entry with the symptom as the pilot would describe it, or the exact message.
  Give the cause in one sentence, then the fixes from cheapest to most expensive.
  End every troubleshooting page with what to send us when nothing worked: which files, where they are, and what a useful screenshot shows."

### P6. Prerequisites as links, and a routing line on long tasks

- **Pattern:** a task lists what must already be true, each item linking to how to make it true, and a long task opens by sending each reader to their part.
- **Pages:** Obsidian's [Set up Obsidian Sync](https://obsidian.md/help/sync/setup) (a three-item routing list, then linked prerequisites); FlyByWire's [Preparing the MCDU](https://docs.flybywiresim.com/pilots-corner/a32nx/a32nx-beginner-guide/preparing-mcdu/) (prerequisites that link back to the pages that get you there).
  Tailwind's install page and Synaptic's Toolbox page state none, and their readers find out mid-task.
- **Transfers:** yes.
  A crewmate who joined from a friend's link lands on a task without the setup behind it.
- **Rule:** "Open a task with what must already be true, as a list, each item linking to the page that makes it true.
  If the page serves readers at different points, such as first setup and adding a second PC, open with one line per reader saying which section is theirs."

### P7. Fixed words and notation for the interface

- **Pattern:** the site fixes the verb for each interaction, the notation for menu paths and keys, and when platforms get their own section.
- **Pages:** Obsidian's [style guide](https://obsidian.md/help/Contributing+to+Obsidian/Style+guide); FlyByWire's [MCDU page](https://docs.flybywiresim.com/pilots-corner/a32nx/a32nx-beginner-guide/preparing-mcdu/) shows the failure, mixing press, using, and select for the same action.
- **Transfers:** with changes.
  We have three interfaces, not one: Dual Input's app, MSFS's menus, and the cockpit's controls, and an agent drafting pages will mix their vocabularies unless the guide fixes them.
- **Rule:** "Bold a label in Dual Input's app or in MSFS's menus exactly as it's spelled there, and write a path with arrows: **Settings → Controls**.
  Name a cockpit control as it's labeled on the panel.
  Write keys as they're printed, such as `Page Down`, and shortcuts with no spaces, such as `Ctrl+Z`.
  Use one verb per interaction, fixed in the guide's word list."
  (The menu path is a placeholder, not a real Dual Input path.)

### P8. Write so the page reads when flattened to text

- **Pattern:** content survives being read without its components, images, or hovers.
- **Pages:** Stripe's Markdown pages flatten hover definitions into repeated parentheses ([Accept a payment](https://docs.stripe.com/payments/accept-a-payment?payment-ui=checkout&ui=stripe-hosted)); FlyByWire's [install guide](https://docs.flybywiresim.com/aircraft/install/installation/) loses its tab labels; FlyByWire's MCDU page uses file names as alt text and points at images by position; the Rust Book's [ownership figures](https://doc.rust-lang.org/book/ch04-01-what-is-ownership.html) have captions and alt text that describe the layout.
  Fumadocs serves every page as Markdown with components as JSX ([Fumadocs, AI and LLMs](https://fumadocs.dev/docs/integrations/llms)).
- **Transfers:** yes, and more for us than for most sites, because our developer readers include people working through an AI coding agent, which reads the Markdown, not the rendered page.
- **Rule:** "Every fact a step needs is in the text.
  A screenshot repeats what the text says and shows where on screen; its alt text says what it shows; nothing refers to an image by position.
  Content inside tabs or a collapsed block reads in order when flattened, and starts with its own label."

### P9. Explanations run one example and put the rules before the background

- **Pattern:** a page explaining a mechanism states the rule first, then walks one running example that changes one thing at a time, with a state table or figure where state matters.
- **Pages:** the Rust Book's [ownership chapter](https://doc.rust-lang.org/book/ch04-01-what-is-ownership.html) (`s1` and `s2` throughout, captioned figures, margin comments); Stripe's [Intents lifecycle](https://docs.stripe.com/payments/paymentintents/lifecycle) (one row per state, saying when it's entered and what you do).
  The Book's own weak spot is the 650-word stack-and-heap aside before the rules.
  The rustc dev guide's [overview](https://rustc-dev-guide.rust-lang.org/overview.html) has no running example, and its pipeline is harder to hold.
- **Transfers:** yes.
  writing.md's "show the mechanism" asks for the concrete case in a sentence; this extends it to a page: one control, such as a flap lever, followed from one pilot's hand to the other's cockpit through every section.
- **Rule:** "An explanation states its rule in the first paragraph, then follows one running example through the page, changing one thing per section.
  Where the mechanism has states, give a table with one row per state: what puts it there, what the pilot sees, and what happens next."

### P10. Defer with enough to continue

- **Pattern:** when a page touches a concept it doesn't teach, it gives the one fact needed now and links to where it's covered.
- **Pages:** the Rust Book's [guessing game](https://doc.rust-lang.org/book/ch02-00-guessing-game-tutorial.html); the rustc dev guide's [overview](https://rustc-dev-guide.rust-lang.org/overview.html) (a few sentences per stage, then the chapter).
  Synaptic's pages use WASM module and EFB with neither the fact nor the link.
- **Transfers:** yes, for profile authors who want to read deeper.
- **Rule:** "When a page needs a concept another page explains, give the one fact this page needs in a sentence, then link the page that explains it."

### P11. Mark the skippable part in its heading

- **Pattern:** sections the reader may skip start their heading with Optional.
- **Pages:** Stripe's [Accept a payment](https://docs.stripe.com/payments/accept-a-payment?payment-ui=checkout&ui=stripe-hosted).
- **Transfers:** yes, cheaply.
  A first-time pilot can't tell which parts of a setup page they can leave for later.
- **Rule:** "Start the heading of a section the reader can skip with 'Optional:', and put those sections after the required ones."

### P12. A small set of callouts, each with one meaning

- **Pattern:** a fixed list of callout types, each for one purpose, with a fixed open or collapsed state.
- **Pages:** Obsidian's [style guide](https://obsidian.md/help/Contributing+to+Obsidian/Style+guide) (tip, info, warning never collapsed, example); FlyByWire's [MCDU page](https://docs.flybywiresim.com/pilots-corner/a32nx/a32nx-beginner-guide/preparing-mcdu/) shows the failure, with six labels for the same kind of note.
- **Transfers:** with changes.
  writing.md allows callouts only for amendments and costly warnings, which suits the record; public pages also need a place for a reason the pilot can skip, and a way to keep a warning from being skimmed past.
  Fumadocs' callout types would set the names (unverified which types our version ships).
- **Rule:** "Use three callouts: a warning, only where ignoring it costs the pilot something, such as a lost flight; a note for context the step doesn't need; and a collapsed example.
  A warning is never collapsed, and it comes before the step it qualifies."

### P13. Machine-findable dates on claims that will go stale

- **Pattern:** a time-sensitive claim carries a marker a script can find, and a scheduled job lists the old ones.
- **Pages:** the rustc dev guide's [contributing to the guide](https://rustc-dev-guide.rust-lang.org/contributing-to-guide.html) (date-check markers, a monthly CI report of markers older than 6 months); its [build page](https://rustc-dev-guide.rust-lang.org/building/how-to-build-and-run.html) shows what unmarked claims become (two disk figures, output from an old release).
  FlyByWire's MSFS 2020 framing on pages read by 2024 pilots is the same failure.
- **Transfers:** with changes.
  writing.md already asks for "as of" dates; the marker and the report are a mechanism, so they face the simplicity rule.
  Public docs make MSFS claims that a sim update can break (menu paths, folder paths), and nobody rereads a page that isn't failing.
- **Rule:** "Mark a claim that a sim or app update can make false with an 'as of' date in a form prose-lint can find."
  Whether a scheduled report is worth its upkeep is a call for the user.

### P14. Document a setting only when the app can't say it

- **Pattern:** the app's own text describes a setting, and the docs cover only the settings that need depth, are often misused, or change the experience a lot.
- **Pages:** Obsidian's [style guide](https://obsidian.md/help/Contributing+to+Obsidian/Style+guide).
- **Transfers:** yes, with a cost: it pushes text into the app, which is design work the apps' stage owns.
  It keeps the docs from becoming a second copy of the app's labels, which writing.md's "write a value down once" asks for.
- **Rule:** "Don't give a setting its own docs entry when the app's text beside it says what it does.
  Give it one when it needs a reason, is often set wrong, or changes how the session flies."

### P15. One audience line, and send others elsewhere

- **Pattern:** a page or a path says who it's for, what it assumes, and where readers it doesn't serve should go.
- **Pages:** the Rust Book's [Introduction](https://doc.rust-lang.org/book/ch00-00-introduction.html) (programmers; beginners sent elsewhere); FlyByWire's [Development Corner](https://docs.flybywiresim.com/dev-corner/) says whom it's for but not what they need.
- **Transfers:** with changes.
  Our developer pages serve both programmers and people working through an AI agent, and the line should tell the second group what they need: the agent, the repository, and what to ask it to read first.
- **Rule:** "Open a guide for developers or profile authors with who it's for, what it assumes they have, and where a reader without that should start."

### P16. Show only the lines that changed

- **Pattern:** a tutorial that grows one file shows each step's change against the file, not the whole file again.
- **Pages:** Stripe's [quickstart](https://docs.stripe.com/checkout/quickstart) (each step highlights its region of one full, downloadable sample); the Rust Book's [guessing game](https://doc.rust-lang.org/book/ch02-00-guessing-game-tutorial.html) shows the cost of the opposite, full files with snipped regions.
- **Transfers:** yes, for profile tutorials, since a profile grows one YAML file and one JavaScript file at a time.
  Fumadocs' code blocks use Shiki, which can mark added and highlighted lines (unverified for our setup).
- **Rule:** "In a tutorial that grows a file, show the full file once, then mark only the added or changed lines at each step, and link a copy of the finished file."

## Patterns we'd discard

- **Instructions to AI agents inside human pages** (Stripe on every Markdown page, Linear's [Conceptual model](https://linear.app/docs/conceptual-model)).
  They push the page's content down, read oddly to people, and have the shape of a prompt injection, which a careful agent will set aside.
  Our readers' agents are better served by the same plain page, written to P8, and, if we want one, a separate page written for agents.
- **One page per variant behind selectors** (Stripe's seven renderings of Accept a payment).
  It multiplies upkeep for a team of Stripe's size, and we support one sim on one OS.
  Our variants are small, such as Steam and Microsoft Store folder paths, and fit inline.
- **Live demos beside every example** (Tailwind).
  Their output is HTML that renders in the page; ours is a cockpit in a sim on two PCs.
- **An argumentative, exclamatory voice** (Tailwind's reassurance asides, the Rust Book's cheers).
  It worked for Tailwind because it was selling a contested approach, and for the Book because a learner reads 500 pages.
  writing.md's plain voice holds; a pilot gets reassurance from a fact, such as what can't go wrong.
- **A screenshot for every screen** (FlyByWire's 17 on one page).
  Every UI change stales them, and a sim screenshot costs a sim session; FlyByWire's file-name alt text and position references show how they rot.
- **Credentials as accuracy** (FlyByWire's type-rated review line).
  We have no real-world manual; our evidence is measurement, and whether public pages show it is an open question below.
- **Gatekeeping tone** (FlyByWire's STOP gate, capitals, and the threat to close thin reports).
  P5's "what to send us" gets better reports without it.
- **Stubs and struck text** (Synaptic's "coming soon" format, the rustc dev guide's empty placeholder, FlyByWire's struck-through block).
  writing.md already says to delete an empty section; these confirm it.

## Where the sites do badly

- **Prerequisites missing:** Tailwind's Vite install, Synaptic's Toolbox, the rustc dev guide's getting started (no disk, time, or review expectations).
- **No success check:** Tailwind's Vite install, Obsidian's Create a vault.
- **Dead-end troubleshooting:** Obsidian's Sync troubleshooting (no next step when a fix fails), FlyByWire's install troubleshooting (nothing for a reader whose folder is right and whose aircraft still doesn't load).
- **Stale figures:** the rustc dev guide's two disk-space numbers, FlyByWire's 2020 framing.
- **Reference without the contract:** Synaptic's SimVars and Inputs.
- **Guide and pages drift apart:** Obsidian's Create a vault uses *click*; FlyByWire's pages show every gap its guide leaves.
  The rustc dev guide is the only one of the three that checks its rules in CI.
  We already lint mechanical rules with prose-lint, which is the rustc dev guide's model.

## Where two sites do opposite things and both seem to work

| Question | One side | The other side | Why both work | What it suggests for us |
| --- | --- | --- | --- | --- |
| How many callouts | Obsidian: four types, used often | Tailwind: none; captions on Don't and Always examples do the job | Obsidian's readers skim tasks; Tailwind's pages are short and example-led | A few, each with one meaning (P12) |
| How many screenshots | FlyByWire: one per MCDU page | Tailwind: none; Obsidian: only where text can't say it | FlyByWire's reader copies a screen; Tailwind's output is the page | Only where the reader must find something on screen |
| Voice | Rust Book and Tailwind: warm, opinionated | Stripe, Obsidian, Synaptic: neutral | Long learning path or a contested idea, against task readers in a hurry | Neutral; writing.md already decides it |
| Variants | Stripe: a page per variant | Obsidian: inline notes, a subheading only when steps differ much | Stripe has seven real integrations; Obsidian has two platforms | Inline, as Obsidian does |
| Tutorial code | Rust Book: the whole file each time | Stripe: highlighted region of one full sample; Tailwind: complete small snippets | The Book is offline and printable; Stripe's sample is downloadable | Full file once, changed lines after (P16) |
| A reader's doubt | Tailwind: names the objection as a question heading | writing.md: no question headings, no arguing with doubts nobody raised | Tailwind's readers did raise it | Answer a doubt pilots raise, in a statement heading |
| Prerequisites | Obsidian and FlyByWire: a list | Rust Book: inline sentences | The Book has one prerequisite; Sync setup has four | A list once there are two or more (P6) |
| Troubleshooting shape | FlyByWire: one escalation ladder | Obsidian and Synaptic: an entry per symptom | One aircraft-wide ladder suits an aircraft that won't load at all; symptoms suit specific faults | Both: entries per symptom, and a ladder that closes the page (P5) |

## Open questions for the guide

- **Evidence on public pages:** writing.md asks every MSFS claim to say where it came from, which suits the record.
  None of these sites cites sources on its pages, and a pilot reading setup steps doesn't want them.
  The guide needs to say whether public pages carry evidence markers, or whether each public claim links to the record.
- **Definitions for readers who arrive mid-page:** writing.md defines a term at its first use in each document, and Obsidian links a term once per page, but a pilot arriving at a section from the app misses both.
  Stripe's hover definitions solve it and flatten badly (P8).
  A glossary page linked at first use in each section may be the middle path.
- **Which PC a path lives on:** P2 covers steps; folder paths and logs also differ between the two pilots' PCs only when their installs differ, and the guide should say how to write a path that holds on both.
