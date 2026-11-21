# Docs research: the sentence, the page, and how people read

These notes compare five bodies of guidance and research with `.claude/rules/writing.md`, for a docs guide that will sit beside it.
Pages were read on 2026-11-21.
Site organization and which pages exist are out of scope, except where an idea changes how one page is written.

Evidence grades used below:

- **Measured:** an experiment, eyetracking study, survey, or log study, with what was measured and on whom.
- **Team report:** a team says what worked for it, without a controlled comparison.
- **Opinion:** a house rule, a consensus, or an argument from principle.

Most style-guide rules are opinion.
That doesn't make them wrong, but it means the context they were written for decides whether they transfer.

Readers, abbreviated below:

- **Pilots:** simmers from beginners to experienced, often arriving from a link in the app or from a friend, mid-task or curious.
- **Developers:** people extending Dual Input, some of them non-programmers working through an AI coding agent.
- **Profile authors:** people writing the YAML-and-JavaScript files for one aircraft, new and experienced, some reading deeper into how Dual Input works.

---

## 1. Google developer documentation style guide

Source: Google, developers.google.com/style, a living guide with no named author, read 2026-11-21.
Context: one guide for documentation of hundreds of developer products, written by technical writers and engineers, much of it translated.
The guide calls itself "guidelines, not rules" and ranks sources: a project's own style first, then Google's guide, then Merriam-Webster, Chicago, and Microsoft's guide (developers.google.com/style).

### G1. A project guide needs a stated fallback

- **Claim:** A project's style overrides the general guide, and a named fallback settles what the project's guide doesn't cover.
- **Evidence:** Opinion.
- **Context:** Many teams with product-specific terms under one general guide.
- **Transfers:** Yes. Agents drafting docs will meet cases neither writing.md nor the docs guide covers, and without a named fallback each agent invents its own answer.
- **Rule:** "Where this guide is silent, follow writing.md. Where both are silent, follow Google's developer documentation style guide."

### G2. Second person, and "we" only for the organization

- **Claim:** Address the reader as "you"; use "we" only for the organization that wrote the page, and "the user" only for the end user of what the reader builds.
- **Source:** developers.google.com/style/person.
- **Evidence:** Opinion.
- **Context:** Developer docs where the reader does the task.
- **Transfers:** Yes, for all three readers. The conversational-style meta-analysis (R13) backs it with measurement.
- **Rule:** "Write to the reader as 'you' on every page. 'We' is the Dual Input team, as in 'we recommend'; never 'we' for the reader and the writer together, as in 'now we open the profile'."

### G3. Present tense for what happens, "will" only for what happens later

- **Claim:** Describe results in the present ("the server sends an acknowledgment"); use "will" only for an event that happens later, such as an asynchronous one, and avoid "would".
- **Source:** developers.google.com/style/tense.
- **Evidence:** Opinion.
- **Transfers:** Yes. It conflicts with writing.md's "future for consequences" and its own example "you'll see the lever move". In a step, the reader is doing the thing now, so the present ("the lever moves on your crewmate's screen") reads as a fact to check.
- **Rule:** "State the result of a step in the present tense. Use 'will' only when the result comes later than the reader would look for it, such as after the next flight loads."

### G4. Condition and goal before the instruction

- **Claim:** Put the circumstance, condition, or goal before the instruction, so a reader it doesn't apply to can skip it.
- **Source:** developers.google.com/style/sentence-structure; also "Put conditions before instructions" in the highlights.
- **Evidence:** Opinion. Dixon's experiments on goal-action order in written directions (Journal of Verbal Learning and Verbal Behavior, 1982) are often cited for this, but we couldn't read the results, so the research basis is unverified.
- **Transfers:** Yes. writing.md already makes this an exception for procedures; in docs most prose is instruction, so the exception becomes the norm.
- **Rule:** "In any sentence that tells the reader to act, put the condition or the goal first: 'If your crewmate is flying, ...', 'To hand over the controls, ...'."

### G5. How a procedure is written

- **Claim:** A procedure has a complete introductory sentence (not a fragment the steps complete), one action per step, the location before the action, the goal before the action, the result after the action in the same step, the reason after the action, an imperative verb first, an "Optional:" prefix for optional steps, prerequisites before step 1, one recommended method, and no "please".
  A single step isn't numbered.
  Sequential menu choices combine into one step with `>`.
- **Source:** developers.google.com/style/procedures.
- **Evidence:** Opinion; most items give no reason. Prerequisites up front is justified by cognitive accessibility (memory, executive function).
- **Context:** Cloud consoles and command lines.
- **Transfers:** Yes, with two changes.
  Google says not to include keyboard shortcuts, but in MSFS a key binding is often the only way to do something, so pilots need them.
  "One recommended method" fits pilots, but cockpit actions differ by input (mouse, hardware, VR), which may need tabs per input rather than one method.
- **Rule:** see the consolidated step rules in section 8.

### G6. UI elements

- **Claim:** Bold UI labels, match their capitalization, don't use a label as a verb, name the element type only when it helps ("the **Edit** tab", but "click **OK**", not "the OK button"), use "in" for dialogs, panes, and lists and "on" for pages, tabs, and toolbars, name an unlabeled icon by its tooltip, and mark keys with `kbd`.
  Verbs: click (buttons, links), select and clear (checkboxes), enter or type (fields), choose, turn on and turn off (toggles), expand, press (keys).
- **Source:** developers.google.com/style/ui-elements.
- **Evidence:** Opinion. An icon with no accessible name is to be reported as a bug, not described by the picture on it.
- **Transfers:** Yes, with changes. Google's "click" conflicts with Microsoft's and GOV.UK's "select" (M4, U7). Cockpit controls aren't UI elements in this sense: they need the aircraft's own names and physical verbs.
- **Rule:** see section 8, "Naming what the reader touches".

### G7. Notices: rare, skippable, and never holding a required step

- **Claim:** Use notes sparingly; a note must be skippable without failing the task; never put a prerequisite, a step, or a result in a note; a warning means irreversible harm or "don't do this"; stacked notices lose their distinctiveness.
- **Source:** developers.google.com/style/notices.
- **Evidence:** Opinion, citing evidence that readers skip elements outside their focus (see N10).
- **Transfers:** Yes. It agrees with writing.md's callout rule, which allows only an amendment pointer or a warning that costs something.
- **Rule:** "If the reader can fail without it, it isn't a note: put it in the step. Use a warning only for a loss the reader can't undo, and put it before the step it guards."

### G8. Accessibility

- **Claim:** One h1, no skipped levels, link text that makes sense out of context, alt text that conveys intent, no images of text or code, a sentence introducing each table, no meaning by color, icon, size, or position alone, no "above" or "below", sentences under 26 words, "and" instead of "&", captions for video, and every interactive element usable by keyboard.
- **Source:** developers.google.com/style/accessibility. It cites the WHO estimate that about 15% of people have an accessibility need.
- **Evidence:** Opinion grounded in how screen readers and magnifiers behave, and in WCAG.
- **Transfers:** Yes, for all three readers. writing.md covers none of it except link text.
- **Rule:** see section 8, "Accessibility".

### G9. Images and screenshots

- **Claim:** Use an image only when it explains what words can't; crop to the relevant part; keep one OS and one look across screenshots; don't put text in images; put every fact in the text too; alt text of 155 characters or fewer, not starting "Image of"; SVG for diagrams; no animated GIFs; hide personal data with an opaque box, never a blur.
- **Source:** developers.google.com/style/images.
- **Evidence:** Opinion. Cropping is justified by focus and by the screenshot breaking less often when other UI changes.
- **Transfers:** Yes, with one change: the cropping rule meets counter-evidence (R10), which found partial captures worse for learning than full-screen captures or no captures.
- **Rule:** see section 8, "Screenshots and visuals".

### G10. Writing for a global audience

