# Docs: log

What we found while working out how Dual Input's documentation is written, newest entry first.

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
