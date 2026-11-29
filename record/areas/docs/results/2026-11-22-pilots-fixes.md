# The pilots' pages, fixed by hand

The user read the pilots' batch (9a1c0325) page by page from 2026-11-22, and we fixed each page as the notes came.
`git diff 9a1c0325 -- docs/pilots` shows what changed, and this file says why.
Each change names where its cause lies: the guide, the outline or the brief, wrong or missing sources, or a one-off.

## Requirements, `/pilots`

- The title "What you need" became "Requirements", the word pilots search for.
  Cause: the outline, which named the page.
- The page gave every item the same heading and paragraph, in the outline's order, so it couldn't say which differences stop the pilots flying together and which only make something go wrong.
  It became two groups of cards, Required and Recommended, each card one line on what happens without it, linking to the page that owns more.
  Cause: the outline, whose Owns list the writer turned into the page's headings.
  The guide names Steps, Tabs, and TypeTable as components to use, but not Cards.
- Cards take an icon by name, `icon="Plane"`, from the list in `src/docs-site/lib/icons.ts`, which the sidebar's icons share.
  The guide's mechanics need a line on it before the next batch.
- Multiplayer off stays under Required, where the outline put it, after a turn under Recommended.
- The card on the same version of Dual Input went: a reader of this page hasn't installed Dual Input yet, both pilots install the latest, and it updates itself, so the version matters only later, where Update or remove Dual Input covers it.
  Cause: the outline, which listed it among what both pilots need without asking when the reader meets it.
- The line saying profiles download by themselves went.
  Cause: the outline, which asked for it.
- Each card gives the reason behind it: MSFS 2024 offers what Dual Input is built on, such as apps in the sim's EFB; each aircraft and variant keeps its state its own way; two versions of Dual Input may not understand each other's messages; a new aircraft version can change how it keeps its state.
  A requirement with no reason reads as arbitrary, and "doesn't support MSFS 2020" alone reads as if we hadn't bothered.
  Cause: the guide, which doesn't ask for the reason a reader would want behind a rule, and the inventory, which lists the rules without their reasons.
- The scenery card went from two lines to one, and the titles dropped "The", as in "Same aircraft, same variant".
  Cause: one-offs.
- Each card lost what the reader knows or doesn't need there: that each pilot needs their own copy of the sim, that a different aircraft keeps you out of the flight (the title says it's required), that Dual Input updates itself, where to turn multiplayer off, and that preflight shows two aircraft versions as an error.
  A card holds the reason, and nothing else.
  Cause: the writer's habit of adding the consequence and the next step to each fact, which the guide's "what the reader needs and the screen can't tell them" doesn't stop.
- Recommended cards are dashed, on no background, with plain icons, and Required ones keep their background with icons in the accent color, so the two groups look different at a glance.
  Cause: none of the writer's; the site had one look for cards.

## Install Dual Input, `/pilots/install-dual-input`

- The description listed the page's steps, and became one sentence with the page's gist: "Install Dual Input and find it in your sim's EFB."
  Earlier tries spent words on what every reader knows ("Each of you installs Dual Input on your own PC") or what the first step says ("from GitHub").
- The browser's warning that the download isn't commonly downloaded went: pilots know it, it comes up rarely, and no source gave it (the writer added it from general knowledge).
  Cause: the guide, which tells writers to cover any step where someone could get lost, and the writer read that as every warning a step might show.
- "Windows shows" became "Windows might show", since which Windows a pilot runs decides whether it does, and the reason became its own sentence opening "That's because".
  Cause: one-offs, though stating a maybe as a fact is worth watching for.
- The WebView2 prompt went, as rare, and so did the installer's splash, its Start menu shortcut, and not choosing a folder, which explain the installer's mechanics to a pilot who only needs it to finish.
  Cause: the guide, which already names writing what the sources hold; the inventory listed each of these.
- Smart App Control and the antivirus went from two paragraphs explaining each into a `<Question>` card, "Blocked by Smart App Control or your antivirus?", that gives the reader's options: turn Smart App Control off, or restore the files and allow Dual Input's folder.
  A rare blocker stays beside the step it blocks, as an aside the reader who isn't blocked can pass.
  Cause: the guide, which has no shape for a rare case, so writers explain it in the step's own text.
- The card first told the reader to turn Smart App Control off, which a pilot who wants it on reads as us overruling them.
  It became one recommendation, "We recommend turning off Smart App Control to use Dual Input.", with no case for or against it and no directions: a recommendation leaves the choice with the reader, and a pilot who weighs it knows Windows better than the page can tell them.
  A middle version, which gave the fact, Microsoft's page on what it protects, and where to turn it off, read as us arguing the case.
  Cause: the guide, which doesn't say how to word advice the reader may not want.
- The firewall step lost the welcome step's name, the paragraph walking through Windows' prompt (Yes, the unknown publisher, Try again), what Not now and the header's Fix do later, and the case of a PC that already has the rule.
  The screenshot rings the button, and the app handles each of the rest when it comes.
  Cause: the guide, which already names explaining what the app shows and writing every case the sources hold.
- The step "Finish the welcome" went, since selecting Next and Done is what every reader does without being told.
  Cause: the outline, whose entry said the page owns the welcome window, so the writer gave each of its screens a step.