- **Claim:** Short sentences; plain verbs over formal ones; keep "that", "then", and articles; avoid idioms, slang, humor, seasonal and cultural references, phrasal verbs where a single verb works, stacks of more than two nouns, and sentences opening with -ing words; replace ambiguous pronouns with the noun; one term per concept, capitalized the same way everywhere; add a noun after a code keyword ("the `profile.yaml` file").
- **Source:** developers.google.com/style/translation.
- **Evidence:** Opinion, argued from translation cost and mistranslation. No study cited.
- **Context:** Docs that are translated professionally or by machine.
- **Transfers:** Yes. MSFS has a worldwide community, and readers can machine-translate any page in the browser. We have no data on what share of Dual Input's readers read English as a second language (unverified; a docs-site analytics check of browser languages would settle it).
- **Rule:** see section 8, "Sentences".

### G11. Timeless documentation, and no pre-announcing

- **Claim:** Avoid "now", "new", "currently", "latest", "soon", and the like; when something is new, give a version or release date; don't describe future features.
- **Source:** developers.google.com/style/timeless-documentation; the highlights page also says not to pre-announce anything.
- **Evidence:** Opinion; less maintenance, and no assumed knowledge of earlier versions.
- **Transfers:** With changes. It agrees with writing.md's "describe the current state". But decision 049 publishes a page when its commit lands on `main`, before the release that ships its feature, so for weeks a page can describe something pilots don't have yet. Google's "don't pre-announce" can't hold there; a version marker can.
- **Rule:** "A page about a feature that isn't in every supported release says which version brings it, as 'Dual Input 0.5 and later', near the top. Never write 'new', 'now', or 'coming soon'."

### G12. Headings

- **Claim:** Sentence case; a task heading starts with a bare infinitive ("Create an instance"), a concept heading is a noun phrase ("Migration to Google Cloud"); no -ing first word; "Optional:" as a prefix; headings unique and not repeating the page title; no links or code in headings; no numbers in headings.
- **Source:** developers.google.com/style/headings.
- **Evidence:** Opinion; -ing forms translate inconsistently.
- **Transfers:** Yes. It agrees with writing.md's sentence case and parallel headings, and gives them a concrete form.
- **Rule:** see section 8, "Headings and page openings".

### G13. Links

- **Claim:** Every link costs the reader a decision, so limit them; give brief context on the page rather than linking to it; use the target's exact title or a short descriptive phrase as link text, keywords first; never a URL or "click here"; say when a link downloads a file, opens a new tab, or leaves the site.
- **Source:** developers.google.com/style/link-text.
- **Evidence:** Opinion; screen reader users jump between links.
- **Transfers:** Yes. It agrees with writing.md's link-text rule and partly conflicts with "write a value down once" (see C9).
- **Rule:** "Link only to what the reader may need next. If the reader needs a fact to finish this page, give it on this page, in one sentence, and link for the rest."

### G14. Numbers and units

- **Claim:** Spell out zero through nine in prose, use numerals for 10 and up and for every technical quantity, and put a nonbreaking space between a number and its unit (64 GB), except %, degrees of angle, and money.
- **Source:** developers.google.com/style/numbers; developers.google.com/style/units-of-measure.
- **Evidence:** Opinion; numerals scan more easily.
- **Transfers:** Partly. writing.md already has digits for anything measured or compared. It closes up time units ("20ms"), against Google, Microsoft, and the SI convention of a space. NN/g and GOV.UK go further than writing.md toward numerals (N7, U7).
- **Rule:** see C7.

### G15. Words to avoid

- **Claim:** Avoid "easy", "easily", "simple", "just" as filler, "please", "let's", "quickly" in procedures, "e.g.", "i.e.", "click here", "above" and "below" for position, "in order to", "leverage".
- **Source:** developers.google.com/style/word-list; developers.google.com/style/tone.
- **Evidence:** Opinion; what's easy for one reader isn't for another.
- **Transfers:** Yes. writing.md's cut list has most of the spirit, and lacks "easy", "just", "please", "e.g.", "i.e.", "above", and "below", which prose-lint could add for docs.

### G16. Voice

- **Claim:** Conversational and friendly without being frivolous; a knowledgeable friend; no exclamation marks, no cutesy phrasing, no pop-culture references, no internet slang.
- **Source:** developers.google.com/style/tone.
- **Evidence:** Opinion.
- **Transfers:** Yes. It agrees with writing.md's "plain" voice, and the seductive-details research (R14) backs the "no frivolity" half.

---

## 2. Microsoft Writing Style Guide

Source: Microsoft, learn.microsoft.com/style-guide, pages owned by Tonya Fehr per their metadata, with page dates from 2018 to 2026, read 2026-11-21.
Context: one guide for marketing copy, UI strings, and docs, across consumer products and enterprise services, used by Microsoft and widely by others.
Its marketing roots show: the first example of "bigger ideas, fewer words" rewrites a sentence as "Ready to buy? Contact us."

### M1. A warm brand voice that is occasionally fun

- **Claim:** The voice is warm and relaxed, crisp and clear, and ready to lend a hand, and it allows itself to be fun now and then.
- **Source:** learn.microsoft.com/style-guide/brand-voice-above-all-simple-human (2018).
- **Evidence:** Opinion; a brand position.
- **Transfers:** With changes. Warmth as plain helpfulness transfers; fun doesn't, because humor in instructional text measurably lowers learning (R14), and Google and writing.md both rule it out.

### M2. The top 10 tips

- **Claim:** Fewer words; write like you speak; use contractions, including "let's"; get to the point; prune excess words; sentence case; no period at the end of a heading; the Oxford comma; no spaces around em dashes; start statements with a verb and cut "you can" and "there is".
- **Source:** learn.microsoft.com/style-guide/top-10-tips-style-voice (2026-07-02).
- **Evidence:** Opinion.
- **Transfers:** Mostly yes; it agrees with writing.md on brevity, the Oxford comma, sentence case, and cutting weak openers. "Let's" conflicts with writing.md and Google, and both are right for docs, since it implies the writer is doing the task with the reader. The em dash spacing conflicts with writing.md (C8).

### M3. Step-by-step instructions

- **Claim:** A heading says what the steps help the reader do, in parallel form; an introductory sentence only if it adds to the heading; numbered steps; one instruction per step, but combining short steps that happen in the same place is fine; include the final action (**OK**, **Apply**); fit all steps on one screen; a single step gets a bullet; each step a complete sentence; the location before the action.
- **Source:** learn.microsoft.com/style-guide/procedures-instructions/writing-step-by-step-instructions (2026-03-18).
- **Evidence:** Opinion.
- **Transfers:** Yes. "Fit the steps on one screen" is a useful ceiling. Microsoft warns that screen readers may skip the `>` in menu paths and read "Menu Go To Folders", which qualifies Google's `>` rule.

### M4. Input-neutral verbs

- **Claim:** Use verbs that work with any input method (select, open, go to, enter, turn on, move), never "click" or "swipe", because people use mouse, touch, keyboard, voice, pen, and game controllers.
- **Source:** learn.microsoft.com/style-guide/procedures-instructions/describing-interactions-with-ui (2026-10-30); learn.microsoft.com/style-guide/accessibility/writing-all-abilities (2025-01-22).
- **Evidence:** Opinion, argued from accessibility and from Windows running on many input types.
- **Context:** Windows across PCs, tablets, and Xbox.
- **Transfers:** Yes, for the Dual Input apps. GOV.UK reaches the same rule (U7). Google's "click" serves a mouse-only console. In the cockpit, pilots use mouse, hardware, and VR controllers, so a physical verb ("flip the battery switch on") is the input-neutral one there.
- **Rule:** "In the apps, write 'select'. In the cockpit, write what the hand does to the control, as the aircraft names it: 'set the **BATTERY** switch to ON', 'turn the heading knob'."

### M5. Document every input mode

