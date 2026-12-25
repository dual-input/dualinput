# Writing excellent docs: the frameworks and the evidence

These notes collect what four frameworks (Diátaxis, Every Page Is Page One, minimalism, and the practitioner guides) say about writing a single page, and what studies measured about how developers and end users use docs.
Each finding gives the claim, the source, the evidence behind it, the context it came from, whether it transfers to Dual Input, and a rule our guide could hold.
Site structure is left out, except where an idea changes how one page is written.

Evidence grades used below:

- **Experiment:** a controlled comparison, with the sample size.
- **Survey or observation:** people asked or watched, with the sample size.
- **Team report:** one team says what happened when they did it, with no measurement.
- **Opinion:** reasoning, analogy, or experience.

The short version, before the detail:

- The frameworks are almost all opinion and team reports.
  The measured evidence comes from minimalism's 1980s experiments, a handful of API documentation studies, and a few help-seeking studies.
- The measured evidence agrees on five things: start from the reader's real task, give working examples, say what goes wrong and how to recover, test the page with real readers, and get the content right before polishing it.
- The main conflict is Diátaxis's strict separation of kinds versus three studies and two team reports in which readers wanted concepts inside the task, on fewer pages.

---

## 1. Diátaxis

Daniele Procida's framework, which grew out of Divio's documentation system for Django CMS and is used at Canonical among others.
Every page on diataxis.fr is opinion: none cites a study, and the framework presents its principles as established rather than tested.
Tom Johnson asked Procida what research supported the four-way split, and the answer was that it's an analytical approach derived from user needs, not a tested model (Johnson, idratherbewriting.com, 2023-10-18).

### 1.1 Tutorials

**F1. A tutorial is a lesson whose purpose is that the reader learns by doing, not that they get something done.**

