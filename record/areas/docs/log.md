# Docs: log

What we found while working out how Dual Input's documentation is written, newest entry first.

## 2026-11-29: The three passes cut the user's fixes from about 13 a page to about 9

We asked whether a writer, a cutter, and a checker, each a fresh agent, leave fewer fixes for the user's reading than one writer did, the test [the entry of 2026-11-23](#2026-11-23-two-thirds-of-the-users-fixes-to-getting-started-could-move-ahead-of-the-users-reading) set.
We counted the changes each page's section of the fixes files lists, a rough unit, since one change can hold several edits.

| Pages | How they were written | Changes per page |
| --- | --- | --- |
| Getting started's five | One writer each, in the batch | 7 to 24, about 13 |
| Who flies, What syncs, Figures, and Sharing AI traffic | A writer, a cutter, and a checker | 7 to 10, about 9 |
| Catching up and Direct vs. Relay | One writer each, in the batch | 19 and 15 |

Sharing ATC audio, at 18, mixes our own first pass with the user's two reads, so it's left out.
The three passes helped, and most of what's left is the kind the 2026-11-23 entry said can't move ahead of the user: the product's purpose, such as what figures are for, and taste in wording.
What could still move ahead is the user's fixes since then, which the guide doesn't hold yet: a section written from its reader's question rather than trimmed from a draft, and a description written last ([Flying together's fixes](results/2026-11-23-flying-together-fixes.md#across-pages)).
The stage closed before a lessons pass took them in, so that pass comes first in the docs' work after it ([stage 22e](../build/plan.md#22e-the-docs)).

## 2026-11-23: Two thirds of the user's fixes to Getting started could move ahead of the user's reading

We asked what the user's fixes to the batch's first five pages say about how pages get written.
The user read Requirements, Supported aircraft, Install Dual Input, Start a flight together, and Preflight one by one, and we fixed each page as the notes came: 66 changes, each with its cause in [the fixes](results/2026-11-22-pilots-fixes.md).

| Cause | Changes | Such as |
| --- | --- | --- |
| The writer wrote what the sources hold | about 18 | the installer's splash, how Ready works, Join now's stand and livery |
| The site had no shape for the content | about 13 | requirements as cards, preflight's differences, the aircraft list |
| The guide left something out | about 11 | what a description is for, captions that repeat the text, an order where a recommendation fits |
| The outline turned into the page | about 8 | Owns as headings, a step per welcome screen, lines the outline asked for |
| The writer misread the code | about 7 | one of the clock warning's two wordings, whom a line reaches |
| Only the user knew the product's purpose | about 6 | what preflight is for, Join as a convenience |
| Taste in wording | about 7 | "For example" first, "if something behaves oddly" |

The guide already named the first cause, and the writers made it anyway, with an inventory of every string and number open beside them, and nothing after them that cut.
The site's shapes are built.
The rest of the guide's gaps, the outline's, and the misreadings can be fixed or caught before the user reads, and what only the user knew, and taste, can't.

What changed:

- The guide says what a description is for, what the site draws around a page, when a caption earns its place, that a person gives a rule's reason and recommends what concerns the reader's own PC, that the main path's picture comes first, what each of our components is for, and a fourth trap, describing the app from part of the code.
  Each names both edges, as [the entry of 2026-11-22](#2026-11-22-about-half-of-what-was-wrong-with-the-first-real-pages-came-from-how-we-planned-and-briefed-them) asks.
- The outline's Owns says what other pages link to a page for, rather than its sections; a title is the word pilots search for; and its review asks whether each page's reader needs what a Decision has the page say.
- A page goes through a writer, then a cutter, then a checker, each a fresh agent ([briefs](results/2026-11-23-flying-together-brief.md)).

Flying together's five pages are the test: the user reads them as Getting started was read, and the count of fixes per page, about 13 on Getting started, says how much carried over.

## 2026-11-22: About half of what was wrong with the first real pages came from how we planned and briefed them

We asked whether the guide of context writes pages a pilot wants, once writers have an inventory of what pilots meet and an outline of the section.
Four agents first took inventory of every section, 213 items in all ([inventory](results/2026-11-22-inventory.md)), and the user agreed an outline of the pilots' section ([outline](results/2026-11-22-pilots-outline.md)).
Three fresh agents then wrote one page each: Start a flight together, What moves in both cockpits, and Notifications.
We expected the guide's traps to keep out what the samples of 2026-11-21 did.

The user's reading found these, in notes 47 to 58 of the [reading notes](results/2026-11-22-reading-notes.md):

- Popovers on words the sentence itself was explaining, because the guide said to wrap a term's first use in each section.
- Sentences that described Dual Input's model instead of what the pilots do: "The host starts as the pilot flying, and in the session you both fly the aircraft the host loads".
- A second fact tacked onto a sentence with "which", nine times in three pages, as in "Send your crewmate the code under Invite code, which the button beside it copies for you".
  The guide itself was written that way.
- The app's own explanations restated, because a writer meets them only as strings in the code.
- The screen's order instead of the reader's: joining led with typing the code, though most joiners have it copied.
- Preflight, a state, written as steps for its Ready button, when pilots need why it exists and its quirks.
- Four of 2026-11-21's notes back almost word for word, in a section about Join, which no source said was a convenience.

About half of these came from us rather than the guide.
The outline's rows listed contents, such as who's in the session and how the banner's cards behave, and the writers covered them.
The briefs handed each writer its inventory items as its material, so the writers wrote down what the inventory held, numbers included.
Two writers working at once both explained the same notifications in full, because no brief said which page owns what.
And the record described how Join works in detail, but never what it's for.

What changed:

- The guide is written in the plain voice it asks of pages, its test is about effort, and its traps hold the examples above ([decisions](decisions.md#the-guide-gives-context-not-rules)).
- A brief gives the page's need and the user's decisions for it, calls the inventory a map that's mostly not for the page, and names the neighboring pages and what each covers.
- An outline row gives the reader's need, not a list of contents.
- The pilots' section gained Preflight and Direct versus relay connections, and Start a flight together lost who's in the session ([decisions](decisions.md#the-pilots-pages-follow-the-order-a-pilot-meets-them)).
- `record/areas/interface/decisions.md` says what Join is for.
- The site gained `<Ui>`, so a page shows an EFB tab's icon, and a picture of it on hover ([decisions](decisions.md#a-place-in-our-apps-shows-its-icon-and-a-picture-of-it-on-hover)).

How we change the guide from here, so a fix doesn't swing too far the other way, as the first guide's rules did:

- A fix names the target the reader experiences, not a direction such as "shorter", and where both failures have happened, it names both edges.
- We fix what feeds the writer first: the brief, the outline, the record, and the guide's own voice.
  A new line in the guide comes last.
- A pattern goes into the guide only once it repeats, and a one-off is fixed on its page.
- Each round rewrites the same pages with fresh writers, so a difference comes from the guide rather than the topic.
- Each round is read against every earlier note, and a change that brings an old problem back is reworked rather than stacked with another line.
- When a line goes into the guide, one is merged or dropped, so the guide stays short.

The batch's pages stay in `docs/pilots/` until the next round rewrites them, and the Join section gets corrected by hand in the final pass (user).
How to plan and brief pages becomes a skill once a few more rounds have settled it (user).

## 2026-11-21: Sample pages written to a guide of rules wasted their readers' time

We wrote four sample pages to the first writing guide, one of each kind, for the user to judge the guide by, and expected its rules, drawn from the research below, to make them good.
The user found the first, "Host or join a session", wasted their time: about 190 lines for 8 actions, describing what the screen already showed, giving rare cases and fallbacks the weight of the main path, explaining how the code decides, and opening by restating the title and description.
Each fault came from a rule that asked for more, such as a "you should see" after every step and what the other pilot sees meanwhile, and no rule said what to leave out.
Rewriting the page with the user, one note at a time, cut it to a sixth of its length, and the user then had all four samples deleted, so the next pages come from the new guide alone.
The faults that took longest to see were in its structure: the page split a task by the app's features, so a convenience read as a required step, and it never said where each pilot was.
The user: "the more rules you add, the worse outcome you get".
So the guide now gives context instead of rules ([decisions](decisions.md#the-guide-gives-context-not-rules)), which changes `.claude/rules/docs-writing.md`.

## 2026-11-21: The frameworks are untested, and the few measured findings agree on what writing.md lacks for the docs

We asked how excellent docs are written, as research for the docs' writing guide that stage 22e's [designs first](../build/plan.md#22e-the-docs) asks for, and the user asked that no source be trusted blindly.
Three agents read the frameworks and the studies of how people use docs ([frameworks][frameworks]), the Google, Microsoft, and GOV.UK style guides with the research on reading ([style][style]), and seven docs sites: Stripe, FlyByWire, Tailwind CSS, the Rust Book beside the rustc dev guide, Obsidian Help, and Synaptic's A220 docs ([model sites][sites]).
Each finding is graded by what's behind it: an experiment, a survey or observation, a team's report, or opinion.
We expected the best-known frameworks to rest on studies, and they rest on their authors' experience.

- **The frameworks are opinion.**
  Asked what research supports Diátaxis's four kinds of page, its author answered that it's an analytical approach, not a tested model (Tom Johnson, idratherbewriting.com, 2023-10-18), and no study tests Every Page Is Page One.
- **The measured findings agree on six things,** and writing.md has none of the first three:
  - Where a step commonly fails, the step says what the reader sees and what to do.
    Carroll's minimal manual, built on real tasks, less text, and error recovery, taught 19 and then 32 office workers faster than a commercial manual (Carroll and others, 1987), and a replication with 64 students agreed (Lazonder and van der Meij, 1993).
  - A task page carries the concept its steps need, and its examples work as copied, with real values.
    Developers asked for one continuous account over fragments (Robillard and DeLine, 2011, about 440 Microsoft developers), spent 8% of their time on a concepts page (Meng and others, 2019, 11 developers), and made fewer errors with docs reorganized by task (Meng and others, 2020, 22 developers).
  - A page aims at one level of reader and puts the other level's help where it can be skipped, since guidance a beginner needs slows an expert down (Kalyuga and others, 2003, a review of classroom experiments).
  - A page is checked against the product before its prose: content problems hurt readers more than presentation problems (Uddin and Robillard, 2015, 323 developers), and practitioners rated broken install steps and broken tutorials the most relevant issues, at 65% each (Aghajani and others, 2020, 146 practitioners).
  - Text written to "you" improved retention and transfer across 3,312 students (Ginns and others, 2013), and interesting but irrelevant details lowered learning across 58 studies (Sundararajan and Adesope, 2020).
  - Lawyers recalled plain contracts better than legalese, and long definitions in the middle of a sentence were the main cause (Martínez and others, 2023, over 100 lawyers in each of two experiments).
- **The measured findings contradict Diátaxis's one kind per page:** readers in two studies, and two teams that adopted Diátaxis (Pigweed and Canonical), wanted concepts inside the task.
- **No source covers a task two people do on two PCs.**
  The nearest is Stripe tagging each section of a task `Client-side` or `Server-side` ([model sites][sites], P2).
- **Three widely repeated figures don't hold up:** NN/g's "users read 20 to 28% of a page" is an upper bound from 25 people browsing in 2005, the sentence-length comprehension figures credited to the American Press Institute have no traceable source, and readability formulas count only surface features ([style][style], N1, R5, R6).
- **The look the user liked on Synaptic's docs is Fumadocs' default theme**, and Synaptic's writing is thin: no prerequisites, terms left unexplained, and examples with parts cut out ([model sites][sites], Synaptic).

What it changes: the docs' guide builds on these findings and on the model sites' patterns that transfer, and leaves out what each notes file lists as discarded.
Several studies were read only through their abstracts or summaries, which each notes file names, and nothing we found tested an AI agent reading docs, or a pilot finding a control in a 3D cockpit from a screenshot.

[frameworks]: results/2026-11-21-frameworks-and-evidence.md
[style]: results/2026-11-21-style-and-reading.md
[sites]: results/2026-11-21-model-sites.md