- The last step became "Find Dual Input in the sim", and opens with where the app lives and how to open it.
  Restarting a sim that ran during the install moved after that, as one line, from first place with its reason (the package goes into Community only while the sim is closed).
  Cause: the guide, which already says to lead with what most readers do; the writer put the case first because it comes first in time.
- The closing "Next, start a flight together" went, since the site's next-page card says the same below it.
  Cause: the guide, which doesn't tell writers what the site draws around a page, apart from the title and description.
  The page's first line said the same, so it became a pointer to Requirements.
  Cause: the guide, which says the site shows the description but not what it's for: the gist a reader decides by, which the next-page cards and search results show too.

## Common issues, `/pilots/common-issues`

- The title "Fix a problem" became "Common issues", and its path `/pilots/common-issues`, the name pilots know such pages by.
  Cause: the outline, which named the page.

## Across pages

- What happens after the reader acts went from the present to the future, on every page fixed so far: "Dual Input moves you to your crewmate" became "will move you", and so on.
  The guide asked for it in one example under what we like, but writing.md, loaded into every session, says the present is for how things work, and the guide's list of what writing.md doesn't hold here left tense out, so writers, and our own hand fixes, followed writing.md.
  The guide now lists tense among its overrides, with the example, and drops the line under what we like.
  Cause: the guide, whose rule lost to writing.md's.
- The first version of that override put everything after the reader acts in the future, and Preflight's start paragraph came out as "a 3s countdown will run".
  A general rule of how something works stays in the present, "a 3s countdown runs", and only what the reader's own action will lead to goes in the future (user, 2026-11-22).
  Join's two bullets, which say what each answer does, went back to the present with it.
- The pages say "crew member" wherever they said "crewmate", front matter included (user, 2026-11-29).
  Where one crewmate meant whoever a step is about, the page names that pilot: Start a flight together moves you to the pilot flying, whose row has Join, and whose aircraft Join now loads (`join.tsx`; go-to's `lib.rs`); and where it meant the rest of a crew, the page says "crew members", so Requirements' multiplayer card says you'll see the aircraft more than once, where "twice" held only for two pilots.
- Sharing AI traffic's scenery card says shared aircraft keep their "altitude", where it said "height", the word pilots use (user, 2026-11-29).

## Start a flight together, `/pilots/start-a-flight-together`

- The description walked through who does what ("One of you hosts a session and starts the flight, and the other joins with its invite code and spawns into that flight"), and became "Host a session or join someone else's."
  Cause: as on Install Dual Input and Supported aircraft, the guide doesn't say what a description is for.
- The opening advice, that the pilot who'll fly first should host, went, and so did the line that the invite code lasts until the last pilot leaves.
  Cause: the guide, which already names writing what the sources hold; both are true, and neither is something a pilot starting a flight needs.
- "Join your crewmate's session" became "Join a session", "Get into your crewmate's flight" became "Spawn into the flight", and "If you can't copy the code on this PC" became "If you don't have the code in your clipboard".
  Cause: the writer named things from the code's view (a crewmate's session, copying on this PC) rather than the pilot's.
- The section on spawning in now opens with the choice, loading the flight yourself or letting Dual Input load it, then where Join is, a picture of its two answers, and a list saying what each does.
  It had opened with a requirement Requirements covers, then Join's row, then steps that led only to Join now, with Set up only as an afterthought and loading yourself last.
  Cause: the inputs, which the log's entry of 2026-11-22 already traces: the record didn't say Join is a convenience until the user did, and the writer followed the screen's order.
- The Join picture lost its caption, which said what the picture and the list below it say.
  Cause: the guide, which asks every `<Shot>` for a caption.
- Join now's bullet lost the stand, the livery, Ready to fly, and the runway a joiner starts on when the pilot flying's engines run, since Dual Input moves the joiner to the pilot flying either way: "Join now will load a flight in your crewmate's aircraft at their airport, and start it for you."
  Cause: the guide, which already names writing what the sources hold.
- The paragraph after the list explained preflight's hold, skipping preflight when the crewmate is already flying, and catching up, and became one line leading on: "Once you're both in the flight, the next step is preflight."
  A reader on their first flight needs to know what comes next, not the cases around it.
  Cause: the guide, which already names repeating what another page covers.

## Preflight, `/pilots/preflight`

- The user's direction before reading the page: explain preflight by what it's for, not by how it works.
  It exists so the crew can prepare and start in sync: go through the checklists and make sure everything is ready before the flight starts.
