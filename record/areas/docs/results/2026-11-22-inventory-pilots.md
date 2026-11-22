# Stage 22e inventory: the pilots' section

What Dual Input's docs must cover for pilots, as concrete material for the outline.
Each item is one thing a pilot needs to do or understand, with its need, weight, status, sources, and notes.
Paths are relative to the worktree's root.
Labels and messages are quoted as the code spells them; `{PF}` and `{name}` stand for a pilot's display name.
Status: "built" means the code has it (every stage through 22f is done, so nearly everything is); "designed only" means the record has it and the code doesn't; "waits on" names the stage.
Scenes are `docs/screenshots/<scene>.png`.
"Hand-taken" marks a picture the screenshot tool can't render (the sim, the cockpit, Windows).

## A. What Dual Input is, and what a pilot needs

### 1. What Dual Input does

- **Need:** "Pilot: know what Dual Input does before I install it."
- **Weight:** core. **Status:** built.
- **Sources:** record/areas/product/03-v1-scope.md ("A session from start to finish", "Flight-model sync", "State sync"); src/platform/efb-shell/src/session/guide.tsx (`PAGES`); docs/index.mdx.
- **Notes:** two PCs, one aircraft: the pilot flying's (PF's) PC flies it, and the other PC's aircraft is frozen and follows it about 0.4s behind; both pilots work the switches, knobs, and displays the aircraft's profile names.
  The app's own guide says it in pilot words: "You each spawn into the same aircraft, preferably cold and dark, and Dual Input keeps you in sync."
  Scenes: `social-preview` (the README's), `efb/flying-together`, `efb/first-visit`.

### 2. What each pilot needs before flying together

- **Need:** "Pilot: check that my crewmate and I can fly together."
- **Weight:** core. **Status:** built, but no screen in the apps states the multiplayer rule.
- **Sources:** record/areas/docs/decisions.md ("The pilots' section covers..."); record/areas/product/03-v1-scope.md ("Preflight match check" rules, "Installing and updating" rules, "Flight-model sync" Not in v1); record/areas/product/ideas.md ("Ideas left out", "Multiplayer kept on"); record/areas/interface/decisions.md ("The sharing card is one row...", Leaves out); src/platform/session/src/matching.rs; src/platform/efb-shell/src/session/start-side.tsx (`refusalWords`).
- **Notes:**
  - MSFS 2024 on each PC, Steam or Microsoft Store (the Store edition is untested in places, item 47).
  - The same aircraft: the same SimObjects folder and variant, so a Baron 58P against its base model is another aircraft; livery and version differences warn but don't block.
  - The same Dual Input version on both PCs, or Join is refused (item 18).
  - Multiplayer off: ideas.md gives the reason, other players would see the shared aircraft twice and each pilot the other's copy (unverified).
  - Internet access, and a Windows PC (the release is win-x64).
  - The same scenery: different scenery isn't supported, so the following aircraft sits high or low and traffic copies float or sink.
  - Voice chat of their own: Dual Input carries no voice (open question 1).

### 3. Which aircraft are supported, and what maturity means

- **Need:** "Pilot: find out whether Dual Input supports the aircraft we want to fly."
- **Weight:** core. **Status:** the app's list and badges are built; the docs' generated page waits on stage 22e (no generator exists in src/docs-site/).
- **Sources:** profiles/aircraft/bksq-baronpro.yaml; record/areas/docs/decisions.md; record/areas/interface/decisions.md ("Home names the loaded aircraft...", "The aircraft picker...", "The profile format gains a name, a maturity..."); src/platform/efb-shell/src/session/start-side.tsx; src/platform/efb-shell/src/session/aircraft-picker.tsx; src/platform/efb-shell/src/session/home-rest.tsx.
- **Notes:**
  - `profiles/` holds one profile: maker Black Square, name Baron 58P, maturity experimental, authors Dual Input, variant `bksq-aircraft-baronpropress`.
  - The start card names the loaded aircraft (maker, model, tail number) with a badge, "Stable" or "Experimental", or amber "Not supported yet" with no profile.
  - In an unsupported aircraft a session still flies: "Dual Input has no profile for this aircraft yet", "You can still fly together and:" "Share flight and physics", "Pass control between each other", "Share Traffic and ATC"; the cockpits don't sync and figures don't show.
  - "Switch to a supported aircraft" opens the picker: "Supported aircraft", "Installed · N", "Not installed · N", "Click one to load it in the sim." at the world map, "To switch aircraft, end this flight and pick one on the world map." in a flight, and the toast "Dual Input couldn't load that aircraft".
  - "Learn how to build a profile" is disabled with "Coming soon", a link the docs could fill (open question 9).
  - Scenes: `efb/before-a-session`, `efb/no-profile-for-the-aircraft`, `efb/no-profile-in-a-flight`, `efb/first-visit-no-profile`; no scene shows the picker.

### 4. Profiles arrive by themselves

- **Need:** "Pilot: know whether I have to install anything for each aircraft."
- **Weight:** occasional. **Status:** built.
- **Sources:** record/areas/profiles/01-format-and-delivery.md ("Delivery"); record/decisions/021-profiles-and-plugins-apart-from-releases.md; src/platform/profile-loader/src/lib.rs (`compare`).
- **Notes:** the core downloads published profiles each time it starts, which is each sim start, apart from Dual Input's releases, and every PC in a session loads the profile the PF's PC picks.
  What a pilot sees when that fails is a difference in preflight: "No profile for this aircraft" ("The cockpits won't sync"), "Your PC couldn't download this aircraft's profile" ("Your switches, knobs, and displays won't sync"), "{name} couldn't download this aircraft's profile", "The pilots loaded different profiles".

## B. Installing, first-time setup, updating, and uninstalling

### 5. Installing Dual Input

- **Need:** "Pilot: install Dual Input on my PC."
- **Weight:** core. **Status:** built; where pilots download it is unsettled (open question 2).
- **Sources:** record/areas/install/01-installing-and-updating.md ("The installer and the updater", "An unsigned v1", "The packages folders"); record/areas/interface/decisions.md ("The desktop app shows Velopack's windows..."); record/areas/build/01-the-build.md ("A release"); record/areas/install/log.md (2026-11-10 entries).
- **Notes:**
  - Setup.exe installs for the pilot's own account, with no administrator prompt, into `%LOCALAPPDATA%\DualInput\`, and adds a Start-menu shortcut, "Dual Input".
  - v1 is unsigned: SmartScreen shows "Windows protected your PC" and the pilot chooses "Run anyway"; a PC whose Smart App Control enforces blocks it until the pilot turns Smart App Control off; an antivirus may flag it.
  - Where WebView2 is missing, Setup.exe asks to install it, which needs the internet.
  - The splash, a pixel-art night approach in a Cessna 172, shows for about 3s.
  - It finds the Community folder itself, from `UserCfg.opt`, and asks for no folder.
  - A pilot who installs while the sim runs gets the EFB app only after restarting the sim.
  - Hand-taken: SmartScreen's dialog, the splash.

### 6. The welcome after installing

- **Need:** "Pilot: get through the window that opens after I install."
- **Weight:** core. **Status:** built.
- **Sources:** src/platform/desktop-shell/src/welcome.tsx; record/areas/interface/decisions.md ("The desktop app shows Velopack's windows...").
- **Notes:**
  - "Welcome to Dual Input", then up to three steps.
  - "Let other pilots reach you": "Dual Input adds a Windows Firewall rule so other pilots can connect to you directly. Windows will ask for your permission." with "Add the rule" (UAC prompt, "Waiting for Windows") and "Not now"; declined, "Windows didn't add the rule. You can still connect through our relay servers, but with more latency." and "Try again". It shows only when the rule is missing or blocked, so a reinstall skips it.
  - "Dual Input lives in your tray": "It starts with Windows and gets everything ready every time you start the sim. In the background, it uses about 5 MB of memory and practically no CPU."
  - "Fly from the EFB": "In the sim, press Tab, then open Dual Input. It works at the world map and in any flight." and "Don't see it? Restart the sim.", then "Done".
  - Scenes: `welcome/greeting`, `welcome/firewall`, `welcome/firewall-waiting-for-windows`, `welcome/firewall-declined`, `welcome/tray`, `welcome/efb`. Hand-taken: the UAC prompt.

### 7. Windows Firewall

- **Need:** "Pilot: understand the firewall prompt, and fix a blocked connection."
- **Weight:** occasional. **Status:** built; whether Windows itself ever prompts for the core is unverified.
- **Sources:** record/areas/install/01-installing-and-updating.md ("The firewall rule", "Uninstalling"); record/areas/install/log.md (2026-11-12); src/platform/efb-shell/src/header/issues.tsx; src/platform/efb-shell/src/setup/setup-flow.tsx; record/areas/interface/decisions.md ("The desktop app tells the EFB app about updates and the firewall...").
- **Notes:** the rule lets other pilots' PCs reach the core directly over UDP; without it, connections still work through our relay servers, with more delay.
  The EFB app's header shows "Windows Firewall is blocking Dual Input" with "Fix" (toast "Waiting for Windows"), which the tray app carries out with one UAC prompt; the prompt opens on the desktop, behind the sim, where a pilot in VR can't see it.
  In the first flight with friends, Windows showed no prompt of its own on a PC with no rule.
  The rule stays after an uninstall.
  Scenes: `efb/setup-firewall`, `efb/header-several-things`. Hand-taken: the UAC prompt.

### 8. First-time setup in the EFB app

- **Need:** "Pilot: set up Dual Input the first time I open it in the sim."
- **Weight:** core. **Status:** built.
- **Sources:** src/platform/efb-shell/src/setup/setup-flow.tsx; src/platform/efb-shell/src/setup/identity-card.tsx; src/platform/efb-shell/src/frame.tsx; record/areas/interface/decisions.md ("First-time setup asks for the name and color once...", "A display name runs to 20 characters").
- **Notes:**
  - "Welcome to Dual Input", then a "System check" one check at a time: "Dual Input service", "Dual Input sim add-on", "Our servers", "Windows Firewall".
  - A failure stops it: "Add-on version mismatch" with "Restart the sim" (asks "Restart the sim?", "Restart now"); "Your PC seems offline" ("Waiting for a connection"); "Can't reach our servers" ("You won't be able to host or join a session until they are back online. Sorry!"); "Windows Firewall is blocking Dual Input" with "Fix". The last three offer "Continue anyway".
  - Then "How should others see you?", "Pick a name and a color for your figure.", a name field pre-filled with the Windows username (at most 20 characters), eight colors, "We pre-filled your Windows username. You can change both later on the Figures tab.", "Continue".
  - The name is what the crew sees, in crew rows, notifications, and logs.
  - Scenes: `efb/first-time-setup`, `efb/first-time-setup-checking`, `efb/setup-add-on-mismatch`, `efb/setup-offline`, `efb/setup-our-servers`, `efb/setup-firewall`.

### 9. Updating

- **Need:** "Pilot: keep Dual Input up to date, and install an update when it asks."
- **Weight:** core. **Status:** built; restarting the Microsoft Store edition from the app is unverified.
- **Sources:** record/areas/install/01-installing-and-updating.md ("Updates" and its note of 2026-11-03); record/areas/interface/decisions.md ("The Settings tab...", "The header shows only what needs the pilot"); src/platform/efb-shell/src/settings/settings-page.tsx (`DualInput`); src/platform/efb-shell/src/header/issues.tsx; src/platform/desktop-shell/src/window.tsx (`Version`); src/platform/efb-shell/src/session/start-side.tsx.
- **Notes:**
  - The tray app checks at its start, each time the sim closes, every 3 hours, and on "Check now"; it downloads at once while the sim is closed, and while the sim runs it waits unless the pilot presses Check now or Install.
  - An update installs only with the sim closed and no session held, the app and the Community package together, with Velopack's progress dialog.
  - EFB header: "Dual Input 1.0.3 is available", "You have 1.0.2.", "View update" (hidden in a session).
  - EFB Settings: "Up to date, checked …", "Checking for updates", "Downloading 1.0.3, N%", "Couldn't check for updates: …", "Couldn't download 1.0.3: …", "Try again"; the box "Dual Input 1.0.3 is available" with "Close the sim to install." and "Install and restart" (asks "Restart the sim?", "Restart now"), which closes the sim, installs, and starts the sim again; in a session, "Install it when you're not in a session."
  - Tray app window: "Version 1.0.3 is available." with " It installs once you leave your session." or " It installs once the sim is closed.", and "Install now", disabled while either holds.
  - Two versions can't fly together: "Your Dual Input is older than the host's" offers "Restart the sim to update"; "The host's Dual Input is older than yours" says the host must leave the session and update.
  - Scenes: `efb/update-available`, `efb/update-ready`, `efb/header-several-things`, `desktop/main-checking-for-an-update`, `desktop/main-downloading-an-update`, `desktop/main-update-ready`, `desktop/main-update-waits-for-the-sim`, `desktop/main-update-waits-for-the-session`, `desktop/main-update-failed`.

### 10. Uninstalling, and running Setup.exe again

- **Need:** "Pilot: remove Dual Input completely, or repair it."
- **Weight:** occasional. **Status:** built; the in-session cases are untested live (stage 23).
- **Sources:** record/areas/install/01-installing-and-updating.md ("Uninstalling"); src/apps/desktop/src/jobs.rs (`uninstalling`).
- **Notes:** uninstall from Windows' list of installed apps; it deletes our package from each Community folder, the Start-with-Windows entry, the programs, and the data folder, recordings and logs included, so a pilot with a problem to report sends the log first (item 42).
  The firewall rule stays.
  Running Setup.exe over an installed copy asks to confirm, stops our programs, and keeps the data folder; in a session the pilot comes back as a late joiner.
  An uninstall during a session reads to the crewmate as a lost connection.

## C. What Dual Input runs on a pilot's PC

### 11. The tray app

- **Need:** "Pilot: understand the program that runs from login, and what it costs."
- **Weight:** core. **Status:** built.
- **Sources:** src/platform/desktop-shell/src/window.tsx; src/apps/desktop/src/main.rs (`tray`); src/apps/desktop/src/usage.rs; record/areas/interface/decisions.md ("The desktop app shows Velopack's windows..."); record/areas/docs/decisions.md; record/areas/install/01-installing-and-updating.md ("One program from login", "The sim and the core").
- **Notes:**
  - It starts with Windows as a tray icon; a left click opens its window, a right click its menu: "Using N MB RAM, X% CPU", "Settings…", "Quit".
  - The window, "Dual Input Tray App": "This tray app keeps Dual Input ready for your next flight. When it's in the background, you'd barely know it's there:", then memory, CPU, and network over the last 24 hours; "What does this do?": "Starts the Dual Input service with the sim, before any aircraft loads. This matters on some aircraft, where Dual Input needs to get ahead of their own flight control systems.", "Installs updates while the sim is closed...", "It also revives the Dual Input service if it crashes during a flight."; "Start with Windows"; the version.
  - The figures leave out the service, and count the window's own processes while it's open, so the line ends in a spike.
  - Scenes: `desktop/main`, `desktop/main-first-minutes`. Hand-taken: the tray icon and its menu.

### 12. Quitting the tray app, or turning off Start with Windows

- **Need:** "Pilot: know what I lose if I quit it or stop it starting with Windows."
- **Weight:** occasional. **Status:** built.
- **Sources:** src/platform/desktop-shell/src/window.tsx (`Quit`, `StartWithWindows`); src/platform/desktop-shell/src/usage.ts (`quitCost`); src/platform/efb-shell/src/settings/settings-page.tsx; record/areas/install/log.md (2026-11-02, 2026-11-12).
- **Notes:**
  - Quit asks first, "Quit Dual Input?", with the figures, "If you quit" and one line in red, "Quit anyway" and "Keep running".
  - The red line follows the moment: in a session, "You'll leave your session now, and the EFB app will stop working until you open Dual Input again from the Start menu."; with the sim running, "The EFB app will stop working..."; otherwise "Dual Input won't be ready for your next flight, or get updates, until you log in again or open it from the Start menu. Certain features may break on some aircraft."
  - Quitting in a session counts as leaving it; the crewmate sees a leave, not a lost link.
  - Start with Windows is on at first, in the tray app's window and the EFB app's Settings; off, it warns "With this off, you'll need to open Dual Input from the Start menu for each flight. Forgetting to launch it early enough can result in certain features breaking in some aircraft. No automatic updates means you may need to restart the sim just as you are preparing to fly."
  - Turned off in Windows' own Startup apps, the switch can't move: "Turned off in Windows. Turn it back on in Settings, under Apps, Startup."
  - Scenes: `desktop/quit`, `desktop/quit-sim-running`, `desktop/quit-in-a-session`, `desktop/main-start-with-windows-off`, `desktop/main-turned-off-in-windows`, `efb/turned-off-in-windows`.

### 13. The Dual Input service and the Windows helper

- **Need:** "Pilot: know what else runs while I fly, and why I see it in Task Manager."
- **Weight:** occasional. **Status:** built.
- **Sources:** docs/glossary.yaml (core, Dual Input service, Windows helper); record/areas/install/01-installing-and-updating.md ("The sim and the core"); record/areas/interface/01-apps.md ("When the core goes"); record/decisions/002-core-starts-with-every-sim-run.md; record/areas/core/04-core-helper.md.
- **Notes:** the tray app starts the service, `dualinput-core.exe`, about 1.8s after the sim starts; it runs while the sim does, and exits once the sim has closed with no session held.
  A service that crashes comes back about 2s later, and its pilot rejoins as a late joiner.
  The Windows helper, `dualinput-core-helper.exe`, runs beside it while something needs it: the take-control key, the pointer for the figure's hands, and sound.
  The EFB app calls the core "the Dual Input service"; the docs need one word for it (open question 10).

### 14. Our package in the Community folder, and add-ons that clash with it

- **Need:** "Pilot: know what Dual Input puts in my Community folder, and what to do when another add-on breaks it."
- **Weight:** occasional. **Status:** built.
- **Sources:** record/areas/install/01-installing-and-updating.md ("Our package", "Packages that override our files"); src/platform/clients/src/panels.rs; src/platform/sim-service/src/announce.rs.
- **Notes:** the package is one folder, `dualinput`, which the tray app writes at its start and each time the sim closes, wherever it's missing or of another version, so a deleted copy comes back.
  It holds the EFB app, the banner, our WASM module, and the figure.
  Another add-on that replaces `VCockpit.js`, such as FS Copilot's or YourControls' package, can stop Dual Input loading into the cockpit's panels: "Cockpit screens aren't syncing", "Dual Input couldn't load into the cockpit's panels. Another add-on that replaces VCockpit.js is the likeliest cause."; removing or turning off that package is the pilot's call, and the page names no package as at fault.

### 15. What Dual Input writes to disk

- **Need:** "Pilot: know what Dual Input stores on my PC and how much room it takes."
- **Weight:** occasional. **Status:** built.
- **Sources:** record/areas/install/01-installing-and-updating.md ("On disk"); record/areas/recording/01-recording-and-bug-reports.md ("The files", "What each PC keeps", "What stays out"); src/apps/core/src/data_folder.rs.
- **Notes:** `%LOCALAPPDATA%\DualInput\` holds the programs and downloaded updates; `%APPDATA%\DualInput\` holds settings, the session file, the tray app's log and figures (`app\`), and `recordings\`, one folder per run with `log.txt` and `inputs.zst`, kept within 1 GB by deleting the oldest; our package goes in `Community`.
  A recording stops when the drive has under 1 GB free.
  The log replaces the home folder's path; the full recording keeps inputs as they came, which can hold the home folder's path and Windows username.
  Windows: one firewall rule and one Run value.

## D. Dual Input in the sim

### 16. Opening the EFB app

- **Need:** "Pilot: find Dual Input in the sim."
- **Weight:** core. **Status:** built.
- **Sources:** src/platform/efb-shell/src/frame.tsx; src/platform/efb-shell/src/header/header.tsx; record/areas/interface/decisions.md ("Dual Input's one full window is its EFB app", "The EFB app is a header, five tabs, and take control under the tabs").
- **Notes:** Tab opens the sim's EFB, at the world map and in every flight, whatever tablet the aircraft has, and the app is "Dual Input" there.
  The app is a header (the mark and version, or the session's phase), five tabs, "Session", "Traffic", "ATC audio", "Figures", "Settings", and, once the flight starts, the take-control button under the tabs.
  An amber dot on a tab's icon flags a warning there.
  Hosting and joining need the sim running, since the app lives in it.
  Scenes: `efb/before-a-session`, `welcome/efb`. Hand-taken: the EFB's app list with our tile.

### 17. The banner

- **Need:** "Pilot: understand the cards at the top right of my screen, and get rid of them."
- **Weight:** core. **Status:** built; in VR untried.
- **Sources:** src/platform/banner/src/banner.tsx, note.ts, stack.tsx, preflight-card.tsx; src/platform/efb-shell/src/banner-panel.ts; src/sim-package/panel/InGamePanels/dualinput-banner.xml; record/areas/interface/decisions.md ("The banner is a box of opaque cards...", "A notification's click opens the EFB app...").
- **Notes:** in a session the banner opens by itself in each flight, at the screen's top right; closing it from its toolbar button, "Dual Input", keeps it closed until the next flight.
  A card that shows once stays 6s, longer under the pointer; a card held while its cause lasts stays until then; × or a drag right dismisses one; "N more" with "Dismiss all" when they don't fit.
  Selecting a card anywhere else opens the EFB app where it's explained.
  In preflight it leads with a summary: everyone's heads, Ready, "Avoid unnecessary cockpit interactions until the flight starts, as some may not sync.", for the PF "Your preflight checklist is in Dual Input's EFB app", and "N errors and N warnings between your setups"; the summary hides while our EFB app is on screen.
  Scenes: `banner/nothing`, `banner/summary-pilot-flying`, `banner/summary-not-pilot-flying`, `banner/summary-and-three-notes`, `banner/too-many-held`, `banner/each-kind`. Hand-taken: the banner over a cockpit, the toolbar button.

### 18. When the EFB app shows no pages

- **Need:** "Pilot: get the EFB app working when it says the service isn't running or the versions differ."
- **Weight:** occasional. **Status:** built.
- **Sources:** src/platform/efb-shell/src/lost-service.tsx; src/platform/efb-shell/src/setup/setup-flow.tsx (`AddonMismatch`); src/platform/banner/src/note.ts; src/platform/efb-shell/src/desktop-link.ts; record/areas/interface/decisions.md ("Without the service the EFB app shows one of three screens...").
- **Notes:**
  - "Reconnecting to the Dual Input service": the window dims for a moment, as after a crash the tray app recovers from in about 2s.
  - "Dual Input service isn't running", "Open it from the Start menu.", "Waiting for the service to start".
  - "Dual Input is closed", "Open it from the Start menu to fly together.", after the pilot quit.
  - "Add-on version mismatch", "The sim loaded version X of Dual Input's add-on when Dual Input is Y. Restart the sim to load the right one.", with "Restart the sim".
  - The banner's matching cards: "Reconnecting to the Dual Input service" / "Nothing syncs until it's back.", and "Dual Input service isn't running" / "Nothing syncs until it's back. Open it from the Start menu."
  - A button that needs the tray app says "Dual Input's tray app isn't running. Open it from the Start menu."; with no tray app, Settings shows no Start with Windows switch and no update state.
  - Scenes: `efb/another-version`, `efb/no-tray-app`; no scene for the three service screens or their banner cards.

## E. A session

### 19. Hosting a session

- **Need:** "Pilot: start a session and invite my crewmate."
- **Weight:** core. **Status:** built.
- **Sources:** src/platform/efb-shell/src/session/start-side.tsx; src/platform/efb-shell/src/session/session-side.tsx; src/platform/efb-shell/src/session/guide.tsx; record/areas/interface/decisions.md ("Host and Join answer inside the start card", "The session page is home once a session starts"); record/areas/product/03-v1-scope.md ("Invite code").
- **Notes:** the host starts as the pilot flying, so the host's aircraft is the session's.
  "Host a session" shows "Starting your session…" then "Session started", and the card turns into the session card: "Invite code" as `ABC-DEF` with a copy button (toast "Copied the invite code"), "Leave", and "Crew", with "Send the invite code for others to join" while alone.
  The code belongs to the session, lasts until the last pilot leaves, and stays the same through a change of control and a rejoin.
  A first visit shows a guide, "Welcome to Dual Input", pages "Flying together", "Who flies", "Preflight", "Profiles", then the aircraft check, with "Skip guide" and "Done", and "Have a nice flight!".
  Scenes: `efb/first-visit`, `efb/before-a-session`, `efb/alone-in-a-session`, `efb/james-joins`.

### 20. Joining with an invite code

- **Need:** "Pilot: join my crewmate's session with their code."
- **Weight:** core. **Status:** built.
- **Sources:** src/platform/efb-shell/src/session/start-side.tsx (`refusalWords`); src/platform/efb-shell/src/session/session-tab.tsx; record/areas/product/03-v1-scope.md ("Invite code"); record/areas/network/02-units.md ("Codes, lapses, and wrong codes").
- **Notes:**
  - Six characters, typed into the box under "or join with a code", then "Join" or Enter; letters I, L, O, U and digits 0, 1 never appear.
  - Selecting the empty box with a code on the clipboard joins at once.
  - Refusals under the control: "No session has this code" ("Check it with your host and try again."); "Your PC seems offline"; "Couldn't reach our servers"; "Dual Input couldn't open its connection to other pilots"; the two version refusals (item 9); "Too many wrong codes", 20 an hour from one address, with when joining resumes and our Discord.
  - After 6s: "This is taking longer than usual." or "Still trying to reach the host…", with "Cancel".
  - Scenes: `efb/a-code-on-the-clipboard`, `efb/no-session-has-the-code`, `efb/connection-wont-open`, `efb/servers-refuse`, `efb/too-slow-to-answer`.

### 21. Getting into the pilot flying's flight

- **Need:** "Pilot: get into the same flight as my crewmate."
- **Weight:** core. **Status:** built; the runway request and the aircraft-list match were settled in stage 21's sim session.
- **Sources:** src/features/go-to/efb/join.tsx; src/features/go-to/efb/words.ts; src/features/go-to/core/src/lib.rs; record/areas/interface/decisions.md ("Join takes a joiner from the world map..."); record/areas/session/02-units.md ("In the flight", "Go to").
- **Notes:**
  - Out of the flight, the PF's crew row shows where they are, "Hasn't loaded a flight yet", "At KSEA, Parking 140", or "At KSEA, engines running", and at the world map ends with "Join".
  - Join asks "Join {PF}?": "Set up only" selects the PF's airport, their stand (or a runway while their engines run), their aircraft, and their livery where the joiner has it, for the pilot to start the flight; "Join now" also starts the flight and presses Ready to fly.
  - Toasts say what Join did or which step failed, such as "Join couldn't find KSEA. Try again, or start the flight yourself."
  - Disabled, a tooltip says why: "You can join once {PF} is in a flight", "Install the {aircraft} to fly with {PF}", "End this flight to join {PF} from the world map", "Can't detect departure airport. Start your flight anywhere and Dual Input will teleport you to {PF}.", "Looks like something broke Join (perhaps a sim update, or corrupted Dual Input installation)."
  - A pilot can also load the flight by hand; once they're in the session's aircraft, Dual Input moves them to the PF.
  - A pilot in another aircraft stays in the session but out of the flight; crew rows read "Sim not running", "Starting the sim", "At the main menu", "Loading a flight", "In the flight", or "In the {aircraft}".
  - Scenes: `efb/join-james-at-a-stand`, `efb/join-another-aircraft`, `efb/preflight-james-at-the-menu`; no scene of the Join question.

### 22. Preflight and Ready

- **Need:** "Pilot: get both of us ready and start the flight together."
- **Weight:** core. **Status:** built.
- **Sources:** src/platform/efb-shell/src/session/session-side.tsx; src/platform/efb-shell/src/session/session-tab.tsx; src/platform/efb-shell/src/header/phase.tsx; src/packages/crew/src/ready.tsx; src/features/state-sync/core/src/lib.rs (`settled`, `checklist`); src/platform/efb-shell/src/session/checklist.tsx; src/platform/session/src/preflight.rs; record/areas/product/03-v1-scope.md ("Preflight"); record/areas/interface/decisions.md ("Preflight is the session card..."); record/decisions/048-settled-30s-after-ready-to-fly.md.
- **Notes:**
  - Preflight starts once the PF is in a flight on the ground; every aircraft holds still at the PF's position, and the header reads "PREFLIGHT", "Sync starts when everyone's ready".
  - Under the card, for every pilot: "Avoid unnecessary cockpit interactions until the flight starts, as some may not sync."; switches moved now may not reach the other cockpit.
  - Each crew row ends on "Ready" or "Not ready"; this pilot's "Ready" waits until the aircraft has settled ("Ready opens once your aircraft has settled, about 30s after Ready to fly"), and a second press undoes it.
  - With everyone ready a 3s countdown runs, un-readying stops it, and at its end every other cockpit takes the PF's and the header reads "SYNC ACTIVE".
  - A crewmate who dropped out stays counted; a ready pilot can press "Go without" on their row, which then reads "Not counted"; nobody can go without the PF.
  - A reload of the flight clears this pilot's Ready.
  - A PF already airborne when the session starts gets no preflight, and everyone else joins late.
  - The PF's "Preflight Checklist" lists controls Dual Input counts, with "Reset checklist"; the 58P's profile has none, so no checklist shows in v1.
  - The card folds into a row of heads as the page scrolls.
  - Scenes: `efb/preflight`, `efb/preflight-aircraft-settling`, `efb/preflight-james-dropped`, `efb/preflight-big-crew`, `banner/summary-settling`, `banner/summary-a-crewmate-out`.

### 23. Differences between the two setups

- **Need:** "Pilot: understand each warning and error preflight lists, and whether it matters."
- **Weight:** core. **Status:** built.
- **Sources:** src/platform/session/src/matching.rs; src/platform/profile-loader/src/lib.rs (`compare`, `lacks`); src/features/rate-and-pause/core/src/time.rs; src/features/avatars/core/src/lib.rs; src/platform/efb-shell/src/session/differences.tsx; record/areas/product/03-v1-scope.md ("Preflight match check"); record/areas/session/02-units.md ("The match check").
- **Notes:**
  - Listed under the crew, an error's red X or a warning's triangle, then the words and a muted note; once the flight starts they fold to counts.
  - Only a different aircraft keeps a pilot out; nothing listed stops the flight.
  - Errors: "Aircraft versions differ: James 1.0.8, Adam 1.0.9"; the profile errors (item 4).
  - Warnings: "Aircraft copies come from different places: James in Community, Adam from the Marketplace" ("The same version can differ between stores"); "Aircraft copies come from different packages"; "A streamed copy of the aircraft keeps no version Dual Input can read: …" ("The two copies may differ and some controls may not sync"); "Liveries differ: …"; "Adam's sim is 20 minutes ahead of yours", "Adam's sim is on 2 November", past 10 minutes or on another date.
  - Info: "Figures won't be able to interact with the cockpit" or "Some figures won't…", for a model a PC can't read.
  - In a test session: "Unpublished profile" (item 38).
  - Scenes: `efb/preflight`, `efb/flying` (the folded counts).

### 24. Who's in the session, and who's flying

- **Need:** "Pilot: see who's in the session, who's flying, and how each is connected."
- **Weight:** core. **Status:** built.
- **Sources:** src/platform/efb-shell/src/session/session-side.tsx (`CrewRow`, `whereabouts`, `linkWords`); record/areas/interface/decisions.md ("The session page is home once a session starts").
- **Notes:** each row has the pilot's head in their color, "You" first, a "Pilot flying" badge, and a quiet chip for the connection, "Direct · 40ms" or "Relay · 120ms".
  Under a crewmate's name: where they are (item 21), or in amber "Connection lost" or "Sim crashed".
  A chip with a plane or a headset marks who shares traffic or ATC.
  Scenes: `efb/flying`, `efb/james-flying`, `efb/flying-together`, `efb/james-link-lost`.

### 25. Taking control

- **Need:** "Pilot: hand the controls to my crewmate, or take them."
- **Weight:** core. **Status:** built.
- **Sources:** src/features/take-control/efb/strip.tsx; src/features/take-control/efb/hold.ts; src/features/take-control/core/src/lib.rs; src/platform/session/src/control.rs; src/platform/cockpit-stream/src/lib.rs (`guard`); record/areas/control/01-take-control.md (notes, "Taking control", "A pass", "Known limits"); record/areas/product/03-v1-scope.md ("Take-control key").
- **Notes:**
  - Once the flight starts, a button sits under the tabs on every tab: "Hold to take control", held 0.35s; a click does nothing; the PF sees "You have control".
  - Control passes at once, without the PF agreeing; there's no button to give control away, so the PF says so and the other pilot takes it.
  - Every pilot in the flight hears a cue; the banner says "You have control" to the new PF (with "{PF} left the flight." when that's why) and "{name} has control" to the others.
  - While catching up the button dims with "Taking control disabled while you catch up"; a refused key press plays a refusal cue and shows "Couldn't take control" with the reason, such as "You're catching up with James."
  - While the link to the PF is lost, a press takes control at once, and the button warns "{PF} may still be flying. If you take control, their aircraft will jump to yours when they reconnect."; afterwards the old PF reads "{name} took control while you were disconnected", "What you changed in that time was undone, and your pages and FMS entries may differ from {name}'s."
  - At a handover each lever stays put until the new PF moves theirs, then jumps to their hardware; an axis that sends events at rest jumps at once, which a dead zone set in MSFS stops.
  - Scenes: `efb/flying`, `efb/james-flying`, `efb/james-flying-a-key-bound`, `efb/james-flying-catching-up`, `efb/james-flying-another-guard-refuses`, `efb/james-link-lost`, `banner/notification-you-have-control`, `banner/notification-james-has-control`, `banner/notification-you-have-control-james-left-the-flight`, `banner/notification-couldnt-take-control`, `banner/notification-adam-took-control-while-you-were-disconnected`.

### 26. Binding a take-control key or button

- **Need:** "Pilot: take control from my keyboard or a button on my yoke."
- **Weight:** core. **Status:** built.
- **Sources:** src/features/take-control/efb/binding.tsx; src/features/take-control/core/src/lib.rs; record/areas/core/04-core-helper.md ("Raw input"); record/areas/control/01-take-control.md ("The binding", "Known limits"); src/platform/core-helper-service/src/life.rs (`failed`).
- **Notes:**
  - Settings, "Take control": "Key or button" reads "Not set" with "Bind"; "Bind" waits with "Press a key or button…" and "Cancel"; once bound, the key's name, "Change", and an unbind button.
  - "Take control with a" "Press" or "Hold", Hold at first (0.35s, so a brushed button doesn't take control).
  - "Keep it unbound in the sim's own controls, so it does only this": Dual Input can't see the sim's bindings, and a key bound in both does both.
  - One key alone, no combinations; a key counts only while a sim window is in front, a flight-hardware button whatever is in front; Bind listens only while Settings shows.
  - An Xbox controller's buttons never reach Dual Input; two devices of one model share IDs, so a button bound on one fires from the other; a key typed into the sim's own text boxes takes control.
  - The bound key's name shows on the take-control button.
  - If Windows refuses it: "Your take-control key isn't working", "Windows didn't let Dual Input listen for F9.", in the header as "Keybind".
  - Scenes: `efb/settings`, `efb/settings-no-key-bound`, `efb/james-flying-a-long-key-name`, `efb/header-our-own-parts`.

### 27. What moves in both cockpits, and what doesn't

- **Need:** "Pilot: know what my crewmate sees when I move something, and what stays mine."
- **Weight:** core. **Status:** built.
- **Sources:** record/areas/product/03-v1-scope.md ("Take-control key" rules, "State sync", "Flight-model sync"); record/areas/sync/04-order-and-recovery.md ("Known limits"); record/areas/sync/01-profile-entries.md ("Known limits"); src/features/state-sync/core/src/notices.rs; record/areas/flight-model/01-flight-model-sync.md (notes).
- **Notes:**
  - The PF's yoke, rudder, toe brakes, engine levers (throttles, propellers, mixtures), and trim fly the aircraft; the other pilot's levers snap back to the PF's.
  - Flaps, gear, and every other switch, knob, and display the profile names work from either cockpit, and the other cockpit follows; changes the aircraft makes itself sync too.
  - Two pilots changing one control at once end on one value.
  - Not synced: a display's page and an FMS's contents (only presses on the displays the profile names travel, item 28), weather, time and date (item 33), and anything the profile doesn't name.
  - The following aircraft moves about 0.4s behind the PF's.
  - A control that never matches after Dual Input's retries: "Couldn't sync {control}" or "Couldn't sync N controls", "Yours may differ from {name}'s.", once per control each load.
  - Known limit, measured on the 58P: after a handover with the autopilot engaged, its autopilot rolls the aircraft and runs its trim for up to about 9s (open question 11).
  - Scenes: `banner/notification-couldnt-sync-beacon`, `banner/notification-couldnt-sync-3-controls`, `banner/several-controls`. Hand-taken: the two cockpits side by side.

### 28. Pressing a cockpit display, and display locks

- **Need:** "Pilot: understand why my crewmate's press shows on my screen, and why a display won't take my press."
- **Weight:** occasional. **Status:** built.
- **Sources:** src/features/pointer-sync/panel/src/module.ts (`LOCK_TEXT`); src/platform/panel-bridge/src/locks.ts; record/areas/pointer-sync/01-pointer-sync.md ("Known limits"); record/areas/product/03-v1-scope.md ("Pointer sync").
- **Notes:**
  - A press, long press, or drag on a display the profile names (the 58P's tablet) plays at the same spot on the other PC's display, so it works only when both show the same page; the wheel and hover don't travel.
  - While the other pilot's gesture plays, a press on that display is blocked and flashes it red-orange.
  - While the link to the PF is lost, a display reads "Lost the connection to the pilot flying. Take control to keep flying, or wait for the connection to come back."; while catching up, "Catching up with the pilot flying's cockpit. This display unlocks when it's done."
  - If the service goes silent, the lock turns gray and takes presses again: "Dual Input stopped responding, so presses on this display aren't shared with the other pilot."
  - Two pilots pressing one display at the same moment can leave it different; pressing the page button again lines them up.
  - Hand-taken only: no scene renders a display.

### 29. Sharing traffic

- **Need:** "Pilot: see the same AI traffic as my crewmate."
- **Weight:** occasional. **Status:** built.
- **Sources:** src/features/traffic/efb/part.tsx; src/platform/efb-shell/src/roles/role-card.tsx; src/features/traffic/core/src/packs.rs; record/areas/interface/decisions.md ("Traffic and ATC audio are shared apart...", "The Traffic and ATC audio tabs...", "Traffic polls within the sim's 200km cap...", "The sharing card is one row..."); record/areas/traffic-atc/01-traffic-and-atc.md ("Known limits"); record/areas/product/03-v1-scope.md ("Traffic sync").
- **Notes:**
  - Traffic tab: "Share my traffic" with a switch; then "You're sharing traffic", or "{name} is sharing traffic" with "Take over", which takes it at once; outside a session, "Sharing needs a session".
  - "How it works": "One pilot shares. Dual Input watches the AI traffic in their sim and injects it into everyone else's. This works by reading the traffic straight from the sim and works regardless of the original method of traffic generation."
  - "Rules" while nobody shares: "Receiving pilots should turn off their own AI traffic", "Everyone should have the same traffic packs installed", "Everyone should have the same scenery", each with its reason.
  - "Check" on a receiving pilot's tab: "N aircraft from {name} are missing or shown incorrectly" ("Usually caused by a difference in installed traffic packs") and "N aircraft in your sim aren't coming from {name}" ("Turn off AI traffic on your PC"); either above 0 lights the tab's dot.
  - The sharing pilot's tab only: "Performance issues? Since your traffic is shared as-is, PCs that aren't as powerful as yours might struggle to keep up. If that happens, decrease your traffic density in your AI traffic app."
  - "Detected traffic packs on this PC" lists only packs Dual Input knows, which is `fsltl-traffic-base` alone, else "No known traffic pack found", for pilots to compare by hand.
  - A green plane after the phase in the header while anyone shares.
  - Limits: GSX's vehicles and people don't travel; the sim's pushback tugs do within 1km; a pilot who pushes back takes control first; copies show about 0.6s staler than the aircraft.
  - Scenes: `efb/traffic-nobody-shares`, `efb/traffic-you-share`, `efb/traffic-james-shares-some-missing`, `efb/flying-together`.

### 30. Sharing ATC audio

- **Need:** "Pilot: hear the same ATC as my crewmate."
- **Weight:** occasional. **Status:** built; SayIntentions' capture and Windows 10 are unchecked.
- **Sources:** src/features/atc-audio/efb/part.tsx; src/platform/efb-shell/src/roles/role-card.tsx; record/areas/interface/decisions.md ("The Traffic and ATC audio tabs..."); record/areas/traffic-atc/01-traffic-and-atc.md ("ATC audio", "Known limits"); record/areas/product/03-v1-scope.md ("Hearing ATC").
- **Notes:**
  - ATC audio tab: "Share my ATC" with the same card as traffic; the two are shared apart, so one pilot can share traffic and the other ATC, or one pilot both.
  - "How it works": "One pilot shares. Dual Input captures audio from their selected ATC app and plays it on every other pilot's machine."
  - The sharing pilot picks "ATC app": "Automatic" (BeyondATC, then SayIntentions), or a program under "Playing audio"; closed, it reads "Automatic · BeyondATC" with a green dot while capturing.
  - A receiving pilot sets "Volume", "Muted" at 0%, and sees the output device in a row that opens Settings.
  - The header shows a green headset while anyone shares, gray and slashed ("ATC muted") when this pilot's volume is 0.
  - The sim's own ATC isn't shared; a receiving pilot who runs an ATC app of their own hears two; ATC arrives about 130ms or more after the app plays it; the sharer's own transmissions go over the crew's voice chat.
  - Scenes: `efb/atc-nobody-shares`, `efb/atc-you-share`, `efb/atc-james-shares`.

### 31. Figures in the cockpit

- **Need:** "Pilot: understand my crewmate's figure, and set how mine looks."
- **Weight:** core. **Status:** built, except the transparent avatar (open question 6).
- **Sources:** src/features/avatars/efb/part.tsx; src/features/avatars/core/src/crew.rs; src/platform/efb-shell/src/setup/identity-card.tsx; record/areas/product/03-v1-scope.md ("Avatar sync"); record/areas/avatars/01-avatars.md ("Known limits"); record/areas/interface/decisions.md ("The Figures tab...").
- **Notes:**
  - Each pilot is a figure of Dual Input's own in their seat: its head goes where their camera is and turns where they look, a hand reaches where they click or for a control they move with hardware, the PF's hands hold the yoke, and on foot it walks, runs, and crouches beside the aircraft.
  - Seats: "Think of seats like invisible bubbles. Moving your camera into one makes your figure take that seat. Moving out frees the seat."; the camera has to come within about 0.4m of a seat's eye, a close-up of the panel doesn't leave the seat, and a camera in no seat shows as a floating head.
  - In the other pilot's seat: "This seat is taken" on the banner.
  - A dropped pilot's figure slumps and turns gray, and goes when they leave; in an outside view it sits facing forward.
  - Figures tab: the name and color card (a new name reaches the crew a moment after typing stops), "Your figure" and "The crew's figures", each "Inside the aircraft" and "Walkaround".
  - Notes at its top: "Pointing and clicking won't work in this aircraft as Dual Input can't read its model files (Marketplace aircraft)." with "Learn more"; "This aircraft's Dual Input profile has no seats, so figures show as floating heads only."; "This aircraft has no Dual Input profile yet, so figures won't show."
  - Guides: "How seats work", "How pointing and clicking works", "How to hide the sim's default avatar".
  - Scenes: `efb/figures`, `efb/figures-model-cant-be-read`, `efb/figures-no-seats`, `banner/notification-this-seat-is-taken`. Hand-taken: a figure in the right seat, one on foot.

### 32. Settings for sound

- **Need:** "Pilot: choose where Dual Input's sounds play."
- **Weight:** occasional. **Status:** built.
- **Sources:** src/platform/efb-shell/src/settings/settings-page.tsx (`OutputDevice`); record/areas/interface/decisions.md ("The Settings tab...").
- **Notes:** "Sound", "Output device": "Windows default", which follows a switch of headsets, or a device; it carries ATC and the take-control cues, so a VR pilot hears them in the headset.
  A picked device that's unplugged: "Not connected, so sound is playing on {device}", with the Settings tab's dot.
  Scenes: `efb/settings`, `efb/output-device-missing`.

### 33. Pause, sim rate, time, and date

- **Need:** "Pilot: pause together, change the sim rate, and know why our clocks differ."
- **Weight:** core. **Status:** built.
- **Sources:** src/features/rate-and-pause/core/src/lib.rs; src/features/rate-and-pause/core/src/time.rs; record/areas/session/02-units.md ("Rate and pause"); record/areas/product/03-v1-scope.md ("Time, date, sim rate, and pause").
- **Notes:** active pause from either pilot pauses both sims; the simulation rate follows the PF's, and another pilot's change is stepped back.
  The pause menu (Esc) doesn't sync: it stops the PF's aircraft, so the other aircraft stops too, and the others' banner holds "{PF} has paused".
  Time and date aren't synced: preflight warns past 10 minutes apart or on another date, and each pilot sets their own.
  Weather isn't synced.
  Scenes: `banner/notification-james-has-paused`.

### 34. A dropped connection, and coming back

- **Need:** "Pilot: know what happens when one of us loses the connection, and what to do."
- **Weight:** core. **Status:** built.
- **Sources:** record/areas/network/01-between-machines.md ("While a link is lost", "Coming back", "Paths"); src/features/take-control/core/src/lib.rs (`hold_warning`); src/platform/cockpit-stream/src/lib.rs; src/platform/efb-shell/src/header/issues.tsx; record/areas/product/03-v1-scope.md ("The connection").
- **Notes:**
  - Nobody pauses: the PF flies on; a pilot who lost the PF sees "Reconnecting to {PF}" on the banner, their aircraft carries on for 2s and then holds, and their displays lock (item 28); the PF's crew row reads "Connection lost" and the figure slumps gray.
  - A PC that's offline: the header's "Your PC seems offline", "You've lost the connection to the others. When it's back, Dual Input will reconnect you and catch you up."
  - Back within 30 minutes with the sim still running: Dual Input replays what was missed, "Catching up with {PF}", "Anything you move in the cockpit now will be reset.", then "Caught up with {PF}"; displays and FMS come back too, since a replay brings back presses.
  - A direct link that dies moves to a relay within about 2s, and back to direct within a minute once it can.
  - After 30 minutes cut off, a pilot leaves the session and types the code again.
  - A pilot may take control during a drop (item 25).
  - Scenes: `banner/notification-reconnecting-to-james`, `banner/notification-catching-up-with-james`, `banner/notification-caught-up-with-james`, `banner/catching-up-played`, `efb/james-link-lost`, `efb/header-offline`.

### 35. A crewmate leaves the flight, closes the sim, or crashes

- **Need:** "Pilot: know what happens when my crewmate's sim closes or crashes, or they go to the main menu."
- **Weight:** core. **Status:** built.
- **Sources:** src/platform/session/src/members.rs; src/platform/cockpit-stream/src/lib.rs; record/areas/product/03-v1-scope.md ("The connection" rules); record/areas/sync/04-order-and-recovery.md ("Known limits"); record/decisions/041-core-crash-comes-back-as-late-joiner.md.
- **Notes:** they stay in the session: "{name} left the flight", "{name} closed their sim", or "{name}'s sim crashed", each with "They're still in the session."; a PF's departure passes control to the other pilot at once.
  Once they load the session's aircraft again, Dual Input puts them back at the PF's position and catches their cockpit up: "Caught up with {PF}", "Pages and FMS entries may still differ from {PF}'s.", and "{name} is back in the flight" for the others.
  A crashed Dual Input service comes back the same way, within about 2s.
  Scenes: `banner/notification-adam-left-the-flight`, `banner/notification-adam-closed-their-sim`, `banner/notification-adam-sim-crashed`, `banner/notification-adam-is-back-in-the-flight`, `banner/crewmates`.

### 36. Joining late

- **Need:** "Pilot: join a crew that's already flying."
- **Weight:** occasional. **Status:** built.
- **Sources:** record/areas/product/03-v1-scope.md ("Preflight" rules on late joiners); record/areas/session/02-units.md ("Preflight"); src/platform/cockpit-stream/src/lib.rs.
- **Notes:** a pilot who joins after preflight, or comes back after the crew went without them, skips Ready: once they're in the session's aircraft, Dual Input moves them to the PF, airborne or not, and catches their cockpit up.
  During catch-up they don't touch the cockpit, and taking control is disabled.
  The match check runs again and the time-of-day warning compares fresh values.
  Scenes: `efb/james-flying-catching-up`, `banner/notification-catching-up-with-james`.

### 37. Leaving, and ending the session

- **Need:** "Pilot: leave the session, and know when it ends."
- **Weight:** core. **Status:** built.
- **Sources:** src/platform/efb-shell/src/session/session-side.tsx; src/platform/session/src/members.rs; record/areas/network/01-between-machines.md ("Leaving"); record/areas/session/02-units.md ("Joining and leaving", "In the flight"); record/areas/product/03-v1-scope.md ("Preflight" rules).
- **Notes:** "Leave" asks "Leave the session?" once anyone else is in it; the others see "{name} left the session".
  A PF who leaves passes control first.
  Quitting the tray app counts as leaving; a Windows shutdown or logoff reads to the others as a lost connection.
  The session ends with the last pilot, or when nobody is in the flight after preflight.
  A session flies one aircraft, the PF's, so another aircraft takes a new session.
  Scenes: `banner/notification-adam-left-the-session`.

### 38. Flying in a test session

- **Need:** "Pilot: fly with a crewmate who's editing the aircraft's profile."
- **Weight:** occasional. **Status:** built (stage 22b); the editor's extension waits on stage 22d.
- **Sources:** src/platform/efb-shell/src/session/session-side.tsx (`TestLine`, `RunsChip`); src/platform/profile-loader/src/test_sessions.rs; record/areas/interface/decisions.md ("A test session shows the bundle each PC runs"); record/areas/product/03-v1-scope.md ("Test sessions").
- **Notes:** no setting turns it on; the crewmate needs none of the author's files.
  The card reads "Unpublished profile 3f9c2a1, saved by {name}", each crew row the hash its PC runs, "Loading", or "No profile", and the banner says once "{name}'s profile edit is loaded on both PCs".
  A reload changes nothing but the profile, and the figures go and come back.
  Scenes: `efb/test-session`, `efb/test-session-a-save-loading`. May belong to the profile authors' section (open question 8).

## F. When something's wrong

### 39. The header's warnings

- **Need:** "Pilot: understand what the pill at the top of the EFB app is telling me."
- **Weight:** core. **Status:** built.
- **Sources:** src/platform/efb-shell/src/header/issues.tsx; src/platform/efb-shell/src/header/raised.ts; src/platform/efb-shell/src/header/header.tsx; src/platform/efb-shell/src/discord.ts; record/areas/interface/decisions.md ("The header shows only what needs the pilot").
- **Notes:** a pill shows each thing wrong with this PC by a word and an icon, and opens into rows on a hover or a press: "Internet" ("Your PC seems offline"), "Servers" ("Can't reach our servers"), "Firewall" (with "Fix"), "Update" (with "View update"), and the service's own trouble, "Screens", "WASM", "Helper", "Keybind", "Mouse", "Audio".
  In a session, servers and firewall drop to warnings, since a running session doesn't wait on our servers, and the update row hides.
  Under them: "Not sure what to do? Ask on our Discord", which opens our Discord app or browser.
  With nothing wrong there's no pill.
  Scenes: `efb/header-offline`, `efb/header-several-things`, `efb/header-our-own-parts`.

### 40. Every notification, and what it means

- **Need:** "Pilot: look up a message Dual Input showed me."
- **Weight:** core. **Status:** built.
- **Sources:** the notify calls in src/features/take-control/core/src/lib.rs, src/platform/session/src/members.rs, src/platform/cockpit-stream/src/lib.rs, src/features/rate-and-pause/core/src/lib.rs, src/features/state-sync/core/src/notices.rs, src/features/avatars/core/src/crew.rs, src/platform/sim-service/src/announce.rs, src/platform/clients/src/panels.rs, src/platform/core-helper-service/src/life.rs, src/platform/profile-loader/src/test_sessions.rs, src/platform/banner/src/note.ts; record/areas/interface/decisions.md ("The banner carries what a pilot must see...").
- **Notes:** the full set, title then detail:
  - Control: "You have control"; "{name} has control"; "Couldn't take control" + reasons; "{name} took control while you were disconnected" + "What you changed in that time was undone, and your pages and FMS entries may differ from {name}'s."; "Reconnecting to {PF}" (held).
  - Crew: "{name} left the session"; "{name} left the flight", "{name} closed their sim", "{name}'s sim crashed", each + "They're still in the session."; "{name} is back in the flight".
  - Sync: "Catching up with {PF}" + "Anything you move in the cockpit now will be reset."; "Caught up with {PF}" (+ "Pages and FMS entries may still differ from {PF}'s." after a catch-up); "Couldn't sync {control}" / "Couldn't sync N controls" + "Yours may differ from {name}'s."; "{PF} has paused".
  - Figures: "This seat is taken".
  - Trouble, also in the header: "Dual Input's WASM module is missing" + "Reinstall Dual Input with the sim closed to fly together again."; "Dual Input's WASM module stopped" + "Restart the sim to fly together again."; "Cockpit screens aren't syncing" + the `VCockpit.js` line; "Dual Input's Windows helper is down" + "Keybinds, audio, and your figure's pointing won't work until it's back."; "Your take-control key isn't working" + "Windows didn't let Dual Input listen for {key}."; "{feature}'s {mouse / audio capture / playback} isn't working".
  - Service: "Reconnecting to the Dual Input service"; "Dual Input service isn't running".
  - Test session: "{name}'s profile edit is loaded on both PCs" + "Profile {hash}".
  - Scenes: every `banner/notification-*`; none for the WASM module missing, the key not working, the service cards, or the test session's.

### 41. Problems by what the pilot sees

- **Need:** "Pilot: fix the thing that's wrong right now."
- **Weight:** core. **Status:** built.
- **Sources:** items 7, 9, 14, 18, 20, 21, 26, 29, 30, 31, 32 and their sources; record/areas/install/01-installing-and-updating.md ("How package trouble shows").
- **Notes:** the symptoms the sources give answers for:
  - No Dual Input in the EFB: restart the sim; a fresh install or update while the sim ran loads only at the sim's next start.
  - "Dual Input service isn't running": open Dual Input from the Start menu; starting it late can break features on some aircraft.
  - "Add-on version mismatch": restart the sim.
  - Can't join: wrong code, versions differ, too many wrong codes, offline, our servers down.
  - Join disabled: its tooltip's reason.
  - "Cockpit screens aren't syncing": another add-on that replaces `VCockpit.js`.
  - Take-control key does nothing: bound in the sim too, a key with another program in front, an Xbox controller, "Your take-control key isn't working".
  - No ATC or cues: output device, volume at 0, nobody sharing, the ATC app not detected.
  - Traffic missing or doubled: traffic packs, own AI traffic on, scenery.
  - Hands don't reach: Marketplace model, VR, a modular cockpit such as the A350 or A220.
  - A switch differs after a catch-up or "Couldn't sync": move it again (unverified advice; open question 12).
  - A connection marked "Relay": the firewall's Fix.

### 42. Sending a bug report

- **Need:** "Pilot: send the team what they need to fix a problem I hit."
- **Weight:** occasional. **Status:** built; uploads come after v1.
- **Sources:** src/platform/efb-shell/src/settings/settings-page.tsx (`Recordings`); record/areas/recording/01-recording-and-bug-reports.md ("A bug report", "What each PC keeps"); src/engines/messages/src/clients.rs (`DISCORD_INVITE`).
- **Notes:**
  - Settings, "Recordings": "N MB of 1 GB", each run by its start ("Today, 14:02") and size, newest first, the one in progress marked "Recording".
  - "Open folder" opens it in File Explorer on the desktop, behind the sim ("Opened in File Explorer, on your desktop"); delete asks "Delete this recording?"; the run in progress can't be deleted.
  - The section's own words: "Dual Input keeps a simple log plus a full recording of every run. On your PC only and within a 1 GB budget (oldest deleted first). To report a problem, send us the run's log.txt on Discord, and we may ask for the full recording if we need a closer look."
  - Each pilot in the crew sends their own run; uninstalling deletes the runs (item 10).
  - A stopped recording shows here alone: "Recording stopped: your drive has under 1 GB free" or "Recording stopped: Dual Input couldn't write to your drive".
  - Our Discord is https://discord.gg/Z8MqaSFczT.
  - Scenes: `efb/settings`, `efb/recording-stopped`.

## G. Reference

### 43. The EFB app's tabs

- **Need:** "Pilot: look up what a tab or button in the EFB app does."
- **Weight:** occasional. **Status:** built.
- **Sources:** src/platform/efb-shell/src/frame.tsx; the tab pages cited in items 19 to 32 and 42; record/areas/interface/decisions.md ("The EFB app is a header, five tabs, and take control under the tabs", "The Settings tab...").
- **Notes:** Session (home, then the session card), Traffic, ATC audio, Figures, Settings (Take control, Sound, Recordings, Dual Input), the header, and the take-control button under the tabs; a page goes a level deeper than each tab's own "How it works" (Traffic, ATC audio) and guides (Session home, Figures).
  Scenes: one per tab, `efb/flying`, `efb/traffic-you-share`, `efb/atc-you-share`, `efb/figures`, `efb/settings`.

### 44. The tray app's window and menu

- **Need:** "Pilot: look up what the tray app's window shows."
- **Weight:** occasional. **Status:** built.
- **Sources:** items 11 and 12.
- **Notes:** reference form of items 11 and 12: the window's three parts, its figures, the menu, and Quit's ask; the decisions leave the tray app's explanations free to shrink to a link to this page later.
  Scenes: `desktop/*`.

### 45. Known limits

- **Need:** "Pilot: know what Dual Input can't do yet, before I hit it mid-flight."
- **Weight:** occasional. **Status:** built (the limits are of the built code).
- **Sources:** record/areas/product/03-v1-scope.md (each "Not in v1"); record/areas/control/01-take-control.md, record/areas/pointer-sync/01-pointer-sync.md, record/areas/avatars/01-avatars.md, record/areas/traffic-atc/01-traffic-and-atc.md, record/areas/sync/04-order-and-recovery.md, record/areas/sync/01-profile-entries.md ("Known limits" each); record/areas/flight-model/01-flight-model-sync.md (notes); record/areas/install/01-installing-and-updating.md ("An unsigned v1").
- **Notes:** the pilot-facing ones:
  - Two pilots per session.
  - No giving control, only taking it.
  - No different scenery.
  - Pages and FMS contents not synced except by presses.
  - Weather, time, and date not synced.
  - Autopilot wind-up after a handover (58P).
  - The take-control binding's limits (item 26).
  - Displays: the lock covers a whole instrument, so a gesture on one of several displays in one instrument blocks them all.
  - Traffic and ATC limits (items 29, 30).
  - Figures: none in Marketplace aircraft whose models are encrypted, no hands in modular cockpits, VR hands misplaced, visible issues in the walk and the pilot's own arms, a hand reaching toward a sim menu clicked.
  - Unsigned installer; pilots on two versions can't fly together.
  - A shutdown reads as a lost connection; 30 minutes cut off ends the session for that pilot.
  - The Microsoft Store edition is untried in several places (item 47).

### 46. Flying in VR

- **Need:** "Pilot: know what works when I fly in VR."
- **Weight:** occasional. **Status:** built but untried in VR (no headset on our development machine).
- **Sources:** record/areas/product/03-v1-scope.md ("EFB app", "Notification banner" open questions); record/areas/avatars/01-avatars.md ("Known limits"); record/areas/interface/decisions.md ("The desktop app tells the EFB app about updates and the firewall...", "The Settings tab..."); src/features/avatars/efb/part.tsx and role-card.tsx (VR-sized targets).
- **Notes:** everything a pilot needs mid-flight is in the EFB app, with targets sized for a VR pointer, and sounds go to the output device.
  The banner is untried in VR; the firewall's UAC prompt and File Explorer open on the desktop where a VR pilot can't see them; a VR pilot's figure sits and looks but its hands may land wrongly.

### 47. The Microsoft Store edition

- **Need:** "Pilot: know whether Dual Input works with my Store copy of the sim."
- **Weight:** occasional. **Status:** built, untried on the Store edition.
- **Sources:** record/areas/install/01-installing-and-updating.md ("The packages folders", "The sim and the core"); record/areas/interface/decisions.md ("Dual Input's one full window is its EFB app" Because; "The desktop app tells the EFB app..." Leaves out).
- **Notes:** the Store edition's `UserCfg.opt` path has never been seen by a run of ours, its process name is assumed the same, and whether the tray app can close and start it for an update or "Restart the sim" is unverified (open question 4).

## Record and code disagree

Pages follow the code; each line gives the record's path, then the code's.

- **The header's preflight line:** record/areas/interface/decisions.md ("The header shows only what needs the pilot") says "Sync starts once everyone's ready"; src/platform/efb-shell/src/header/phase.tsx says "Sync starts when everyone's ready".
- **The pause menu's notification:** record/areas/product/03-v1-scope.md ("Time, date, sim rate, and pause") and record/areas/session/02-units.md ("Rate and pause") give "James is in the pause menu"; src/features/rate-and-pause/core/src/lib.rs shows "{PF} has paused".
- **The display locks:** record/areas/interface/decisions.md ("A visible lock is a veil over the display with one centered card") gives a hatched amber or neutral veil with a card, "Reconnecting to James" / "When they reconnect, their actions during the outage will be replayed here.", "Catching up with James", and "Dual Input stopped responding" / "This screen works, but won't be synced until Dual Input is back." with a Dismiss that clears every display, and a blocked press flashing error red at 55%; src/features/pointer-sync/panel/src/module.ts and src/platform/panel-bridge/src/locks.ts draw a red-orange overlay with "Lost the connection to the pilot flying. Take control to keep flying, or wait for the connection to come back." and "Catching up with the pilot flying's cockpit. This display unlocks when it's done.", and a gray warning, "Dual Input stopped responding, so presses on this display aren't shared with the other pilot.", with no Dismiss.
- **A lost link on the banner:** record/areas/interface/decisions.md ("The banner carries what a pilot must see...") holds "the lost link" on the banner; in the code only a pilot who lost the PF gets a card, "Reconnecting to {PF}" (src/features/take-control/core/src/lib.rs, `lost_pf`), and the PF whose crewmate dropped sees nothing on the banner, only "Connection lost" in the EFB app's crew row (no notify in src/platform/network/src/).
- **Where a joiner starts:** record/areas/product/03-v1-scope.md ("Preflight") has each pilot load at the PF's stand or a runway at the PF's departure airport, since a long move may stall the sim (unverified); src/features/go-to/efb/words.ts tells a joiner with no departure to "Start your flight anywhere and Dual Input will teleport you to {PF}."
- **The default avatar's guide:** record/areas/avatars/01-avatars.md ("Left open") leaves how Dual Input's empty avatar is built open, and record/areas/interface/decisions.md ("The Figures tab...") calls the guide's menu path unverified and the avatar's name hypothetical; src/features/avatars/efb/part.tsx tells pilots to "Pick the Dual Input transparent avatar", and no such avatar exists in src/ (the package's only SimObject is `DUALINPUT_FIGURE_PILOT`).
- **Quit's two answers:** record/areas/product/03-v1-scope.md ("Installing and updating" rules) gives Quit and Keep running equal weight; src/platform/desktop-shell/src/window.tsx draws "Quit anyway" as an outline button and "Keep running" as the primary one.

## Left out

- The voice phrases, soft takeover, invite links, permanent codes, finding a second PC without a code, weather sync, passengers and crews past two, binding conflicts with the sim: not in v1 (record/areas/product/03-v1-scope.md).
- Uploading a report, the report page, the debrief timeline, and marking the moment: after v1, or dropped (record/areas/recording/01-recording-and-bug-reports.md; record/areas/interface/decisions.md, "Mark the moment leaves the EFB app").
- Plugins: none in v1, so nothing for pilots to install or turn off.
- How the connection works: iroh, hole punching, relay hosts and their cities, tokens, the backend's requests, wrong-code arithmetic; pilots see only "Direct" or "Relay" and a round trip.
- The development settings (relay list, relay-only, backend URL, `settings.json`), the bench, replays, and CI.
- Velopack's internals: deltas, `current\`, the feed, `GithubSource`'s API limits; pilots need only that updates are small.
- Budgets and measurements (handler times, frame budgets, megabytes an hour), beyond the 1 GB recording budget and "about 5 MB" the app states.
- Mechanisms behind sync: shadow values, vector clocks, the cockpit stream, settling, guards; pilots need the behavior alone.
- The figure's internals: model reading, rays, the take and leave radii beyond what the seat guide says, posing.
- The profile format, the local folder, `watch`, and the profile extension: the profile authors' section.
- The 58P's gauge-level notes (KNS-81 waypoints, ADF timer, tablet failures): profile authors' material, and a hand-written page per profile is left out by the docs' decisions.
- The tray app's process walk and CPU sampling method: its window states the figures.
- The firewall's block-rule details and `netsh`: pilots get the rule's purpose and Fix.

## Open questions

1. **Voice chat:** the apps deliberately never say Dual Input carries no voice (record/areas/interface/decisions.md, "The sharing card is one row..."); should the requirements page say crews talk over Discord or similar?
2. **Where pilots download Dual Input:** releases go to the repository's GitHub Releases, and decision 049 mentions a homepage at `dualinput.app` that doesn't exist yet; which link does the install page give?
3. **Windows 10:** nothing states support, ATC capture on Windows 10 is untested, and the welcome pictures Windows 11's taskbar; does the requirements page say Windows 11, or Windows 10 and 11?
4. **The Microsoft Store edition:** say it's untried, or leave it unmentioned until a Store pilot flies?
5. **Multiplayer off:** the reason is unverified (ideas.md); a firm requirement, or a recommendation?
6. **The transparent avatar:** the Figures tab's guide tells pilots to pick an avatar our package doesn't ship; does the page cover hiding the sim's avatar at all, and should the guide change?
7. **The supported-aircraft page with one entry:** the 58P is experimental and authored by "Dual Input"; does the page show it as is, and does the "level a release supports" rule include it?
8. **Test sessions:** a page in the pilots' section for the crewmate, or only in the profile authors' section with a link?
9. **Links from the apps:** the decisions let a tab link to its page, and "Learn how to build a profile" and the guide's "see how" wait disabled; which app spots link to which pilot pages, and does that change ship with the docs?
10. **One word each:** the apps say "Dual Input service" where the glossary leads with "core", and "sim add-on" or "add-on" in setup where the header says "WASM module"; which words do pilot pages use?
11. **The autopilot after a handover:** it's measured on the 58P only, with no advice designed; a known limit only, or advice such as handing over with the autopilot off?
12. **Advice the record doesn't give:** for "Couldn't sync" and a switch left different after a catch-up, the code says only "Yours may differ"; may a page advise moving it again, or should it only explain?
