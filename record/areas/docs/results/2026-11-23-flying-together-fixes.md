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

## Across pages

- Descriptions keep summing up their pages, or the wrong part of them: What syncs' first said "controls" for a page that holds AI traffic and ATC audio.
  The user's read: a writer writes the description first, before the page has settled, so it summarizes a plan rather than the page (user, 2026-11-25).
  For the lessons pass: the description comes last, once the page is done.