- The description told how preflight works (holding every aircraft at the pilot flying's spot until the crew is ready), and became its purpose: "Get ready together before the flight starts, so you all start in sync."
- The opening explained the hold as a consequence of the cockpits not syncing yet, and named the header's **PREFLIGHT**.
  It became preflight's purpose in one sentence: it holds every aircraft still and doesn't sync the cockpits yet, so each crew member can align their setup.
  Cause: the guide, which already names explaining a state by what it's for, with preflight as its example.
- The paragraph on the flight's start kept the countdown and that the pilot flying's state goes to every other cockpit, and lost the header's **SYNC ACTIVE**, a sentence on what syncing means, and the reassurance that nobody needs to match their cockpit by hand.
  Cause: the guide, which already names writing what the sources hold.
- The section "The cockpit during preflight" went: it quoted the app's own request to avoid cockpit interactions, and explained what the start's copy leaves out, such as a display's page.
  Cause: the guide, which already names repeating what the app shows and writing what the sources hold.
- The Ready section went: its screenshot, the rows' Ready and Not ready, taking Ready back, the countdown's ring, what clears a Ready, and the banner's preflight card with its screenshot.
  Pilots know how a Ready button and a countdown work.
  What's left is the one thing they can't work out, why Ready is unavailable at first, as a `<Question>` card on the aircraft settling.
  Cause: the guide, which already names explaining what any app teaches; the outline also gave the page "Ready" to own, which the writer read as all of it.
- Go without kept its screenshot and became what happens when you use it: the crew member who dropped out will be brought into sync as best Dual Input can when they come back, and a crew that loses the pilot flying waits, or leaves and starts a new session.
  How the row offers it and what it reads after were cut.
  Cause: the same.
- Go without's picture centers both crew rows: a `<Shot>` can focus several elements, `focus='button "Ready", button "Go without"'`, and keep a smaller margin, `margin="12"`, where the default 48px took in half of the line below.
  It had focused Ready alone, so James's row sat at the frame's bottom edge.
  The guide's mechanics need a line on both before the next batch.
  Cause: the site, whose `<Shot>` could frame only one element.
- The main path got a picture after the opening, the banner's preflight card, where only the exception, Go without, had one.
  The banner shows preflight at a glance, heads, Ready, and the count of differences, where the Session tab first tried needed a crop.
  Cause: the guide, which asks for a picture where a reader could get lost, so the writer pictured the unusual case and not the usual one.
- "The pilot flying's checklist" became "Preflight checklist", two sentences: profile authors can add one, and Dual Input adds some items itself.
  It describes the checklist as the interface decisions have it, every pilot's, with items an author writes, which the code doesn't do yet; issues #13 and #14 track both, and the user will ship them before v1 (user, 2026-11-22).
  The section had explained counted controls and why their starting value matters, which a pilot doesn't need.
  Cause: the guide, which already names writing what the sources hold.
- The banner picture sat right above the question card, two boxes back to back.
  It moved to the top of the page and fills its width, with `<Shot wide>`, so it opens the page rather than sitting among its boxes.
  With `sky`, the banner sits at the top right of more of the sky behind it, as it does on a pilot's screen, and the wider picture stays sharp at the page's width.
- The checklist picture's made-up items first named controls a profile syncs well (fuel selector, trim, flaps, cowl flaps), which no checklist would hold.
  They became the two kinds a real one holds: controls the sim can't read, which Dual Input counts and adds itself (a pressurization rate knob, a panel dimmer), and a display page an author asks for (a GPS page).
- "Differences between your setups" became "Differences between setups".
  A picture of the list under its heading was tried, and went once the `<Differences>` box below showed every line with the app's icons, which made the picture a second copy.
  The accessible name the EFB app's list gained so the screenshot tool could frame it went with the picture.
  The dev page's made-up differences, which the pictures show, became worded as the core words them ("Aircraft versions differ: James 2.1.2, Jordan 2.1.3"), so the picture and the page's quotes agree.
- The section's opening lost "Under the crew" and "so you can decide whether to fix anything before you select Ready", and "your crewmate's" became "your crew's".
- The legend for the icons' colors went, since every reader knows red, amber, and gray, and so did the paragraph that nothing on the list stops the flight, how a line ends after a dot, and how the list folds once the flight starts.
  Cause: the guide, which already names explaining what any app teaches.
- The differences, five subsections of quoted lines in bullets and paragraphs, became one list in a `<Differences>` box: each line as the app words it, beside the app's icon for its level, and under it what it means or what to do, in a sentence or two.
  The download line gained what to do, from the profile loader: Dual Input downloads profiles at each start, so check the connection and restart the sim.
  Cause: the site, which had no shape for a reference list like this, so the writer used headings and bullets.
- The section opens "Preflight also lists how your setups differ, though none of them stops you from flying. Here's every difference it can show.", so the reader knows the box is the whole set.
  That no difference stops the flight came back in that clause after its paragraph went with the legend, since the paragraph held the one fact a pilot needs before reading the list: the countdown waits only on each counted pilot's Ready, link, and being in the flight (`count` in session/src/preflight.rs).
- The explanations under the lines copied the app's short notes, or wedged a clause into the middle.
  The app keeps a line short so the pilot gets it at a glance, and a page can spend a few more words saying what's happening in plain terms (user, 2026-11-22).
  - The streamed-copy line says when it shows up, one of you streaming the aircraft, and that Dual Input then can't tell whether your versions match.
    Every pilot in the crew sees it, the one who streams and the rest, since `compare_version` in session/src/matching.rs words it the same for every reader.
    "Compare them with your crew" became "You might want to compare them yourselves", since a bare order reads as demanding (user, 2026-11-22).
  - The line on copies from different places opens with "For example", where it had closed the sentence, so the reader doesn't take the Community folder and the Marketplace as a fact about their own copies.
  - That line and the livery's end "if something behaves oddly, this may be why", where the livery's "a display may not sync" named one consequence of many.
    A first try for the places line said "if something doesn't sync", and the user ruled it out: the odd thing may not be a sync problem, and a pilot chasing a sync problem shouldn't blame this line for it.
  - The line on copies from different packages said only that they "may differ", and the user couldn't tell what it meant.
    The app compares the name of the package that holds each pilot's aircraft, where both are installed in the same place (`compare_package` in session/src/matching.rs), and compares no aircraft names, so the line also shows a crew flying different aircraft.
    It says both: you may be flying different aircraft, or one of you may have this one from another source.
  - The download line kept its one sentence; a second that sent a pilot to our Discord was tried and went (user, 2026-11-22).
  - The line on another pilot's unpublished profile went: in a test session the pilot flying's core sends the pinned unpublished profile to every member who lacks it, and again when a member's link comes up (profile-loader/src/test_sessions.rs), so a pilot sees the line only if the pilot flying's own copy has gone.
  - The clock line covered two lines the app shows apart, a date ("James's sim is on 2 March") and a time more than 10 minutes apart, and became two rows.
  - The figures line says that only the figures of pilots on PCs that can't read the model files stop interacting, and puts encrypted Marketplace aircraft, the usual case, in a sentence of its own.
    Each pilot's pose carries where their own hand reaches, which their own PC finds from the model (`Hand` and `AircraftNote::Model` in messages/src/avatars.rs), so a PC that can't read it costs only its own pilot's figure.
    A first rewrite, "on your PC or a crew member's, so figures won't interact", read as every figure stopping.
  - The no-profile line links to Supported aircraft's section on flying without a profile, which What syncs and Known limits link to as well.
  Cause: the guide, which already names writing what the sources hold and sentences the reader has to untangle; the clock line also shows a writer reading one function's first branch for all of it, and the packages and figures lines a writer who didn't ask what the line meant to a pilot.
- "James's" stays: the user asked whether a name ending in s takes only an apostrophe, and Chicago style, which American books follow, gives "James's", as the app does.
- A link in a muted line, such as the one to Supported aircraft under "No profile for this aircraft", showed in the page's brightest text color.
  The site's links take the color of the text around them, and Fumadocs' accent underline marks them, in app/global.css.
  Cause: the site.
- "A flight with no preflight" became "When preflight is skipped", its two cases as a list: the pilot flying already in the air, and a pilot joining a flight under way.
  The user proposed "When is preflight skipped?", and writing.md's headings are never a question, so it's a statement.
- The question on Ready tried Fumadocs' info and idea callouts and a quiet look with no card, and went back to the `<Question>` card: the callouts' colors and edge bar were too much, and the quiet look read as less than the card.
- "Crewmate" will become "crew member" on the docs site, the title Crewmate figures and the glossary included, as a pass of its own once the pages are read (user, 2026-11-22).
  The record and the code keep their words.
  The apps don't show the word, so no label holds it back.
  The guide's word table lists "crewmate", so prose-lint flags it on any page and new pages use "crew member" from 2026-11-23 (user); the user's reason is that "crewmate" doesn't sound professional.
  The same pass rewrites wording that assumes a crew of two, such as "either of you" and "the other cockpit", for a crew of any size, since Dual Input is built for larger crews, for older and more complex aircraft (user, 2026-11-25).
- Go without's picture stays between its heading and its text, and lost its caption, which repeated the paragraph below it (user, 2026-11-23).
  Moving it below the text was tried, the way the checklist's sits: between the two paragraphs it left the one on the pilot flying dropping out alone under the picture, easy to miss, and at the section's end it came after that exception.
  Cause: the guide, which already names a caption that says only what the text does.

## Supported aircraft, `/pilots/supported-aircraft`

- The description gave half its words to the side question, "and what still works in the others", and became "The aircraft whose cockpits Dual Input syncs."
  Requirements' description became "What both PCs need, and what to pay attention to."
  Cause: the guide, which doesn't say a description names the page's main subject only; the writers summed up every part of the page.

- The aircraft list became a component with hard-coded examples, grouped by maker, each with its maturity as a pill, until the build generates it from `profiles/`.
  Cause: none of the writer's, since the outline left the list to the site.
- The paragraph on the Stable and Experimental badges went, and the user will show them another way.
  Cause: the outline, which asked the page to say what the badges are.
- "You don't install a profile" went, since Requirements says it.
  Cause: the guide, which already names repeating another page.
- The section on checking an aircraft in the sim went: a package holding several models is a rare case the reader doesn't need.
  Cause: the guide, which already names writing what the sources hold.
- "Flown by the pilot flying" went from what works without a profile, since the reader asked whether the flight works, not who flies it.
  Cause: the guide, which already names describing Dual Input's roles.
- The screenshot of the Session tab and the paragraph on its **Switch to a supported aircraft** button went, since the tab shows both to a pilot who's in the sim.
  Cause: the guide, which already names explaining what the app shows.
- The section on aircraft with no profile became the reader's question, "Can I fly an aircraft without a profile?", in a `<Question>` card, a full-width card with the answer always shown, so it reads as an aside to the page's subject rather than as one more section.
  An accordion would have hidden the answer, and a heading worded as a question still looked like a section.
  Cause: the guide, which has no shape for a side question, and writing.md, which rules out a question as a heading.
- The answer became one paragraph of three sentences, the way a person answers a question in passing: yes, this works, but not that.
  It had been a lead-in, a two-item list, a summary line, and a sentence of three links, which made a quick answer look like a section to study.
  Cause: the guide, which doesn't say that a short answer is better as plain sentences than as a list, or that links belong where the reader will want to go next.
- The card went back to a section, "Flying without a profile", once preflight's no-profile line wanted to link straight to it: a `<Question>` card has no anchor, and a heading does, and shows in the page's table of contents.
  Its opening "Yes, in any aircraft you both have" lost the question it answered, and became "You can fly together in any aircraft you both have, even without a profile."
  What syncs and Known limits, which sent a reader to the whole page for what still works, link to the section too.
  So a `<Question>` card suits an aside no other page points to.
- The maturity pills became the EFB app's badges, Stable filled gray and Experimental outlined, in place of the green and amber pills with a dot the list was first drawn with.
  Cause: none of the writer's; the list's first design didn't follow the app's own marks.
- The line on writing a profile became the list's last row, "Missing an aircraft? You can write its profile yourself.", drawn as the empty slot a new aircraft would fill and linking to the profile authors' section, so a pilot who doesn't find theirs meets it where they looked.
  A Fumadocs callout tried first looked sloppy beside the list's box.
  Cause: the writer had no way to draw it, since the list didn't exist yet.
- The intro doesn't say most profiles will come from the community: none do yet, and each row's "Profile by" will show it once they do.
  Cause: none; the user asked whether it should.

## What runs on your PC, `/pilots/what-runs-on-your-pc`

The batch's draft, which the user had us review before reading it (user, 2026-11-26), so the changes below are our first pass, for the user's read.

- The title "What Dual Input runs on your PC" became "What runs on your PC", and its path `/pilots/what-runs-on-your-pc` (user, 2026-11-26); the four pages that link it, the sidebar, the docs' decisions, and the outline follow.
- The description listed the page's parts, and became its gist, written last: "Everything Dual Input runs and keeps on your PC."
- The opening, its table, and its 5 MB stay: the tray app measured 4.9 MB to 6.0 MB with its window closed, and under 0.2% of one core (`install/log.md`), and the welcome window says "about 5 MB of memory and practically no CPU".
- The tray app lost where its icon sits and that selecting it opens the window, which any tray app teaches; the dots on its chart kept one line, since a pilot who sees the memory jump wants to know why, and the picture lost its caption, "The tray app's window", which said only what the text did.
- Quitting lost how to quit from the icon's menu and the window's Quit anyway and Keep running, which the app shows, and "your crewmate sees you leave"; turning Dual Input off in Windows' startup apps lost what the switch then says.
- The package lost when the tray app writes it and the line on installing while the sim runs, which Install Dual Input covers, and keeps that you never install it and a copy you delete comes back.
- The Windows helper's privacy line leads with what it reads and then what it passes on.
- "Crewmate" went, for "your crew's" and "the shared ATC".
- Cause, across these: the writer, who described what the app shows and wrote what the sources hold.
- The page then went off the site, before the user read the pass, with Update or remove Dual Input, Common issues, and Notifications (user, 2026-11-26), as the docs' decisions say; the pass is in 4460c266.
  The pages that linked them lost the links: Install Dual Input took Common issues' one fix for a missing app in a line, closing the sim, opening Dual Input from the Start menu, and starting the sim again, so the tray app puts the package back; Who flies lost its link for a key that does nothing, since the notes above it give the likeliest reasons; and Known limits' lines on versions and `VCockpit.js` lost theirs.
- The page came back, from that pass, with a new need: with an app in the sim's EFB, pilots may take all of Dual Input to run inside the sim, so the page says what runs where and what each part does (user, 2026-11-26).
  Cause: the outline, whose need asked only about the program that runs from login.
- The opening answers that first: Dual Input runs inside the sim, from its package, and outside it, as three programs; the EFB app is part of the package, but the work happens in the Dual Input service, so the EFB app works only while the service runs (`lost-service.tsx`; `01-spine.md`, "Components").
  The first pass opened on the tray app, which now has its own section.
- Inside the sim is a table of the package's five parts, the EFB app, the banner, the WASM module, `VCockpit.js`, and the menu script, each with what it does, where the first pass named four of them in a line and left the menu script out.
  Under it: outside a session, the WASM module and `VCockpit.js` only wait for one, and if the service stops they let go of the aircraft and the displays within seconds, since a routine stops 1s after its last feed, an unseen lock lapses 2s after its last renewal, and a visible one turns into a warning after 8s (`routine-host/src/lib.rs`; `panel-bridge/src/locks.ts`).
  The package's own section and the `VCockpit.js` one moved under it.
- Outside the sim holds the first pass's table of the three programs and their sections; the tray app's 5 MB moved from the opening into its section.
- Quitting names what the EFB app shows then, "Dual Input is closed" (`ServiceDown` in `lost-service.tsx`).
- The service's section says it tells Dual Input's parts in the sim what to do, which ties the page's two halves together.
- What Dual Input keeps on disk lost its links to Update or remove Dual Input, which is off the site, and took Send a bug report's corrections: runs go only once they pass 1 GB, and the line on the Windows username became a link to that page's Privacy, where the user ruled the username out as many words for little (user, 2026-11-26).
- The glossary's WASM module was "the part of Dual Input that runs inside the sim", where the page shows it's one of five, and now says what it does.
- Cause, across these: the user's new need, which asked for the page to be written from the reader's question rather than trimmed.
- On the user's read, the page was far too much text for a reader who's only mildly curious (user, 2026-11-29), and became two short tables, the parts inside the sim and the programs on the PC, each with what it does, then a short section for each thing a pilot may run into: what the tray app does for them, quitting it, turning off Start with Windows, and another add-on's `VCockpit.js`; and a question card, "Does Dual Input affect performance when you're not flying together?", the user's.
  The rest goes to How things work's page on Dual Input's parts, once it's written: the tray app's window and its figures, the service's profiles and its restart after a crash, the Windows helper's three jobs and what it passes on, and what Dual Input keeps on disk.
  The card's answer says what each part does outside a session rather than a figure for the service, since only the tray app's cost is measured (`install/log.md`); the core's budgets, under 30 MB and 0.5% of a core with no session (`core/01-loop-and-edge.md`, "Budgets"), were measured only on stage 2's core with no units.
  Cause: the writer, and our two passes, which kept every fact a curious pilot might want, where this reader wants the shape of it at a glance.
- The user's second read (user, 2026-11-29):
  - The WASM module's row lists its jobs a line each, without preflight's hold, which isn't what matters there: it makes the aircraft follow the pilot flying's, places figures, with the glossary's popover, and writes some of the variables and events the profile syncs, which are the `H:` events, presets, and `K:` events only code in the sim can fire (`Events` in routine-host's `events.rs`).
  - The menu script "sets up your flight when you select **Join** at the world map".
  - The tray app's row links to its section, "why it matters", so a reader doesn't miss it.
  - The service "talks to the sim, your crew's PCs, and our servers" said nothing a pilot could picture, and became "Runs the session: connects you to your crew, and keeps your aircraft and cockpit in sync with theirs".
  - The Windows helper's "your take-control key" meant nothing, and became "Your take-control key bind, your figure's cockpit interaction, and audio", "audio" since it covers the sounds and ATC both.
  - "Task Manager's Details tab lists them" became the user's "should list them", which writing.md's modal verbs would word as fact.
  - The tray app starts the service before any aircraft loads "ensuring all of Dual Input's features will work", the user's words, where the page named aircraft's own flight control systems.
    The user asked whether anything depends on that yet: nothing does, since the masking group the core takes as the sim starts holds no mask until a later feature, such as soft takeover, adds one (`awareness.rs`; decision 002), and the user chose not to say so on the page.
  - Quitting the tray app and turning off Start with Windows told the reader what they'd guess, and became one warning box under the tray app's section with what they wouldn't: open Dual Input before the sim each time, and updates then come only while it runs.
    Restarting the sim after opening Dual Input with a flight loaded went, since nothing depends on the order yet.
    The box is Fumadocs' callout without the colored bar down its left edge, which the user found ugly, so its icon alone marks it; the site's `Callout` hides the bar on every page (user, 2026-11-29; `components/mdx.tsx`).
  - Add-ons that replace `VCockpit.js` gives a PowerShell line to run from the Community folder, opened by typing `powershell` in File Explorer's address bar, which lists every add-on's copy at the one path the sim reads (`01-the-build.md`), in place of looking in each folder by hand; it ran as shown on a test folder.
  - The performance card became a section, under the user's heading "Does Dual Input affect my performance when I'm not using it?", a question, which writing.md's headings rule out.
  - The glossary's figure says "each crew member", where it said "crewmate", since the page now shows its popover.
