# Flying together's pages, fixed by hand

The user read the five Flying together pages that [the writer, cutter, and checker](2026-11-23-flying-together.md) produced (0e10acb2), and we fixed each page as the notes came.
`git diff 0e10acb2 -- docs/pilots` shows what changed, and this file says why.
Each change names where its cause lies: the guide, the outline or the brief, one of the three passes, or a one-off.
The count of changes per page, against about 13 on Getting started, is the test of the three passes.

## Who flies, `/pilots/who-flies`

- The title "Handing over control" became "Who flies", and its path `/pilots/who-flies`, which pairs with What syncs and names the question the page answers, where the old title named an action, handing control over, that has no button (user, 2026-11-25).
  Cause: the outline, which named the page.

- The opening is back as the writer wrote it, after three rewrites the user found worse (user, 2026-11-23).
  The user asked whether it said one thing twice, and it did: the description's "Whoever wants to fly takes control", then "Control passes the moment a pilot takes it", then "tell your crewmate, and they take it".
  A rewrite that cut the repeats left two rules, what the pilot flying doesn't have to do and what button there isn't, and the user asked for the main path first.
  Two main-path openings followed: one with Dual Input's roles ("Whoever hosted the session has control when it starts"), and one that opened "One of you flies at a time", which the user ruled out.
- The opening became the user's: "The pilot flying flies.", a plain fact that shows the rule is as simple as it sounds, then that the host starts as the pilot flying, and that anyone can take control at any time with the take-control button (user, 2026-11-25).
  The key waits for its own section.
  The first line ends "(heh)", the user's nod to how obvious it sounds, and the one exception to the guide's "no humor" (user, 2026-11-25).
  Cause: the writer, who opened with the rules around taking control rather than who flies.
- Taking control says only where the button is: "During the flight, select **Hold to take control** in the EFB app."
  How long to hold, that it shows on every tab, the sound and banner when control passes, the levers jumping, and that a catch-up blocks taking control went: the label says hold, the button shows on every tab, a pilot learns the rest the first time, and Catching up owns the catch-up (user, 2026-11-25).
  The section ends with a link to What syncs for what follows the pilot flying, and keeps that control passes at once when the pilot flying leaves or their sim closes or crashes.
  Cause: the writer, who described what the app shows and what happens inside, which the guide already names.
  The section then went, heading and all: the opening's third line names the button, "During the flight, anyone can take control at any time with **Hold to take control** in the EFB app.", so the picture follows the opening, with the lines on the pilot flying leaving and What syncs under it (user, 2026-11-25).
- "The take-control key" became "Binding a key": one sentence that a key or hardware button takes control without opening the EFB, and where Bind is, in place of three steps that told simmers how binding works (user, 2026-11-25).
  Its notes went from four sentences of two lines each to four short lines, and the link to Common issues goes to its section on a key that does nothing.
  The user asked why a combination can't be bound: the Settings tab's decision says one key only (user, 2026-10-31; interface/decisions.md), with no reason, and `binds` in core-helper's `keys.rs` ignores a key pressed with Shift, Ctrl, Alt, or the Windows key held.
  Cause: the writer, who wrote what the sources hold.
- Taking control while the connection is down said Dual Input reconnects, which it doesn't, and put taking control after the reconnection, though it happens before.
  It now offers both choices from the moment the connection drops, "Until the connection comes back, you can wait, or take control.", then "If you wait, Dual Input will catch your cockpit up with everything you missed once you reconnect", then "If you take control instead" (user, 2026-11-25).
  "Even during a catch-up" went with Taking control's catch-up line.
  Cause: the writer, who wrote each case from its code path, and lost the order the pilot meets them in.
- The opening named the host in parentheses, "whoever started the session (the host)", where the appositive read as said twice, and then not at all, since "whoever started the session" says it (user, 2026-11-25); and Taking control's last line became "To see what the pilot flying controls, and what anyone in the crew can change, see What syncs." (user, 2026-11-25).
- The user decided that the binding takes combinations with Shift, Ctrl, and Alt, and still not the Windows key (user, 2026-11-25), and a session of its own, "Allow Shift, Ctrl, Alt combos for take control", changes the code and the record and pushes it to main.
  The page says so already: its notes lost the line on combinations and the one on typing a bound key into a text box, which a combination avoids, and say only that the Windows key can't be bound; Known limits' two lines on the key say the same.
- Taking control while the connection is down puts the popover on "pilot flying", since a link can land a reader there first, and says "your shared displays lock" (user, 2026-11-25).
  Taking control there says what the pilot gives up, where it had handed the reader to the screenshot's warning: take control if you don't expect the connection back soon; you give up the catch-up; the flight goes on from your aircraft; and whatever the pilot flying flew and changed while you were apart is lost when they reconnect.
  The warning in the screenshot, "their aircraft will jump to yours when they reconnect", says the same too weakly to stop a pilot who'd rather fly on, in the user's words.
  The user then reworded it: "You'll become the pilot flying", where "control stays with you" was said after the other pilot reconnected; "the previous pilot flying"; "whatever they changed in their cockpit"; no "where it stopped" after "the flight will go on from your aircraft"; and no "so check them together" (user, 2026-11-25).
  The app's warning under the button is to become "If you take control, your session might desync." with a Learn more that opens this section, so the warning makes a pilot stop and the page explains the trade-off (user, 2026-11-25); it's `warning` in `src/features/take-control/core/src/lib.rs`, not changed yet, and the screenshot and its alt text follow it once it is.