- **Claim:** Product documentation covers every supported mode of interaction, including game controllers.
- **Source:** learn.microsoft.com/style-guide/accessibility/writing-all-abilities.
- **Evidence:** Opinion.
- **Transfers:** With changes. For pilots, whether a Dual Input action works the same from a hardware panel, a VR controller, and a mouse is a real question, and a page should say when it differs. It doesn't mean writing every step three times.

### M6. Scannable content and the F-pattern

- **Claim:** Many unnamed studies show people read in an F shape, so put the most important information top-left; paragraphs of three to seven lines; consistent patterns of formatting and sentence structure; navigation inside long pages.
- **Source:** learn.microsoft.com/style-guide/scannable-content/ (2023-06-20).
- **Evidence:** Opinion citing unnamed studies. NN/g, whose eyetracking named the F-pattern, describes it as a failure mode of unformatted text, not a layout to design for (N2).
- **Transfers:** The patterns-and-consistency advice yes; the F-pattern framing no.

### M7. Headings

- **Claim:** Short, specific, front-loaded, in the reader's words, about what the reader can achieve rather than about features or commands; parallel at each level; questions are allowed.
- **Source:** learn.microsoft.com/style-guide/scannable-content/headings (2018-07-24).
- **Evidence:** Opinion.
- **Transfers:** Mostly. "What the reader achieves, in their words" is the strongest heading rule any source gives. Question headings conflict with writing.md and GOV.UK (C6).

### M8. Global readers and machine translation

- **Claim:** Short sentences; keep "that", "who", and articles; a verb in short headings when needed ("Access is denied"); no idioms or culture-specific references; no modifier stacks; no more than two or three clauses joined by "and", "or", or "but"; subject-verb-object order; one word per concept; few sentence fragments; care with -ing and -ed words.
- **Source:** learn.microsoft.com/style-guide/global-communications/writing-tips (2023-06-14).
- **Evidence:** Opinion.
- **Transfers:** Yes; it agrees with Google (G10) and with writing.md's "one word for one thing".

### M9. Contractions

- **Claim:** Use common contractions; never a noun plus verb ("Microsoft's developing"); avoid "it'll", "there'd", "they'd"; don't mix "can't" and "cannot" in one UI.
- **Source:** learn.microsoft.com/style-guide/word-choice/use-contractions (2019-08-23).
- **Evidence:** Opinion.
- **Transfers:** Yes; it refines writing.md's "contractions are fine". See U4 for the counter-view.

---

## 3. GOV.UK content design

Source: Government Digital Service, "Writing to GOV.UK standards" and the A to Z style guide, guidance.publishing.service.gov.uk (moved from gov.uk/guidance/content-design), read 2026-11-21.
Context: the single website for UK government, which anyone in the country, and people abroad, must be able to use, including people with low literacy, in stressful situations, under a legal duty of accessibility.

### U1. Plain English for everyone, including the least literate reader

- **Claim:** Plain English is mandatory because the audience includes adults with very poor literacy (the page cites Literacy Trust figures, such as about 1 in 6 adults in England) and people whose first language isn't English.
- **Source:** guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/writing-guidelines/clear-language/.
- **Evidence:** Measured, for the population statistics; the link to comprehension is argued, not measured on the page.
- **Transfers:** With changes. Our readers own a gaming PC and MSFS, and their literacy distribution is unknown, so the UK figures don't describe them. The second-language argument does transfer.

### U2. Specialists prefer plain English too

- **Claim:** People with higher literacy prefer plain English because they understand faster, and the more educated and specialist the reader, the stronger the preference.
- **Source:** the same page, citing a 2014 GDS blog post and Christopher Trudeau, "The Public Speaks: An Empirical Study of Legal Communication", Scribes Journal of Legal Writing 14 (2012), SSRN 1843415.
- **Evidence:** Measured, but only stated preference: Trudeau surveyed members of the public on pairs of legal sentences, and about 80% preferred the plain version, more so as the issue got more complex. We couldn't read the paper, so the sample size (described secondhand as "hundreds") is unverified. It measured no comprehension. Martínez and colleagues (R4) did measure it.
- **Transfers:** Yes, for developers and profile authors.

### U3. Sentence and paragraph limits, active voice, the reader's words

- **Claim:** Split sentences over 25 words; no more than 5 sentences a paragraph; active voice, with the passive allowed when the outcome matters more than the actor; "you"; short common words ("buy", not "purchase"); explain a specialist term at first use; use the words users search for.
- **Source:** the clear-language page.
- **Evidence:** Opinion; the thresholds come with no evidence, and none we could trace exists (R7). "The words users search for" is checked against search data, which is a team practice.
- **Transfers:** Yes, with the thresholds as prompts for a second look, not rules. "The words users search for" matters for pilots, who will search the docs for "my crewmate's switches don't move", not for "echo".

### U4. No negative contractions

- **Claim:** Avoid "can't" and "don't", because many users find them harder to read or misread them as the opposite; avoid "should've" and "would've".
- **Source:** clear-language page; A to Z style guide, "Contractions".
- **Evidence:** Asserted as a user-research finding, with no study cited. At best a team report.
- **Context:** Low-literacy readers and second-language readers under stress.
- **Transfers:** With changes. Google, Microsoft, and writing.md all allow contractions. The misreading risk costs most in a warning, where "can" for "can't" reverses the instruction.
- **Rule:** "In a warning, and in any sentence that forbids something, write 'do not' and 'cannot'. Elsewhere, contractions are fine."

### U5. Structure for skimming