- The user's third read (user, 2026-11-29):
  - The tray app's paragraph gives each job its own sentence, in the user's words, and the updates' says what it spares the pilot: "so you don't have to think about updating it".
  - The warning box still told the reader what to do, as if quitting cost nothing, and now lists what it costs: the EFB app doesn't work until Dual Input is opened, features that don't get to start before the aircraft loads may not work, and updates come only while it runs, so one may turn up just before a flight.
  - Add-ons that replace `VCockpit.js` became Other add-ons that replace `VCockpit.js`, where we first cut it to Other add-ons, which the user hadn't asked for, and the app's "Cockpit screens aren't syncing" moved into parentheses.
    The command stopped being steps: the page asks the reader to check whether other add-ons ship their own `VCockpit.js` and turn those off, offers the command to anyone comfortable with a terminal, and says only that it will list every add-on that has one, since steps read as a requirement that scares a pilot who's never opened a terminal.
    No other tool is named, at the user's call.
  - The performance heading became "Does Dual Input affect my performance when idle?", and its line "using about 5 MB"; the tray app, the service, and the Windows helper each carry the glossary's popover there, for a reader who's forgotten the tables or skipped to the section.
  - The opening's "Dual Input service" lost its popover, and the WASM module's three lines, a list without bullets that no other cell had, became one sentence (user, 2026-11-29).
  - The tray app's section ends with its cost, as the welcome window words it, "In the background, it uses about 5 MB of memory and practically no CPU.", which the performance section says too (user, 2026-11-29).