- Taking control while the connection is down lost what taking control costs, which moved to Catching up's "Taking control instead of waiting", so the cost is written in one place (user, 2026-11-25).
  It keeps one line on what happens while you wait, and the offer to take control, whose "give up catching up" links there; the 2s the aircraft carries on before it holds went with the rest.
  Its heading stays, since the app's Learn more under the warning opens it.

## What syncs, `/pilots/what-syncs`

- The opening table's one column of words, "Syncs from", became two columns, "Pilot flying" and "Anyone", with a green check under the one each row syncs from, so a reader scans marks rather than reads words (user, 2026-11-25).
  "Either of you", tried first, holds only for a crew of two, and Dual Input is built for larger crews, for older and more complex aircraft (user, 2026-11-25).
  "Everyone" was the user's other choice, and "Anyone" says that one pilot's move is enough.
  The rows are grouped by column, the pilot flying's first, so the checks form two blocks.
  The two "Doesn't sync" rows would have had a check in neither column, so they became a sentence under the table.
  The site gained `<Check />` for the mark, and the guide's list of components a line for it.
  Cause: the site, which had no mark for a yes in a table, so the writer wrote the answer in words.
- The table lists everything that syncs and what doesn't, since it's the page's one full list, and a page that splits that list reads as fragments (user, 2026-11-25).
  The yoke, pedals, and toe brakes, and the sim rate, are checked for the pilot flying; active pause, cockpit displays, AI traffic, and ATC audio for anyone, the last two linking to their pages, since any pilot can share theirs.
  The throttle, propeller, and mixture levers, the trim, and the flaps, gear, switches, and knobs, each a row, share one merged cell across both columns, "Depends on the profile", with the glossary's popover on "profile".
  Time and date, weather, and the pause menu share another, "Not synced", each a row of its own; the user preferred it to "Doesn't sync".
  A row for the controls the profile doesn't name went, since a page on what syncs needn't list what it doesn't name (user, 2026-11-25).
  "Doesn't sync yet" was tried for time, date, and weather, and went, with no promises (user, 2026-11-25): weather is a Later pick in product/plan.md, but time and date left v1 at node 3's second review (8e24df3d, 2026-10-13), when the time of day went stale as a session key, and no plan lists them since.
  The record still had them in v1: product/plan.md's v1 line now says they left, and 04-room-for-later.md has a note on its late joiner who took the time of day and date.
  Nothing follows the table: the sentences that said the profile decides who moves each control, that engine levers and trim usually follow the pilot flying, and that AI traffic and ATC audio sync once shared went, the last into the table's rows (user, 2026-11-25).
  The rows run by what a pilot reaches for most: the yoke, then the profile's block, then cockpit displays, AI traffic and ATC audio, active pause and the sim rate, and the "Not synced" block last, where the order had followed the checks' columns (user, 2026-11-25).
  Fuel and payload joined the profile's block: Dual Input will ship a fuel module and a payload module, state entries the pilot flying owns, which a profile imports or replaces with its own, and the profile format's Modules section says so (user, 2026-11-25).
  No profile imports them yet, and the code syncs neither, so the row holds once the modules ship.
  Markdown can't merge cells, so the table is HTML in the page, inside `<Table>`, Fumadocs' frame for a Markdown table, with `<Merged>` for the merged cells; the Markdown copy prints it as plain HTML, and the guide's components list both.
  The table had put the throttles, propeller and mixture levers, and trim beside the yoke, as if Dual Input always gave them to the pilot flying, and the flaps, gear, and switches under anyone.
  Only the yoke, pedals, toe brakes, sim rate, and active pause are built in (`follow.rs`, rate-and-pause); every control a profile names takes `owner: pilot_flying` or `shared`, the default, whatever the control is (`check.rs`), and the 58P's profile gives its levers and trim to the pilot flying.
  A display's presses come from anyone whichever displays a profile names.
  Flying the aircraft first lost its sentence that a throttle or the trim goes back to the pilot flying's, and then went whole, since the table says who flies (user, 2026-11-25).
  Tried on the way, each dropped: a third column, "Depends on profile", proposed by the user; the rows in two groups, "Any aircraft" and "What the aircraft's profile names", which still showed one owner for the levers and for the switches; and the groups' headings drawn by a `TableBody` component, as a muted band and then as semibold text, which the user found ugly, then four treatments side by side, before the user saw that the profile's rows have no answer to put in the table; and then only the fixed rows in the table, with the profile's controls and what doesn't sync in a paragraph under it, which split the list.
  Cause: the writer, likely from the record's definition of the pilot flying, whose "yoke, rudder, toe brakes, engine levers, and trim fly the aircraft" (03-v1-scope.md) doesn't say that a profile decides who moves each lever; the checker didn't catch it either.
