# Docs: tentative decisions

What the docs' design has settled so far, how they're arranged and how they're written, each with the findings behind it and what it leaves out.
The docs' outline and their writing guide, which [stage 22e](../build/plan.md#22e-the-docs) writes, confirm each one, change it, or drop it, and the user leads that design.

## One guide covers every page, with a section for each reader

- **Decided:** one writing guide covers the docs for pilots, for developers of Dual Input's code, and for profile authors, with a short section for what differs by reader, rather than a guide for each.
  Settled by the user on 2026-11-21.
- **Because:** the measured findings and most of the style guides' rules held for all three readers in the research, and what differs is narrower, such as which words a reader already knows and whose steps a page holds ([log][research]).
- **Leaves out:** where the guide lives and how it relates to writing.md, which the guide's design settles.

## The docs' top level is Pilots, Profile authors, How things work, and Contributing

- **Decided:** the docs have four sections:
  - **Pilots:** using Dual Input.
  - **Profile authors:** writing and testing a profile.
  - **How things work:** how Dual Input is built, for curious pilots, for profile authors who want to go deeper, and for developers.
    Each page goes from what a pilot notices from their seat, to how it works, to where it lives in the code, so a reader stops once they've had enough.
    It restates the record for people rather than sending readers into `record/`.
  - **Contributing:** setting up a PC, building, the bench, our conventions, how a change gets merged, and working in the repository with an AI agent, for developers and for profile authors who send a pull request.
    A one-line `.github/CONTRIBUTING.md` links to it, since GitHub shows that file to someone opening a pull request.

  Something two sections need lives in one, and the other links to it or restates it at its own reader's depth, which each case decides.
  Settled by the user on 2026-11-21, who renamed the third section from Inside Dual Input on 2026-11-22, since "inside" wasn't clear enough, and then chose How things work over Dual Input internals.

  Until a section has pages, it shows one that says we're still writing it, with our Discord for questions, since the site leaves a section with no pages out of its switcher, and a section that shows tells a reader what's to come (user, 2026-11-29).
  Profile authors and How things work have such a page, and Contributing has no folder yet.
- **Because:**
  - The readers of the first two sections need almost nothing in common before they start, and Romero's critique of Diátaxis splits by audience before it splits by kind of page when what readers need beforehand differs this much ([frameworks][frameworks], C2).
  - A link from the app lands a pilot in a section that holds only pilot pages, as FlyByWire's pilot and contributor sections do ([model sites][sites], FlyByWire).
  - One section on how Dual Input works serves everyone curious about it, where a section for developers alone would leave the rest to the record (user, 2026-11-21).
  - `record/` is written for agents and holds far more than a person needs, so a person reading only the record would have to ask an agent and hope it brings the right parts in the right order (user, 2026-11-21).
- **Leaves out:**
  - How each section is arranged inside, by task or by kind of page, which the user left for each section's outline (user, 2026-11-21).
  - A mechanism to keep the docs and the record in step beyond `CLAUDE.md`'s rule that a change which makes a page wrong corrects it, which a change follows by searching `docs/` for its file's path, since each page lists the sources it restates in its front matter (user, 2026-11-21).

## The pilots' section covers Dual Input from installing it to sending a bug report

- **Decided:** the pilots' section covers:
  - A page of supported aircraft that the site's build generates from `profiles/`.
    It lists only profiles at a level a release supports, the rule the profiles' publish follows, so it matches what pilots can download, and it gives each aircraft's name, status, and authors.
  - What a pilot needs: MSFS 2024 on each PC, the same aircraft, and multiplayer off.
  - Installing, updating, uninstalling, and Windows' firewall prompt.
  - What Dual Input runs on a pilot's PC: the tray app, what it does for them and what it costs, and what quitting it or turning off Start with Windows costs; the core, while the sim runs; the package in the Community folder; and what Dual Input writes to disk.
  - A session: finding Dual Input in the EFB, hosting and joining with an invite code, getting into the same flight from the world map, preflight, who's flying and taking control, what moves in both cockpits and what doesn't, sharing traffic and ATC audio, figures, time, date, sim rate, and pause, and dropping out, reconnecting, joining late, and leaving.
  - When something's wrong: the notifications that need explaining, problems by what the pilot sees, and sending a bug report.
  - Reference: known limits.

  A page goes a level deeper than its EFB tab's "How it works", and the tab can link to it.
  Settled by the user on 2026-11-21.