## Send a bug report, `/pilots/send-a-bug-report`

The batch's draft, which the user asked us to go over quickly (user, 2026-11-26), so the changes below are our first pass, for the user's read.

- The opening says a run begins each time the Dual Input service starts, usually with the sim, in one sentence, and asks the reader's crew, not their crewmate, for their logs.
- Step 2 lost how runs are listed and that the run in progress is marked **Recording**, which the list shows, and the picture lost its caption, which said what step 3 does.
- Runs on your PC went, keeping its uninstall line beside sending the log soon: deleting a run with its trash icon is what any list teaches.
- A stopped recording went: its two messages say what happened in the list itself, and the next run records again on its own.
- Our Discord went: step 4 links the Discord itself, and the EFB app's own Discord links explain themselves.
- Cause, across these: the writer, who described what the app shows.
- On the user's read (user, 2026-11-26): the description, which read badly, became "How to send us what we need to fix a problem."; the opening lost asking the crew for their logs; and the recording "holds every action Dual Input took during the run", the user's wording, a compromise for a reader who doesn't think in inputs, where it holds what Dual Input took in.
- The 1 GB line read as deleting runs before the cap: it now says that once the runs together pass 1 GB, about 8 to 22 hours of flying, Dual Input deletes the oldest each time it starts, which is what the recording crate does at the core's start (`recording/01-recording-and-bug-reports.md`, "What each PC keeps").
- The user asked whether a link on the page could open the recordings folder: a website can't follow a `file:` link to a PC's files, and no `dualinput://` scheme is registered for the tray app to answer, since v1 left those links out (`product/03-v1-scope.md`), so the path sits in a code block with its copy button, opened with Windows+R.
- The home folder's path became a Privacy section, the user's idea: `log.txt` holds little more than what Dual Input did, and replaces the home folder's path, so the Windows username shows in it only where it's also the pilot's name in Dual Input, which the log keeps on purpose (`log.rs`, `home`; the recording design's note of 2026-10-25); the recording keeps paths as they came, username and all; the clipboard gives up only an invite code; and neither file leaves the PC unless the pilot sends it.
  The user had asked whether the username is kept only when it's the Dual Input name: true of the log, and not of the recording.