- The description listed the page's parts, "The pilot flying flies the aircraft, and either of you can work the switches, knobs, and displays that its profile names", and became its gist: "What the crew shares, and who it comes from." (user, 2026-11-25).
  "Which controls are shared, and who can move what" was tried, and went: AI traffic and ATC audio aren't controls, and nobody moves them, and later shared services, such as Hoppie's CPDLC, wouldn't be either.
  Cause: the guide already says a description gives the gist, and the writer summed up the page anyway.
- Switches and knobs became "What the profile decides", which says what "Depends on the profile" means: a profile is a file its author writes, listing the levers, switches, and knobs that sync and whether anyone can move each or it follows the pilot flying, and a control it doesn't list stays separate in each cockpit (user, 2026-11-25).
  Its line on two pilots moving one control at the same moment went, since the moves would have to come within milliseconds of each other.
  Cause: the writer, who wrote what the sources hold, a rare case among it, and the table, which named the profile without the page saying what it decides.
- Couldn't sync opens with its picture, and under it says when the card shows up: when Dual Input sets a control to match another pilot's and the aircraft doesn't take the change (`NeverLanded` in `state.rs`).
  That sentence opened "Your banner shows this", which the user found odd, since the reader knows where it showed, and became "This is shown when" (user, 2026-11-25).
  The sentence above the picture, which described the card, went, and "Send a bug report has the link to our Discord" became a link to the Discord itself (user, 2026-11-25).
  The checker's reason for telling the profile's author, "since the profile may need a fix even when the control matches", stays: the user read it and found the rest of the section fine.
  Cause: the guide already names describing what the app shows; the link was a one-off.
- Displays dropped "as you make it", the mouse wheel and hovering, which the sim doesn't sync on a display and which a pilot sees at once, and two pilots pressing one display at once, and says why presses are all it syncs: Dual Input can't read a display's underlying state, such as its page, the way it reads a switch (user, 2026-11-25).
  Advice for displays on different pages was left out, since pilots find it themselves.
  "So it simply repeats your presses" keeps the lint's "simply", at the user's wording, since it means "only" there.
  Cause: the writer, who wrote what the sources hold, where the reader needed the one reason behind the display's behavior.
- Locked displays opens with what the section is about and why: Dual Input sometimes locks your displays to keep them in sync, where it opened on one case (user, 2026-11-25).
  Each case says what its lock protects: another pilot's press playing, so yours doesn't mix with it; a lost connection to the pilot flying, since your presses can't reach their displays, where it had sent the reader to Handing over control; and catching up, linked.
  The lost connection's case links instead to a new section under it, "Why displays lock while you're disconnected", by a "why" in parentheses (user, 2026-11-25): when the connection comes back, Dual Input plays the pilot flying's presses on your displays, since it can't read a display's state, and they land right only on a display still on the page it was on, which the lock keeps.
  The record names the lock (pointer-sync/01-pointer-sync.md, "On a machine other than the PF's") but not this reason, which follows from the replay; a link to Catching up's "After a dropped connection" was tried first.
  The flash became "If you press a locked display, it will flash red-orange until you let go.", where it read as an order, and the sentence on the message a lock shows went, since the lock explains itself.
  "Desync", the user's word, became "keep them in sync", which survives translation.
  No screenshot: the screenshot tool renders our apps, and a lock covers the aircraft's display in the sim, which needs a sim session.
  Cause: the guide already names leading with what most readers need and repeating what the app shows; the link and the phrasing were one-offs.