- Source: Procida, [diataxis.fr/tutorials](https://diataxis.fr/tutorials/), undated, read 2026-11-21.
- Evidence: opinion, with a cooking-with-a-child analogy and the author's observations of learners.
- Context: tools and frameworks with a developer audience.
- Transfers: yes.
  A pilot's first shared flight is a learning experience, and so is a profile author's first profile.
- Rule: "A tutorial page has one goal the reader reaches by following it, and the page exists so they learn by reaching it. If the reader's goal is to get something done they already understand, write a how-to instead."

**F2. A tutorial must work for every reader, every time, because the author can't step in when it fails.**

- Source: same page, its principle on perfect reliability.
- Evidence: opinion.
  The page recommends "extensive testing and observation" with real users.
  (Quotation marks in these notes mark the one quote taken from each source; principle names are paraphrased.)
- Context: same.
- Transfers: yes, with changes.
  A Dual Input tutorial depends on two PCs, MSFS 2024, an aircraft, and a network, so perfect reliability is out of the author's hands.
  The page can still state the setup it assumes and give a checkpoint after each step.
  Aghajani et al. 2020 (F31) found faulty tutorials and wrong installation instructions were the issues most practitioners rated relevant, which supports the rule.
- Rule: "Before a tutorial is published, a person who hasn't used Dual Input follows it on a clean setup, and every step works. The tutorial names the setup it assumes in its first lines."

**F3. Show the expected result at each step, flag the signs of a likely failure, and point out what the reader should notice.**

- Source: same page, its principles on keeping up a narrative of what to expect and on pointing out what to notice.
- Evidence: opinion, matching Carroll's measured design (F17).
- Context: same.
- Transfers: yes.
  writing.md already says each step "says what you'll see when it worked".
  The new parts are the failure signs and the noticing.
  For pilots, what to notice is often in the other cockpit: "your crewmate's flap lever moves too".
- Rule: "Each tutorial step says what you'll see when it worked, and, where a step commonly fails, what you'll see instead and what to do."

**F4. Keep explanation, options, and alternatives out of a tutorial, and link to them.**

- Source: same page, its principles on minimizing explanation and ignoring options and alternatives.
- Evidence: opinion.
- Context: same.
- Transfers: yes, with changes.
  Canonical's MAAS team found its how-tos too sparse once explanation was stripped and added some back (C4), and Meng et al. found developers skip concept pages (F27), so a one-line reason inside a step can carry what a link won't.
- Rule: "A tutorial gives at most one sentence of why for a step, and links to the explanation for more. It offers no alternative paths."

**F5. A tutorial uses "we" to signal the shared effort.**

- Source: same page, its section on the language of tutorials.
- Evidence: opinion.
- Transfers: no.
  writing.md reserves "we" for the project, and a pilot reading "we" in our docs can't tell whether it means them and the page, or the Dual Input team.
- Rule: "Address the reader as you. Use we only for the Dual Input team."

### 1.2 How-to guides

**F6. A how-to guide serves a competent reader who already knows what they want, and is written from their goal, not from the tool's operations.**

- Source: Procida, [diataxis.fr/how-to-guides](https://diataxis.fr/how-to-guides/), read 2026-11-21.
- Evidence: opinion.
  The page also claims how-tos are the most-read part of a doc set, with no data.
- Context: tools for developers.
- Transfers: yes.
  "How to hand the controls to your crewmate" names a pilot's goal.
  "Using the Control panel" names a screen.
- Rule: "A how-to's title starts with 'How to' and names the reader's goal in their words, not a screen or a feature."

**F7. A how-to may branch ("if you want x, do y") and should follow the reader's real flow without making them backtrack or hold an open question.**

- Source: same page.
- Evidence: opinion.
- Transfers: yes.
  writing.md already puts the condition before the action.
- Rule: "Branch with a condition at the start of the step. If two branches share more than half their steps, write two how-tos."
  (The second sentence is a suggestion of ours, not from the source.)

**F8. A how-to holds no teaching, digression, or full reference, and links to them instead.**

- Source: same page.
- Evidence: opinion.
- Transfers: with changes, for the same reason as F4.
  Canonical's team added explanation back into sparse how-tos (C4).

### 1.3 Reference

**F9. Reference describes and only describes, in a standard pattern, in an order that mirrors the structure of the thing described, with brief examples.**

- Source: Procida, [diataxis.fr/reference](https://diataxis.fr/reference/), read 2026-11-21.
- Evidence: opinion, with a map analogy.
  The page adds that generated reference is necessary but not enough.
- Context: APIs, command-line tools, configuration.
- Transfers: yes, for the profile format and any settings page.
  The profile format's reference can mirror the YAML's own nesting, so an author holding a profile file can find each key's entry by its place in the file.
  Robillard and DeLine (F24) heard one developer complain when the docs' structure didn't follow the code's.
- Rule: "Reference for the profile format follows the format's own nesting, gives every entry the same fields in the same order, and shows each entry in a short example taken from a real profile."

**F10. Member-level boilerplate that restates a name wastes the reader's visit.**

- Source: Robillard and DeLine 2011 (F24), not Diátaxis.
  Put here because it qualifies F9.
- Evidence: interviews with 28 Microsoft developers and surveys of 80 and 334.
- Rule: "A reference entry says something its name doesn't. If it can't, say what the entry is for and when you'd change it."

### 1.4 Explanation

**F11. Explanation is discursive, bounded by a why question, makes connections, gives context and history, and may weigh alternatives and opinion.**

- Source: Procida, [diataxis.fr/explanation](https://diataxis.fr/explanation/), read 2026-11-21.
  Titles read naturally after an implicit "About", as in "About sync".
- Evidence: opinion.
- Transfers: yes, for profile authors who want to read deeper into how Dual Input works.
  Robillard and DeLine's finding on intent (F24) supports giving design rationale.
- Rule: "An explanation page answers one why question, which the writer states before drafting. It names the alternatives we didn't pick and why, and holds no steps."

### 1.5 Sentence-level use, quality, and process

**F12a. The compass: ask of any sentence whether it informs doing or thinking, and whether the reader is studying or working.**

- Source: Procida, [diataxis.fr/compass](https://diataxis.fr/compass/).
- Evidence: opinion.
- Transfers: yes, as a review question an agent can apply sentence by sentence.
- Rule: "When a sentence doesn't fit its page's kind, move it to the page it fits and link to it, or cut it."

**F12b. Functional quality (accurate, complete, consistent, useful, precise) comes before deep quality (flow, fit to need, anticipating the reader), and deep quality can't exist without it.**

- Source: Procida, [diataxis.fr/quality](https://diataxis.fr/quality/).
- Evidence: opinion.
  Uddin and Robillard's survey (F25) supports the priority: developers rated content problems as worse than presentation problems.
- Transfers: yes.
- Rule: "A review checks the page against the product before it checks the prose."

**F12c. Improve docs in small, published steps: choose a piece, ask what need it serves and how well, make one improvement, publish.**

- Source: Procida, [diataxis.fr/how-to-use-diataxis](https://diataxis.fr/how-to-use-diataxis/).
- Evidence: opinion.
- Transfers: mostly a process point.
  For a single page it means not writing empty sections in advance, which writing.md already says.

### 1.6 Critiques of Diátaxis

**C1. The model was designed for tools and fits languages and frameworks poorly, and it omits conceptual overviews and examples.**

- Source: Hillel Wayne, [My problem with the four-document model](https://www.hillelwayne.com/post/problems-with-the-4doc-model/), 2023-07-05.
- Evidence: opinion, with page counts from Django's PDF build (tutorial 70 pages, how-to 90, "using Django" 500) and his own TLA+ docs.
  Wayne says Diátaxis "was designed for documenting _tools_".
- Transfers: partly.
  Dual Input is a tool for pilots, so the model fits that audience.
  For profile authors, the profile format is closer to a small language, where Wayne's conceptual overview (what a profile is and how its parts relate, before any YAML) is the missing page.
- Rule: "A profile author's first page is a conceptual overview that shows the parts of a profile and how they relate, before the first line of YAML."

**C2. Diátaxis decides what kind of page to write but not who reads it or what they already know.**

- Source: Damian Romero, [What Diátaxis is missing](https://d-romero.com/blog/what-diataxis-is-missing/), 2026-07-28.
  He writes "Diátaxis has no mechanism for recipient design."
- Evidence: opinion, from three months applying Diátaxis to his own projects, and linguistics research on common ground and register.
- Transfers: yes.
  Dual Input has beginners and experienced simmers, programmers and people working through an agent.
  Romero's fix is a brief written before drafting that names the reader and what they know, and splitting by audience before splitting by kind when two audiences differ too much.
- Rule: "Before drafting, a page states its reader and what they already know, in a front-matter field. When two readers need different prerequisites, write two pages."

**C3. Applied literally, one page per kind fragments a topic, and readers dislike jumping between pages.**

- Source: Kayce Basques (technical writer on pigweed.dev), Hacker News comment on [We fixed our documentation with Diátaxis](https://news.ycombinator.com/item?id=42340740), 2024-12-06.
- Evidence: team report.
  Pigweed tried Diátaxis as a strict blueprint, put a module's explanation and tutorial on separate pages, and users and teammates found the back-and-forth annoying.
  They kept the four kinds as a checklist without requiring separate pages.
- Transfers: yes.
  Supported by Robillard and DeLine (F24) and Meng et al. (F27).

**C4. Stripped how-tos were too sparse, so the team added explanation back.**

- Source: Bill Wear, [Moving toward Diátaxis](https://ubuntu.com/blog/moving-toward-diataxis), Canonical, 2021-07-07.
- Evidence: team report, no measurement.
- Transfers: yes, as a caution against applying F8 to the letter.

**C5. Diátaxis says a how-to holds steps but not how to write the steps, and getting-started pages trip up Diátaxis audits.**

- Source: Steve Arrants, [Documentation frameworks: a field guide](https://stevearrants.substack.com/p/documentation-frameworks-a-field), undated Substack post.
- Evidence: opinion.
  His fix for getting-started pages is a tutorial for first-time explorers and a separate quickstart how-to for readers who have already decided to adopt.
- Transfers: yes.
  Our guide needs its own step-writing rules, which minimalism supplies (section 3).

---

## 2. Every Page Is Page One

Mark Baker, *Every Page Is Page One: Topic-Based Writing for Technical Communication and the Web*, XML Press, 2013, and [everypageispageone.com](https://everypageispageone.com/).
The seven characteristics below come from the book, as summarized by Baker's guest post on Adobe's TechComm blog ([7 principles for designing help topics](https://blog.adobe.com/en/publish/2013/10/10/7-principles-for-designing-help-topics-in-the-age-of-the-web), 2013-10-10).
The evidence is opinion, leaning on information foraging theory (Pirolli and Card) and Nielsen's idea of information scent: readers forage and follow the link that smells most like their goal.
No study tests the seven characteristics themselves.

Context: enterprise software help systems moving to the web, where readers arrive from search.
Dual Input's arrival paths are partly known and partly ours: links from the app go to a page we choose, and links from a friend can go anywhere.
That makes the premise stronger for us than for most products, because we know some arrivals exactly.

**F13. A page stands alone: it depends on no previous or next page, and assumes nothing about where the reader came from or goes next.**

- Source: Baker, [What is a topic? What does standalone mean?](https://everypageispageone.com/2011/06/08/what-is-a-topic-what-does-standalone-mean/), 2011-06-08, and the book.
  A page "depends on everything" in the doc set, but on no particular neighbor.
- Evidence: opinion.
- Transfers: yes, except for a multi-page tutorial, which is a sequence by design.
- Rule: "Every page except a tutorial's later parts can be the reader's first. It names what it assumes and links to it, rather than relying on the page before it in the sidebar."

**F14. A page establishes its context: its title and first paragraph tell a reader who just landed whether they're in the right place.**

- Source: Baker, book and Adobe post.
- Evidence: opinion, plus NN/g's eyetracking (F37), which found the first lines and first words get the most attention.
- Transfers: yes, and it extends writing.md's "lead with the answer" with something new: the first paragraph also says who the page is for.
  A pilot who clicked a link in the app's error dialog lands on the page with no context but the link.
- Rule: "A page's first paragraph says what the reader can do or understand after reading it, and who it's for. A page the app links to opens with the situation the reader is in when they click."

**F15. A page assumes a qualified reader and doesn't teach basics, linking to them instead.**

- Source: Baker.
  A recipe doesn't define "whisk".
- Evidence: opinion.
- Transfers: with changes.
  Our pilots range from beginners to experienced, so the qualified reader varies by page.
  Baker's rule works only if each page says who it's qualified for (C2) and links to the basics.
  The expertise reversal effect (F21) is the measured reason not to teach basics inline: guidance a novice needs slows an expert down.
- Rule: "Name the prerequisite and link to it. Don't teach it inline, unless it's one sentence the reader can't act without."

**F16. A page stays on one level of detail, and links richly so the reader chooses when to change level.**

- Source: Baker.
- Evidence: opinion.
- Transfers: with changes.
  "Link richly" pulls against Robillard and DeLine's finding that developers preferred continuous, unfragmented narrative (F24).
  Baker's own Safari Flow post concedes linear works still need sequencing.
  The two reconcile if a page links out for depth but holds everything its task needs.
- Rule: "A page holds everything its own task needs. Link out for a different level of detail, never for a step of the task."

**F16a. Pages of one type follow one pattern, so a reader who has seen one can predict the next.**

- Source: Baker, the characteristic that topics conform to a type.
- Evidence: opinion, matching Diátaxis's "adopt standard patterns" for reference (F9) and Meng's guideline 1.4 on consistent section structure (F28).
- Transfers: yes, and it suits agent drafting: a template per page type.

Assessment of EPPO by a practitioner: Tom Johnson, [Trends to follow or forget: Every Page Is Page One](https://idratherbewriting.com/trends/trends-to-follow-or-forget-every-page-is-page-one.html), 2022-03-16, calls it standard practice.
His evidence is a general 80%-plus bounce rate figure, not his own data, and an observation by Bob Watson of one user who spent about 10 minutes in help docs without touching the table of contents.

A conflict with writing.md: EPPO's self-contained pages repeat context that writing.md's "write a value once" forbids.
Write the Docs' ARID principle (F39) accepts some repetition.
The two reconcile if a page restates the one sentence of context it needs and links to the value's home for anything a reader would act on, such as a number or a setting's default.

---

## 3. Minimalism

John M. Carroll, *The Nurnberg Funnel: Designing Minimalist Instruction for Practical Computer Skill*, MIT Press, 1990.
Hans van der Meij and John M. Carroll, "Principles and heuristics for designing minimalist instruction", *Technical Communication* 42(2), 243–261, 1995.
Context for all of it: IBM's Watson Research Center in the 1980s, office workers with little computer experience learning a word processor from a paper manual.

### 3.1 What the experiments measured

**F17. A manual built on real tasks, much less text, and explicit error recovery taught novices faster and better than a commercial self-instruction manual.**

- Source: John M. Carroll, Penny L. Smith-Kerker, James R. Ford, and Sandra A. Mazur-Rimetz, "The minimal manual", *Human-Computer Interaction* 3(2), 123–153, 1987.
  Read from the paper's text layer.
- Evidence: two experiments.
  - Experiment 1: 19 office temps (10 with the Minimal Manual, 9 with the commercial manual), up to three 8-hour days in a mock office with phones and memos.
    The Minimal Manual group needed 40% less learning time, completed 2.7 times as many performance subtasks overall and 50% more on the basic tasks, and was more than twice as efficient (subtasks per minute).
  - Experiment 2: 32 people, 8 per cell, crossing the manual with "learn while doing" against "learn by the book".
    Minimal Manual learners completed 58% more subtasks, and learn-while-doing learners completed 52% more than learn-by-the-book ones.
  - An earlier guided-exploration design, cards with about an eighth of the manual's words, halved learning time, cut reading time to under a third, and halved errors, but learners asked for a manual.
- Context: novices, a 1980s menu-driven word processor, paper.
  Samples are small, and the comparison was against one commercial manual, not against a good conventional one.
- Transfers: with changes.
  Our readers are on the web, not paper, and many are experienced simmers.
  What transfers is the mechanism Carroll observed: learners skip text, plunge into any procedure as soon as it's mentioned, ignore steps that don't serve their goal, and fail to check whether a step worked.
  One learner said "I want to do something, not learn how to do everything."
- Rule: see F18 to F20.

**F17a. The Minimal Manual was designed iteratively: designed, tested with learners, redesigned.**

- Source: Carroll et al. 1987, section 3.
  The authors say testing must enter earlier for minimalist designs than for conventional ones, because conventional testing tends to add cautions and explanation.
- Transfers: yes.
- Rule: "A page that teaches a task is tested by watching a reader follow it, and the fixes cut or move text as often as they add it."

**F17b. A replication with 64 Dutch university students found minimal-manual users learned a word processor faster and better, with no interaction with prior computer experience.**

- Source: Adrianus W. Lazonder and Hans van der Meij, "The minimal manual: is less really more?", *International Journal of Man-Machine Studies* 39(5), 729–752, 1993.
  Read from the abstract; effect sizes not seen.
- Evidence: experiment, 64 students, random assignment.
- Transfers: same limits as F17, but it removes the worry that the 1987 result was one lab's.

### 3.2 The principles and heuristics

From van der Meij and Carroll 1995, as tabulated in Peter Graham's literature review *Understanding Minimalism* (2000).
That's a secondary source, a student review; it matches the commonly cited list, but we didn't see the 1995 paper itself.

1. Choose an action-oriented approach.
   1.1 Provide an immediate opportunity to act.
   1.2 Encourage and support exploration and innovation.
   1.3 Respect the integrity of the user's activity.
2. Anchor the tool in the task domain.
   2.1 Select or design instructional activities that are real tasks.
   2.2 The components of the instruction should reflect the task structure.
3. Support error recognition and recovery.
   3.1 Prevent mistakes whenever possible.
   3.2 Provide error information when actions are error-prone or when correction is difficult.
   3.3 Provide error information that supports detection, diagnosis, and recovery.
   3.4 Provide on-the-spot error information.
4. Support reading to do, study, and locate.
   4.1 Be brief; don't spell out everything.
   4.2 Provide closure for chapters.

Graham's table also carries the claim that learners spend 25% to 50% of their time making and recovering from errors, which we couldn't trace to its original study: unverified.

**F18. Anchor the tool in the reader's task domain: write about what they're trying to do in their world, not about the tool.**

- Source: van der Meij and Carroll 1995, principle 2.
- Evidence: the design principle behind F17.
- Transfers: yes, strongly.
  A pilot's domain is flying a shared cockpit: who's pilot flying, who works the radios, what the crewmate sees.
  "Hand the controls to your crewmate" is in their domain; "toggle control ownership" is in ours.
  Redish (via Graham) warned of headings that look task-oriented but use the writer's vocabulary, and Kiani et al. (F34) found vocabulary was every newcomer's barrier.
- Rule: "Name a pilot's tasks in a pilot's words. A heading, title, or step uses the word a simmer would type into a search box, and gives our term after it the first time if the app uses a different one."

**F19. Put error information where the error happens, and make it support detection, diagnosis, and recovery.**

- Source: van der Meij and Carroll 1995, heuristics 3.2 to 3.4, and Carroll et al. 1987, section 2.3.
  The 1987 manual added a recovery procedure the commercial manual had left out for a common error that hung the system.
- Evidence: the design principle behind F17.
  Williams and Farkas (C6) call this part of minimalism uncontroversial common sense.
- Transfers: yes.
  writing.md says what you'll see when a step worked, not when it didn't.
- Rule: "Where a step commonly fails, the step itself says what the reader sees when it failed, what that means, and what to do. A separate troubleshooting page is for failures no single step owns."

**F20. Be brief: leave out what the reader can infer, and give them less to read and more to do.**

- Source: van der Meij and Carroll 1995, heuristic 4.1; Carroll et al. 1987, section 2.2 on slashing the verbiage.
- Evidence: the design principle behind F17, plus NN/g's log data (F36): on an average page, readers had time for about 20% of the words.
- Transfers: yes, with Farkas's caution (C7).
  writing.md's "say it once" and its cut list already cover sentence-level brevity.
  Minimalism adds brevity at the level of content: leave out the material, not only the words.
- Rule: "Cut any sentence a reader in the middle of the task wouldn't miss. Cutting content needs the same test as cutting words: ask what the reader loses."

### 3.3 Critiques of minimalism

**C6. Guided exploration, deliberately incomplete steps, is the questionable part: it can be inefficient in all but simple applications, and it dictates how deeply the reader must learn.**

- Source: Thomas R. Williams and David K. Farkas, "Minimalism reconsidered: should we design documentation for exploratory learning?", *SIGCHI Bulletin* 24(2), from p. 41, 1992.
  Read from the authors' posted copy.
  They also call brevity, real tasks, and error recovery largely uncontroversial.
- Evidence: opinion, drawing on critiques of discovery learning.
- Transfers: yes.
  This is where minimalism and Diátaxis disagree (F2 versus Carroll's incomplete steps), and the measured evidence on novices sides with complete guidance (C8).
- Rule: "Steps are complete. Don't leave a step out so the reader discovers it."

**C7. Minimalism's risks are that the reader can't finish, spends more time than they wanted, or builds a wrong mental model, and it handles diverse audiences poorly. Layering is the remedy.**

- Source: David K. Farkas, "Layering as a safety net for minimalist documentation", in Carroll (ed.), *Minimalism Beyond the Nurnberg Funnel*, MIT Press, 1998, 247–274.
  Read from the author's posted draft.
- Evidence: opinion, from his experience; he notes doc teams rarely have time to test and retest as minimalism requires.
- Context: commercial software help in the 1990s.
- Transfers: yes.
  One doc set serves beginners and experienced simmers, which is the diverse-audience case Farkas says minimalism handles worst.
- Rule: "When one page serves beginners and experts, keep the main path brief and put the beginner's extra help in a clearly marked layer the expert can skip, such as a collapsed section or a linked page, never interleaved with the steps."

**C8. Minimal guidance is less effective and efficient for novices than explicit guidance.**

- Source: Paul A. Kirschner, John Sweller, and Richard E. Clark, "Why minimal guidance during instruction does not work", *Educational Psychologist* 41(2), 75–86, 2006.
- Evidence: a review of controlled studies of discovery, problem-based, and inquiry learning, mostly in schools and universities.
- Transfers: with changes.
  It's about classroom learning, not software docs, and it attacks discovery learning, which is Carroll's guided exploration, not his brevity or error recovery.
  It supports Diátaxis's complete, reliable tutorial steps over Carroll's incomplete ones.

**F21. Guidance that helps novices can hinder more experienced readers (the expertise reversal effect).**

- Source: Slava Kalyuga, Paul Ayres, Paul Chandler, and John Sweller, "The expertise reversal effect", *Educational Psychologist* 38(1), 23–31, 2003.
- Evidence: a review of cognitive load experiments.
- Transfers: yes.
  It's the measured basis for F15 (don't teach basics inline) and C7 (layer the beginner's help).

**C9. Overviews help later tasks, and minimalist manuals often aim headings at tasks too small for a user moving from a goal to the steps.**

- Source: Janice Redish, "Minimalism in technical communication: some issues to consider", in Carroll (ed.) 1998.
  We saw it only through Graham's 2000 review: an experiment with five manual variants, 10 people each, where groups with overviews did later tasks faster with the same total time.
  Graham notes no significance testing was reported.
- Evidence: small experiment, secondhand.
- Transfers: weakly, but it agrees with Wayne's conceptual overview (C1) and Meng's guideline 2.4 (F28).

Not verified: Barbara Mirel's chapter "Minimalism for complex tasks" in the same 1998 volume is commonly cited as arguing that minimalism's evidence comes from simple, well-structured tasks and fits open-ended work poorly.
We couldn't read it, so don't cite its argument until someone does.

---

## 4. Studies of what developers want

### 4.1 The API learning studies

**F22. Documentation and learning resources were the most-cited obstacle when Microsoft developers learned a new API.**

- Source: Martin P. Robillard, "What makes APIs hard to learn? Answers from developers", *IEEE Software* 26(6), 27–34, 2009; detail in F24's paper.
- Evidence: survey, 80 of 1,000 randomly invited Redmond developers (8%), averaging 12.9 years' experience, each naming up to three obstacles.
  Learning resources were cited by 50, API structure by 36, developer background by 17.
  One participant said "The biggest hurdle when learning an API is the documentation."
- Context: professional developers at one large company, learning libraries.
- Transfers: as motivation, not as a rule.

**F24. Developers learning an API needed docs to state intent, give examples of related calls used together, map their scenario to the API, explain the internals that affect behavior, and present it as a continuous narrative rather than fragments.**

- Source: Martin P. Robillard and Robert DeLine, "A field study of API learning obstacles", *Empirical Software Engineering* 16, 703–732, 2011.
  Read from the authors' posted copy.
- Evidence: the 80-person survey above, 28 interviews, and a follow-up survey of 334 developers worldwide (17.3% response).
  - Intent: why the API is designed as it is, and what it's meant and not meant for, so developers avoid misuse.
  - Examples: they must work, and a pattern of related calls beats a single method call.
    Informants complained about trivial one-call examples.
  - Matching scenarios: over 24 participants wanted to start from what they're trying to do and find the API for it.
  - Penetrability: over 18 wanted to know the internals that affect them, such as performance and side effects.
  - Format: participants strongly favored a continuous, unfragmented presentation, because it gives one obvious place to begin and fragmentation hid information that existed.
    Books were favored by older and more experienced developers.
- Context: Microsoft developers, 2009 to 2010, libraries with Javadoc-style reference.
- Transfers: yes, for profile authors and developers, with changes for the agent-driven reader.
  - Intent maps to why each profile field exists and what it's for.
  - Matching scenarios maps to "I want this switch in this aircraft to sync": the author starts from the cockpit, not the format.
  - Penetrability maps to the parts of Dual Input's runtime that affect a profile's behavior, such as when a value is read and sent.
  - Format pulls against EPPO's rich linking and strict Diátaxis splitting.
- Rules:
  - "Each profile format entry says what it's for and when you'd use it, not only its type."
  - "A profile author's how-to starts from the cockpit behavior they want, and ends at the YAML that makes it."
  - "Keep a task, its concepts, and its example on one page when the reader needs all three to finish."

**F25. Developers rated content problems (incomplete, ambiguous, wrong, outdated) as worse than presentation problems, and six of ten problems made some switch to another API.**

- Source: Gias Uddin and Martin P. Robillard, "How API documentation fails", *IEEE Software* 32(4), 68–75, 2015.
  Read from the authors' posted copy.
- Evidence: an exploratory survey of 69 IBM Canada professionals (179 examples of good and bad docs, card-sorted into 10 problems), then a second survey on frequency and severity, 323 people across both.
  - Content problems: incompleteness (20 examples), ambiguity (16), unexplained examples (10), obsoleteness (6), inconsistency (5), incorrectness (4).
  - Presentation problems: bloat (12), fragmentation (5), excess structural information (4), tangled information (4).
  - The three severest: ambiguity, incompleteness, incorrectness.
- Context: professional developers at one company.
- Transfers: yes.
  An agent drafting pages is most likely to fail on content it can't check, so review effort belongs on accuracy.
- Rules:
  - "A reviewer checks every claim against the product or the code before reading for style."
  - "An example comes with a sentence saying what it shows and what to change for your case."

**F26. Usage examples in REST API docs reduced errors and raised success and satisfaction.**

- Source: S M Sohan, Frank Maurer, Craig Anslow, and Martin P. Robillard, "A study of the effectiveness of usage examples in REST API documentation", IEEE VL/HCC 2017.
  Read from the abstract only; numbers not seen.
- Evidence: controlled study, 26 experienced engineers, WordPress REST API docs with and without three added usage examples.
- Transfers: yes, for the profile format: a complete example of a real control beats a field list.

### 4.2 Meng, Steinhardt, and Schubert

**F27. Developers observed using unfamiliar API docs spent about half their time in the docs, split time across reference, recipes, and samples, used the concepts section very unevenly, and were confused by the split between content types.**

- Source: Michael Meng, Stephanie Steinhardt, and Andreas Schubert, "How developers use API documentation: an observation study", *Communication Design Quarterly* (ACM SIGDOC), 2019.
- Evidence: observation, 11 German developers, five tasks on the shipcloud REST API, screen recordings coded by task.
  - 49% of session time in the docs (range 31% to 68%).
  - Share of time: reference 18.4%, recipes 15.0%, concepts 7.9%, samples 5.7%.
  - Five participants gave concepts 0% to 5.6% of their docs time, others 12.5% to 42.9%.
  - Two strategies: opportunistic (start coding, skip reading) and systematic (explore and test first), with no link to experience.
  - Barriers: inconsistent navigation, a confusing split between Concepts, Samples, Recipes, and API reference, no search, and examples with placeholders that couldn't be run as copied.
- Context: a small REST API, professional developers, one scenario.
- Transfers: yes, with changes.
  This is the strongest measured case against splitting one feature across kind-based sections.
- Rule: "Organize what a profile author reads by what they're building, and give concepts inside the task where they're needed."

**F28. Docs rewritten to a set of guidelines led to fewer errors and faster task execution, though not less total time.**

- Source: Michael Meng, Stephanie M. Steinhardt, and Andreas Schubert, "Optimizing API documentation: some guidelines and effects", SIGDOC 2020.
  Read from the authors' posted copy.
- Evidence: experiment, 22 developers in two groups of 11, same API as F27.
  The optimized group was more accurate (p < 0.05 in the mixed model) and spent less time outside the docs executing tasks, while overall time on task didn't differ (364s against 374s).
  The authors can't say which guidelines caused the effect, and call for larger studies.
- The guidelines, abridged:
  - 1.1 Organize by main usage scenarios and tasks.
  - 1.2 Put conceptual information inside the task where it's needed.
  - 1.3 Consistent navigation and real search, or fewer pages if search is weak.
  - 1.4 Consistent section structure, with visual signaling.
  - 2.1 Clean, complete, working examples that copy and paste.
  - 2.2 Domain background.
  - 2.3 Show how concepts map to code, such as highlighting the element an explanation names.
  - 2.4 A concise overview of purpose and main features, easy to reach.
  - 3.1 Separate text from code so opportunistic readers find code fast.
  - 3.2 Signal text-to-code relations.
- Context: same as F27.
- Transfers: yes, for profile authors and developers.
- Rules:
  - "Every code or YAML example runs as copied. If it needs a value from the reader, the page says where to find it, and the example uses a real value, not a placeholder."
  - "When prose names a key or function, the example beside it contains that key or function."

**F29. Developers first try to form a global understanding of an API's purpose and features, then follow a concepts-oriented or code-oriented strategy.**

- Source: Michael Meng, Stephanie Steinhardt, and Andreas Schubert, "Application programming interface documentation: what do software developers want?", *Journal of Technical Writing and Communication* 48(3), 295–330, 2018.
  Read only through secondary summaries (Scott Abel, The Content Wrangler, 2023-07-09, and the 2020 paper's background section); the full text was paywalled.
- Evidence: interviews and observation; sample sizes not verified.
- Transfers: yes, as the reason for one overview page per audience.

### 4.3 Open source, practitioners, and newer surveys

**F30. 93% of open source respondents had met incomplete or outdated documentation, and 60% of contributors rarely or never contribute to docs.**

- Source: GitHub, [Open Source Survey 2017](https://opensourcesurvey.org/2017/).
- Evidence: survey, 5,500 respondents randomly sampled from activity on over 3,800 GitHub repositories, plus over 500 from other platforms.
  The page also says docs on project processes are valued more by underrepresented groups, and nearly a quarter of respondents read and write English less than very well; it gives no percentage for the first.
- Context: open source contributors.
- Transfers: yes, in two ways.
  Docs that drift out of date are the common failure, which argues for docs that change with the code.
  A quarter of readers with weaker English argues for plain sentences, which writing.md already asks for.
- Rule: "A change to a behavior a page describes updates the page in the same pull request."

**F31. Practitioners rated faulty installation instructions and faulty tutorials as the most relevant correctness issues (65% each), and erroneous code examples next (59%).**

- Source: Emad Aghajani and others, "Software documentation: the practitioners' perspective", ICSE 2020.
  Read from the authors' posted copy.
  It validates the 162-issue taxonomy of their ICSE 2019 paper, "Software documentation issues unveiled".
- Evidence: two surveys, 146 practitioners, 125 of them from one multinational.
  Respondents suggested testing installation instructions with both team members and outside users, and in throwaway environments such as Docker containers.
- Transfers: yes.
  Installing Dual Input into the Community folder, and a first shared flight, are exactly the pages this finding is about.
- Rule: "Installation and first-flight pages are tested on a machine that has never had Dual Input installed, before each release that changes them."

**F32. Technical documentation was developers' top learning resource in 2025, at 68%, while AI tools for learning rose to 44%, and more developers distrusted AI accuracy (46%) than trusted it (33%).**

- Source: Stack Overflow, [Developer Survey 2025](https://survey.stackoverflow.co/2025/), and its [press release](https://stackoverflow.co/company/press/archive/stack-overflow-2025-developer-survey/).
- Evidence: large self-selected survey.
- Transfers: as context only.

**F33. Repository context files for coding agents didn't generally raise task success and raised inference cost by over 20%; agents followed the instructions in them, and repository overviews didn't help.**

- Source: Thibaud Gloaguen, Niels Mündler-Sasahara, Mark Niklas Müller, Veselin Raychev, and Martin Vechev, [Evaluating AGENTS.md](https://arxiv.org/abs/2602.11988), arXiv, 2026-02-12, revised 2026-09-29.
- Evidence: experiment, coding agents on SWE-bench tasks and a new set of repository issues, across several models.
  Developer-written files gave a marginal gain and generated ones a marginal loss, neither significant.
  The authors recommend context files state non-standard practices and leave out general overviews.
- Context: coding agents fixing issues in Python repositories, not agents reading a docs site.
- Transfers: with changes.
  Some Dual Input developers will work through an agent that reads our developer pages.
  The finding suggests an agent gains most from what it can't infer from the code: our non-standard rules.
- Rule: "A developer page states the rules a newcomer couldn't infer from the code, such as naming conventions the sim shares or what must fail open, as explicit instructions, and doesn't spend words describing the folder tree."

Unverified inference of ours, for the agent-driven reader: a person who isn't a programmer can't judge the code the agent writes, so they need a check they can run or see.
A procedure that ends in an observable result ("the lever moves in both cockpits") lets them verify the agent's work.
Nothing we found tests this.

**F33a. Documentation review runs in five stages: self review, technical review, editorial review, play testing, and post-publication feedback.**

- Source: Avinash Bhat, Ian Arawjo, Disha Shrivastava, and Jin L.C. Guo, ["A second set of eyes": the process and challenges of software documentation review](https://arxiv.org/abs/2608.26232), arXiv, 2026-08-26, accepted at GROUP 2027.
- Evidence: interviews, 31 experienced technical writers.
  Their main difficulties were recruiting expert reviewers, fitting into development timelines, and tools not built for docs.
- Transfers: yes.
  Agents draft and people review, so the review stages are the guide's quality gate, and play testing is the stage a written guide can't replace.

### 4.4 Evidence we'd discard for writing rules

- **DORA, State of DevOps 2021 to 2023:** documentation quality correlated with better delivery and organizational performance ([2022 deep dive](https://cloud.google.com/blog/products/devops-sre/deep-dive-into-2022-state-of-devops-report-on-documentation/)).
  It's a cross-sectional survey about internal documentation, it can't say which writing practices matter, and the multipliers quoted for 2023 come from secondary coverage.
- **GitHub Octoverse 2021:** a roughly 50% productivity boost with up-to-date, reliable docs, with 55% in GitHub's own blog post.
  It's self-reported, the two figures disagree, and the method page didn't load.

---

## 5. Studies of how end users use product help

**F34. Newcomers to feature-rich software all struggled with vocabulary, and those without technical or domain background struggled to start a search at all, valued built-in help more, and succeeded less often. All of them used videos heavily.**

- Source: Kimia Kiani, George Cui, Andrea Bunt, Joanna McGrenere, and Parmit K. Chilana, "Beyond 'one-size-fits-all': understanding the diversity in how software newcomers discover and make use of help resources", CHI 2019.
  Read from the authors' posted copy.
- Evidence: lab and diary study, 26 first-time users of Fusion 360 from varied backgrounds.
  Strategies held steady between lab and home.
  Half of the non-technical newcomers used the built-in help and found it useful, against earlier claims that nobody uses it.
- Context: a 3D modeling application, a mostly educated sample.
- Transfers: yes, strongly, for pilots.
  A beginner simmer who meets "relay server" or "port" faces the same vocabulary gap, and links from the app are our built-in help.
- Rules:
  - "A page the app links to uses the words on the app's screen, and defines any word a beginner wouldn't know in the sentence that uses it."
  - "Give each pilot page a title a simmer would search for."
- Open question: whether short videos belong in pilot docs is a site decision, but the finding says pilots will look for them.

**F35. Users avoid manuals and help, solve problems by asking a colleague or experimenting as often as by consulting help, and complain about finding search terms and about the level of explanation. They want docs that are easy to navigate, at the right technical level, solve problems through examples and scenarios, and are complete and correct.**

- Source: David G. Novick and Karen Ward, "Why don't people read the manual?" and "What users say they want in documentation", both SIGDOC 2006.
  Read from the abstracts.
- Evidence: in-depth interviews, 25 people using applications at work.
- Context: workplace software users, 2006, before today's search and video help.
- Transfers: yes.
  Pilots will ask their crewmate or a Discord channel first, so a page also has to work when one pilot reads it aloud or pastes a link to the other.
- Rule: "Each section of a page has its own address, and its heading makes sense when a pilot pastes it into chat."

**F36. On an average web page, users read about 20% of the words, and at most 28%.**

- Source: Jakob Nielsen, [How little do users read?](https://www.nngroup.com/articles/how-little-do-users-read/), NN/g, 2008-05-05, from Harald Weinreich and others, "Not quite the average: an empirical study of web use", *ACM Transactions on the Web*, 2008.
- Evidence: naturalistic logging, 25 users, 45,237 page views, collected in 2005.
  Visit time was roughly 25s plus 4.4s per 100 extra words.
  Not eyetracking, so how users spent the time is unknown; the sample was above-average in education.
- Context: general web browsing, not task-driven doc use.
- Transfers: with changes.
  A pilot following steps reads more than a browser does, but a pilot scanning for their problem reads like this.

**F37. Readers of unformatted text scan in an F shape: the top lines and the first words of each line get the attention.**

- Source: Kara Pernice, [F-shaped pattern of reading on the web](https://www.nngroup.com/articles/f-shaped-pattern-reading-web-content/), NN/g, 2017-11-12, updating a 2006 eyetracking study.
- Evidence: eyetracking, with examples aggregated over 45 and 47 participants.
  The pattern appears when the text lacks headings, bold, and lists, the user wants to be efficient, and isn't committed to reading every word.
- Transfers: yes.
- Rule: "Start each heading, list item, and step with its most informative words, and the step's action before its reason."

**F38. Readers, including specialists, prefer plain language, and the preference grows with how complex the issue is.**

- Source: Christopher R. Trudeau, "The public speaks: an empirical study of legal communication", 2012, as cited by GOV.UK's content design guidance and a Companies House blog post (2018-01-10).
  Seen only secondhand: about 80% preferred plain-English sentences, and over 85% of former legal clients did.
- Evidence: survey with paired plain and traditional versions; secondhand here.
- Context: legal writing.
- Transfers: yes, as the answer to "experienced simmers and developers want technical prose".
  writing.md already asks for plain words, so this mainly settles an argument we'd otherwise have page by page.

---

## 6. Practitioner guides

### 6.1 Write the Docs

**F39. Write the Docs' documentation principles: skimmable, exemplary, consistent, current, discoverable, addressable, cumulative, complete, beautiful, and ARID (accept repetition in documentation).**

- Source: [writethedocs.org/guide/writing/docs-principles](https://www.writethedocs.org/guide/writing/docs-principles/), community-written, undated.
- Evidence: opinion throughout.
  The page cites no studies.
- Points that change how a page is written:
  - Current: treat wrong documentation as worse than none.
  - Addressable: every section has a link a reader can share (agrees with F35).
  - Cumulative: prerequisites come before what needs them, especially in tutorials.
  - Complete: cover what the page chose to cover, or say up front where coverage stops.
  - ARID: some repetition is unavoidable; see the EPPO conflict in section 2.
- Transfers: yes, for current, addressable, and complete.
- Rule: "If a page covers part of a topic, its first paragraph says which part, and links to where the rest is."

**F40. Test docs as code: a failing build, link and HTML checks, and a prose linter such as Vale.**

- Source: [writethedocs.org/guide/tools/testing](https://writethedocs-www.readthedocs.io/guide/tools/testing/).
- Evidence: practitioner practice; GitLab's docs run Vale in CI as one public example.
- Transfers: yes; Dual Input already lints prose with prose-lint.
  The guide's rules that a machine can check should be written so a linter can check them.

**F41. Don't make an FAQ the main documentation: FAQs go stale, gather unrelated content, and rarely reflect real questions.**

- Source: Write the Docs, [beginner's guide to writing documentation](https://www.writethedocs.org/guide/writing/beginners-guide-to-docs/).
- Evidence: opinion.
- Transfers: yes, as a page-level rule: an answer goes on the page about its task.

### 6.2 Docs for Developers

Jared Bhatti, Sarah Corleissen, Jen Lambourne, David Nuñez, and Heidi Waterhouse, *Docs for Developers: An Engineer's Field Guide to Technical Writing*, Apress, 2021; a second edition adds AI-assisted writing.
The book follows a fictional team launching a product.
We couldn't read the book in this session, only its publisher page and listings.
What we could confirm: chapter 1 covers understanding the audience and testing assumptions with a friction log, and chapter 9 covers measuring documentation quality.

Recalled from the book, not re-verified in this session, so confirm before citing:

- Chapter 9 frames quality as functional (accessible, purposeful, findable, accurate, complete) and structural (clear, concise, consistent), and says functional quality matters more.
  This matches Diátaxis's split (F12b).
- Chapter 5 asks that code samples be explained, concise, clear, usable and extensible, and trustworthy, which means tested.

The evidence base is the authors' experience at Google and elsewhere: team reports and opinion.

**F42. A friction log is a narrative of one realistic task, written by someone acting as an outside user, recording each step, search, and link, and marking the moments that delighted, frustrated, or would have made them quit.**

- Source: Aja Hammerly, [An introduction to friction logging](https://developerrelations.com/guides/an-introduction-to-friction-logging), 2018-07-08, describing Google developer relations practice; the book's chapter 1 also uses it.
- Evidence: team practice, no measurement.
  New staff make good loggers because they lack the knowledge that hides rough spots.
- Transfers: yes, with a change that suits us: an agent with no project context can write a first friction log against a draft page, and a real pilot or author writes the second.
  The agent version is untested.
- Rule: "Before a tutorial or how-to is published, someone who didn't write it follows it and writes a friction log, and each moment marked frustrating or quitting gets fixed or answered."

---

## 7. Where the sources disagree

| Question | One side | Other side | Our read |
| --- | --- | --- | --- |
| Keep each kind of content on its own page? | Diátaxis: don't mix; link instead (F4, F8) | Robillard and DeLine (F24), Meng 2019 and 2020 (F27, F28), Pigweed (C3), Canonical (C4): readers wanted concepts inside the task, on fewer pages | Keep the kinds as a test of each sentence, not as page boundaries. A task page carries the concept it needs in a sentence or two. |
| Complete steps, or leave some for the reader to discover? | Carroll 1987: deliberately incomplete steps encourage exploration | Diátaxis (F2), Williams and Farkas (C6), Kirschner et al. (C8): give complete, reliable guidance | Complete steps. The measured gains in F17 came alongside brevity, real tasks, and error recovery, which no one disputes. |
| Link richly, or keep a continuous narrative? | EPPO (F16): link out so the reader chooses the level | Robillard and DeLine (F24): continuous narrative, fragmentation hides what exists | Link out for depth, never for a step the task needs. |
| Assume a qualified reader? | EPPO (F15): don't teach basics | Diátaxis tutorials: assume nothing; Farkas (C7): layer for novices | Each page names who it's for; teach basics only in tutorials and marked layers; expertise reversal (F21) says not inline. |
| "We" in a tutorial? | Diátaxis (F5): "we" for the shared effort | writing.md: "we" is the project | "You" for the reader, "we" for the team. |
| Repeat context on every page? | EPPO (F13), ARID (F39): yes, so the page stands alone | writing.md: write a value once | Repeat the sentence of context; link to the home of any value the reader acts on. |
| How much evidence is behind the frameworks? | Diátaxis and EPPO present their principles as settled | Johnson (2023) and Wayne (C1) note no research tests them | Treat them as checklists; prefer the measured findings where they conflict. |

---

## 8. Candidate rules for the guide

Each rule below is new relative to writing.md, or sharpens one of its rules for public docs.
The finding numbers point to the evidence.
Rules backed by an experiment or a survey come first in each group.

### Before drafting

1. A page states, before its first sentence, who it's for and what they already know (C2, F15, F21).
2. A page has one kind: tutorial, how-to, reference, explanation, or overview (Diátaxis; overview from C1, C9, F29). The kind decides its pattern (F16a).
3. A task page starts from what the reader wants to happen in their world, in their words: the cockpit for pilots and authors, Dual Input's behavior for developers (F18, F24, F34).

### Opening a page

4. The first paragraph says what the reader can do after reading and who the page is for (F14). A page the app links to opens with the situation the reader is in when they click (F14, F34).
5. If the page covers only part of a topic, it says so and links to the rest (F39).

### Steps

6. Steps are complete; none is left for discovery (C6, C8).
7. Where a step commonly fails, it says what the reader sees when it failed and what to do, in the step (F19, F3).
8. A tutorial names its setup in its first lines and is followed end to end on a clean setup by someone who didn't write it before publishing (F2, F31, F42).
9. A tutorial offers no alternatives, and gives at most a sentence of why per step (F4).
10. A how-to's title is "How to" plus the reader's goal (F6), and a branch starts with its condition (F7).

### Concepts and depth

11. A task page holds every concept the task needs, in a sentence or two at the point of need, and links out for depth (F27, F28, C3, C4).
12. Beginner help on a page that also serves experts goes in a marked layer the expert can skip (C7, F21).
13. An explanation answers one why question stated before drafting, and names the alternatives we didn't pick (F11, F24 on intent).

### Examples and reference

14. Every example runs or loads as copied, with real values, and a sentence says what it shows and what to change (F24, F25, F26, F28).
15. When prose names a key or function, the example beside it contains it (F28).
16. Reference follows the structure of the thing described, gives every entry the same fields, and each entry says what it's for and when you'd use it (F9, F10, F24).

### Words

17. A pilot page uses the words on the app's screen and the words a simmer would search for, and defines any term a beginner wouldn't know where it's used (F18, F34, F35).
18. Headings, steps, and list items start with their most informative words (F37).
19. "You" for the reader, "we" only for the Dual Input team (F5).

### For readers working through an agent

20. Developer pages state the rules a newcomer couldn't infer from the code as explicit instructions, and skip descriptions of the folder tree (F33).
21. Procedures end in a result the person can see or a command they can run, so a non-programmer can check what their agent did (inference, unverified).

### Review and upkeep

22. A reviewer checks every claim against the product or code before reading for style (F25, F12b).
23. A change to a behavior a page describes updates the page in the same pull request (F30, F39 on keeping docs current).
24. Each section has its own link, with a heading that makes sense pasted into chat (F35, F39).

---

## 9. What we'd discard, and why

- **Diátaxis's one-kind-per-page separation as a hard rule:** three studies and two team reports found readers wanted concepts in the task (section 7).
  Keep the kinds; drop the wall.
- **Carroll's guided exploration (deliberately incomplete steps):** the one part of minimalism its own sympathetic critics reject, and the classroom evidence on novices goes against it (C6, C8).
- **EPPO's "link richly" as written:** it conflicts with the developer evidence on fragmentation (F24); keep it only for changes of level.
- **The "we" of Diátaxis tutorials:** conflicts with our voice rule and confuses who's speaking (F5).
- **Productivity multipliers from DORA and Octoverse:** correlational or self-reported, and silent on how to write (section 4.4).
- **Reading-percentage figures as page-length targets:** the 2005 browsing data (F36) describes casual browsing, not a pilot following steps; use it as a reason to front-load, not as a word budget.

---

## 10. Already in writing.md, so not new

Lead with the answer; one document, one job; describe the current state; headings that name the content; numbered steps with one action each, the condition first, and what you'll see when it worked; link text that names the target; concrete, sourced, never invented; plain words and the cut list; one word for one thing; we and you; the Oxford comma and American spelling.
The guide for docs builds on these and needs to restate only where it overrides them: the kinds of document, "we", and how much context a page repeats.

---

## 11. Gaps and what would settle them

- **How pilots arrive.** EPPO assumes arrival by search and link; for us, links from the app are known, but search and friend links aren't.
  Site analytics after launch would settle the share.
- **Whether agents read our pages well.** F33 tested context files in repositories, not docs sites.
  A small trial, an agent given a developer page and a task, measured on success, would settle it for us.
- **Videos for pilots.** F34 says newcomers use them heavily; whether short clips beat screenshots for a two-cockpit action is untested.
- **Mirel 1998 and van der Meij and Carroll 1995 at first hand.** We saw the principles list and Redish's experiment only through a 2000 student review; reading the originals would firm up section 3.
- **Docs for Developers.** The quality framework and code-sample rules are recalled, not re-read; the book itself would settle them.
- **Meng et al. 2018's sample sizes.** The paper was paywalled.