- Privacy then shrank to three sentences, since the username's rules were many words for little (user, 2026-11-26): the log and the recording hold only what Dual Input did during the run, such as which aircraft it loaded and from which folder; that folder's path can include the Windows username; and neither file leaves the PC unless the pilot sends it.
  The user's first wording, that Dual Input collects nothing apart from the Windows username when it's also the Dual Input name, held for the log alone, since the recording keeps paths from the home folder as the sim sent them, so the page names the path instead, at the user's call.
- That framing read wrong, and Privacy became the user's own: the log and the recording hold what Dual Input did during the run, and may contain paths on the computer, such as an aircraft's location on the disk; besides that, nothing personal; and neither file leaves the PC unless the pilot sends it (user, 2026-11-26).
  Two changes keep it true: "they hold nothing personal", where "Dual Input collects nothing personal" would cover our servers too, which get the pilot's Dual Input name and see their address as any server does; and the sound devices' names joined the paths, since the recording keeps every frame from the Windows helper as it came (`core/01-loop-and-edge.md`), device names among them (`core_helper.rs`), and a pilot can name a headset after themselves.

## Known limits, `/pilots/known-limits`

The batch's draft, which the user had us review (user, 2026-11-26), so the changes below are our first pass, for the user's read.

- Lines the pages they link to have since cut, as obvious or rare, went here too: the mouse wheel and hovering over a display, two pilots pressing one display at once, several screens drawn as one display, and hearing both a crew member's ATC and your own app (What syncs and Sharing ATC audio, user, 2026-11-25).
- The Traffic tab detecting only FSLTL's pack went, since Sharing AI traffic lists the packs it looks for, and more are to come before release.
- Switches moved before the flight starts went: preflight doesn't sync the cockpits by design, and Preflight says so.
- The pause menu's line was wrong: the pilot flying's pause menu stops everyone's aircraft, since every other follows theirs (What syncs, Pause), so it now says the pause menu stops everyone only when the pilot flying opens it, and links that section.
- Taking control while the connection is down links Catching up's "Taking control instead of waiting", which owns it, and says what that section says: their aircraft jumps to yours when the connection comes back, and their cockpit is set to match yours.
- The levers that jump on taking control, the sim's own bindings, and two devices of one model lost their links to Who flies, which says none of them; each stays as a line, since nothing else on the site says it (`input.rs` keys a device by its vendor and product IDs).
- The Xbox line says "connected by USB", as Who flies does, and Sharing ATC audio's limit that only the sharing pilot can talk to ATC joined the list.
- "Crewmate", "you both", and "one of you" went, for everyone, every PC, and someone.
- Cause, across these: the batch's draft, written before the pages it links to were fixed.
- The page then became a list to glance at, the user's idea: a reader comes to check whether something they wanted to do can't be done, not for depth (user, 2026-11-26).
  It holds only what people would legitimately want to do and Dual Input doesn't support yet, and only big-picture things, since a limit of one feature belongs on that feature's page, where its reader looks (user, 2026-11-26).
  That dropped the requirements and properties (scenery, versions, the unsigned installer, the levers jumping, taking control while disconnected, the Windows key, keys only with the sim in front, the sim's bindings, two devices of one model, the pause menu, your own AI traffic, 30 minutes, displays after a crash, VR's desktop prompts), and the feature-level lines (flying without a profile, a button to give control away, an Xbox controller, auto-pause on a drop, sending a bug report from the app).
  Ten stay, under Your setup, In a session, and Traffic and ATC: multiplayer, add-ons that replace `VCockpit.js`, VR, one aircraft per session, display pages and FMS entries, weather, time, and date, GSX's vehicles, the sim's own ATC, who talks to ATC, and Hoppie's CPDLC, the user's suggestion.
