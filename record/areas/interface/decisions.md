# Interface: tentative decisions

What stage 11b's design of the apps has settled so far, each with the findings behind it and what it leaves out.
The apps' design in this area confirms each one, changes it, or drops it, as [stage 11b](../build/plan.md#11b-the-apps) writes it, and the user leads that design.
Its decisions about the EFB app, the banner, the kit their pages draw with, and Dual Input's icon moved into the [project memory](https://github.com/dual-input/memory) on 2026-12-18, under [EFB app](https://github.com/dual-input/memory/blob/main/parts/efb-app.md), so a link to one of them finds no heading here: `node tools/memory.ts part efb-app` lists them, and `node tools/memory.ts search <words>` finds what one said.
The ones left here are about other parts of Dual Input, and move with those parts.

## Go to from the EFB app runs through the menu script, so BlurPage stays

- **Decided:** the EFB app's Go to button sends `go-to`'s command, as any client's does, and the core runs the world map's requests through the menu script, which our copy of BlurPage brings into the menu's document ([Go to](../session/02-units.md#go-to)), so [decision 003](../../decisions/003-watcher-keeps-blurpage-copy-current.md) stands.
  Settled by the user on 2026-10-25.
- **Because:**
  - The EFB's document has no `requestData` bound and hears no answer to the airport search, while the menu's document does both ([interface log][p20]).
  - The toolbar's document and the world map's `Global/atlas.html` also chose a stand, and the toolbar's chose the airport by its world location, but at the world map no add-on's script runs in the toolbar's document (same entry), and no run has tried one in the atlas page.

## Join takes a joiner from the world map into the PF's flight, or only sets it up