- **Claim:** Users skim (citing NN/g's 20 to 28% and the F-pattern), so put the most important thing first and move to detail (an inverted pyramid); headings are descriptive, front-loaded, start with a verb where possible, never a question (hard to front-load, and users want answers), and avoid unexplained technical terms; content must still make sense with the headings removed; no footnotes; a page summary isn't repeated in the first paragraph.
- **Source:** guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/writing-guidelines/clear-structure/.
- **Evidence:** Opinion plus NN/g's research, which it generalizes beyond what NN/g measured (N1).
- **Transfers:** Yes. "Makes sense with the headings removed" is a test writing.md lacks; it catches a paragraph whose subject lives only in its heading, which a screen reader user jumping by paragraph, or a reader arriving from search at an anchor, then can't follow.

### U6. Start from a user need, and publish only what meets it

- **Claim:** Identify the user need before writing, and include only what someone needs to complete the task.
- **Source:** guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/writing-guidelines/meet-user-needs/.
- **Evidence:** Opinion; no research cited.
- **Transfers:** Yes, at the page level: an agent drafting a page should write down whose need it meets before the first sentence, the way writing.md has it name the kind of document.
- **Rule:** "Before drafting, write the page's reader and need in its front matter, as 'Pilot: hand the controls to my crewmate mid-flight'. A sentence that doesn't serve that need goes to another page or goes."

### U7. Formatting rules with accessibility reasons

- **Claim:** Bold only for interface elements in instructions, never for emphasis; "select", not "click", because "not all users click"; no "eg", which screen readers may read as "egg"; numerals for everything except "one" in running text; no block capitals, which are hard to read; no italics; no "please".
- **Source:** guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/style-guides/a-to-z-style-guide/.
- **Evidence:** Opinion; one entry cites GDS user research (users understand "page" for app screens too).
- **Transfers:** Mostly yes. The italics ban and GOV.UK's single quotation marks for interface names outside instructions are British house conventions and don't transfer.

### U8. Must, need, and can

- **Claim:** "Must" for a legal requirement, "need" for a required administrative step, "can" for an option, and no "may be able to".
- **Source:** clear-language page.
- **Evidence:** Opinion.
- **Transfers:** Yes; it agrees with writing.md's modal rule. For docs, "must" means Dual Input won't work otherwise, and "can" marks an option.

---

## 4. Nielsen Norman Group

Context: a UX consultancy whose articles report its own eyetracking and usability studies, mostly of general websites, ecommerce, news, and intranets, often with tens of participants per study.
Its articles are a mix of measurement and opinion, and the older ones are widely cited beyond what they measured.

### N1. "Users read at most 28% of a page" is an upper bound from 2005 browsing logs

- **Claim:** On an average page, users have time to read at most 28% of the words, and more realistically about 20%.
- **Source:** Jakob Nielsen, "How Little Do Users Read?", nngroup.com/articles/how-little-do-users-read/, 2008.
- **Evidence:** Measured, indirectly. Instrumented browsers of 25 users, several of them university staff, logged 59,573 page views in 2005 (Weinreich, Obendorf, Herder, and Mayer, ACM Transactions on the Web, 2008). Nielsen fit dwell time to word count and assumed 250 words per minute. It isn't an eyetracking study, and it averages every kind of page, navigation pages included.
- **Transfers:** With changes. It shows people don't read whole pages while browsing; it says nothing about a pilot following a setup procedure or a profile author reading a design explanation. GOV.UK and many others cite it as a general law.
- **Rule:** none of its own; it supports lead-with-the-answer and headings, which other evidence backs better.

### N2. The F-pattern is what a wall of text produces, not a layout to design for

- **Claim:** Readers scan in an F shape when text is unformatted, the task is about efficiency, and they aren't committed, and the pattern is "bad for users and businesses" because they miss what's on the right and lower down; headings that start with information-carrying words, bullets, and a few bolded keywords break it.
- **Source:** Kara Pernice, "F-Shaped Pattern of Reading on the Web: Misunderstood, But Still Relevant (Even on Mobile)", nngroup.com/articles/f-shaped-pattern-reading-web-content/, 2017.
- **Evidence:** Measured, by eyetracking: the first finding was in 2006, and one 2017 example aggregates 47 participants on one page.
- **Transfers:** Yes. Microsoft's version (M6) gets it backward.

### N3. The layer-cake pattern is the good one, and motivated readers commit

- **Claim:** Readers who scan headings and then read the section they need (the layer-cake pattern) scan most effectively; readers with strong motivation read nearly every word (the commitment pattern), with the best comprehension; subheadings help comprehension even for motivated readers.
- **Source:** Kara Pernice, "Text Scanning Patterns: Eyetracking Evidence", nngroup.com/articles/text-scanning-patterns-eyetracking/, 2019.
- **Evidence:** Measured, by eyetracking; the article doesn't give a total sample.
- **Transfers:** Yes, and it maps onto our readers: a pilot mid-task scans layer-cake style for the step they're on; a profile author reading how echo suppression works commits. Headings serve both.
- **Rule:** "Write headings a reader can scan alone to find their section: each says what the section holds, in the words the reader would search for."

### N4. Concise, scannable, and objective text measured better

- **Claim:** Rewriting a promotional site to be concise improved a combined usability score by 58%, scannable by 47%, objective (no marketing language) by 27%, and all three together by 124%.
- **Source:** John Morkes and Jakob Nielsen, "Concise, SCANNABLE, and Objective: How to Write for the Web", nngroup.com/articles/concise-scannable-and-objective-how-to-write-for-the-web/, 1997.
- **Evidence:** Measured. Between-subjects, 51 experienced web users recruited by Sun, about 10 per condition, one seven-page Nebraska tourism site; measures were task time, errors, memory, sitemap drawing, and satisfaction. The authors list the caveats themselves: one small site, small groups, tasks without search.
- **Transfers:** Yes, with caution about its age and size. "Objective" supports writing.md's cut list of praise words; the docs will be tempted toward selling Dual Input, and this is the one measurement against it.

### N5. Experts want plain language, and don't want what they know explained

- **Claim:** Domain experts want the same succinct, scannable, plain text as everyone; shared jargon is fine when the audience knows it; explaining what experts know alienates them, so put explanations in a layer they can skip, such as a link.
- **Source:** Hoa Loranger, "Plain Language Is for Everyone, Even Experts", nngroup.com/articles/plain-language-experts/, 2017.
- **Evidence:** Measured qualitatively: quotes from a usability study with experts in science, technology, and medicine; the sample isn't given. It recommends grade-level targets measured by readability tools, which R6 argues against.
- **Transfers:** Yes, for profile authors, experienced pilots, and developers. It agrees with the expertise reversal effect (R15).

### N6. Readers see the first two words

- **Claim:** Scanning readers see about the first two words (11 characters) of a link, heading, or list item, so those words must carry the meaning.
- **Source:** Jakob Nielsen, "First 2 Words: A Signal for the Scanning Eye", nngroup.com/articles/first-2-words-a-signal-for-scanning/, 2009.
- **Evidence:** Measured. 80 participants, skewed young and college-educated, predicted the destinations of 20 truncated links; 35% of the links gave no clue. The truncation was artificial.
- **Transfers:** Yes.
- **Rule:** "Start each heading, link, and list item with the word that tells it apart: 'Echo suppression in profiles', not 'How profiles handle echo suppression'."

### N7. Numerals stop the scanning eye

- **Claim:** Write numbers as digits on the web, because digits draw fixations from readers who skip the surrounding text, except for vague amounts and for low-literacy readers who don't scan.
- **Source:** Jakob Nielsen, "Show Numbers as Numerals When Writing for Online Readers", nngroup.com/articles/web-writing-show-numbers-as-numerals/, 2007.
- **Evidence:** Measured, by eyetracking observation; no figures given.
- **Transfers:** Yes. It conflicts with Google's spelled-out zero to nine and leans further than writing.md's "a count under 10 can be a word".

### N8. The inverted pyramid

- **Claim:** Put the takeaway first, then supporting detail by how widely it interests readers, so a reader who stops early still has the point.
- **Source:** Amy Schade, "Inverted Pyramid: Writing for Comprehension", nngroup.com/articles/inverted-pyramid/, 2018.
- **Evidence:** Opinion, linking to NN/g's reading-behavior studies; no new data.
- **Transfers:** Yes; it is writing.md's "lead with the answer".

### N9. Help is task-focused, concrete, searchable, and brief

- **Claim:** Documentation focuses on the user's task, lists concrete steps, is searchable and short, can open with a high-level overview, and gives text alongside any video.
- **Source:** Alita Kendrick, "Help and Documentation (Usability Heuristic #10)", nngroup.com/articles/help-and-documentation/, 2020.
- **Evidence:** Opinion with product examples.
- **Transfers:** Yes.

### N10. Readers skip what looks like an ad

- **Claim:** Users ignore elements that look different from the content, such as a small colored box with fancy formatting, and content near them.
- **Source:** Kara Pernice, "Banner Blindness Revisited", nngroup.com/articles/banner-blindness-old-and-new-findings/, 2018.
- **Evidence:** Measured, by eyetracking, with 26 participants per page in its examples.
- **Transfers:** Yes, with caution: docs pages carry no ads, so the habit is weaker there, but a styled callout box is the docs element most like one. It backs G7 and writing.md's callout rule: what the reader must do belongs in the step, not in a box.

---

## 5. Plain-language and instruction research

### R1. The US federal plain language guidelines

- **Claim:** Write for your audience, address one person, organize to the reader's needs, keep it short and conversational, design for reading, and test your assumptions with readers.
- **Source:** Plain Language Action and Information Network, Federal Plain Language Guidelines, March 2011, now reorganized at plainlanguage.gov/guidelines/; the Plain Writing Act of 2010 requires it of US agencies.
- **Evidence:** Opinion and consensus, with case studies on the site.
- **Context:** US government documents for the public.
- **Transfers:** Yes. "Test your assumptions" is the item writing.md lacks: writing.md's finishing steps are a read at speed and agent reviews, and neither puts a page in front of a reader who has to use it.
- **Rule:** "Before a page that pilots follow ships in a release, a pilot who didn't write it follows it in the sim, and we fix each place they stopped." (A cost to weigh, not free.)

### R2. Kimble's 50 studies: the direction holds, the numbers don't travel

- **Claim:** Plain language saves organizations time and money, and readers, educated ones included, prefer it.
- **Source:** Joseph Kimble, Writing for Dollars, Writing to Please, Carolina Academic Press, 2012 (2nd edition 2023), summarizing 50 studies and examples.
- **Evidence:** Mostly case reports and before-and-after comparisons, a few controlled tests. Retellings of single results disagree: the US Navy memo study is quoted as 17 to 23% and as 17 to 27% less reading time, with savings from $27 million to $350 million a year. We couldn't check the book.
- **Transfers:** The direction yes; no figure from it should go into our guide.

### R3. Plain wording helps, but doesn't teach a hard concept

- **Claim:** Redrafting legal contracts in plain words and sentence structure improved non-experts' comprehension, but their comprehension stayed very low, partly because the legal concepts conflicted with what readers already believed.
- **Source:** Michael Masson and Mary Anne Waldron, "Comprehension of legal contracts by non-experts: Effectiveness of plain language redrafting", Applied Cognitive Psychology 8(1), 1994.
- **Evidence:** Measured; paraphrase and question-answering tasks; a later replication describes the sample as 24 clerical staff and 24 students reading four 400-word contracts.
- **Transfers:** Yes. A beginner profile author who reads a plain sentence about echo suppression still needs the concept built for them; plain sentences are necessary and not enough.
- **Rule:** "When a page leans on a concept the reader may not have, such as why a write comes back as a change, explain it with one concrete case before the instruction that depends on it, or link the page that does."

### R4. Experts comprehend plain text better too

- **Claim:** Lawyers, like laypeople, recalled and understood contract text worse in legalese than in a plain version with the same meaning, and rated the plain version better and equally enforceable; long definitions embedded mid-sentence (center-embedding) were the main cause.
- **Source:** Eric Martínez, Francis Mollica, and Edward Gibson, "Even lawyers do not like legalese", PNAS 120(23), 2023; summarized at news.mit.edu/2023/new-study-lawyers-legalese-0529.
- **Evidence:** Measured; two experiments with more than 100 US lawyers each. Recall was about 45% for legalese and above 50% for plain text among lawyers, and about 38% against 45 to 50% among non-lawyers (from MIT's summary; we didn't read the full paper).
- **Transfers:** Yes, for developers and profile authors. It also gives a sentence-level rule writing.md lacks: a long definition in the middle of a sentence is the measured culprit.
- **Rule:** "Define a term in its own sentence before the sentence that uses it. An inline definition is a few words, as 'the core, Dual Input's main program'; anything longer gets a sentence."

### R5. Readability formulas don't measure comprehension

- **Claim:** Readability formulas ignore differences between readers, the effect of content, layout, and retrieval aids, and the subtler causes of comprehension, because they count only surface features.
- **Source:** Janice (Ginny) Redish, "Readability formulas have even more limitations than Klare discusses", ACM Journal of Computer Documentation 24(3), 2000.
- **Evidence:** A literature review.
- **Transfers:** Yes, as a reason to discard grade-level targets. NN/g (N5) recommends them; GOV.UK's current guidance sets no reading age that we found.

### R6. Sentence-length thresholds have no traceable evidence

- **Claim:** The widely repeated figures that readers understand 100% of 8-word sentences and over 90% of 14-word ones, attributed to the American Press Institute, have no primary source anyone can point to.
- **Source:** Ann Wylie's posts on prsay.prsa.org (2009) and wyliecomm.com repeat the figures; when a reader asked for the study, the answer was that the Institute never published it.
- **Evidence:** None traceable.
- **Transfers:** The thresholds (Google under 26, GOV.UK 25, NN/g 15 to 20) are conventions, useful as lint prompts and not as rules. writing.md's test, read once at speed, is the better rule.

### R7. Minimal manuals: act first, recover from errors, cut the rest

- **Claim:** Manuals that let learners start real tasks at once, cut explanation that doesn't serve action, and help them recognize and recover from errors teach faster and better than conventional manuals.
- **Source:** John Carroll, Penny Smith-Kerker, James Ford, and Sandra Mazur-Rimetz, "The Minimal Manual", Human-Computer Interaction 3(2), 1987; Ard Lazonder and Hans van der Meij, "The minimal manual: is less really more?", International Journal of Man-Machine Studies 39(5), 1993; Hans van der Meij and John Carroll, "Principles and heuristics for designing minimalist instruction", Technical Communication 42(2), 1995.
- **Evidence:** Measured. Carroll's two experiments found more efficient learning than with a commercial manual (we read only the abstract); the 1993 replication randomly assigned 64 Dutch first-year students and found minimal-manual users learned faster and better; a second 1993 study by the same authors reported about 50% more tasks done and more self-initiated error recovery. Critics note the designers knew the manual they compared against and chose the test tasks; all of it is word processors from the 1980s and early 1990s.
- **Transfers:** Yes. The part writing.md lacks is error recovery: its step rule says what you'll see when a step worked, not what you'll see when it didn't.
- **Rule:** "Where a step commonly fails, say right after it what the reader sees when it failed and what to do: 'If the **Join** button stays gray, your crewmate hasn't opened the session yet.'"

### R8. Readers act first and read when stuck

- **Claim:** Users skip instructions to act, open help only when stuck, and leave as soon as they're unstuck, so they enter a procedure in the middle; Hughes: "Users don't read procedures."
- **Source:** John Carroll and Mary Beth Rosson, "Paradox of the active user", in Interfacing Thought, MIT Press, 1987 (from memory; not re-read for these notes); Mike Hughes, "Procedures: The Sacred Cow Blocking the Road?", uxmatters.com, 2007.
- **Evidence:** Observation (Carroll and Rosson) and anecdotes from usability testing (Hughes): a user read "Install the Modem Installation diskette before doing anything else" as "Install the modem" and inserted the card first.
- **Transfers:** Yes, for pilots especially.
- **Rule:** "Start each step with its action, and put a must-do-first in its own step before the step it guards, not in a clause after the verb."

### R9. Screenshots: full-screen captures taught better than cropped ones

- **Claim:** In manuals with identical text, screenshots made no difference to completing tasks with the manual open; for learning, the full-screen and text-only manuals both beat the manual with partial (cropped) captures; "The use of full-screen captures is preferable to partial ones" (Gellevij and colleagues, 1999).
- **Source:** Mark Gellevij, Hans van der Meij, Ton de Jong, and Jules Pieters, "The effects of screen captures in manuals: a textual and two visual manuals compared", IEEE Transactions on Professional Communication 42(2), 1999.
- **Evidence:** Measured; we read only the abstract, which doesn't give the sample. Gellevij and van der Meij's later work argues full-screen captures help readers switch attention between manual and screen and build a picture of where things are.
- **Context:** Paper manuals for 1990s desktop software.
- **Transfers:** With changes. It contradicts Google's crop rule (G9). For a pilot finding a control in an unfamiliar window, a capture that shows where the control sits is the useful one; for confirming a state ("the status shows **Connected**"), a crop is enough.
- **Rule:** see section 8.

### R10. Video can beat paper for learning software

- **Claim:** Video-only and mixed tutorials, built to design guidelines, beat a paper-only tutorial for learning software.
- **Source:** Jelle van der Meij and Hans van der Meij, "A comparison of paper-based and video tutorials for software learning", Computers & Education 78, 2014.
- **Evidence:** Measured; abstract only; other studies are mixed, with one favoring paper and one finding no difference.
- **Transfers:** With changes, and outside the sentence-level scope: a short clip may serve a spatial cockpit action, always with the text equivalent Google and NN/g require.

### R11. Warnings work before the step, and wear out with repetition

- **Claim:** A warning placed before procedural instructions leads to more compliance than one placed after; repeated exposure to the same warning design lowers attention to it.
- **Source:** Laboratory experiments by Michael Wogalter and colleagues in the early 1990s (Wogalter, Kalsher, and Racicot, "Behavioral compliance with warnings: effects of voice, context, and location", Safety Science 16, 1993, is the likely paper; we found the placement result in an abstract without its authors); habituation from Kim and Wogalter (2009) as described by Bravo-Lillo and colleagues (Microsoft Research) and later work by Vance and colleagues (2017).
- **Evidence:** Measured, but we didn't read the papers; the attributions are unverified.
- **Context:** Product safety and security warnings.
- **Transfers:** Yes. It gives writing.md's "warning that costs something" its placement and its scarcity.
- **Rule:** "Put a warning before the step it guards, and say what goes wrong and how to avoid it: 'If you close Dual Input mid-flight, your crewmate's controls freeze until you reconnect.' Use few, so each is read."

### R12. Writing to "you" helps learning, in short sessions

- **Claim:** Instructional text in a conversational style, addressing the reader as "you", improves retention (d = 0.30, 30 studies) and transfer to new problems (d = 0.54, 25 studies), and readers find it friendlier and easier; the effect fades in sessions longer than about 35 minutes.
- **Source:** Paul Ginns, Andrew Martin, and Herbert Marsh, "Designing instructional text in a conversational style: A meta-analysis", Educational Psychology Review 25, 2013.
- **Evidence:** Measured; 22 sources, 3,312 students.
- **Context:** Student learning in short lessons.
- **Transfers:** Yes, for every page; most docs visits are short.

### R13. Interesting irrelevant details lower learning

- **Claim:** Adding interesting but irrelevant material, such as anecdotes, jokes, and trivia, lowers learning.
- **Source:** Narayanan Sundararajan and Olusola Adesope, "Keep it Coherent: A Meta-Analysis of the Seductive Details Effect", Educational Psychology Review 32(3), 2020.
- **Evidence:** Measured; 58 studies, more than 7,500 students, mostly 6 to 12 minute sessions; we didn't read the effect size.
- **Transfers:** Yes. It backs Google's "no cutesy" and writing.md's "no rhetoric" against Microsoft's "occasionally fun". A pilot-facing page will be tempted toward cockpit anecdotes; they cost comprehension.

### R14. Guidance that helps novices can hurt experts

- **Claim:** Instructional guidance a novice needs becomes redundant for a more experienced learner and can lower their performance (the expertise reversal effect).
- **Source:** Slava Kalyuga, Paul Ayres, Paul Chandler, and John Sweller, "The expertise reversal effect", Educational Psychologist 38(1), 2003; Kalyuga, Educational Psychology Review, 2007.
- **Evidence:** Measured, across many cognitive-load experiments reviewed in the papers.
- **Transfers:** Yes. All three of our readers range from new to experienced. One page can't carry a beginner's explanation inline and serve an expert, so the page needs a reader in mind and a skippable layer for the other one.
- **Rule:** "Write each page for one level of reader, and say near the top what it assumes. Put the explanation a newer reader needs in a linked page or an expandable section, not in the steps."

### R15. Developers start from examples and skip concept pages

- **Claim:** Many developers learn an API opportunistically, starting from example code and searching for details, while others read systematically; concept pages get little time; examples with placeholders that block copy-and-paste are a barrier; concepts are best introduced inside the task that needs them, and repeated in code comments.
- **Source:** Michael Meng, Stephanie Steinhardt, and Andreas Schubert, "How Developers Use API Documentation: An Observation Study", Communication Design Quarterly, ACM SIGDOC, 2019; also their "Application Programming Interface Documentation: What Do Software Developers Want?", Journal of Technical Writing and Communication 48(3), 2018; Martin Robillard, "What makes APIs hard to learn?", IEEE Software, 2009, and with Robert DeLine, Empirical Software Engineering 16, 2011.
- **Evidence:** Measured. Meng 2019 observed 11 developers on five REST API tasks with screencasts and eyetracking; about 49% of time was in the docs, about 18% in the reference, about 21% in recipes and samples, and about 8% on the concepts page. Robillard surveyed and interviewed more than 440 Microsoft developers and found documentation the most severe obstacle.
- **Transfers:** With changes. Profile authors resemble API users: they'll copy an existing profile and edit it. Developers working through an AI agent will likely paste or point the agent at a page, so complete examples matter to them too (unverified; nothing here measured agents).
- **Rule:** "On a profile-author page, give a complete, working example the reader can copy, taken from a real profile, with a placeholder only where the value must be theirs, and say right after the block what each placeholder is."

### R16. Every page is page one

- **Claim:** A reader arrives at any page from search or a link, so each page is self-contained, establishes its own context, has one specific purpose, stays at one level, assumes a qualified reader, and links richly.
- **Source:** Mark Baker, Every Page Is Page One, XML Press, 2013, and his everypageispageone.com blog.
- **Evidence:** Opinion from practice.
- **Transfers:** Yes, at the page level, and the brief says pilots often arrive from a link in the app or from a friend. It qualifies writing.md's "write a value down once" (C9).
- **Rule:** "Open each page as if it's the reader's first: one sentence of context saying where this fits, then the answer."

---

## 6. Where the sources disagree with each other

| Question | One side | Other side | Which for us |
| --- | --- | --- | --- |
| Verb for a button | Google: "click" | Microsoft and GOV.UK: "select" | "select" in the apps; physical verbs in the cockpit (M4) |
| Numbers under 10 | Google and Microsoft: spell out | NN/g and GOV.UK: numerals, by eyetracking | numerals for anything the reader acts on or compares (N7) |
| Em dash spacing | Google and Microsoft: no spaces | writing.md: a space each side | either, one convention per repository (C8) |
| Contractions | Microsoft: encouraged, "let's" too | GOV.UK: no negative contractions | contractions, but "do not" in warnings (U4); no "let's" |
| Question headings | Microsoft: allowed | GOV.UK and writing.md: never | never; troubleshooting headings state the symptom (C6) |
| Screenshots | Google: crop to the relevant part | Gellevij 1999: full-screen captures taught better | show where it sits when the reader must find it; crop to confirm a state (R9) |
| Placeholders in code | Google: `PLACEHOLDER` with an explanation | Meng 2019: placeholders blocked copy-and-paste | complete examples, placeholders only for the reader's own values (R15) |
| Combining steps | Google: one action per step, except menu paths with `>` | Microsoft: short steps in one place may combine | one action per step; a menu path counts as one (C4) |
| Repeating information | Google: reference a repeated procedure; writing.md: write once, link | Google: brief context on the page beats a link; Baker: self-contained pages; Meng: repeat critical background | single-source it, show it where needed (C9) |
| Concepts and tasks | writing.md: one document, one job | Meng 2019: introduce concepts inside the task | a task page carries the one concept its steps need, in a sentence or two, and links the concept page (C10) |
| Tone | Microsoft: some fun allowed | Google, writing.md, R13: no frivolity | no humor in docs |
| The F-pattern | Microsoft: design for it | NN/g: it's the symptom of a wall of text | NN/g |
| How much users read | GOV.UK: 20 to 28%, as a general law | NN/g's own caveats: an upper bound from 25 users' browsing in 2005 | design for skimming; don't cite the figure |

---

## 7. Comparison with writing.md

### Agreements

These writing.md rules match the sources, and most should carry into the docs guide unchanged:

- **The test (read once, at speed)** matches the shared goal of every source; NN/g's 1997 measurement (N4) is the closest evidence.
- **Lead with the answer, no Overview or Introduction heading** matches NN/g's inverted pyramid (N8) and GOV.UK's descriptive headings (U5).
- **One document, one job** matches GOV.UK's user need (U6) and Baker's specific purpose (R16), with the concept-in-task qualification (C10).
- **Describe the current state** matches Google's timeless documentation (G11).
- **Headings name the content, sentence case, never a question** match Google, GOV.UK, and Microsoft except for Microsoft's question headings.
- **Procedures are numbered steps, one action each, condition before action** match Google (G4, G5) and Microsoft (M3).
- **Link text names the target** matches Google (G13), Microsoft, and WCAG's link purpose.
- **Be concrete, never invent a specific** has no counterpart in the style guides because their writers know the product. With agents drafting, it matters more in docs, not less: an invented menu label or key binding sends a pilot looking for something that isn't there.
- **Name who does it (active voice)** matches all of them; GOV.UK adds the passive when the outcome matters more than the actor.
- **One word for one thing** matches Google's and Microsoft's translation rules (G10, M8).
- **Modal verbs** match GOV.UK's must, need, and can (U8).
- **No rhetoric, no enthusiasm, no exclamation marks** match Google's tone (G16); R13 backs it.
- **American English and the Oxford comma** match Google and Microsoft.
- **The cut list** overlaps Google's word list and GOV.UK's words to avoid.
- **Quote exactly** matches Google's verbatim error messages and UI labels; pilots search for both.
- **Code runs as shown, or is labeled a sketch** matches Google's tested samples and Meng's runnable examples.
- **Callouts only for a costly warning** matches Google's notices (G7), NN/g's banner blindness (N10), and the warnings research (R11).

### Conflicts, and which side is right for each reader

**C1. Evidence markers.**
writing.md marks every MSFS claim inline: `(measured on MSFS 2024, <date>, [log](...))`.
No docs source does this, and for pilots it's noise inside an instruction.
For developers and profile authors reading deeper, the provenance is worth having, but on the record's design pages, which the docs can link.
Right side: the docs, for all three readers.
What survives is the discipline: a page states sim behavior only if the record measured it or a source documents it, and the reviewer checks that, from a source list the page carries outside its rendered text (an MDX comment or a front-matter field) rather than inline.

**C2. Tense of a step's result.**
writing.md puts consequences in the future, and its own example says "you'll see the lever move"; Google puts results in the present.
Right side: Google, for all three readers, because the reader checks the result now.

**C3. Bold.**
writing.md allows one bolded phrase per paragraph; Google, Microsoft, and GOV.UK bold every UI label in a step.
Right side: the guides, in steps, for pilots and for anyone using the apps; a step like "On the **Session** tab, select **Invite**" needs two.
GOV.UK's "never bold for emphasis" is the other half, and fits writing.md's spirit.

**C4. One action per step.**
writing.md says one action; Google and Microsoft let a menu path (**File > Open**) count as one, and Microsoft lets short steps in one place combine.
Right side: writing.md with the menu-path exception; but Microsoft notes screen readers may skip `>`, so writing "select **File**, then **Open**" is the accessible form.

**C5. Text diagrams in code blocks.**
writing.md draws a diagram as text in a code block when it fits in 20 lines.
On a docs site, box-drawing characters read badly on phones, in screen readers, and in machine translation, and Google's accessibility page bars images of text for the same reasons.
Right side: the docs; a diagram is SVG (or Mermaid, rendered to SVG) with a text equivalent, for all three readers.

**C6. Question headings.**
writing.md and GOV.UK ban them; Microsoft allows them.
Right side: writing.md, for all three readers, by GOV.UK's reason that questions are hard to front-load. Troubleshooting headings state the symptom: "Your crewmate's switches don't move".

**C7. Numbers and units.**
writing.md closes up time units (20ms); Google, Microsoft, and SI put a space (20 ms).
writing.md allows a count under 10 as a word; NN/g and GOV.UK want numerals for scanning.
Right side for numerals: NN/g, for pilots and profile authors scanning for a value.
For unit spacing, nothing in the evidence decides it; one convention across the repository, which prose-lint can check, beats two.

**C8. Em dash spacing.**
writing.md spaces it; Google and Microsoft don't. Cosmetic; the same reasoning as unit spacing.

**C9. Write a value down once.**
writing.md says everywhere else links.
Google says brief context on the page beats a link, Baker says every page stands alone, and Meng found readers skip the concept page.
Right side: both, at different layers.
In the source, a value is written once; on the rendered page, it appears wherever the reader needs it, through an MDX import of a shared constant or partial, so the default port or the minimum version can't drift between pages.
For pilots, the restated fact saves a context switch mid-task; for profile authors, it saves leaving the example.

**C10. One document, one job, against concepts inside tasks.**
Meng's 11 developers spent 8% of their time on the concept page.
Right side: writing.md's rule, kept, with a task page allowed one or two sentences of the concept its steps depend on, and a link to the concept page for the rest.
This is a page-level rule; how concept and task pages divide the site is the other job's question.

**C11. Show the mechanism.**
writing.md's "show the mechanism, not a property of it" means the internal mechanism, as in its echo-suppression example.
For pilots, the concrete case is what they see from their seat: "your crewmate flips the landing lights on, and they come on in your cockpit a moment later".
For developers and profile authors, the internal mechanism is the concrete case.
Right side: the principle holds for everyone; which concrete case depends on the reader.

**C12. Acronyms everyone already knows.**
writing.md exempts API, SDK, MSFS, UDP, AGL, and IAS, because every reader of the repository knows them.
A beginner pilot may know none of API, SDK, or UDP, and not all of the aviation ones; a profile author knows SDK and probably not UDP.
Right side: a per-reader list in the docs guide.

**C13. Dates and "as of".**
writing.md dates facts that are true only for now.
In docs, the reader cares about the Dual Input version and the MSFS 2024 update, not the date we wrote it.
Right side: versions for Dual Input behavior; "as of" an MSFS 2024 update for sim behavior that may change.

**C14. Main clause first.**
writing.md puts the main clause first except in procedures and agent instructions; Google puts the condition first in every instruction.
Right side: Google for docs, since most of a pilot page instructs.

### What writing.md lacks for these readers

1. **"You" throughout.** writing.md reserves "you" for procedures, chapters, and agent instructions; the docs need it on every page (G2, R12).
2. **Naming what the reader touches.** Bold labels matching the UI exactly, element-type words, "in" and "on", verbs per control, cockpit controls by the aircraft's own names, `kbd` for keys and MSFS key bindings (G6, M4).
3. **Steps, fully.** An introductory sentence that's a complete sentence; goal and location before the action; result after; error recovery after a step that often fails; "Optional:"; prerequisites first; a single step unnumbered; one recommended method; a ceiling of about one screen (G5, M3, R7, R8).
4. **Warnings.** Before the step, with the consequence and the avoidance, rare enough to be read; "do not" in them (R11, U4).
5. **Screenshots, diagrams, and video.** When to use one, what it shows, alt text, no text-only-in-the-image facts, how to keep them current (G9, R9, R10).
6. **Accessibility.** Heading hierarchy, no directional words ("above", "below", "on the right"), no meaning by color alone, tables introduced by a sentence, alt text, captions, "and" not "&", no "e.g." (G8, U7).
7. **Headings for scanning.** Front-loaded, in the reader's search words, task headings as bare infinitives, concept headings as noun phrases, no links or code in headings, and content that still reads with the headings removed (G12, M7, N6, U5).
8. **Page openings.** A first sentence of context for a reader arriving from a link, the reader and need named before drafting, and a version marker for a feature not in every supported release (R16, U6, G11).
9. **Global readers.** Keep "that" and articles; no idioms, phrasal verbs where one verb works, noun stacks, or humor; replace ambiguous pronouns (G10, M8).
10. **Reader level.** One level per page, said near the top, and the other level's material in a skippable layer (R14, N5).
11. **Testing with a reader.** writing.md's finishing steps are a speed read and agent reviews; the plain-language sources add a reader who has to use the page (R1).
12. **Sentence-level legibility evidence.** A long definition inside a sentence is the measured cause of difficulty, even for experts (R4).

### writing.md rules that shouldn't apply to docs

- **Evidence markers inline** (C1). They serve a reader auditing a design, and docs readers act on the page.
- **"Before a design leans on a documented claim, we measure it."** Its docs counterpart is "before a page states sim behavior", and the check belongs to review, not to the page text.
- **The kinds of document**, design-plan-log lifetimes, decisions, studies, outlines, and chapters. They are the record's kinds; the docs will have their own.
- **Text diagrams in code blocks** (C5).
- **The acronym exemption list as written** (C12).
- **The amendment-pointer callout.** Docs aren't amended with blockquotes; a page is rewritten to its current state, with a version marker where readers' versions differ.
- **"Admissions stay in the first person"** survives, narrowly: a known-limits section saying "we haven't tested Dual Input with VR controllers" is honest and useful; it shouldn't spread to every page.
- **Code comments, commit messages, and agent instructions** sections, which don't concern docs pages.
- **"One sentence per line"** applies to the MDX source and does no harm there; it has no effect on the rendered page, so it stays as a source convention.

---

## 8. Candidate rules for the docs guide

These are drafts for discussion, grouped by where they apply; each cites its basis above.

### Voice

- Write to the reader as "you" on every page; "we" is the Dual Input team (G2, R12).
- Plain and friendly; no humor, anecdotes, trivia, or exclamation marks (G16, R13).
- No selling: no praise of Dual Input, no "powerful", "seamless", or "easy" (N4, G15).

### Sentences

- Put the condition or goal first in any sentence that tells the reader to act (G4).
- Define a term in its own sentence before the sentence that uses it; inline definitions only a few words long (R4).
- Keep "that" and articles; no idioms, slang, phrasal verbs where one verb works, or stacks of more than two nouns; replace an ambiguous "it" or "this" with its noun (G10, M8).
- In a warning or any prohibition, write "do not" and "cannot" (U4).
- Numerals for any number the reader acts on or compares (N7).
- A sentence over about 25 words gets a second look, not an automatic split (U3, R6).

### Headings and page openings

- Before drafting, write the page's reader and need in its front matter (U6).
- Open with one sentence of context for a reader arriving from a link, then the answer (R16, N8).
- Say near the top which reader level the page assumes, and link the page for the other level (R14).
- A feature not in every supported release gets a version marker near the top (G11; decision 049).
- Task headings start with a bare infinitive ("Join a session"); concept headings are noun phrases ("Echo suppression"); troubleshooting headings state the symptom (G12, C6).
- Start each heading, link, and list item with the word that tells it apart, in the words the reader would search for (N6, M7, U3).
- The text must make sense with the headings removed (U5).

### Steps

- Introduce a procedure with a complete sentence that adds to its heading, or with nothing (G5, M3).
- Put prerequisites before step 1 (G5).
- One action per step, starting with the verb; a menu path written "select **File**, then **Open**" counts as one (G5, M3, C4).
- Give the location before the action: "In the **Session** window, select **Invite**" (G6, M3).
- State the result after the action, in the present tense (G3, G5).
- After a step that commonly fails, say what the reader sees when it failed and what to do (R7).
- Put a must-do-first in its own earlier step (R8).
- Mark an optional step "Optional:" at its start (G5).
- Give one recommended way; where the cockpit action differs by input, use one tab per input rather than alternatives inside the steps (G5, M5).
- Keep a procedure to about one screen; split a longer one into named stages (M3).

### Naming what the reader touches

- Bold each UI label, spelled and capitalized as the app shows it (G6, U7).
- In the apps, "select"; in the cockpit, the physical verb and the aircraft's own control name (M4).
- Give keys and MSFS key bindings in `kbd`, with the binding's name as MSFS shows it (G6).
- Name an unlabeled icon by its tooltip; if it has none, that's a bug to report, not a picture to describe (G6).
- Never locate anything by direction or color alone (G8).
- Copy error messages exactly (writing.md).

### Warnings and notes

- A warning goes before the step it guards and says what goes wrong and how to avoid it (R11, G7).
- If the reader can fail without it, it's not a note: put it in the step (G7, N10).
- Few callouts, and none stacked (G7, R11).

### Screenshots and visuals

- Use a screenshot when the reader must find something, or recognize a state, that words don't locate (G6, G9).
- To help the reader find a control, show enough of the window to see where it sits, with the control marked; to confirm a state, crop (R9, G9).
- Every fact in an image is also in the text; alt text says what the image is for, in 155 characters or fewer (G9, M7).
- No images of text, code, or logs (G8).
- A diagram is SVG with a text equivalent, never box-drawing in a code block (C5).
- One way to keep screenshots current, such as regenerating them from the app, is worth deciding before there are 50 of them; this is a mechanism to weigh, not a writing rule.

### Code for developers and profile authors

- A complete, working example from a real profile, copyable as shown, with a placeholder only where the value must be the reader's, explained right after the block (R15, writing.md).
- A noun after a code name: "the `profile.yaml` file", "the `on_change` field" (hypothetical names, G10).
- Command, then output in its own block (G5, writing.md).

### Links

- Link only what the reader may need next; a fact they need to finish this page appears on this page, single-sourced in MDX (G13, C9).
- Link text is the target's title or a short phrase naming it, keywords first; say when a link downloads a file or leaves the site (G13).

### Accessibility

- One h1, no skipped heading levels, a sentence before each table, captions on video, "and" instead of "&", "for example" instead of "e.g." (G8, U7).

### Fallback

- Where the docs guide is silent, follow writing.md; where both are silent, follow Google's developer documentation style guide (G1).

---

## 9. Findings we'd discard, and why

- **Readability grade levels** (NN/g, older GOV.UK): formulas count surface features and miss what decides comprehension (R5).
- **Hard sentence-length limits**: no traceable evidence for any threshold (R6).
- **"Users read 20 to 28%" as a design input**: an upper bound from 25 users' browsing in 2005, not docs reading (N1).
- **Microsoft's F-pattern placement advice**: NN/g, who named the pattern, calls it a symptom (N2, M6).
- **Microsoft's marketing voice**: rhetorical fragments like its "Ready to buy?" example, "let's", and the brand voice's allowance for fun (M1, M2, R13).
- **Google's "don't include keyboard shortcuts"**: in MSFS, key bindings are often the interface (G5).
- **Google's DevSite image mechanics** (srcset, lightbox backgrounds) and Google Cloud's field-versus-box naming: product-specific.
- **GOV.UK's British conventions**: no italics, single quotation marks for UI names in running text, no Oxford comma.
- **GOV.UK's literacy statistics**: they describe the UK population, not our readers (U1).
- **GOV.UK's "no FAQs"** and Microsoft's "Back to top" links: site organization, out of scope here.
- **Kimble's dollar and percentage figures**: retellings disagree, and we couldn't check the book (R2).

---

## 10. Gaps and unverified claims

- **Our readers' languages:** how many read English as a second language is unknown; browser-language analytics on the docs site would settle it.
- **AI agents as readers:** none of these sources measured an AI coding agent reading docs; that complete examples and consistent terms help agents is unverified.
- **Dixon's goal-action order** (1982): we couldn't read the results, so "goal before action" rests on the style guides' opinion.
- **Trudeau's sample size** (2012): described secondhand as hundreds; unverified.
- **Carroll 1987 and Gellevij 1999 numbers**: read from abstracts only; sample sizes for Gellevij are unknown to us.
- **The warnings studies** (R11): the placement result and the habituation result come from abstracts and secondary descriptions; the exact papers and effect sizes are unverified.
- **Martínez 2023 figures**: from MIT's summary, not the paper.
- **Seductive details effect size**: we didn't read it; only the direction and scope are confirmed.
- **Screenshots in a game context**: all the screenshot evidence is from desktop software manuals; nothing here tested finding a control in a 3D cockpit, where a screenshot's viewpoint may not match the pilot's camera.