- **Because:**
  - These are v1's features as pilots meet them ([03-v1-scope](../product/03-v1-scope.md)), in the apps' words ([the interface's tentative decisions](../interface/decisions.md)).
  - A generated list of aircraft can't drift from the profiles, and needs no page kept by hand for each one (user, 2026-11-21).
  - The build reads `profiles/` at its own commit rather than fetching `profiles.dualinput.app`, so it needs no network and doesn't race the profiles' publish on the same push.
  - A pilot finds a program they never opened running from login, and deserves a plain answer about why.
- **Leaves out:**
  - The voice phrases, which aren't in v1, and a page written by hand for each profile.
  - The tray app's own explanations, which may shrink to a link to the page, later (user, 2026-11-21).

  [The pilots' pages](#the-pilots-pages-follow-the-order-a-pilot-meets-them) say how it's arranged.

## The pilots' pages follow the order a pilot meets them

- **Decided:** the section's eighteen pages, in the groups its sidebar shows:
  - **Getting started:** Requirements; Supported aircraft; Install Dual Input; Start a flight together; Preflight.
  - **Flying together:** Who flies; What syncs; Figures; Sharing AI traffic; Sharing ATC audio; Catching up; Direct vs. Relay.
  - **Your PC:** What runs on your PC; Update or remove Dual Input.
  - **When something's wrong:** Common issues; Notifications; Send a bug report.
  - **Reference:** Known limits.

  [The pilots' outline](pilots-outline.md) gives each page's need, what it owns, the user's decisions for it, and the answers its sources don't give, and each writer's brief comes from it.
  Across the section:
  - A page covers Dual Input with any aircraft, not one aircraft's behavior, such as the Baron 58P's autopilot after a handover.
  - Pages say nothing yet about the Windows version, the Microsoft Store edition, or voice chat.
  - Notifications covers only the messages with something behind them to explain.
  - The site's build generates the lists of supported aircraft and of relays.

  Settled by the user on 2026-11-22.

  Update or remove Dual Input, Common issues, and Notifications are off the site for now, and keep their entries in the outline (user, 2026-11-26).
  The first users are profile authors, who fly too, so their section comes before more pilots' pages; most of these pages serve the curious or say what common sense does, and Common issues comes back as pilots meet real issues.
  The page that drafted each is in the history.
  What runs on your PC went with them, and came back the same evening: with an app in the sim's EFB, pilots may take all of Dual Input to run inside the sim, so the page says what runs where and what each part does (user, 2026-11-26).
  Known limits went too, after its rework as rows of what people want and can't do yet (8c8a0d1d): What syncs' table already answers whether something syncs, a feature's limits belong on its page, and what Dual Input doesn't do yet may come back as a roadmap (user, 2026-11-26).
  Send a bug report moved to the docs' top level, at `/send-a-bug-report` beside the glossary, since profile authors and developers report bugs too and its steps are anyone's; the Pilots sidebar keeps a link to it under When something's wrong (user, 2026-11-26).
  Profile authors' sidebar has none, since it's crowded already and the docs' home page shows the page to anyone who looks for it (user, 2026-12-13).
  That link opens the page's "Sending the log", not the page itself, since Fumadocs gives a page to the first sidebar entry whose address is the page's, and Pilots' entry, coming first, showed the Pilots sidebar on a page that belongs to the top level (user, 2026-11-26; `neighbors` in the docs site's page template).
- **Because:**
  - Each page answers one thing a pilot needs, named as the pilot would ask it, from an inventory of what pilots meet in the apps and the record.
  - Three rounds of the first pages showed what a writer needs besides the guide: the user's decisions for the page, what each neighboring page owns, and answers to what the sources don't settle, which writers otherwise made up ([log](log.md#2026-11-22-about-half-of-what-was-wrong-with-the-first-real-pages-came-from-how-we-planned-and-briefed-them)).
  - Docs for every aircraft aren't the place for one aircraft's quirks (user, 2026-11-22).
  - The Windows version and the Store edition wait for testing, and crews choose their own voice chat (user, 2026-11-22).
  - A message that says all there is to say needs no entry, and listing every message made entries restate their titles three rounds running (user, 2026-11-22).
  - A page called The EFB app owned nothing once each tab had its page.
- **Leaves out:** the pages' open questions, which the outline lists until the user answers them.

## The profile authors' section goes from getting started to a reference

- **Decided:** the profile authors' section has these parts, and pages apart at its end:
  - **Getting started:** installing the tools, a first entry for the author's own aircraft, seen to sync, how syncing works, and the state Dual Input keeps against the forwarding of changes that FS Copilot and YourControls do.
  - **Profile overview:** the profile file, the aircraft it covers, and the modules it imports.
  - **Entries:** the sim's variables and events, and each way an entry reads and writes; where to find a control's variables and events, with the sim's Developer Mode and our instrument inspector; the fields that change how an entry syncs, a page each; and advanced techniques, one page of hard problems, a section each, with its solution.
  - **Displays:** syncing the aircraft's screens, a part so each way to sync a display gets a page as it comes.
  - **Testing:** testing a profile, alone with the recorder and with a crew, with the Sync log and `@test` notes.
  - **Submitting:** sending a profile from VS Code, and what follows until it's live for every pilot.
  - **Reference:** the profile's fields, the variables, events, and functions, and the Sync log's words, built from the profile engine's descriptions, level 1's declarations, and the extension's word list, so each changes with its source; and an entry for each code a profile's check reports, since the editor shows the codes.
  - **Use an AI tool**, a page in no part, after Reference, where other pages apart can join it.

  [The profile authors' outline](profile-authors-outline.md) gives each page, what it owns, and the user's calls for it.
  Examples come from the profile for the Cessna 172, which comes with the sim, and its modules, and from the Baron's only where the C172 has no case, but no page tours the C172's profile.
  Coming from FS Copilot or YourControls waits until the rest of the section is written.
  Settled by the user on 2026-11-21 and 2026-11-22, arranged by the user on 2026-12-06, and rearranged on 2026-12-07 and 2026-12-13, when Writing a profile became Profile overview, Entries, and Displays, and later that day, when Testing joined Getting started, Advanced techniques became a page under Entries, and Submitting got a part, and on 2026-12-14, when Testing got a part again.
- **Because:**
  - Each part serves a different moment in an author's work: setting up once, writing the profile, testing it, sending it, and checking one thing mid-work (user, 2026-12-06, 2026-12-07, 2026-12-13, and 2026-12-14).
  - How syncing works comes right after a first entry, since it explains what the author just saw their entry do (user, 2026-12-07 and 2026-12-13).
  - Advanced techniques held a page or two, and joined Entries, so the sidebar gains no part for it (user, 2026-12-13).
  - Testing is a part of one page, since testing is no part of setting up, and it sits between Displays and Submitting, so the sidebar reads write, test, submit, as the Overview page's tiles do (user, 2026-12-14).
  - Submitting sits above Reference, in the order an author works, so Reference stays the last part (proposed 2026-12-13, where the user left above or below Reference open).
  - Profile overview and Entries explain what the format can do in the order an author needs it, and the reference lists it, so a guided tour between the two would say it a third time (user, 2026-12-07).
  - Use an AI tool sits apart, so a newcomer working through the section isn't offered an AI tool before they know what they're doing (user, 2026-12-07).
    Whether the landing page keeps its AI tile is open in the outline.
  - Most authors start from an empty profile for the aircraft they want to fly, and only the few who learn everything first would read the C172's whole (user, 2026-12-06).
  - An author's AI tool reads these pages as the one copy of the format ([08-the-mcp-server](../profiles/08-the-mcp-server.md#what-the-ai-is-told)), so the reference has to be complete and exact, and one built from the code can't drift from it.
  - A sample page written for new authors read as a catalog of the format, and the Baron 58P it followed is payware (user, 2026-11-21).
- **Leaves out:** a page for each of the extension's tools, such as Run, the Sync log, and the recorder, until the rest of the section is written.

## The profile authors' pages are written with the user, one at a time

- **Decided:** we write the profile authors' pages with the user, one at a time.
  We agree a page's shape in chat first, its reader's question, what it owns, its headings, and its examples, then write it from the reader's question, its description last, and fix each of the user's notes as it comes.
  No writer, cutter, or checker agents draft its pages, and no brief goes out for a batch.
  Settled by the user on 2026-12-06.
- **Because:** judging a page an agent drafted cost the user the page's whole length, and the draft's shape anchored them while they weighed other ways to arrange it (user, 2026-12-06).
  Faults in a page's structure were the slowest to see in the first samples ([the docs log on the samples][samples]), and twice our trims of Catching up's draft kept its wrong shape ([Flying together's fixes](results/2026-11-23-flying-together-fixes.md#across-pages)).
- **Leaves out:** whether the pilots' pages off the site, How things work, and Contributing are written the same way.

## How things work goes from the parts, to the cockpit inward, to the architecture

- **Decided:** the section has three parts:
  - **The parts and how they talk:** on each PC, the tray app, the core, and our package in the sim, and how they find each other.
  - **From the cockpit in:** a page per subject, each going from idea to mechanism to code: how two PCs connect; a session, its roles, preflight, and catching up; how a profile says what to sync; switches, knobs, and displays; the aircraft's motion; the pointer, the figures, traffic, and ATC audio; time, sim rate, pause, and Go to; taking control; recordings and replays; installing and updating; and where it all lives in the code.
  - **The architecture:** the core's one loop; engines, platform, and features; messages and versions; talking to the sim; the network; order and catch-up; the sandbox; and recordings and the build.

  A page for developers walks the architecture's pages in order, and each architecture page says which alternatives we passed over and why, from the numbered decisions.
  Each alternative is described on its own terms, such as "a fixed port, which another program can take", and FS Copilot, another developer's app that we forked, is named only where a reader knows it, saying what it does and never that it failed (user, 2026-11-22).
  The cockpit's pages link down to the architecture at their own depth, and the architecture's pages link up to the subjects that use them.
  Settled by the user on 2026-11-21.
- **Because:**
  - What lies deepest cuts across features, so it needs pages of its own (user, 2026-11-21).
  - Developers first built an overall picture of an API, then went looking for details ([frameworks][frameworks], F29), and the intent behind a design was among what they most wanted and least found ([frameworks][frameworks], F24).
- **Leaves out:** a way to keep these pages in step with the code beyond `CLAUDE.md`'s rule and each page's list of sources, though they restate the record's most code-heavy parts and are the likeliest to drift (user, 2026-11-21).

## Contributing says what each tool is for, and leaves its instructions to its own files

- **Decided:** Contributing covers setting up a PC to build Dual Input; building, and running a development build in the sim; checking a change with the checks and the bench; working in the repository with an AI agent; the rules a newcomer can't guess, such as how names the sim shares are spelled, Coherent GT's limits, and code in the pilot's input path failing open; how a change gets merged; and how a release ships.
  - It says what each of our agent tools is for and when a contributor uses it, and not what its instructions say.
  - It leaves out tools only our own workflow uses, such as the stage maps and the aircraft studies.
  - It holds no documentation of single functions, and points to folders and files instead.
  - It holds nothing from the private studies or decompiled code, and takes no position on another developer's license.

  Settled by the user on 2026-11-21.
- **Because:**
  - A tool's own file is its source and changes often, so a copy in the docs would drift.
  - Instruction files for coding agents helped through the unusual rules they stated, not through describing the repository's folders ([frameworks][frameworks], F33).

## Our apps' screenshots come from stage 22f's tool, cropped by element when the site builds

- **Decided:**
  - A page shows our apps through a `<Shot>` component, from the screenshots `tools/screenshots.ts` renders from made-up sessions into `docs/screenshots/`, so nobody takes a screenshot of our apps by hand.
  - The whole frame is the default, and `focus` names one element by its role and label, which the site's build crops around with `sharp`, with a margin and an optional ring, at 1x and 2x for the size the page shows it at.
  - The tool records each labeled element's box beside each screenshot, and the site's build fails when a page names a label the app no longer shows.
  - A screenshot goes wherever it helps the reader picture what the text says, and every fact in it is also in the text.
  - Screenshots of the cockpit and of the sim's menus, which the tool can't render, are taken by hand, and stay few.

  Settled by the user on 2026-11-21, who asked stage 22f to build the boxes into its tool.
- **Because:**
  - Screenshots that the tool renders from the app stay current at no cost, and a renamed label fails the build rather than leaving a page wrong.
  - Captures of the whole window taught better than cropped ones ([style][style], R9).
- **Leaves out:** the boxes' file format, which the tool's design sets.

## A place in our apps shows its icon, and a picture of it on hover

- **Decided:** a page names a place in our apps that a reader may not find with a `<Ui>` component, from one list, `docs/ui.yaml`: the place's icon beside its name, the app's label in bold, and a dotted underline, as a glossary term has, whose card shows a picture of the place where it sits, ringed, with a line under it where the picture needs one.
  An EFB app tab's icon comes from the app's own list of tabs, and its picture is the whole tab bar with that tab ringed.
  The site's build fails when a place's tab or label is gone from the app.
  Settled by the user on 2026-11-22, who asked for the tab bar whole, with the tab ringed, so the reader sees the context and the tab in it.
- **Because:**
  - The EFB app's tabs show an icon and no words, so "the Session tab" names something a pilot never reads; the icon is what they look for.
  - A reader who can't find a place gets its picture where they're stuck, and a reader who can skims past an icon, where a screenshot in the page would cost every reader its room.
- **Leaves out:** the list's places beyond the five tabs, which pages add as they need them.

## The docs have a light mode and a dark mode, and follow the reader's system

- **Decided:** the docs' site follows the reader's system between a light mode and a dark mode, with a switch in its sidebar.
  The dark mode takes the apps' colors, and the light mode takes the palette's `lightColors`, which the profile extension's light theme shares: shadcn's neutral light theme in Tailwind's grays, with sky-700 as the main color.
  Settled by the user on 2026-11-21, who asked for the light mode; its colors are a first proposal for the user to judge by eye.
- **Decided:** a picture of the profile extension shows VS Code's light theme in the light mode, and its dark theme in the dark mode, from a light copy the screenshot tool takes of each scene a page shows (user, 2026-12-14, [01-the-build](../build/01-the-build.md)'s note of that day).
- **Because:** the apps' sky-300 gives 1.67:1 on white, and sky-700 gives 5.86:1, past the 4.5:1 that WCAG asks of text.
- **Leaves out:** the apps, which stay dark only ([the interface's tentative decisions](../interface/decisions.md#the-apps-are-dark-only)), so their pictures stay dark in the light mode.

## A link to a page previews its gist beside the app's icon

- **Decided:** a link to a doc page, pasted in a chat app or on a social site, previews the page's title and description under the docs' name and the page's section, such as "Dual Input Docs · Pilots", with the app's icon small beside them and the apps' sky blue down the preview's edge.
  A link to the home page previews the repository's social preview, large.
  The site's favicon is the app's icon, and a sitemap lists every page.
  The docs' name is Dual Input Docs, a proper name with its capital, which the home page takes as its title and every other page's title in the browser's tab ends with, as "Who flies | Dual Input Docs", so a tab or a search result says it's the docs, apart from the homepage `dualinput.app` will have; the sidebar keeps "Dual Input" beside the mark.
  Settled by the user on 2026-11-29, over the social preview on every page and over a picture drawn for each page with its title.
- **Because:** someone who pastes a link to a page is usually answering a question, and the page's description, written as its gist, answers it, where a picture every page shared would push the gist down and say nothing of the page, and a drawn title would repeat the words above it.
- **Leaves out:** a picture drawn for each page, which could come later if previews on X, where a small picture looks lost, matter.
  How Discord draws the preview is unverified until a link to the live site is pasted there.

## A term's definition opens from the term, out of one glossary

- **Decided:** a `<Term>` component marks a glossary term with a dotted underline, and its definition opens on hover, on a tap, or on keyboard focus.
  Every definition lives in one glossary file, which the glossary page renders too, and the page's Markdown copy prints the term with a link to its entry.
  Settled by the user on 2026-11-21.
- **Because:** a pilot who lands mid-page from a link misses a definition given at the top, and Stripe's hover definitions print inline in its Markdown copies, so one paragraph defines a term twice ([model sites][sites], P8 and open questions).
- **Leaves out:** whether Fumadocs lets a component choose how it prints in the Markdown copy, which is unverified until the site is built.

## Pages name Dual Input's parts as the apps do

- **Decided:** every page calls the parts the Dual Input service, the Windows helper, and the tray app, as the apps do, and a developer's page gives the code's names, the core, the core helper, and the desktop app, once beside them; the glossary maps both.
  Settled by the user on 2026-11-22.
- **Because:** a pilot meets only the apps' names, and a developer reading the code meets the others, so one word for each part on every page, with the code's beside it where a developer needs it, keeps the two from reading as different programs.

## The guide gives context, not rules

- **Decided:** the guide holds what a writer can't learn from the code, and leaves how to shape each page to the writer's judgment:
  - who reads the pages, and what each reader wants;
  - one test, the reader's time, with wrong content worse than long content;
  - what we like, in a few lines, such as pages that get to the point and no stories;
  - what went wrong when agents wrote the first sample pages, as observations;
  - the mechanics, such as the front matter, `<Shot>`, and `<Term>`.

  It holds no procedure for a kind of page, no rule of the form "only when", and no model page to copy.
  It's written in the plain, spoken voice it asks of pages, since writers echo the voice of what they read (user, 2026-11-22).
  It changes by the method in [the log of 2026-11-22](log.md#2026-11-22-about-half-of-what-was-wrong-with-the-first-real-pages-came-from-how-we-planned-and-briefed-them), so a fix doesn't swing too far the other way.
  Settled by the user on 2026-11-21.
- **Because:** the first guide was rules, each from a measured finding or one of our own, such as saying what the other pilot sees at each step, and the four sample pages written to it wasted their readers' time with everything the rules asked for ([log][samples]).
  The user: "the more rules you add, the worse outcome you get", and the pages "will be written by an agent just as capable as you are".
  A model page was left out because an agent would lean too far into it (user, 2026-11-21).
- **Leaves out:** whether the short guide does better, which a new page written to it by an agent that didn't see the samples settles.

## The guide leaves out these widely followed rules

- **Decided:** the guide holds none of these:
  - One kind of content per page, which readers in two studies and two teams that adopted Diátaxis pushed against.
  - Designing for the F-pattern, which NN/g, who named it, describes as what a wall of text produces.
  - NN/g's "users read 20 to 28% of a page", readability scores, and fixed sentence-length limits, which rest on casual browsing in 2005, surface features, and no traceable source.
  - A warm or humorous voice, which the seductive-details studies count against.
  - A page for each variant of a task, since Dual Input runs on one sim on one OS.
  - Instructions to AI agents inside pages people read, which push the page's content down.
  - A version marker on a page that goes up before its release, since the user accepted that gap ([decision 049](../../decisions/049-docs-fumadocs-site-on-cloudflare.md)) and the marker is noise once pilots have updated.
  - Date markers with a scheduled report of old ones, a new mechanism, where `CLAUDE.md`'s rule that a change which makes a page wrong corrects it covers Dual Input's own changes.
  - Tabs for each input device in steps, since Dual Input's own controls are in its apps.
  - Evidence markers inline, which serve a reader auditing a design; a review checks a page's claims against the record instead.

  Settled by the user on 2026-11-21.
- **Because:** the reasons above, from the [frameworks][frameworks], [style][style], and [model sites][sites] notes.

## An agent's friction log tests each task page, and a person tests the first flight

- **Decided:** before a task page is published, an agent that didn't write it, with no context of the project, follows it and writes a friction log, which marks where it slowed down or would have stopped, and each mark is fixed or answered.
  A person follows the path from installing Dual Input to a first shared flight in the sessions with friends the build already runs.
  Settled by the user on 2026-11-21.
- **Because:** every source that tested pages designed them by watching readers use them (Carroll and others, 1987; friction logs at Google; play testing in Bhat and others, 2026; [frameworks][frameworks], F17a, F42, F33a), and a sim session for each page costs more than it finds, as `CLAUDE.md`'s rule on batching the sim's sessions says.
- **Leaves out:** whether an agent's friction log catches what a person's would, which no one has tested; comparing the two on the first-flight path settles it.

[research]: log.md#2026-11-21-the-frameworks-are-untested-and-the-few-measured-findings-agree-on-what-writingmd-lacks-for-the-docs
[samples]: log.md#2026-11-21-sample-pages-written-to-a-guide-of-rules-wasted-their-readers-time
[frameworks]: results/2026-11-21-frameworks-and-evidence.md
[style]: results/2026-11-21-style-and-reading.md
[sites]: results/2026-11-21-model-sites.md