- Pause, sim rate, time, and weather became Pause, with a paragraph for the pilot flying's pause menu: their aircraft stops, so everyone's does, and the banner says "James has paused" (`pause_menu` in rate-and-pause's `lib.rs`) (user, 2026-11-25).
  The rest went, since the table holds it.
- The user's idea of a check that compares what each display shows across cockpits, and warns of a display desync early, went into `product/ideas.md`, and then, with a share-of-pixels version weighed too, under its Ideas left out, since panel code can't read a display's pixels (user, 2026-11-25).

## Figures, `/pilots/figures`

- The title "Crewmate figures" became "Figures", and its path `/pilots/figures`, since the docs drop "crewmate" and the Figures tab and the glossary already use the word (user, 2026-11-25).
  It then became "Figures (Avatars)", the one place the docs say "avatar" for Dual Input's figures, so a new pilot recognizes the page, and the page says "figure" from there on (user, 2026-11-25); the interface decisions keep "avatar" for the sim's own.
  "Avatars" takes a capital as an alternative title, not as a word in a sentence-case title (user, 2026-11-25).
  Cause: the guide's word table, which rules out "crewmate" since 2026-11-23.
- The opening, five lines on what a figure's head and hands do, became one: "Dual Input includes optional figures for the crew, both on a walkaround and while flying.", since everyone knows a character model from games (user, 2026-11-25).
  The link to Known limits went with it.
  That line then became the description, "Optional figures for the crew, both on a walkaround and while flying.", where the old one listed what figures do, and a placeholder for a picture of the crew's figures on a walkaround opens the page, until someone takes it in the sim (user, 2026-11-25).
  The site gained `<Placeholder>` for it.
  Seats and Interacting with the aircraft each open with a placeholder too, for a figure in its seat and a figure's hand on a switch, all three to be taken in the sim (user, 2026-11-25).
- Seats says how a figure takes a seat, and drops what the figures look like: a bubble around each seat, which the camera entering a free seat's takes, and the seat kept while leaning and freed on taking another, walking out, or moving back behind it (user, 2026-11-25).
  The user had it freed on leaving the bubble; the record keeps it until the pilot takes another seat, goes on foot, or moves the camera 0.8m behind its hip (`avatars/01-avatars.md`, "Holding it").
  The app's seat drawing, in the Figures tab's "How seats work" guide, has no screenshot, since no scene opens the guide, so the site copies it as `<SeatBubbles />`, and each copy says the other exists (user, 2026-11-25).
  "This seat is taken" and "When a figure turns gray" went, since the banner and the crew rows say both (user, 2026-11-25).
- "Aircraft where figures do less" became "Interacting with the aircraft": a hand reaches for what its pilot selects where Dual Input can read the model files, a hardware control can bring a hand depending on the profile, a pilot whose PC can't read the model files doesn't reach, and with no profile, figures don't show (user, 2026-11-25).
  Its line that the Figures tab says so went, since the app links to the docs and not the other way round, and so did the yoke and the preflight difference.
  It then speaks to the pilot who selects: "when you select something in the cockpit or on a walkaround, your figure's hand will reach for it", in the future since it follows the reader's own action, and "can bring your figure's hand too", where "a figure's hand reaches for what its pilot selects" described the mechanism from outside (user, 2026-11-25).
  "As with most Marketplace aircraft" became "Marketplace aircraft ship their model files encrypted": both Marketplace aircraft the record checked, the A380 and the Phenom 300E, ship `.fsc` files we can't read (`avatars/01-avatars.md`), we know of none we can, and the Figures tab's note says "Marketplace aircraft" with no "most" (user, 2026-11-25).
- The Figures tab section went (user, 2026-11-25).
- Known limits lost its Figures section and its VR line on a figure's hand, since the user plans to fix most of them before v1, and the rest needn't be disclosed (user, 2026-11-25).
- Cause, across these: the writer, who described what the figures look like and what the app shows, which the guide already names.

## Sharing AI traffic, `/pilots/sharing-ai-traffic`

- The opening says what the feature does, "Dual Input lets you share the AI traffic in your sim with your crew, from any source (the sim's own, BeyondATC, SayIntentions, and others).", and how to use it, the Traffic tab's **Share my traffic**, with the switch's picture and Take over under it (user, 2026-11-25).
  It had opened with advice on whose sim to share from, then a paragraph that sharing traffic doesn't share ATC audio, which the ATC audio page beside it covers.
  "Any source" is the record's: the host carries the sim's own AI traffic and any injector on its PC (`traffic-atc/01-traffic-and-atc.md`), and a tester flew SayIntentions' traffic through FS Copilot (`traffic-atc/log.md`).
  The section "Share your traffic" went into the opening, and its line on the sharing pilot leaving went, since pilots see it happen.
  Take over went too, since a pilot who wants it sees the button (user, 2026-11-25).
- "Set up the other sims" became "Set up your sim", opening "If you're the one sharing, you can skip this. If you're receiving, set up your sim before the flight, so the shared traffic shows as it should." (user, 2026-11-25).
  Its three items became three cards, as Requirements shows what both PCs need, so rules that matter catch the eye without a callout's colors: your own AI traffic off, the same traffic packs, and the same scenery, each with its reason.
  The site gained the icons `CircleOff` and `Package` for them.
  The traffic packs card ends with a tip that the Traffic tab lists the packs it detects on your PC, to compare with the sharing pilot's (user, 2026-11-25); the user's idea had it list everyone's, but the tab lists this PC's alone, which pilots compare by hand (`PacksOnThisPc` in traffic's `efb/part.tsx`).
  With the tip, that card stood taller than the one beside it, so it moved below the other two and spans the row, with `<Card wide>`, which the site gained for it (user, 2026-11-25).
  The tip's "Traffic tab" showed its bold label white in the card's gray line, so a place in our apps takes the color of the text around it, as a link does, and its icon and dotted underline mark it (user, 2026-11-25; `app/global.css`).
  Every bold label then took its line's color too, so a label in a gray line, such as a message's explanation, marks itself by weight alone, at 600, where Fumadocs' 500 barely showed (user, 2026-11-25).
  "Tip:" stays plain, since bold on these pages means a label on screen.
- A section, How it works, follows the opening: Dual Input reads the AI aircraft in the sharing pilot's sim, the way any add-on can, adds a copy of each to everyone else's, never connects to the traffic app, and takes each copy's model from the receiving sim and its height from the sharing pilot's, which is why the setup matters (user, 2026-11-25).
  Its "such as BeyondATC" went, since the opening names the sources (user, 2026-11-25).
  Its last line named only the copy's height from the sharing pilot's sim, and now names what a copy follows, its position, attitude, speed, gear, flaps, lights, and engines, and what it takes from the receiving sim, its model and livery (user, 2026-11-25; Polling in `traffic-atc/01-traffic-and-atc.md`).
  Simmers asked of FS Copilot's traffic sharing whether it was fine with BeyondATC's terms, and the answer was that it reads aircraft from the sim and inserts them on the other side, so the page says what it touches, as fact, and takes no position on anyone's terms.
- The page runs Set up your sim, Missing or extra aircraft, Performance, and Known limits, renamed from Limits and moved to the end (user, 2026-11-25).
  The traffic packs card lost its tip, since Missing or extra aircraft, right under it, names the list.
- Missing or extra aircraft opens "If your Traffic tab shows one of these warnings, here's what it means and what to do.", where it said what the tab compares and when traffic arrives, and lost the Check's screenshot, which showed the same two warnings as the box under it, as Preflight's differences did (user, 2026-11-25).
  The line that the list knows only FSLTL's pack, and to compare others between yourselves, became a list of the packs it looks for, since the user means to add more before release; it looks among every installed package, the Marketplace's included (`packs.rs`).
  The line that the check can't see scenery went.
  Keeping the heading a statement, not "Missing or extra aircraft?", follows writing.md's rule on questions, as Preflight's "When preflight is skipped" did; the user offered the question as a maybe.
- The question card on whether shared traffic slows a sim became a section, Performance: shared traffic costs each receiving PC about what it costs the sharing pilot's, so traffic that doesn't strain a fast PC can weigh on a slower one, and a struggling crew can turn the sharing pilot's density down or have the slowest PC share, offered as options, not orders (user, 2026-11-25).
  A first version gave our measurement, a median 30.9 fps with about 105 copies against 30.4 with none, and 2.6KB/s to 7.1KB/s for 144 to 277 objects (measured on MSFS 2024, 2026-11-16, traffic-atc/log.md); the user doubted it, and one session with a stand-in second pilot is no benchmark to publish, so the page gives none.
- Limits says "within 200km" and "the sim's own pushback tugs", dropping "of the sharing pilot's aircraft", since every aircraft in a session is in one place, and the tugs' 1km, which covers every tug a pilot could see (user, 2026-11-25).
- The rest of the page runs from what to know to troubleshooting: Set up the other sims, then Limits, moved up from the end, then Missing or extra aircraft (user, 2026-11-25).
- Cause: the writer, who led with advice and a neighbor's subject rather than what the feature is.

## Sharing ATC audio, `/pilots/sharing-atc-audio`

The user had us take a first pass with what the other four pages taught, before reading it (user, 2026-11-25), so these changes are ours, for the user's read.

- The page takes Sharing AI traffic's shape: an opening with what sharing does and how to turn it on, with the switch's picture; How it works; Hearing the shared ATC, the receiving pilot's part; and If the crew hears nothing.
- The opening had led with which apps qualify and a limit; Automatic, which finds BeyondATC and SayIntentions, and picking another app under **Playing audio** follow the picture as two lines, where they were a numbered step.
- How it works goes a level deeper than the tab's own: Dual Input records the app's sound, the way streaming software captures one app's (process loopback in core-helper's `audio/capture.rs`), never connects to the app, so only the sharing pilot needs it, and can't share the sim's own ATC, which plays mixed into the sim's sound; turning the app down in the Windows mixer lowers it for you alone, since the capture divides the mixer's level back out, up to +20dB.
- The screen's description went: the green dot and "Automatic · BeyondATC" as confirmation, sharing staying on through every flight, and Take over, as on the traffic page.
- The receiving pilot's part opens with turning off one's own ATC app, as the traffic page's setup does, then Volume, and the output device, which had a section of its own.
- The green dot and the gray headset became If the crew hears nothing, one check for each side.
- The question card on sharing traffic and ATC from one PC went: pilots have their own setups, and the page needn't tell them which (user, 2026-11-25).
- The description, written last, follows the traffic page's, which the user kept: "One pilot shares their ATC app's audio, and Dual Input plays it on everyone else's PC."

The user's read of that pass (2026-11-25):

- The opening lost "so everyone hears the same controller", as too specific, and its picture became the sharing tab with the switch on and the ATC app row, "Automatic · BeyondATC", since the lines under it talk about that row.
- How it works lost its sentence that only the sharing pilot needs the app and that the sim's own ATC can't be shared.
- Hearing the shared ATC became Adjusting volume: each crew member sets **Volume** on their own tab, and when the sharing pilot turns the app down in the Windows mixer, Dual Input makes up for it, unless it's nearly all the way down, which moved here from How it works.
  Its line telling receivers to turn their own ATC app off went, since nobody plays two sources and wonders why they hear both, and the output device paragraph went.
- If the crew hears nothing describes the green dot as it will be once issue #18 lands: it shows that the app's sound reaches the crew, and while a capture fails it's off and the header warns, which links to Common issues.

The user's second read (2026-11-25):

- "For another ATC app, pick it" became "For other ATC apps, pick yours".
- Adjusting volume's first line ends at **Volume** on your own tab, and a sentence of its own, beside the sharing pilot's mixer line, says to avoid turning Dual Input down in the Windows volume mixer, since its other sounds would go down too.
- The green dot shows that Dual Input is capturing your app's sound, not that it reaches the crew: once #18 lands, it lights when the capture's stream starts on the sharing pilot's PC, which says nothing of the network.
- If the crew hears nothing had one bullet holding three problems, and now lists them apart for the sharing pilot, no dot, an app missing from the list, and the header's warning, then the receiving pilot's muted headset, which a picture shows rather than the text describing it.
  The EFB app's dev page gained the scene "ATC: James shares, muted", with the ATC volume at 0, for that picture.
  The no-dot bullet opens "If there's no green dot", as the other two open with "If", and ends at "start your ATC app", since "before or after you share" says only that the order doesn't matter (user, 2026-11-25).
  The bullet on the header's capture warning went: its link landed on Common issues' header-warnings section, a table whose last row mentions audio only in passing, with nothing to act on (user, 2026-11-25).
  When Common issues is rewritten, a failed audio capture needs an entry a pilot can act on, and this page can link to it again.
- The line to avoid the Windows volume mixer was tried as a full-width card, first with the accent's blue icon and then an amber one, since it's a caution, and went back to a sentence: as a card it split the receiving pilot's advice from the sharing pilot's line under it (user, 2026-11-25).
  The sentence then opened with an inline amber warning sign, so it catches the eye and stays in its paragraph; the site gained `<Caution />` for it, the sign and amber of preflight's warnings, read as "Caution:" (user, 2026-11-25).
- A Known limits section ends the page, as on the traffic page: the sim's own ATC can't be shared, which the first pass had cut too early; only the sharing pilot can talk to ATC, since the second pilot's mic reaching ATC is a Later pick (product/plan.md); and shared ATC reaches the others a fraction of a second later, about 130ms for the capture plus the network, at times past 300ms on a lossy relay (03-v1-scope.md; FS Copilot fork, `record/traffic-atc/docs/build/log.md`) (user, 2026-11-25).

## Catching up, `/pilots/catching-up`

The batch's draft of 2026-11-22, which the writer, cutter, and checker never rewrote; the user had us take a first pass with what Flying together taught, and keep the draft at `/pilots/catching-up-before`, out of the sidebar and uncommitted, to compare (user, 2026-11-25).

- The opening keeps its two cases, a dropped connection played back and a crash or late join set to the pilot flying's, and names the profile for the second, as What syncs does.
  It never said what catching up is, so a first line does: "Dual Input catches your cockpit up whenever it has missed something, such as after a dropped connection: it moves your aircraft to the pilot flying's, and brings your cockpit back in step with theirs, by itself." (user, 2026-11-25).
  The two cases then became a table of what's caught up and how, the parts as rows and the two situations as columns, ahead of the sections on each situation: the aircraft's position and the sim rate and active pause, merged across both; the profile's controls, played back or set; and display presses, played back or not caught up, so pages and FMS entries start as the aircraft loaded them (user, 2026-11-25; `sync/03-catch-up.md`).
  The first line says Dual Input tries to bring the cockpit back in step, since not every part comes back, and the sections lost the lines the table holds.
  "Leave the cockpit alone until the banner says you've caught up" was said once, with `<Caution />`, where the opening, step 3, and While you catch up each said it.
  Then the opening lost "catches it up", "the pilot flying's", and "by itself", and the table's words shrank: Aircraft position, Cockpit state, and Displays; "Every change, played back in order"; "Set in one go", where the user offered "set instantly", which a crash's catch-up isn't, since it lasts until at least 30s after Ready to fly; and "Not caught up: pages and FMS entries start as your aircraft loads them" (user, 2026-11-25).
  The caution to leave the cockpit alone went, since the banner's card says "Anything you move in the cockpit now will be reset." (`cockpit-stream/src/lib.rs`).
- The table's columns became "Sim kept running" and "Sim crashed or late join", so they say the opening's condition rather than leaving the reader to connect "a dropped connection" to it, and "late join" gained a glossary entry and its popover (user, 2026-11-25).
  Aircraft position moved down beside the sim rate's row, so the two merged rows sit together under the two that differ.
  "Set in one go" carries a question mark whose note says when it matters: "If an aircraft needs some steps in a set order, a control may not take." (`sync/03-catch-up.md`); the site gained `<Hint>` for it, its icon centered on the text's line.
  The note first held the record's APU example and the banner's "Couldn't sync", which made it too long (user, 2026-11-25).
  "Not caught up", the one no among yeses, is bold, an exception to bold meaning a label, after a red cross before it read as the wrong idea (user, 2026-11-25).
- "Simulation rate" became "Sim rate", in this table and in What syncs', since every simmer but a beginner knows the short name, and it takes less room in a cell (user, 2026-11-25).
- After a dropped connection keeps nobody pausing, the playback, that it takes longer the longer you were apart, and the 30 minutes; taking control while it's down is a line linking Who flies' section, and the 2s hold, the header's offline warning, the playback's pace, and a drop during preflight went.
- After a dropped connection then lost "nobody pauses", which beside "your aircraft holds still" read as a contradiction, and "the playback takes longer the longer you were apart", which says what any pilot would guess (user, 2026-11-25).
  It tells the drop in the order a pilot meets it, in plain sentences with no story: the pilot flying flies on while your aircraft holds still and your shared displays lock; you don't need to rejoin, since the core redials every 2s (`links.rs`), and Dual Input will catch your cockpit up once the connection is back; until then, avoid changing anything in your cockpit; the pilot flying can fly on; and the 30 minutes, a paragraph of its own (user, 2026-11-25).
  A draft that said Dual Input would send the crew anything you changed meanwhile, which it does (`network/01-between-machines.md`, "Coming back"), read as leave to change things, where a change made while apart reaches the pilot flying's cockpit and can clash with what they did, so the page says to avoid any (user, 2026-11-25).
  The offer to take control went from the waiting path, since the page shouldn't suggest it, and what taking control costs moved here from Who flies as "Taking control instead of waiting", so the cost is written once, and Who flies links to it (user, 2026-11-25).
  Cause: our first pass, which kept the draft's lines and trimmed them, rather than asking what a pilot whose connection dropped needs to know.
- The section's wording, on the user's read (user, 2026-11-25): "its connection to the pilot flying", where "the pilot flying's" read less naturally, here and on Who flies; "holds still" without "where it is"; "You don't need to leave and rejoin"; "what the pilot flying does in the meantime", where "did" put their flying in the past.
  The line that the pilot flying can fly on went, since the first line says they do.
- "Taking control instead of waiting" made taking control sound cheap for the reader and costly for the previous pilot flying, since it led with what the reader gets and put the loss on the other pilot (user, 2026-11-25).
  It now says the reader gives up everything the previous pilot flying did since the connection dropped: their aircraft will jump back to the reader's, their cockpit will be set to match it, since a machine that applied a message the change of control dropped catches up from the new pilot flying (`ask_after_drop` in `cockpit-stream/src/lib.rs`), and the crew will have to bring the displays back in step themselves.
  "With nothing to catch up" and "Your displays will unlock" went, the second because it read as the gain.
- That version still misled, on the user's read (user, 2026-11-25): "the flight will go on from your aircraft" implied a session still connected, where nobody else is in the flight with you, and "you'll give up everything the previous pilot flying did" implied it already reached you, where it's made while you fly apart.
  The subsection now says that you'll become the pilot flying; that the previous pilot flying's aircraft will jump back to yours and their cockpit will be set to match it; that your displays' pages and FMS entries may then differ, "your" covering both cockpits; and, last, what it's for: "In practice, this is meant for when the connection won't come back, and you decide to finish the flight without the previous pilot flying."
  "You'll have to bring them back in step yourselves" went, as what any crew would do.
  The purpose line went first at our hand, against the user's words, and moved to the end, where the user asked for it (user, 2026-11-25).
- The purpose line became the user's own, "In practice, this is intended for when you lose connection, can't recover it, and decide to complete the flight alone.", with "lose connection" as people say it (user, 2026-11-25), where we had reworded it as "without the previous pilot flying" for larger crews (user, 2026-11-25).
  "Alone" holds for a crew of any size: only a pilot whose own PC lost the pilot flying faces the choice, and a pilot flying, or one still connected, flies on.
  The first line became "Taking control before the connection comes back makes you the pilot flying and unlocks your shared displays." (user, 2026-11-25), with "shared displays" for the user's "display panels", since the section above says the shared displays lock.
- After a sim closes or crashes and When you join a crew that's already flying became one section, After a crash or a late join, which explains how that catch-up works rather than what to do: everyone who loads a flight can load it again (user, 2026-11-25).
  Its first line gives the reason a crash isn't played back, the user's: your aircraft starts as the sim loads it, not as you left it, so playing back what you missed wouldn't bring it in step, and the same holds for a late join; Dual Input sets your cockpit to the pilot flying's instead, and can't for displays, since it can't read their state (decision 039; `sync/03-catch-up.md`).
  It keeps that you're still in the session after a crash, and that the session ends when everyone is out of the flight, and lost the steps, Join, the display check, the code, the two named late-join cases, and control passing on, which Who flies says.
  "Dual Input can't play back what you missed", tried first, gave no reason; the user's is the starting state (user, 2026-11-25).
- Everything after the table was written again from scratch, on the user's note that the sections should explain the table's two ways of catching up, every change played back in order with about the pilot flying's pauses against each control set once, in order, with none, without going deeper than a pilot needs (user, 2026-11-25).
  After a dropped connection gained how the playback works: in order, each change waiting the gap the pilot flying left before it, capped at 2s, so a press on a page that's still opening lands, and landing as it did for them because the cockpit is still as the pilot left it, the counterpart of the crash section's reason (`sync/03-catch-up.md`, "Replaying a short outage").
  After a crash or a late join gained how the setting works: each control once, with no pauses, in the order the pilot flying's cockpit first took its current value, shown by a battery set before the APU master and an APU cycled three times starting once (decision 040; `sync/03-catch-up.md`, "Catching up state"); "in the order they set them" would be wrong for a switch cycled later.
  The 30s after **Ready to fly** moved into it from While you catch up, since only that catch-up waits for it, with what Dual Input does in that time, setting back what the aircraft restores.
  While you catch up keeps the card, the locks and taking control, and "Couldn't sync"; its link to What syncs' locked displays went, since that section lists the case and gives no more.
  Taking control instead of waiting stayed as the user settled it.
- On the user's read of that rewrite (user, 2026-11-25): After a dropped connection lost "You don't need to leave and rejoin" and the line to avoid changing anything in the cockpit, which read off, so the drop leads straight into the playback; the 30 minutes became "Dual Input will leave the session for you", where "you'll leave" made it the pilot's act; Taking control instead of waiting says "while the connection is dropped", where "before the connection comes back" said less, and "will jump to yours", without "back", since the previous pilot flying was never with you after you took control.
  The user asked for an in-flight switch example in place of the display page's, and the battery and APU don't fit, since nobody flips them in flight.
  The record's examples of a step that needs time after the one before are ground ones, an APU bleed after the APU start and a starter with the mixture set, and in flight the common one is a display's, so the line says "such as opening a page on the FMS, then pressing a key on it" (user, 2026-11-25).
  The user found the sentence long, and it became "It keeps the pauses between their changes, up to 2s each, so a key they pressed right after opening an FMS page still lands on that page.", the example as the consequence itself, where a general rule ran first and the example trailed it (user, 2026-11-25).
- After a crash or a late join, on the user's read (user, 2026-11-25): Dual Input sets each control "once you're in the session's aircraft and in the flight", "in one go, without pauses", where "one after another with no pauses" read as pauses we chose to leave out; the order line and the line that each control is set once went, as more likely to confuse a pilot than help; and the lines that you're still in the session and that the session ends went.
  The 30s line read oddly, and the user asked whether catching up starts 30s after **Ready to fly**, so as not to fight the aircraft's restore.
  It doesn't: it starts once the pilot is in the flight, and lasts until at least 30s after Ready to fly, setting back what the aircraft restores meanwhile, so a restore can't land after it and pass for the pilot's change (`sync/03-catch-up.md`, "While catch-up runs"; decision 048).
  The line now reads "An aircraft goes on restoring its own switches for a while after it loads, so Dual Input keeps setting them back to the pilot flying's until at least 30s after you select **Ready to fly**."
- While you catch up went, picture and all: the banner's card, the locks, the disabled take-control button, and "Couldn't sync" each explain themselves in the app where a pilot meets them (user, 2026-11-25).
- After a sim closes or crashes had two steps, the second saying what Dual Input will do, and keeps that pages and FMS entries don't come back, with the check before anyone presses a display; the banner's quoted lines, the whole PC going down, and the service stopping went.
- While you catch up keeps the banner's picture, without its caption, the locked displays and taking control in one line linking What syncs, the 30s after **Ready to fly**, and "Couldn't sync" as a link.
- The description, written last: "How your cockpit gets back in step after a dropped connection, a crash, or a late join."
  It still gives the gist of the finished page, so it stays; the sources lost the four files whose lines went (the take-control strip, the header's warnings, the lost-service screen, and the tray app's keeper), and decision 039 took 041's place, since the page restates how a sim that went down comes back.
- The new text is written for a crew of any size, "your crew", "another pilot", "everyone".

## Across pages

- Descriptions keep summing up their pages, or the wrong part of them: What syncs' first said "controls" for a page that holds AI traffic and ATC audio.
  The user's read: a writer writes the description first, before the page has settled, so it summarizes a plan rather than the page (user, 2026-11-25).
  For the lessons pass: the description comes last, once the page is done.
- On Catching up, our hand fixes twice trimmed the draft's sentences rather than writing a section again from its reader's question, and twice the user found the result bad (user, 2026-11-25).
  Trimming keeps the draft's order and its facts, and packs them into fewer sentences: "If your sim closes or crashes, you stay in the session, and if you were the pilot flying, control passes to another pilot at once." joined two facts around a condition, led with Who flies' subject, and put the section's own subject, how a crash's catch-up works, nowhere.
  The user's note had asked for the mechanism, and we read it as "cut the steps".
  For the lessons pass: write a section from what its reader asks, explain how it works where the page is about how it works, and read it once as the reader before showing it; this may hold for the cutter too, whose job is trimming.