- Each limit is a row in a box, titled by its subject so the left edge scans, with a plain line under it, and the whole row linking where a page explains it; tiles were the user's first thought, and rows read top to bottom where a grid zigzags and stretches to its tallest tile.
  The site gained `<Limits>` and `<Limit>`, in Preflight's differences' box, the Markdown copy writes them as a list as it writes cards, and the guide's components list names them.
- The `VCockpit.js` row's line became two sentences in the user's words: other shared-cockpit tools replace this file too, and if the sim loads theirs in place of ours, cockpit displays may not sync (user, 2026-11-26).
- The VR row became the user's words, "We haven't been able to test Dual Input in VR, so there may be issues.", then "Report any you find on our Discord.", where the user said "Please report", since the guide's word table rules out "please", and the row links to the Discord (user, 2026-11-26).
- One aircraft per session went, since few crews would want to switch aircraft mid-session (user, 2026-11-26), and its group, left with display pages and FMS entries and with weather, time, and date, became Syncing.
- The VR row's "Report any you find" went back to the user's "Please report", which we had changed for the guide's word table against the user's words (user, 2026-11-26), and the Discord became an inline link in its line, where the whole row had linked there with an arrow that didn't say where it led.
- A row that links now names the page it opens beside its arrow, such as "What syncs", since an arrow alone didn't say where it led (user, 2026-11-26); `<Limit>` looks the title up from its `href` among the site's pages, so it's written once and a link to a page that's gone fails the build.
  On a phone, the name sits under the row's words, since beside them it squeezed them to a few words a line.