- **Decided:** Join is a convenience: it lets a following pilot spawn in at the pilot flying with a single click (user, 2026-11-22).
  Go to, which the EFB app labels Join, sits at the end of the pilot flying's (PF's) row in a joiner's crew list, offered at Free flight's world map, and a press asks first, in the kit's confirm popover, with two answers:
  - Set up only: the menu script sets the PF's aircraft, their livery where the joiner has it, and their spot by its coordinates, with the start their engines and the ground call for, and the joiner starts the flight.
  - Join now: the same, then the script starts the flight and presses Ready to fly.
    Its button takes the sim's own flight-button yellow, `#FFDE03` with `#242934` text, the world map's Start flight button's `--colorSpecial` and `--colorSpecial_Content` (read in fs-base-ui 0.1.10, `components/shared/variables.css`).

  So loading a pilot's flight for them, which [03-v1-scope](../product/03-v1-scope.md#preflight) leaves out of v1, is in v1 from the world map, and Go to from any other page stays [an idea](../product/ideas.md#the-pfs-spot-on-the-world-map).
  The spot is where the PF's aircraft is, which the world map's departure search takes as decimal coordinates, and its start is the one the spot's list names "Airborne - 1500 Feet" while the PF is in the air, "On ground - Ready for takeoff" while an engine of theirs runs on the ground, and "On ground - Shut down" otherwise, so a joiner who starts cold and dark is on foot beside the aircraft (user, 2026-12-06; [interface log][spot]).
  Flight-model sync then places the joiner's aircraft at the PF's at once, heading and altitude included, which the world map's starts don't take ([where a joiner's aircraft goes](https://github.com/dual-input/memory/blob/main/notes/how-it-works/where-does-a-joiners-aircraft-go-as-they-enter-the-flight.md)).
  Join is disabled, and says why, while the PF has loaded no flight, while the joiner lacks the PF's aircraft, while the joiner is in a flight in another aircraft, which it says to end (user, 2026-11-01), and while Dual Input has no copy of BlurPage.
  Its words name the PF and never use he or she, since Dual Input doesn't know a pilot's pronouns (user, 2026-10-29).
  A step that fails says which one ([Go to](../session/02-units.md#go-to)), in a toast that waits until the EFB shows our app, so a pilot who presses Join and closes the EFB still sees it, and Join stays hidden while this pilot's own flight loads (user, 2026-11-17).
  Its toasts say no more than the pilot needs: "Departure set. Start the flight when you're ready." after Set up only, and "Join couldn't set your departure." where the spot fails (user, 2026-12-06).
  Settled by the user on 2026-10-29, and the spot by its coordinates on 2026-12-06, in place of the PF's stand or a runway at their departure airport, after a stand Join showed as "none N" matched none of the world map's and started a joiner on a runway (reported by the user, 2026-12-06).
- **Because:**
  - v1 left it out on 2026-10-05 because Go to would have had to start from whatever page the pilot was on, which would add days to v1's build ([03-v1-scope](../product/03-v1-scope.md#preflight)).
    Since [Dual Input's one full window is its EFB app](https://github.com/dual-input/memory/blob/main/notes/decisions/why-is-the-efb-app-dual-inputs-one-full-window.md), and the EFB opens at Free flight's world map, Go to is offered only there, so it starts from one page.
  - Every request Go to makes ran in the menu's document, `mainUi`, at the world map: the aircraft, the livery, and `launchFlight` ([interface log][p08]), and the spot and its start, which put a C172 0.21m from the coordinates typed, on the ground with its engine off or running as its start said ([interface log][spot]).
    Our script, brought in by our copy of BlurPage, made those requests and pressed Ready to fly from a closed sim ([interface log][p10]).
  - The PF's spot by its coordinates holds wherever they are on the ground, at a stand or taxiing, and needs no flight file, where a stand by its name failed to match; an airborne start from coordinates hasn't run.
  - Set up only keeps a pilot's chance to set the fuel, the payload, or the weather before the flight starts (user, 2026-10-29).
- **Leaves out:**
  - The PF's heading and altitude, which the world map's starts don't take, and the PF's movement while the joiner loads, which flight-model sync's placement covers.
  - A pilot in walkaround whom the placement leaves where the aircraft stood, after it turns to the PF's heading.

## The Coherent GT check covers the CSS we ship into the sim

- **Decided:** the check [decision 031](../../decisions/031-coherent-gt-check-tool.md) gives every JavaScript file we ship into the sim also checks every CSS file we ship there, and stage 11b builds it, since the kit is the first CSS we ship there.
  It passes only what our probe p14 measured the engine keeping, so CSS no run has tried fails until a probe measures it.
  It also fails what the engine parses and then ignores, which a parse alone would pass: layout cases in p13 and p14 found three, `column-gap`, `justify-content: end`, and `display: contents`, which computes as `inline`.
  Settled by the user on 2026-10-25.
- **Because:**
  - Coherent GT drops what it can't parse with no error, so a dropped `gap` shows only as a wrong layout in the sim, while the same CSS draws in a browser ([architecture log][p13]).
  - p14 found that it drops 250 properties, 44 selectors, and 50 of our function samples that Chromium 152 keeps ([architecture log][p14]).
  - The check already runs on every JavaScript file we ship into the sim, after each edit and in `tools/check.ts`, from a data file that holds the lists in [Coherent GT's JavaScript and CSS](../architecture/coherent-gt.md) ([the Coherent GT check](../build/01-the-build.md#the-coherent-gt-check)).
  - A list of what the engine drops would pass everything no probe tried, which is where a silent drop hides, while a list of what it keeps fails that CSS where the developer writing it sees the failure.
- **Leaves out:** its CSS parser; how its data comes from p14's results, so a run of p14 after a sim update refreshes it; and CSS written in a component's markup rather than a stylesheet, which the stage's design of the check settles.

## Traffic and ATC audio are shared apart, each by a switch of its own

Numbered as [decision 057](../../decisions/057-traffic-and-atc-are-two-roles.md) on 2026-12-15.

- **Decided:** traffic and ATC audio are shared as two features, each with its own host and its own switch, and Dual Input doesn't check whether one pilot holds both roles.
  The Traffic tab's "Share my traffic" writes the traffic host's key, and the ATC audio tab's "Share my ATC" writes the ATC host's, each by itself, so a pilot can share either without the other, and a crew that wants one host for both turns both on.
  Each role keeps the rest of its row in [the table of roles](../session/01-roles-and-members.md#the-table-of-roles): any pilot takes it at any time by turning their own switch on, which turns the old holder's off, and only leaving the session releases it.
  On the session page, each host's crew row carries a chip with the icon of the tab whose role they hold, a plane for traffic and a headset for ATC.
  Each switch sends the session crate's `session.share` with its own role's key, which claims that key alone or releases it, and no request claims several together (user, 2026-11-15).
  This changes [03-v1-scope](../product/03-v1-scope.md#hearing-atc)'s rule that the traffic host is also the ATC host, [roles and members](../session/01-roles-and-members.md#the-traffic-and-atc-host), the code map's [traffic and ATC switch](../architecture/02-code-map.md#the-traffic-and-atc-switch), and the architecture's tentative decision that [one request claims both](../architecture/decisions.md#traffic-and-atc-audio-each-hold-a-role-and-one-request-claims-both), and [decision 044](../../decisions/044-table-of-roles.md), which gives the two one role that can split ([decision 057](../../decisions/057-traffic-and-atc-are-two-roles.md)).
  Settled by the user on 2026-10-31.
- **Because:**
  - Each half has crews that want it alone.
    ATC without traffic suits a crewmate who can't match the traffic host's traffic packs or scenery, whose copies would go missing, fall back to stand-ins, or float or sink ([traffic sync](../product/03-v1-scope.md#traffic-sync)).
    Traffic without ATC suits a host whose traffic comes from an injector with no ATC voice.
    And [decision 044](../../decisions/044-table-of-roles.md) set aside the case that wants two hosts, an ATC app that injects no traffic on one machine beside a traffic injector on another, as too rare for v1.
  - The two roles already exist, since traffic and ATC audio each declare a key ([02-code-map](../architecture/02-code-map.md#the-traffic-and-atc-switch)), so a switch for each that writes its own key needs nothing a session key doesn't already do, where one host choosing either half would need a rule that both keys name the same pilot (user, 2026-10-31).
  - One switch for two tabs had no clean place: on one tab and explained on the other, or the same switch on both (user, 2026-10-31).
  - FS Copilot's build gave traffic and ATC audio a host each (FS Copilot fork, `record/traffic-atc/docs/03-implementation-plan.md`, "Decisions locked with the user (2026-09-06)", row 1).
- **Leaves out:**
  - A crew whose ATC and traffic come from two pilots may hear ATC talk about aircraft it doesn't see, since an ATC app works with the traffic in its own pilot's sim (unverified, and likely to differ by app); the crew settles that on voice, as it settles a tussle over a switch ([decision 044](../../decisions/044-table-of-roles.md)).

## Traffic polls within the sim's 200km cap, with no radius setting

- **Decided:** traffic has no radius setting: the traffic host polls AI aircraft and helicopters within 200km, the most the SDK allows, and ground objects within 1km, as before.
  The sharing pilot's Traffic tab notes, under how traffic sharing works, that traffic is shared as it is, so a slower PC than theirs can struggle, and they then lower the density in their AI traffic app.
  This changes [03-v1-scope](../product/03-v1-scope.md#traffic-sync), which gives a radius as a setting, [traffic and ATC](../traffic-atc/01-traffic-and-atc.md#settings)'s polling and settings, and [the Traffic and ATC audio tabs](https://github.com/dual-input/memory/blob/main/notes/decisions/what-do-the-traffic-and-atc-audio-tabs-show.md), which held the setting.
  Settled by the user on 2026-10-31.
- **Because:**
  - A smaller radius leaves the aircraft that cost the most: at EGLL, reading AI aircraft within 100km in place of 200km kept 519.3 of 521.2 inputs a second, and within 50km kept 445.5 ([architecture log](../architecture/log.md#2026-10-16-reading-traffic-only-as-it-changes-within-50km-once-a-second-and-the-flight-model-and-camera-at-their-send-rates-would-shrink-p10s-recording-from-45-to-13-mb-an-hour)), so the traffic generators keep their aircraft near the pilot, and the airport's own aircraft, parked and taxiing, stay at any radius a pilot would pick (user, 2026-10-31).
  - Each copy costs a receiving sim about what the same AI traffic costs the host's: 44.7 fps with none, 38.0 with BeyondATC's 73 aircraft, and 32.5 with 132 copies in FS Copilot's measure ([budgets](../traffic-atc/01-traffic-and-atc.md#budgets)), so lowering the density at its source lightens the host's sim and every receiving sim alike.
  - A setting that changes little is one more thing every pilot reads past.
- **Leaves out:** whether a copy far away costs a receiving sim the frame time one at the gate does, which nobody has measured.

## The desktop app shows Velopack's windows and its own figures, and the build designs the rest

- **Decided:**
  - Dual Input installs with Velopack's `Setup.exe` as it is, with no MSI and no setup program of our own.
    Its splash is our pixel-art night approach in a Cessna 172, down a 3-degree path toward a runway's approach lights, over a progress bar in the kit's sky.
    The install hook waits 3s, which keeps the splash up that long, where an install alone shows it for 0.3s to 1.0s (measured on our development machine, 2026-11-10, [install log](../install/log.md#2026-11-10-velopacks-splash-stays-up-03s-to-10s-on-our-install-so-the-apps-install-hook-holds-it-3s-for-the-splash-to-play)).
  - Velopack's first run after each install by `Setup.exe`, a reinstall's too, opens the welcome: a window 400px wide and one height on every step, with no title bar and no close button, since three short steps ask little, and Alt+F4 or the taskbar still close it.
    It greets the pilot, "Welcome to [mark] Dual Input", then takes them through three steps, each a picture, a heading, a line or two, and one button beside the step's dots:
    1. "Let other pilots reach you": two PCs joined by a line with a shield on it, why Dual Input adds a Windows Firewall rule, and Add the rule, which shows the UAC prompt and says "Waiting for Windows" until the rule is in, with Not now beside it.
       A pilot who declines the prompt reads that relays still connect them, with more latency, and gets Try again.
       The step shows only when the rule is missing or blocked, so a reinstall over the rule an uninstall left behind skips it.
    2. "Dual Input lives in your tray": the taskbar's corner with its hidden icons open and ours among them, and "It starts with Windows and gets everything ready every time you start the sim. In the background, it uses about 5 MB of memory and practically no CPU."
    3. "Fly from the EFB": a Tab keycap and our EFB app's icon, "In the sim, press Tab, then open Dual Input. It works at the world map and in any flight.", and under it, "Don't see it? Restart the sim.", which covers a pilot who installed with the sim running, and Done.
  - Applying an update shows Velopack's stock progress dialog, so the pilot sees what's happening while `Update.exe` has our programs stopped.
  - Quit lives only in the tray, where it asks once, as [installing and updating](../product/03-v1-scope.md#installing-and-updating) has it: the window turns to Quit's ask, with the 24 hours of figures, "What does this do?" folded, "If you quit" and one sentence in red, and Quit anyway and Keep running.
    The sentence follows what quitting costs at that moment: in a session, the pilot leaves it, and the EFB app stops working; with the sim running, the EFB app stops working; otherwise Dual Input won't be ready for the next flight, or get updates, and certain features may break on some aircraft.
  - A left click on the tray icon opens the desktop app's main window, and a right click opens a native menu: a usage line with the tray app's own figures, Settings…, a separator, and Quit, where the usage line and Settings… open that window too.
  - The desktop app's window draws its own title bar, with the screen's title and a close button, in place of Windows' (user, 2026-11-04).
    A pilot reads the program as "Dual Input Tray App" in the main window's title and "Dual Input's tray app" in the EFB app, and the taskbar and the Start menu say "Dual Input" (user, 2026-11-04).
  - The desktop app's main window, 400px wide and as tall as what it shows, answers a pilot who asks why it's always running: a sentence that leads into the figures, "What does this do?", Start with Windows, and the version with the update's state.
  - The figures are a stacked box for each of memory, CPU, and network: the tray app's average memory and CPU, its total downloaded, and a line over the last 24 hours by the clock, with a gap for time it wasn't running.
    A dot in the line's color marks each time the window opened, on memory and CPU, and each update downloaded, on network, and hovering a line shows that moment's figure in its box, where a dot it lands on takes the place of the box's label, by name and in the dot's color.
  - The figures leave out the core, since a pilot gives the sim's session whatever it needs and is asking about the app that's always there.
    They count the window's own WebView2 processes while it's open, so the line ends in a spike for as long as the pilot looks at it.
    The memory figure matched the Windows counter behind Task Manager's Memory column to within 0.4 MB, in one comparison on a debug build (measured on our development machine, 2026-11-04, [log](log.md#2026-11-04-the-desktop-windows-memory-figure-matches-windows-to-within-04-mb-the-app-and-its-webview2-read-about-95-mb-to-114-mb-with-the-window-open-and-a-window-can-follow-its-content-frame-by-frame)).
    The memory is the private working set, Task Manager's Memory column.
    The CPU is a share of all the PC's cores, as Task Manager's CPU column has it, to one decimal from 0.1% up and below that to its first digit that isn't 0, such as 0.004%, here and in the tray menu's usage line, since one decimal showed an idle app as 0.0%, which a pilot can read as stuck (user, 2026-11-17).
    The app takes a sample a minute into `%APPDATA%\DualInput\app\usage.jsonl`, and holds none of them in memory.
  - Turning Start with Windows off shows a warning under the switch, here and under [the EFB app's](https://github.com/dual-input/memory/blob/main/notes/decisions/what-does-the-settings-tab-hold.md).

  Settled by the user on 2026-10-25, 2026-10-31, 2026-11-01, 2026-11-03, 2026-11-04, 2026-11-10, and 2026-11-17.
- **Because:**
  - A pilot works in the EFB app, so the welcome ends by pointing there, after saying why Windows asks about the firewall and why a tray app runs at all (user, 2026-11-10).
  - A screen for a sim that has never run would almost never show, and is easy to forget to keep working, so the welcome's one line about restarting the sim covers that case and a pilot who installed with the sim running (user, 2026-11-10).
  - Offered a Quit in the EFB app's Settings, the user declined it (user, 2026-10-31).
  - With the core left out, the samples stay flat except for the minutes the window is open, so a plain average says what the tray app cost over the last 24 hours, its window's cost included, where the core's figures during a flight would have skewed it (user, 2026-11-03).
  - A window that showed less than Task Manager would read as a lie to the pilot it's trying to reassure (user, 2026-11-03).

## The core's log keeps display names, and replaces only the home folder's path

- **Decided:** the Windows username and Dual Input's display name are separate everywhere: once set, the display name is its own value, and logs and recordings keep it even when it matches the username.
  So the core's log stops replacing the bare username (`src/apps/core/src/log.rs`, `hide_word`), and keeps replacing the home folder's path.
  This changes [the home folder's path](../recording/01-recording-and-bug-reports.md#the-home-folders-path) and [the recording rule](../product/03-v1-scope.md#recording-and-bug-reports) of 2026-10-23, and [stage 11b](../build/plan.md#11b-the-apps) builds it.
  Settled by the user on 2026-10-25.
- **Because:** a display name equal to the username would otherwise be scrubbed, and display names make a crew's recordings readable to us.

## Take control is a held button under the tabs, with one hold of 0.35s

- **Decided:** one large button sits under the tab bar on every tab.
  A click does nothing, and holding it fills a narrow bar left of the label, which appears at once on the press, so a fast clicker sees it needs a hold.
  The hold is 0.35s, and a bound key's long press moves to 0.35s with it, so the gesture has one number; this changes [the binding](../control/01-take-control.md#the-binding)'s and [the scope's](../product/03-v1-scope.md#take-control-key) 1s.
  The bound key's name shows as an outline at the button's other end, and with no key bound there's none.
  The PF sees the same element as a state, "You have control", in a sky tint.
  Lines go under the button with an icon of their own: while catching up, a neutral spinner and "Taking control disabled while you catch up", with the button dimmed; while the link to the PF is lost, the amber triangle and "If you take control, your session might desync.", then Learn more, in medium weight with the external-link icon so it reads as a link in the line's own amber, which opens in the pilot's browser the section of the docs for pilots on taking control while the connection is down, `https://docs.dualinput.app/pilots/who-flies#taking-control-while-the-connection-is-down`, which [stage 22e](../build/plan.md#22e-the-docs) will publish, naming the PF's aircraft jumping to this pilot's when the PF reconnects, with a toast, "Opening the docs on your desktop", since it opens behind the sim (user, 2026-11-25).
  The lost link's notification on the banner carries the same line as its detail, with no Learn more, since no notification carries a button in v1.
  Settled by the user on 2026-10-31 and 2026-11-25.
- **Because:** a takeover through a lost link raises control's generation, so on reconnect it wins, the old PF's aircraft moves to the new PF's, and their solo changes are dropped and undone by a catch-up ([between machines](../network/01-between-machines.md#control)), which a pilot reaching for the key should read first.
  The line warns without explaining, so the pilot opens Learn more, where the docs lay out that trade-off and the pilot decides (user, 2026-11-25).
- **Leaves out:** left-aligning the label when a binding is set, which the user skipped for now.

## A visible lock is a red-orange layer with its words, and the warning a gray one that blocks nothing

- **Decided:** each lock is a layer over the whole display, the bridge's overlay in [what the bridge owns](../architecture/02-code-map.md#what-the-bridge-owns), as stage 19 built it ([pointer sync log](../pointer-sync/log.md#2026-10-25-stage-19-builds-pointer-sync-and-a-pfs-press-made-before-the-pms-catch-up-ask-reaches-the-pf-drops-on-the-pm); read in `src/platform/panel-bridge/src/locks.ts`, `RED_ORANGE`, `GRAY`, and `WARNING`):
  - A visible lock is red-orange at 60% opacity, with its words in white at its center: "Lost the connection to the pilot flying. Take control to keep flying, or wait for the connection to come back." while this machine has no link up to the PF, and "Catching up with the pilot flying's cockpit. This display unlocks when it's done." while it replays or catches up.
  - Once the core has been silent for 8s, a visible lock turns into the warning, a gray layer at 55% opacity that blocks nothing and has no button, which says "Dual Input stopped responding, so presses on this display aren't shared with the other pilot." until the core speaks again or its socket closes.
  - The unseen lock paints nothing, since the other pilot's figure at the display shows who's pressing, and a press it blocks flashes it red-orange at 60% until the press's up.

  Settled by the user on 2026-10-17 and 2026-10-25, and kept on 2026-11-23 over the veil settled on 2026-11-01.
- **Because:**
  - Anything in the pilot's input path must fail open, so the warning lets every press through to the display ([CLAUDE.md](../../../CLAUDE.md#before-writing-code-that-runs-in-a-panel)).
  - The user kept what stage 19 built over the veil, which no stage built (user, 2026-11-23).
- **Leaves out:** the veil of 2026-11-01, which no stage built: a see-through hatched layer tinted for each lock, under a banner-style card with an icon, a title naming the PF, and a message; a Dismiss on the warning's card, sent to every display by a CommBus event; and a flash in our error red at 55% opacity.
  Its frames stay in `experiments/areas/interface/bench/src/frames/locks.tsx`.

## The profile format gains a name, a status, and an entry's notes

- **Decided:** level 1 of the profile format gains `maker` and `name`, the aircraft's maker and model, apart, as the EFB app's list shows them, and `status`, how well a shared cockpit works in the aircraft, which the profile's authors set and that list tags the aircraft with, and [stage 11b](../build/plan.md#11b-the-apps) adds them.
  `status` takes one of four values, which every list of them, for authors and in the record, gives in the order a profile moves through them, from where a new one starts to the best (user, 2026-12-07):
  - `experimental`: not yet ready for a crew to fly, because the profile is still early, or because the aircraft is built in a way that works against a shared cockpit, as a custom flight model can.
  - `partial`: a working profile, though incomplete: a crew can fly with it, and it doesn't yet sync everything the aircraft would let it.
  - `complete`: everything possible syncs, and what's left is the aircraft's limits or minor issues.
  - `flawless`: everything a crew uses syncs, with no known issue.

  A maintainer reviewing a profile's change checks a `flawless` claim against what crews report, and the profile authors' documentation, [stage 22e](../build/plan.md#22e-the-docs)'s, says `flawless` needs no known issue.
  Every entry, of either kind, gains optional `notes` for pilots ([what a profile tells pilots](https://github.com/dual-input/memory/blob/main/notes/how-it-works/what-does-a-profile-tell-pilots.md)).
  The `checklist:` block joined level 1 on 2026-12-15 ([the checklist](https://github.com/dual-input/memory/blob/main/notes/decisions/how-does-the-checklist-show-an-authors-entries.md)).
  The profile's own `notes` joined it on 2026-12-16, and home shows them with the entries' ([the slip](https://github.com/dual-input/memory/blob/main/notes/decisions/why-are-the-authors-notes-a-handwritten-slip.md)).
  Settled by the user on 2026-10-26, 2026-10-30, 2026-11-25, 2026-12-02, 2026-12-07, and 2026-12-16.
- **Because:** a profile is usually as complete as its aircraft lets it be, so what differs between aircraft is how well a shared cockpit works in each, not how far along its profile is (user, 2026-11-25).
  The key was `maturity` until then, `stable` or `experimental`, and nearly every profile that works with rough edges would have claimed `stable` ([issue 5](https://github.com/dual-input/dualinput/issues/5)).
  `complete` measures a profile against what its aircraft allows, since a value measured against the whole cockpit would put a finished profile on a limited aircraft in `partial`, beside unfinished ones (user, 2026-11-25).
  A pilot picking from the EFB app's list reads `partial` as a profile a crew can fly, so a profile too early to fly is `experimental`, as one for an aircraft that works against a shared cockpit is: either way a crew can't fly with it yet (user, 2026-12-07).
  A new profile's snippet offers `experimental` first for that reason.
  Authors' standards differ, so `complete` is a claim most can make honestly, and `flawless` admits no issue at all, for a pilot who wants a crew's best experience.
  The key isn't `rating`, which stays free for a rating pilots may give profiles later.

[p08]: log.md#2026-10-05-code-in-the-menus-document-sets-the-world-maps-departure-stand-aircraft-and-livery-and-starts-the-flight
[p10]: log.md#2026-10-06-our-copy-of-blurpage-brings-our-script-into-the-menu-from-the-first-screen-and-from-there-it-runs-the-whole-join-to-ready-to-fly
[spot]: log.md#2026-12-06-the-world-maps-search-takes-coordinates-and-a-flight-started-from-them-on-the-ground-lands-within-021m-shut-down-or-ready-for-takeoff
[p13]: ../architecture/log.md#2026-10-25-coherent-gt-drops-layer-oklch-color-mix-and-every-gap-but-grid-gap-so-tailwind-4s-output-cant-style-a-page-there
[p14]: ../architecture/log.md#2026-10-25-coherent-gt-keeps-304-of-the-554-css-properties-chromium-152-keeps-and-lays-out-flexbox-and-grid-as-chromium-does-but-for-gap-justify-content-end-and-subgrid
[p20]: log.md#2026-10-25-the-efbs-document-cant-make-go-tos-requests-on-the-world-map-and-no-add-ons-script-runs-in-the-toolbars-there-so-an-efb-apps-go-to-still-needs-the-menu-script
