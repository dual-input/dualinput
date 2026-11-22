# Flying together: the briefs for writing, cutting, and checking

This round writes the pilots' Flying together pages afresh, to test what the user's read-through of Getting started changed in the guide, the outline, and the process ([log](../log.md#2026-11-23-two-thirds-of-the-users-fixes-to-getting-started-could-move-ahead-of-the-users-reading)).
Each of the five pages goes through three fresh agents in turn: a writer, a cutter, and a checker.
Each one works on `record/areas/docs/results/2026-11-23-flying-together/<page>.mdx`, and a commit after each pass lets git show what the pass did.
The pages then replace the batch's drafts in `docs/pilots/`, and the user reads them.

The log's rule is that a round rewrites the same pages, so a difference comes from the guide rather than the topic.
This round breaks it: the guide's new examples come from Getting started's pages, so rewriting those would test whether a writer repeats the examples.

The pages are Handing over control (`handing-over-control`), What syncs (`what-syncs`), Crewmate figures (`crewmate-figures`), Sharing AI traffic (`sharing-ai-traffic`), and Sharing ATC audio (`sharing-atc-audio`).

## The writer

Each writer's prompt names its page, its file, and its entry in [the pilots' outline](../pilots-outline.md), and then points it at this section.

### Read first

- .claude/rules/docs-writing.md, the docs' writing guide, and .claude/rules/writing.md, which it overrides where they differ.
  Claude Code loads the guide only for a file in docs/, and you're writing in record/, so read it yourself.
- docs/glossary.yaml for `<Term>`, docs/ui.yaml for `<Ui>`, and docs/screenshots/README.md with the scenes beside it, for `<Shot>`.
- Your entry in the outline: its Need decides what the page covers, and its Owns says what other pages link to it for.
- Where to look: each item your entry's map gives, in record/areas/docs/results/2026-11-22-inventory-pilots.md, has a Sources line naming the code and the record behind it.
  Read those, and follow the code where the record differs.
  An item's Notes list what the app already shows the pilot and every case its sources hold, so they say where to look, and much of what the page can leave to the app.
  Don't read anything else in record/areas/docs/results/.

### The pilots' pages

A subject belongs to the page that owns it: where yours touches one, say what your reader needs in a line and link there, by its path.
Each page below is followed by what other pages link to it for.

- /pilots, Requirements: what both PCs need to fly together.
- /pilots/supported-aircraft: the supported aircraft, and flying without a profile (`#flying-without-a-profile`).
- /pilots/install-dual-input: installing, the firewall rule, and finding Dual Input in the sim's EFB.
- /pilots/start-a-flight-together: hosting, joining, and spawning into the flight.
- /pilots/preflight: preflight, Go without, the preflight checklist, and the differences between setups.
- /pilots/handing-over-control: taking control, the take-control key, and taking control while the connection is down.
- /pilots/what-syncs: what syncs and what doesn't, a display's lock, and "Couldn't sync".
- /pilots/crewmate-figures: figures, and the Figures tab.
- /pilots/sharing-ai-traffic: sharing traffic, and the counts that say some is missing.
- /pilots/sharing-atc-audio: sharing ATC audio, and where Dual Input plays it.
- /pilots/catching-up: how Dual Input gets a cockpit back in step after a dropped connection, a crash, or a late join.
- /pilots/direct-versus-relay-connections: Direct and Relay, why a connection is relayed, and our relays.
- /pilots/what-dual-input-runs-on-your-pc: the tray app, the Dual Input service, the Windows helper, our package in the Community folder, and what Dual Input keeps on disk.
- /pilots/update-or-remove-dual-input: updates, uninstalling, and repairing.
- /pilots/common-issues: problems that show no banner message, and the header's warnings.
- /pilots/notifications: the banner's messages that need explaining.
- /pilots/send-a-bug-report: sending a run's `log.txt`, and our Discord.
- /pilots/known-limits: Dual Input's limits, a line each.

### Rules

- Write only your page's file, a new one, and don't read anything in docs/pilots/, which holds an earlier draft of your page and the pages around it.
- Don't edit docs/glossary.yaml or docs/ui.yaml: if the page needs an entry either lacks, use the component anyway and give the entry in your report.
- Don't run the dev server or the site's build, don't commit, and don't start subagents.
  prose-lint runs on each edit by itself; fix what it reports.
- Never read `../dualinput-private` or anything from decompiled code.
- Search with Grep and Glob. Never run `find /` in Git Bash, which crashes this machine.

When you're done, report in under 150 words: the file's path; each glossary or ui.yaml entry the page needs; anything the sources didn't settle; and any place the record and the code disagree.

## The cutter

Each cutter's prompt names its page's file, and then points it at this section.

You cut one of Dual Input's pages for pilots down to what its reader needs.
Read .claude/rules/docs-writing.md and .claude/rules/writing.md, then the page.
Its front matter's `reader`, `level`, and `need` say who you are: a simmer who came to the page with that need, from a search or a link in the app, often in the middle of a flight.

Go through the page a sentence at a time, and ask whether that reader would miss the sentence if it went.
These went from Getting started's pages when the user read them, so a reader doesn't miss their like:

- what the app in front of the reader already says, such as a request on the screen to avoid cockpit interactions;
- what any app teaches, such as how a Ready button, a countdown, or a list of warnings works;
- a rare case the reader can't act on, such as a package that holds several aircraft;
- how Dual Input works inside, where the reader needed only what happens;
- what another page owns, beyond a line and the link;
- what the title, the description, a caption, or the sentence before already says.

These stay, because a reader can't work them out alone:

- a fact the reader needs before acting: cutting Preflight's "none of them stops you from flying" took out the one fact a pilot needs before reading its list, and it had to come back;
- the reason behind a rule the reader has to follow, in a few words;
- what a warning costs the reader, and what to do about it.

Search `src/` for a string to tell whether the app shows it.
Join sentences that a cut leaves choppy, but add no facts, and change the page's order only where a cut leaves it broken.
Leave the front matter as it is.

Report in under 250 words: each cut, quoted in a few words with its reason, and each sentence you nearly cut and kept, with why.

## The checker

Each checker's prompt names its page's file, and then points it at this section.

You check one of Dual Input's pages for pilots against what Dual Input does.
Read .claude/rules/docs-writing.md and .claude/rules/writing.md, then the page.

For each claim the page makes about what Dual Input, the sim, or the app does, find the code that does it.
Read the whole function, every wording it has and every branch, and find whom it reaches: you, the pilot flying, or every pilot in the crew.
Preflight's page gave one of the clock warning's two wordings, called a line every pilot sees yours, and said all figures stop where one pilot's figure does, each from part of the code that makes it.
Where the record and the code disagree, pilots get what the code does.

Check the mechanics too: every label against the app's own strings in `src/`; every `<Term>` against docs/glossary.yaml; every `<Ui>` against docs/ui.yaml; every `<Shot>`'s scene against docs/screenshots/, and its `focus` against the scene's layout file; every path in `sources` exists; and every link to another page against the list in [the writer's brief](#the-pilots-pages).

Fix each wrong claim with the smallest edit, in the page's voice.
Add nothing else: a case the page leaves out stays out, unless leaving it out makes what the page says wrong.

Report in under 250 words: each fix, with the file and function that shows it; each claim you couldn't settle; and each place the record and the code disagree.