- "Display pages and FMS entries don't sync" read as false, since presses on a display do change its page in every cockpit, and became the user's "Underlying avionics state doesn't sync" (user, 2026-11-26).
  Its line says the mechanism as the user put it: Dual Input repeats your presses on the same display in the other cockpits, and can't read the avionics behind a display, so their state doesn't sync (What syncs, Displays); "presses" in place of the user's "gestures", since presses are what it repeats, and the wheel and hovering aren't.
  "So their state doesn't sync" misled, since the repeated presses do change the avionics in every cockpit (user, 2026-11-26), and became "so it can't bring them back in step if they drift apart", which is what Dual Input can't do.
  The title then read as no display sync at all to a pilot new to Dual Input (user, 2026-11-26), and became "Displays sync by presses, not by avionics state", what works first; the line's first sentence gained "so the displays follow each other".
- Then the page went off the site, rows and all (user, 2026-11-26): Traffic and ATC's limits are on their pages; What syncs' table already says what syncs, so what it leaves out, such as GSX's vehicles, isn't there, and its Displays section says presses sync and state doesn't; and what Dual Input doesn't do yet may come back as a roadmap.
  The rows version is in 8c8a0d1d, `<Limits>` with it, and the site, the Markdown copy, and the guide are back to how they were before the rows.
  Multiplayer stays on Requirements; the VR row and the `VCockpit.js` row have no page now, beyond the app's own "Cockpit screens aren't syncing".
- Send a bug report then moved out of Pilots, to the docs' top level at `/send-a-bug-report`, listed after How things work, since profile authors, the first users, and developers report bugs the same way (user, 2026-11-26); its reader became anyone.
  The Pilots sidebar keeps it under When something's wrong as a link, since a section's sidebar shows only its own pages; Profile authors and How things work have no pages yet, so their links wait until they do.
  The page then showed the Pilots sidebar, where it should show the top level's (user, 2026-11-26): Fumadocs gives a page to the first sidebar entry whose address is the page's, and Pilots' link came first.
  The link now opens the page's "Sending the log", so its address isn't the page's, and the page template takes the footer's previous and next pages from the shown sidebar as Fumadocs does, minus such a link on the page it points into, which had made the page its own previous page; Direct vs. Relay keeps it as its next.
  Marking the link `external:` was tried in reading only, since Fumadocs then opens it in a new tab with an external icon.

## Supported aircraft, again (2026-11-26)

- The list's badges follow main's change from a profile's maturity, Stable or Experimental, to its status, Flawless, Complete, Partial, or Experimental, by how well a shared cockpit works in the aircraft (921e2112 on main), with the EFB app's badge for each: the kit's `pearl` with a gem, `soft` with a circled check, `faint` with a half-filled circle, and `warning`'s amber with a flask (user, 2026-11-26).
  The docs copy the kit's classes under Fumadocs' names; the kit draws the pearl for the dark palette alone, so the site's light theme gives it violet text, and the amber is the app's in the dark theme and Fumadocs' in the light one.
  The Baron says Partial, as its profile does on main; the made-up examples spread over Flawless, Complete, and Partial, and none says Experimental, which would judge a real developer's aircraft as built against a shared cockpit.
- The made-up examples then took Lorem ipsum names for their makers, aircraft, and authors, such as Lorem Aero's Ipsum 200 by Dolor Sit, so that one reaching the live site can't pass for a real aircraft, developer, or profile (user, 2026-11-26).
  With no real developer named, one example says Experimental, so the list shows all four badges; the Baron stays the one real row.
- The made-up examples then went, before the site went live: the list is read from each profile in `profiles/aircraft/` as the site builds, its maker, name, status, and authors, which the outline had asked for, so it shows the Baron 58P Professional alone until the C172's profile lands (user, 2026-11-29).
