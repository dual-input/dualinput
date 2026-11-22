# Stage 22e inventory: Inside Dual Input

What the Inside Dual Input section must cover, as items a reader needs, grouped by the section's three parts from `record/areas/docs/decisions.md`, then by subject.
It holds 72 items, then three lists: where the record and the code disagree, what's left out, and open questions.
Paths are relative to the worktree root.

Conventions in this file:

- **For** names the readers and how far each reads: "to idea" stops at what a pilot notices, "to mechanism" goes on to how it works, and "to code" goes on to where it lives.
- **Status** is "built" with the stage that built it, "designed only", or "waits on" a named stage; the build plan, `record/areas/build/plan.md`, has every stage through 22f done except 22d (the profile extension) and 22e (the docs), with 23 (v1's release) open.
- **Passed over** gives the alternatives and the reason each lost, from a numbered decision or a design doc; "reason missing" marks one the sources don't give.
- Many design docs carry dated notes at the top that overturn their body; where they do, these items follow the notes, which match the code, and the disagreement list names the doc.

Names a page has to explain before it uses them, since the apps and the code name the same things differently (`docs/glossary.yaml`; `src/platform/efb-shell/src/lost-service.tsx`; `src/platform/core-helper-service/src/life.rs`; `src/platform/desktop-shell/src/window.tsx`):

| The apps and the glossary say | The code and the record say |
| --- | --- |
| Dual Input service | the core, `dualinput-core.exe`, `src/apps/core` |
| Windows helper | the core helper, `dualinput-core-helper.exe`, `src/apps/core-helper` |
| tray app | the desktop app, `dualinput-desktop.exe`, `src/apps/desktop` |
| pilot flying, pilot monitoring | PF, PM; the flying machine, a following machine |
| WASM module | our WASM module, `src/sim-package/wasm-module`, running routines |

---

## Part 1: The parts and how they talk

### What runs where

**I1. The pieces on each PC, in the sim, and off the PC**

- **Need:** "Pilot: what does Dual Input run on my PC and inside the sim, and what is each piece for?"
- **For:** curious pilots and profile authors to idea; developers to code.
- **Status:** built (stages 2 to 22).
- **Sources:** `record/areas/architecture/01-spine.md` ("Components", with its notes), `record/areas/architecture/02-code-map.md` ("The units"), `record/areas/interface/decisions.md` ("Dual Input's one full window is its EFB app"), `src/apps/`, `src/sim-package/`, `src/backend/`, `src/relays/relays.toml`.
- **Notes:**
  - On the PC: the tray app from login, the core with each sim run, and the Windows helper, which the core starts in a session.
  - In the sim, from our one Community package `dualinput` (order hint `PANEL_PATCH`): the WASM module, our `VCockpit.js` override that loads the panel bridge into every cockpit panel, the EFB app, the banner (an in-game panel), and the menu script, which our copy of the sim's BlurPage brings into the main menu.
  - Off the PC: the backend at `api.dualinput.app` (a Cloudflare Worker on D1), one relay at `fra.relay.dualinput.app` running n0's `iroh-relay` unmodified, GitHub Releases for installs and updates, and the profiles' site at `profiles.dualinput.app`.
  - Diagram: the spine's communication picture, redrawn from the code (the tray app has no standing socket to the core, and the EFB app reaches the tray app on a fixed port; see the disagreement list).

**I2. Why the core owns everything and the apps decide nothing**

- **Need:** "Developer: why does every decision live in the core, with the EFB app and the tray app only showing state and sending commands?"
- **For:** developers to mechanism; profile authors to idea.
- **Status:** built.
- **Sources:** decisions 008, 016, 004, 006, 007; `record/areas/product/04-room-for-later.md` ("One protocol for every client"); `src/platform/clients/`.
- **Notes:**
  - One hub logs every link and owns the session, so component health and bug reports have one place to look (008).
  - The core keeps the pilot's settings, the binding and the output device among them, because a pilot in VR flies with no window open (016).
  - The take-control input, the audio, and the figure's hand run for the core so they work with every window closed (004, 006, 007).
  - Passed over: links between components that bypass the core, such as the banner raising an `L:` variable for the EFB app (008: no single place logs them, and the session gets two owners); settings kept by the desktop app (016: the core needs them while it's closed).
  - The one exception the code makes is the EFB app's direct link to the tray app for updates (I10).

**I3. Why input and audio run in a separate process**

- **Need:** "Developer: why is there a second program, the Windows helper, instead of reading keys and audio in the core?"
- **For:** developers to mechanism; curious pilots to idea (what "Dual Input's Windows helper is down" means).
- **Status:** built, stage 6.
- **Sources:** decision 019; `record/areas/core/04-core-helper.md` ("What runs where", "The helper's life", its notes); `src/apps/core-helper/`, `src/platform/core-helper-service/src/life.rs`.
- **Notes:**
  - A crash in native Windows code, such as a C or C++ audio or speech library, costs the take-control key, the figure's hand, and ATC audio until the core restarts the helper 2s later, where in the core it would drop the pilot from the session.
  - The helper runs only while a feature wants something of it, which in practice is the whole of a session, and the core sends every want whole after each start.
  - Only bound presses, the next press while binding, the mouse in the sim's window, and Opus frames cross the pipe, so keys typed elsewhere never reach the core.
  - Passed over: the same code inside the core's process (019).
  - Names to explain: wants, the pipe.

**I4. Why a program runs from login, and why the core starts with the sim**

- **Need:** "Pilot: why is a Dual Input program running when I'm not flying with anyone, and why does it start the service before I load a flight?"
- **For:** curious pilots to idea; developers to mechanism. The pilots' section covers what it costs and how to turn it off; this item gives the why.
- **Status:** built, stage 15.
- **Sources:** decision 002; `record/areas/install/01-installing-and-updating.md` ("One program from login", "The sim and the core", notes); `src/apps/desktop/src/jobs/keeper.rs`, `src/apps/desktop/src/jobs/sim.rs`; `src/platform/sim-service/src/awareness.rs` (the masking group).
- **Notes:**
  - The tray app holds 2.2 MB as a tray icon, watches for `FlightSimulator2024.exe`, starts the core with the sim, and starts it again 2s after an exit other than 0.
  - A core started before any aircraft loads takes a SimConnect masking group ahead of aircraft like the A2A PA-24's Accu-Sim, which a later input layer needs; v1 masks nothing, so this is groundwork (01-spine "Components with no session").
  - Passed over: starting the core when a session starts (002: no panel can start a program, and a late core can't get ahead of the aircraft's own input handling); a program the sim launches from `exe.xml` (002: start times of 79s and 102s seen for ChasePlane's bridge, and the Store edition's `exe.xml` location unverified); a separate watcher program (install doc: the tray app does its jobs).

**I5. What each piece does with no session, and what moves it into one**

- **Need:** "Pilot: does Dual Input do anything to my aircraft when I fly alone?"
- **For:** curious pilots to idea; developers to mechanism.
- **Status:** built.
- **Sources:** `record/areas/architecture/01-spine.md` ("Components with no session", "What moves them"); decision 011.
- **Notes:**
  - With no session, no profile loads, nothing watches the cockpit, the panel bridge loads no modules, and the WASM module does nothing each frame; the core holds its SimConnect connection, serves the EFB app, records the run, and refreshes its profile cache.
  - A session start makes the core bring up the network and announce the session; cockpit panels connect only then, and only those a profile names stay connected (011).
  - The core exits once the sim has closed and no session is held, and stays up through a sim restart while one is held.
  - Passed over: every panel connected whenever it hears the core (011: sockets in 20 panels on days nobody flies together); an `L:` session flag each panel polls (011: a flight load resets `L:` variables).

### How they find each other

**I6. How a page in the sim finds the core**

- **Need:** "Developer: how does the EFB app, the banner, or a cockpit panel find the core without a fixed port?"
- **For:** developers to code; profile authors to mechanism.
- **Status:** built, stages 4 and 5.
- **Sources:** decisions 009, 013; `record/areas/architecture/01-spine.md` ("Finding the core", "The sim's pages"); `record/areas/core/02-clients-and-panel-bridge.md` ("The WebSocket server", "page-client"); `src/engines/page-client/`, `src/platform/clients/src/lib.rs`.
- **Notes:**
  - The core calls the CommBus event `DUALINPUT_CORE_ANNOUNCE` every 2s, and at once when a session starts or ends, with its port and whether a session runs; a page that hears it opens a WebSocket to 127.0.0.1 on that port, which Windows picked.
  - The core accepts a socket only with the `Origin` `coui://html_ui` or none, so a browser tab on the PC can't join a session or take control.
  - Only a SimConnect client of the pilot's own sim can call its CommBus, so a development core beside the installed one never reaches the real sim's pages.
  - Passed over (009): the port in an `L:` variable (the main menu's page can't read one, and a flight load resets it); a fixed port or a scanned range, as FS Copilot scans 9020 to 9024 (another program can take it, and it kept FS Copilot's bench from running beside the sim); each page asking the core (a call made before the toolbar's listener was ready never arrived); the whole session over the CommBus (every page sorts every message).
  - Passed over (013): any `Origin`; only `coui://html_ui`, which refuses Tauri's pages.
  - Diagram: announcement, then socket, then `hello`.

**I7. How the tray app finds the core, and one core per data folder**

- **Need:** "Developer: how do programs outside the sim find the core, and how does a development core run beside the installed one?"
- **For:** developers to code.
- **Status:** built, stages 2, 5, and 15.
- **Sources:** decision 014; `record/areas/core/01-loop-and-edge.md` ("Starting and stopping"); `src/apps/desktop/src/jobs/core.rs`, `src/apps/core/src/data_folder.rs`.
- **Notes:**
  - The core writes `port.json` in its data folder with its port, process ID, and process creation time, and takes a named mutex for the folder, so a second core for the same folder exits.
  - The tray app reads the file to tell whether a core runs, waits on it, and sends it Quit; it keeps no socket open to it.
  - The data folder is `%APPDATA%\DualInput\`, and `--data <folder>` gives a development core one of its own.
  - Passed over (014): the CommBus (the tray app holds no SimConnect connection); a port file with the process ID alone (Windows reuses IDs, and a crashed core leaves its file behind).

**I8. How the core reaches the WASM module and the helper**

- **Need:** "Developer: the WASM module can't open a socket, so how does the core talk to it, and to the helper?"
- **For:** developers to code.
- **Status:** built, stages 4 and 6.
- **Sources:** decisions 017, 025, 019; `record/areas/architecture/02-code-map.md` ("Routines in our WASM module", note at its top); `record/areas/core/04-core-helper.md` ("The pipe"); `src/engines/messages/src/module.rs`.
- **Notes:**
  - Each routine has a SimConnect client data area of its own, named `DUALINPUT_ROUTINE_<ID>`, which the core rewrites every 200ms; the module writes its version and a counter every second into `DUALINPUT_MODULE_STATUS`, and reports go back through `DUALINPUT_REPORT_<ID>`.
  - The helper talks over its standard input and output: postcard after a 4-byte length, at most 1 MiB a frame.
  - Passed over (017): one slot shared by every kind of message (whether two writes to one slot in one frame both arrive is unmeasured); a single control slot carrying the session's state, which the routine slots replaced so the module never learns the session's state (02-code-map).
  - Names to explain: data slot, routine, report.

**I9. How the core knows a piece stopped, and what the pilot sees**

- **Need:** "Pilot: what do 'Dual Input service isn't running' and 'Dual Input's Windows helper is down' mean, and how does Dual Input notice?"
- **For:** curious pilots to idea; developers to mechanism.
- **Status:** built.
- **Sources:** decision 010; `record/areas/architecture/01-spine.md` ("How the core knows a component is alive"); `record/areas/core/02-clients-and-panel-bridge.md` ("The protocol"); `record/areas/core/03-sim-seam-and-wasm-module.md` ("The module's status"); `src/platform/clients/src/lib.rs`, `src/platform/clients/src/panels.rs`, `src/platform/core-helper-service/src/life.rs`, `src/platform/banner/src/note.ts`.
- **Notes:**
  - Each side of a page's socket sends `alive` every 2s, and the core closes one quiet for 8s, since a page's socket stays open after the page is gone.
  - The module's counter still for 3s in an unpaused flight with a routine live raises the module's notification; no cockpit panel's `hello` within 10s of a profile loading raises one too, whose likeliest cause is another package's `VCockpit.js` winning.
  - The helper's exit restarts it after 2s, and its notification shows 5s after it went down; a `Hello` from another build is logged and the helper killed.
  - Passed over (010): taking a socket's close as the sign (none comes for a vanished page, a suspended process, or a hung helper).

**I10. The EFB app's link to the tray app**

- **Need:** "Developer: how does the EFB app show an update or a firewall problem when the core doesn't hold updates?"
- **For:** developers to code.
- **Status:** built, stages 11b and 15.
- **Sources:** `record/areas/interface/decisions.md` ("The desktop app tells the EFB app about updates and the firewall over a fixed local port"); `src/engines/messages/src/desktop.rs` (`DESKTOP_PORT` 47914), `src/apps/desktop/src/port.rs`, `src/platform/efb-shell/src/desktop-link.ts`.
- **Notes:**
  - The tray app serves a WebSocket on 127.0.0.1:47914 carrying the update's state, the firewall rule's, and Start with Windows, and the EFB app connects to it directly.
  - Updates stay out of the core because the tray app holds the update and no window of its keeps a core running.
  - If another program holds the port, the EFB app shows no update.
  - Passed over: the core carrying the update's state (no window of the tray app keeps a core running, so the core may not be there); no other alternative is recorded.
  - This contradicts decision 008's "every link ends at the core" (disagreement list).

**I11. What happens in the cockpit if Dual Input stops mid-flight**

- **Need:** "Pilot: if Dual Input crashes or I quit it in flight, can it leave my aircraft frozen or my displays dead?"
- **For:** curious pilots to idea; profile authors and developers to mechanism. The decisions entry names no page for it; it may sit here or in "Talking to the sim" (open question 4).
- **Status:** built.
- **Sources:** `record/areas/architecture/02-code-map.md` ("How work in the sim ends", "When the module stops", "What the bridge owns"); decisions 005, 041; `CLAUDE.md` ("Before writing code that runs in a panel"); `src/platform/routine-host/`, `src/platform/panel-bridge/src/locks.ts`.
- **Notes:**
  - Each routine in the WASM module stops 1s after the core's last write to its slot, and the module then unfreezes the aircraft it froze.
  - A visible lock on a display holds only while the core renews it, and turns into a warning that blocks nothing 8s to 10s after the last renewal; a closed socket drops every lock at once.
  - `window.DUALINPUT_BRIDGE_UNLOCK()` removes every lock from the inspector or any console.
  - A core that crashes comes back through the tray app and rejoins as a late joiner (I18).
  - If the module itself stops, the core sends the three unfreeze events when the last routine that holds the freeze ends.
  - Passed over: FS Copilot's module unfroze whoever froze the aircraft and kept writing poses into it afterward (02-code-map, read in the FS Copilot fork); catching a feature's panic and running on without it (01-loop-and-edge: a session half working).

---

## Part 2: From the cockpit in

### How two PCs connect

**I12. Hosting and joining by invite code**

- **Need:** "Pilot: what happens between hosting and my crewmate's cockpit coming alive, and what does the invite code do?"
- **For:** curious pilots to idea; developers to code.
- **Status:** built, stages 7 and 9.
- **Sources:** decision 034; `record/areas/network/01-between-machines.md` ("Joining"); `record/areas/network/02-units.md` ("The backend"); `src/backend/src/index.ts`, `src/backend/src/codes.ts`, `src/platform/session/src/joining.rs`.
- **Notes:**
  - The backend draws a 6-character code from 30 characters that can't be misread (no I, L, O, U, 0, or 1), and keeps the session's ID, the host's version and message-crate hash, the relay list, and each member's pilot ID, display name, and endpoint ID.
  - A joiner looks the code up, the backend refuses a version or hash that differs, and the joiner dials every member by endpoint ID; it's listed only once its first message has passed with a member.
  - No running session waits on the backend: a returning pilot dials the crew from the session file first.
  - Each core renews its place every 10 minutes; a member is dropped after 30 minutes without renewal, the session's rows go once it's empty, and an address that sends 20 wrong codes in an hour waits until the next hour.
  - Passed over (034): the relay holding codes (code of ours on the relays); a backend a running session waits on (it could end a session by going down); listing a joiner at lookup (FS Copilot locked panels for 5 minutes over a handshake that later failed); counting every request per address (carrier-grade NAT puts many pilots behind one).
  - Diagram: host, backend, joiner, dial.

**I13. Direct or relayed, and why iroh**

- **Need:** "Pilot: why does the EFB app say my link is relayed, and why is that slower?" and "Developer: why iroh and QUIC rather than WebRTC or our own UDP?"
- **For:** curious pilots to idea; developers to code.
- **Status:** built, stage 7; one relay deployed in stage 22.
- **Sources:** decisions 032, 033; `record/areas/network/01-between-machines.md` ("Who does what", "Paths", "The relays"); `src/engines/transport/src/lib.rs`, `src/relays/relays.toml`, `Cargo.toml` (iroh, noq, and iroh-relay pinned at 1.3.0).
- **Notes:**
  - Each pair of cores holds one QUIC connection through iroh, direct when hole punching gets through both routers, and through our relay when it doesn't; iroh moves between the two by itself, with a 2s path idle timeout and a 0.67s keep-alive.
  - The relay carries packets over TCP 443, so a lost packet holds back everything behind it, more the farther the pilot is from the relay: at 3% loss, 53ms at p99 at 22ms away and 534ms at 131ms (033).
  - The relay admits only clients with a token each release carries, and caps each client at 256 KiB/s; QUIC's TLS 1.3 encrypts everything, though encryption wasn't a requirement.
  - Passed over (032): iroh with TURN plugged in (an API with no semver promise); ICE, TURN, and quinn (2,500 to 4,000 lines of glue, and a Cloudflare TURN allocation serves only 10 peer addresses); WebRTC through str0m (no priority between channels, larger headers) or webrtc-rs (open relay bugs); GameNetworkingSockets (unsafe calls, C++ build); rust-libp2p (no one-off packets, relay capped at 2 minutes and 128 KiB); our own hole punching (router edge cases we can't reproduce); no hole punching (too many pairs relayed).
  - Passed over (033): a relay that carries UDP (TURN beside iroh); n0's public relays ("development and hobby use only"); admitting everyone; tokens served rather than shipped.
  - Names to explain: endpoint, endpoint ID, path, home relay, one-off packet.

**I14. When the connection drops, and coming back**

- **Need:** "Pilot: what happens when our connection drops for a few seconds, a few minutes, or longer?"
- **For:** curious pilots to idea; developers to mechanism (the mechanism's detail is I58 and I62).
- **Status:** built, stages 7, 13, and 19.
- **Sources:** decision 037; decision 039; `record/areas/network/01-between-machines.md` ("The link between two cores", "While a link is lost", "Coming back"); `src/platform/network/src/links.rs`.
- **Notes:**
  - A link counts as lost after 5s with nothing on it; the core closes the connection and redials every 2s, because a fresh connection carried data 0.3s to 1.4s after an outage ended, where one kept through a 10s outage took 5s to 7s.
  - While it's lost, the pilot flying flies on, the pilot monitoring's synced displays lock, and either pilot may take control, with a warning that the other's aircraft will jump on reconnecting.
  - Back within 30 minutes, the returning pilot gets a replay of every change they missed; after 30 minutes with no connection, a core counts the member out, and a core cut off from everyone leaves the session.
  - Passed over (037): control passing to the PM when the PF's connection drops (telling who lost the connection takes a third party both trust); a 5-minute cut-off with a catch-up of state (it can't bring back a display's page or an FMS, which a replay does); a goodbye message before closing (QUIC may drop it), so a Leave is QUIC's close with a code of ours.

### A session, its roles, preflight, and catching up

**I15. Pilot flying, pilot monitoring, and the roles table**

- **Need:** "Pilot: who flies, how does Dual Input decide it, and what other roles are there?"
- **For:** curious pilots to idea; developers to mechanism.
- **Status:** built, stages 9, 18, and 20.
- **Sources:** decisions 036, 044; `record/areas/session/01-roles-and-members.md` (with its note); `src/platform/session/src/control.rs`.
- **Notes:**
  - v1's roles are the pilot flying, the traffic host, and the ATC host, each a session key whose value names its holder; the host is pilot flying when the session starts.
  - Control is one value, a generation and the pilot flying's ID; every change raises the generation, and two changes at once are settled by the lower pilot ID, which no pilot notices within one round trip.
  - The traffic host and the ATC host are separate roles, each taken by its own switch, kept through a lost link or a crash, and released only by the switch or leaving.
  - Passed over (044): taking the traffic host automatically (Dual Input can't tell who runs a traffic injector); a host role nobody can take over (it needs a rule to free a quiet host); one role for traffic and ATC (044 chose it; the apps' design split them, disagreement list); passengers as a role (they're a kind of member, after v1).

**I16. In the flight, out of the flight, and one aircraft per session**

- **Need:** "Pilot: what happens if my crewmate is at the main menu or in a different aircraft?"
- **For:** curious pilots to idea; developers to mechanism.
- **Status:** built, stage 9.
- **Sources:** `record/areas/session/02-units.md` ("In the flight", notes); `record/areas/session/01-roles-and-members.md` ("The PF"); `src/platform/session/src/members.rs`.
- **Notes:**
  - Each member writes its sim's stage and aircraft as a key, and every core works out from those who is in the flight, from the Ready-to-fly screen on.
  - A session flies one aircraft, the pilot flying's; a member in another aircraft or at the menu waits out of the flight and enters as a late joiner once they load it.
  - Control passes on when the pilot flying leaves the flight, and once preflight has ended a session with nobody in the flight ends, so a crew that wants another aircraft starts a new session.
  - Passed over (044): control at any time, to anyone (it could rest with a pilot who has no aircraft).

**I17. Preflight: the hold, Ready, the countdown, and the match check**

- **Need:** "Pilot: why does my aircraft sit frozen in preflight, what is Ready waiting for, and what do the differences mean?"
- **For:** curious pilots to idea; profile authors to mechanism (Ready waits on the profile's aircraft settling); developers to code.
- **Status:** built, stages 9, 10, 14, and 21.
- **Sources:** decisions 005, 048; `record/areas/session/02-units.md` ("Preflight", "The match check"); `record/areas/interface/decisions.md` ("Preflight is the session card with Ready…"); `src/platform/session/src/preflight.rs`, `src/platform/session/src/matching.rs`, `src/platform/routine-host/` (`Hold`), `src/engines/sync-engine/src/lib.rs` (`SETTLE`).
- **Notes:**
  - The platform's own routine `Hold` freezes every crew aircraft from preflight's start, so nobody rolls away while the crew gets ready.
  - A pilot's Ready waits until their aircraft has settled, 30s after Ready to fly, by when the aircraft has restored its own saved switches; once everyone is ready a 3s countdown ends preflight, and an un-ready cancels it.
  - The match check compares each crewmate's aircraft package, where it's installed, its version, its livery, the profile each loaded, and the time of day, a warning past 10 minutes; a streamed copy has no version to compare.
  - Passed over (048): a four-part settle rule with a quiet window and a cap (it covered a case no studied aircraft showed, at the cost of four rules).
  - Names to explain: settled, the match check, Go without.

**I18. Joining late and coming back after a crash**

- **Need:** "Pilot: what happens when I join after takeoff, or my sim or Dual Input crashes and I come back?"
- **For:** curious pilots to idea; developers to mechanism (I62, I63).
- **Status:** built, stages 13 and 15.
- **Sources:** decisions 039, 040, 041; `record/areas/sync/03-catch-up.md` ("Which catch-up runs when"); `record/areas/sync/04-order-and-recovery.md` ("A sim that closed", "A core that restarts").
- **Notes:**
  - A late joiner, or a pilot whose sim, core, or PC went down, gets a catch-up: every synced control is set to the pilot flying's value, once each.
  - Pages, flight plans, and avionics state no profile reads can't be restored this way, so the pilot gets a notification that they may differ; a replay of presses wouldn't restore them either, since a press means what the pilot meant only on the page they saw.
  - A pilot whose sim closes has left the flight, and control passes on if they held it; a crashed core comes back the same way, as a late joiner under the same pilot ID.
  - Passed over (041): a crashed core recovering in place and replaying (a journal before every send and four rebuilt structures, for a crash that is a bug to fix); (039) a PF whose sim crashed keeping control (the crashed sim lost its state while the other cockpit is intact).

**I19. Session keys and who may write them**

- **Need:** "Developer: how do session-wide values such as pause, the sim rate, the pinned profile, and the roles stay one value on every machine?"
- **For:** developers to code.
- **Status:** built, stage 9.
- **Sources:** decision 035; `record/areas/session/02-units.md` ("Session keys"); `record/areas/architecture/02-code-map.md` ("What a feature registers"); `src/platform/session/src/store.rs`, `src/platform/session/src/lib.rs` (`WriteKeys`).
- **Notes:**
  - A feature declares each key with its writer, a member, anyone, or the pilot flying alone, and every write is a request the session crate decides, which any guard on a key refuses whole.
  - Each key's value carries a stamp: the control value its writer held, a number one past the highest seen on that key, and the writer's pilot ID; every new connection's first message carries every key.
  - A new pilot flying writes every session-wide key again under the new control value, so an ex-PF's solo change during a cut can't win on return.
  - Passed over (035): replaying session keys like the cockpit stream (a stale pause would undo the session's state); keys with no stamp (two pilots changing pause during a cut would swap); keys on separate streams (QUIC keeps no order across streams).

### How a profile says what to sync

**I20. What a profile is, as the core uses it**

- **Need:** "Profile author: once my profile is published, how does the core get it, load it, and keep both pilots on the same one?"
- **For:** profile authors to code; curious pilots to idea. The profile authors' section teaches the format; this item covers the runtime path and links there.
- **Status:** built, stages 10, 22, 22b, and 22c; the profile extension waits on stage 22d.
- **Sources:** decision 021; `record/areas/profiles/01-format-and-delivery.md` ("Delivery", "Levels"); `record/areas/profiles/02-units.md` ("Publishing", "Fetching", "The cache", "The pin", "Loading", "Test sessions"); `src/platform/profile-loader/`, `src/engines/profile-engine/`.
- **Notes:**
  - CI builds each profile into one bundle with its modules merged in, works out its level, and publishes it under its SHA-256 at `profiles.dualinput.app`, apart from Dual Input's releases.
  - Each time the core starts it brings its cache up to date, and a session pins one bundle by hash, the pilot flying's choice; a crewmate whose cache lacks it fetches it by hash, and the match check shows any difference.
  - A level is an integer each release that adds to the format raises, so a release loads every bundle at or below its own level, and authors write no version.
  - In a test session, any member's core sends a new local bundle to the crew and every machine reloads it mid-flight.
  - Passed over (021): profiles shipped with each release (every fix would ground the crew until both updated); GitHub's REST API (60 requests an hour unauthenticated); fetching when an aircraft loads (missed a session started with the aircraft already loaded); signed bundles (a key kept off GitHub would add a manual step to every publish); a version authors write (hard for authors, missing from 4 of FS Copilot's 56 profiles).

**I21. Why the format is YAML with JavaScript names**

- **Need:** "Profile author: why `L('…')` and `write()` in YAML instead of FS Copilot's calculator-code setters?"
- **For:** profile authors to mechanism; developers to mechanism.
- **Status:** built, stages 10 and 22c.
- **Sources:** decision 045; `record/areas/profiles/01-format-and-delivery.md` ("A profile", "Names", "Writing"); `record/areas/sync/01-profile-entries.md`.
- **Notes:**
  - Names only name and `write()` is the one call that writes, so the sync engine sees every write, recognizes its echo, paces it, orders it, and checks it.
  - `write` is required on every entry, with `none` for watch-only, and `wrap` on a stepping map, so a forgotten field fails the load instead of misbehaving.
  - Passed over (045): FS Copilot's calculator-code setters (60% of its entries write through generated calculator code the engine can't see into, and its format guessed a setter's kind and emptied a profile on one unknown key); a grammar of our own with unquoted names (every condition would be a feature to build); optional `write` and `wrap`; a SimObjects folder alone as a variant (can't tell the Fenix's presets apart).
  - Overlap: the profile authors' section's page for authors of other tools covers this at their depth.

**I22. Why v1 has no plugins, and what `instrument()` does instead**

- **Need:** "Profile author: how does a profile reach settings that live only in a gauge's JavaScript, with no plugins?"
- **For:** profile authors to code; developers to mechanism.
- **Status:** `instrument()` built, stages 14 and 22c; plugins designed only, for after v1, to be designed afresh.
- **Sources:** `record/areas/plugins/01-plugins.md` ("No plugins in v1", "The instrument name", "Reading it in the panel"); decision 020; `src/features/state-sync/panel/` (`instrument-reads`).
- **Notes:**
  - The Baron 58P's plugin had one job: read settings in its gauges' JavaScript; writing them needed no plugin, since each changes on the gauge's own `H:` events.
  - So `instrument(key, path)` names a value in a gauge's JavaScript, which state sync's panel module `instrument-reads` reads every 250ms, and a write function writes it through the gauge's `H:` events after checking the mode another entry syncs.
  - Plugins wait for the first pick that needs code, such as GSX; decision 020's rules (plugin code only in the core, reaching the sim only through our APIs, never the pilot's files or the network) are a starting point, not binding.

### Switches, knobs, and displays

**I23. How a switch flipped in one cockpit moves in the other**

- **Need:** "Pilot: when my crewmate flips the beacon, how does mine move, and what does 'Couldn't sync Beacon' mean?"
- **For:** curious pilots to idea; profile authors to mechanism; developers to code.
- **Status:** built, stages 13, 14, 14b, and 14c.
- **Sources:** `record/areas/sync/02-live-sync.md` ("Values, not events", "Checking that a write landed", notes); `record/areas/sync/05-units.md` ("The sync engine", notes); `src/engines/sync-engine/src/lib.rs` (`CHECK`), `src/features/state-sync/core/src/notices.rs`.
- **Notes:**
  - A state entry crosses as its new value, however the pilot changed it, by click, key binding, or home-cockpit switch; the receiving machine writes it through the entry's `write` and reads it back.
  - A write gets one attempt; a value no reading matches within 1.5s is flagged, logged, and shown once per entry per flight as "Couldn't sync Beacon".
  - Events and presses cross as what happened, and all three travel in one stream in one order, so a page key lands before a press on the page it opened.
  - Known limits: a shadow value (a control no variable shows) has nothing to read back; a write that sets a readout but not its cause reads back right while the system stays wrong.
  - Passed over: retries (in tests every write that landed did so first time, and the A220's ignored heading write didn't land after 3).
  - Names to explain: state entry, event entry, shadow value.

**I24. Two pilots changing one control at once**

- **Need:** "Pilot: what happens if we both flip the same switch at the same moment?"
- **For:** curious pilots to idea; developers to mechanism.
- **Status:** built, stage 13.
- **Sources:** `record/areas/sync/02-live-sync.md` ("When two pilots change one entry"); `record/areas/sync/05-units.md` ("The conflict rule").
- **Notes:**
  - Each machine keeps a stamp for every shared entry's value: the vector clock that set it, who changed it, and who was pilot flying then.
  - A change made after its sender saw the other wins; if neither saw the other's, the pilot flying's wins, then the lower pilot ID; every machine compares the same stamps, so all end on one value, and the losing pilot sees their control move back.
  - Two pilots firing the same toggle event at once flip it twice; events stay best effort.
  - Diagram: the battery example from 02-live-sync.

**I25. Controls only the pilot flying sends, and putting back**

- **Need:** "Pilot: why does my throttle snap back when I'm not flying, and why do the engine levers and trim follow only the pilot flying?"
- **For:** curious pilots to idea; profile authors to mechanism.
- **Status:** built, stages 13 and 14.
- **Sources:** decision 043; `record/areas/sync/04-order-and-recovery.md` ("Putting back"); `record/areas/profiles/01-format-and-delivery.md` (`owner`).
- **Notes:**
  - An entry marked `owner: pilot_flying`, the engine levers and trim, is sent only by the flying machine; the yoke, rudder, and toe brakes travel in the flight model instead (I32).
  - When a sim reports a change its machine may not send, the machine writes back the value it holds: a pilot-flying entry on a following machine, any entry during its own catch-up, and the sim rate on any machine but the flying one.
  - As control passes, the new flying machine writes each pilot-flying entry at the old pilot flying's last value, once.
  - Passed over (043): putting nothing back, as FS Copilot did (a pilot monitoring's throttle could spool their own engine).

**I26. A control the aircraft keeps changing by itself**

- **Need:** "Profile author: what happens to an entry for a blinking light or a timer, which the aircraft changes on its own?"
- **For:** profile authors to mechanism.
- **Status:** built, stage 14.
- **Sources:** decision 043; `record/areas/sync/04-order-and-recovery.md` ("Entries the aircraft drives itself"); `src/engines/sync-engine/src/events.rs` (`DRIVEN_EVERY`, `DRIVEN_WINDOWS`).
- **Notes:**
  - If in every 3s window for 30s a machine's own aircraft changed an entry and another machine's change arrived too, the entry stops syncing for the rest of the load and is flagged, since no pilot produces that sign.
  - Passed over (043): leaving it to the authoring tool alone (a mistaken entry still floods every replay); testing state entries only (an `H:` event a gauge fires on a timer would still flood).
  - Known limit: a pilot-flying entry the aircraft drives isn't caught at runtime.

**I27. Echoes and double fires**

- **Need:** "Developer: how does Dual Input tell its own write from a pilot's change, and keep an event from applying twice?"
- **For:** developers to code; profile authors to mechanism.
- **Status:** built, stages 13 and 14.
- **Sources:** `record/areas/sync/02-live-sync.md` ("Keeping a change from applying twice"); `record/areas/sync/05-units.md` ("Its own echo"); `src/engines/sync-engine/src/events.rs`, `src/engines/sync-engine/src/lib.rs` (`TOKEN`).
- **Notes:**
  - A reading equal to a pending value is the engine's own write; a write function may return the value its entry will read, so a rounded reading still counts as the echo.
  - Each fired event leaves a token that the next matching occurrence uses up, expiring after 1s in case the aircraft masks the event.
  - The sim reported each input event twice one frame apart on the A2A PA-24, so a repeat of the same name and value within 3 frames, and never past 200ms, is dropped.
  - Copies of a message drop by the receiver's vector clock (I61).

**I28. `H:` events, input event presets, and gauge state**

- **Need:** "Profile author: how do writes reach `H:` events and `B:` presets, which SimConnect can't set?"
- **For:** profile authors to mechanism; developers to code.
- **Status:** built, stages 14 and 14b.
- **Sources:** `record/areas/sync/05-units.md` ("`H:` events", "Reaching the sim", notes); `record/areas/core/03-sim-seam-and-wasm-module.md` (notes); `src/features/state-sync/routines/`, `src/features/state-sync/panel/`, `src/engines/messages/src/state_sync.rs` (`NAMED_EVENTS`).
- **Notes:**
  - State sync's routine `NamedEvents` in the WASM module fires `H:` events as calculator code, `(>H:<name>)`, and calls input event presets as `<value> (>B:<name>)`.
  - Passed over, measured: the SDK's `fsEventsHEventCall` returned `FS_EVENTS_ERROR_FAIL` and reached no panel; `fsVarsBVarCall` with a value took its first value and then jammed the input event for the rest of the flight, the pilot's own knob included; SimConnect's input-event list holds none of the presets.
  - One cockpit panel's `h-events` module hears `H:` events, since no SimConnect route reports them.
  - A `toggle`, a stepping write, or a write function waits while another entry has a value pending, since two coupled autopilot toggles in one input undid each other (stage 14c).

### The pointer: presses on displays

**I29. A press on a display, played on the other**

- **Need:** "Pilot: when my crewmate presses a button on a display, how does it happen on mine, and why does my display flash or lock?"
- **For:** curious pilots to idea; profile authors to mechanism (`displays`); developers to code.
- **Status:** built, stage 19.
- **Sources:** `record/areas/pointer-sync/01-pointer-sync.md`; `record/areas/interface/decisions.md` ("A visible lock is a veil over the display…"); `src/features/pointer-sync/panel/src/module.ts`, `src/platform/panel-bridge/src/locks.ts`, `src/features/pointer-sync/core/src/lib.rs`.
- **Notes:**
  - A gesture is one press or drag on a display a profile's `displays` names: its down, moves at most every 33ms, a held message every 1s, and its up, each at fractions of the display's size, each a cockpit-stream message.
  - The other machine plays each message at its bridge's hit test; while it plays, the display takes no press from its own pilot, and a press there flashes the display until the press's up.
  - On a machine other than the pilot flying's, every synced display locks behind a veil with one card while it has no link up to the pilot flying or runs a replay or catch-up; if the core stops renewing the lock, it turns into a gray warning that blocks nothing, "Dual Input stopped responding, so presses on this display aren't shared with the other pilot.", with a Dismiss.
  - The panel bridge measures no span: in a replay, the cockpit stream's gaps time every gesture.
  - Known limits: two presses on one display within one round trip can end differently; a lock covers a whole instrument, all five of the A220's display units together; a display keyed by livery, such as the A220's, plays nothing on another livery.
  - Why presses: a press travels as the position the pointer went to, and the receiving display decides what's there, which reaches displays whose state Dual Input can't read or write (`record/areas/product/03-v1-scope.md`, "Pointer sync").
  - Passed over: the panel pacing presses itself, as FS Copilot's did (with the core pacing too, a panel would wait each gap twice; decision 039).

### The figures

**I30. How a crewmate's figure knows where to reach**

- **Need:** "Pilot: how does my crewmate's figure sit in their seat and reach for the switch they clicked?"
- **For:** curious pilots to idea; profile authors to mechanism (`seats`, `location`); developers to code.
- **Status:** built, stages 17 and 16b.
- **Sources:** decision 004; `record/areas/avatars/01-avatars.md` (summary, notes); `record/areas/avatars/decisions.md`; `src/features/avatars/`, `src/engines/aircraft-model/`, `src/engines/ray-cast/`, `src/engines/msfs-gltf/`, `src/engines/msfs-rpn/`.
- **Notes:**
  - A pilot's own core reads their camera each frame and their mouse through the Windows helper, takes a seat by where the camera is, casts each click's ray from the eye through the cursor into the aircraft's own model, and sends the whole figure as a pose at most every 33ms.
  - On every machine, the `Figure` routine eases each hand toward its target, holds a hand on a yoke by that machine's own yoke, solves 27 joints, and places the figure in the moving cockpit every frame.
  - A change made without a click, such as a key binding, brings the hand to the entry's `location` after 100ms.
  - The camera is read inside the WASM module by the platform's routine `Camera`, since `SimConnect_CameraGet` on a following machine read one frame of travel behind the seat, so the crew saw a head in the cabin (stage 16b).
  - Passed over (004): the desktop app working out the hand (it's optional, and closing it would stop the hand); naming the control by its input event (none of the Comanche's 318 input events matched its behavior XML's names, while the ray landed within 2mm).
  - Names to explain: pose, target, seat.

**I31. Why the figure is ours and drawn from our module**

- **Need:** "Pilot: does Dual Input change my aircraft's files to put a figure in it?"
- **For:** curious pilots and profile authors to idea; developers to mechanism.
- **Status:** built, stage 17.
- **Sources:** decisions 001, 005; `record/areas/avatars/01-avatars.md` ("Names", "Known limits"); `src/features/avatars/figure/`.
- **Notes:**
  - Dual Input's own features never change another developer's package and never ship one of their files; the figure is a SimObject of ours, `DUALINPUT_FIGURE_PILOT`, which our WASM module places every frame.
  - An object written from outside the sim stuttered in a moving cockpit, and one written from inside the sim's frame kept up with a flying aircraft (005).
  - Known limits: a modular aircraft whose cockpit is an attachment, such as the A350 and the A220, brings no hand from a click; VR pilots' clicks may place a hand wrongly; a part the sim's own templates move, such as the 58P's nose gear, takes no hand; the walk, run, and crouch have visual issues a later pass fixes.
  - Passed over (001): changing packages wherever a feature needs it (exceptions per aircraft, broken by each update).

### The aircraft's motion

**I32. How the following aircraft keeps with the pilot flying's**

- **Need:** "Pilot: how does my aircraft fly exactly where my crewmate's flies, and why is it a moment behind?"
- **For:** curious pilots to idea; developers to code.
- **Status:** built, stage 16.
- **Sources:** decision 005; `record/areas/flight-model/01-flight-model-sync.md` (summary, notes, "Drawing", "Through a gap", "Its first frames"); `src/features/flight-model/core/src/lib.rs` (`DELAY`), `src/features/flight-model/routines/src/follow.rs` (`CARRY`, `EASE`, `AT_ONCE_M`), `src/features/flight-model/routines/src/lead.rs`.
- **Notes:**
  - On the flying machine, the routine `Lead` reads the aircraft's pose, velocities, control surfaces, and toe brakes about 20 times a second, each stamped with its frame's time, and the core sends each as a sample.
  - On a following machine, `Follow` freezes the aircraft and writes it 400ms behind the samples, along straight lines between them, with its velocities, so a lost sample has its neighbors already there.
  - Through a gap it carries the aircraft for up to 2s on its last motion, then holds it; it eases back over 3s, and writes at once a correction over 1km.
  - The yoke, rudder, and toe brakes ride the samples because they move nearly every frame while the pilot flying hand-flies.
  - Passed over (005): writing from outside the sim through SimConnect (an object written that way stuttered); FS Copilot's module's four velocities alone (a frozen aircraft keeps integrating the others); (037) holding still through a gap and jumping, or sending the last few samples in each packet (late samples were held back by the relay's TCP, not lost).
  - Diagram: samples on a timeline, drawn 400ms behind.

**I33. Clocks across two PCs**

- **Need:** "Developer: how does a following machine read the flying machine's stamps when the two PCs' clocks drift?"
- **For:** developers to mechanism.
- **Status:** built, stages 7 and 16.
- **Sources:** decisions 024, 038; `record/areas/architecture/01-spine.md` ("Times"); `record/areas/flight-model/01-flight-model-sync.md` ("The core's counter in our module"); `src/platform/network/src/clock.rs`, `src/platform/network/src/slewed.rs`.
- **Notes:**
  - Every stamp is whole µs on the sender's `QueryPerformanceCounter`; the heartbeat carries one clock exchange a second, and a receiver keeps the offset from the exchange with the shortest round trip of the last 8, as NTP does.
  - Three home PCs' counters parted by up to 39 ppm, 3.4s a day, so one estimate doesn't hold; the applied offset moves toward the estimate by at most 5ms a second, so a step never jumps a drawn aircraft.
  - Our WASM module keeps an estimate of the core's counter from the stamp each slot write carries, so every routine runs on the core's timeline.
  - Passed over (038): one offset estimated once; FS Copilot's one-way estimates (they can't separate offset from trip time).

**I34. What the aircraft does at a handover**

- **Need:** "Pilot: what happens to the aircraft the moment I take control?"
- **For:** curious pilots to idea; developers to mechanism.
- **Status:** built, stages 16, 14b, and 16c.
- **Sources:** `record/areas/flight-model/01-flight-model-sync.md` (notes, "When each routine runs"); `record/areas/sync/05-units.md` (note on `control_passed`).
- **Notes:**
  - `Follow` ends, the aircraft unfreezes and flies on from the velocities last written, and the old pilot flying's aircraft starts following, easing back without a stop or a jump.
  - Known limits, measured on the 58P: its own autopilot, left engaged, keeps flying while `Follow` holds the aircraft frozen, winds up, and after a handover rolls the aircraft and runs its trim for up to about 9s; the toe brakes follow a curve (73% reads 51%), and a set parking brake shows as full toe brakes.
  - Passed over: turning the autopilot off and on at every handover (the likely fix, untried; the user kept the limit, stage 16c).

### Traffic and ATC audio

**I35. How the traffic host's AI traffic appears in the other sim**

- **Need:** "Pilot: how does my crewmate's AI traffic show up in my sim, and why might it float or look odd?"
- **For:** curious pilots to idea; developers to code.
- **Status:** built, stage 18.
- **Sources:** decision 044; `record/areas/traffic-atc/01-traffic-and-atc.md` (summary, notes, "Known limits"); `src/features/traffic/core/src/host.rs`, `src/features/traffic/core/src/receive.rs`, `src/features/traffic/routines/src/lib.rs`, `src/engines/object-mirror/`.
- **Notes:**
  - The traffic host polls AI aircraft and helicopters within 200km, and ground objects within 1km whose titles an allowlist names (the sim's pushback tugs), twice a second, up to 500 objects.
  - It sends each object's identity once and its state when it changes or every 5s; each other machine creates a frozen copy and the routine `Traffic` draws it every frame 1s behind; a copy with no state for 15s is removed and comes back with its next one.
  - Known limits: frozen copies aren't held to the ground, so other scenery makes them float or sink; Dual Input hides no other traffic source; a copy of an FSLTL 737 shows its flaps retracted, since no variable we read carries them; copies show 0.6s staler than the crew's own aircraft.
  - Why frozen copies written each frame: FS Copilot's measured mechanism, whose prototype injector moved copies more smoothly than BeyondATC moves its own (01-spine); no other alternative is recorded.
  - Names to explain: traffic host, copy, identity.

**I36. How ATC audio reaches the other headset**

- **Need:** "Pilot: how do I hear my crewmate's ATC app, and why might it lag?"
- **For:** curious pilots to idea; developers to mechanism.
- **Status:** built, stages 6 and 18.
- **Sources:** decision 007; `record/areas/traffic-atc/01-traffic-and-atc.md` ("ATC audio", "The buffer"); `record/areas/core/04-core-helper.md` ("Capturing a program", "Playing", "Opus"); `src/features/atc-audio/`, `src/apps/core-helper/`.
- **Notes:**
  - On the ATC host, the Windows helper captures the ATC app by process, found from a list of program names, divides out its Windows mixer level, gates silence, and encodes 20ms Opus frames, about 7KB/s through a relay.
  - Every other machine plays them behind a depth it picks at the start of each transmission, so a lossy or relayed link costs some delay, not dropouts.
  - opus-rs, pure Rust, encodes them, since every libopus binding's build needs CMake; at 5% frames lost ATC stayed understandable.
  - Known limit: a receiving pilot running an ATC app of their own hears two.
  - Passed over (007): the desktop app capturing, as FS Copilot's desktop process does (closing it would stop ATC, and VR pilots fly with it closed).

### Time, sim rate, pause, and Go to

**I37. Pause, sim rate, and time of day**

- **Need:** "Pilot: when one of us pauses or changes the sim rate, why does the other follow, and why isn't the time of day synced?"
- **For:** curious pilots to idea; developers to mechanism.
- **Status:** built, stage 21.
- **Sources:** `record/areas/product/03-v1-scope.md` ("Time, date, sim rate, and pause"); `record/areas/session/02-units.md` ("Rate and pause"); `src/features/rate-and-pause/core/src/lib.rs`, `src/features/rate-and-pause/efb/`.
- **Notes:**
  - Active pause syncs because it stops the sim's clock; any pilot's change reaches every machine, and the EFB app applies it through the toolbar's own `TOOLBAR_SET_ACTIVE_PAUSE`, the one route found.
  - The pilot flying's sim rate reaches every machine, stepped with `K:SIM_RATE_INCR` and `K:SIM_RATE_DECR` since `K:SIM_RATE_SET` does nothing, and another pilot's change is put back.
  - The pause menu isn't synced: it stops the pilot flying's aircraft, and with it the following ones, and the banner says "James has paused".
  - The time of day is compared in the match check, a warning past 10 minutes, rather than synced.
  - Why the time of day isn't synced: the user's call of 2026-10-12, recorded in 03-v1-scope with no further reason (missing).

**I38. Join: getting into the pilot flying's flight from the world map**

- **Need:** "Pilot: how does Join set up my world map and put me at my crewmate's stand?"
- **For:** curious pilots to idea; developers to code.
- **Status:** built, stage 21.
- **Sources:** `record/areas/interface/decisions.md` ("Go to from the EFB app runs through the menu script…", "Join takes a joiner from the world map…"); `record/areas/session/02-units.md` ("Go to", "The menu script", notes); `src/features/go-to/`, `src/sim-package/pages/menu.ts`, `src/sim-package/pages/world-map.ts`.
- **Notes:**
  - The pilot flying's core reads their departure airport and stand from the flight file, and whether an engine runs; the joiner's core asks the menu script to set the world map's airport, stand, aircraft, and livery, or a runway when the engines run, and with Join now to start the flight and press Ready to fly.
  - The menu script runs in the main menu's document, which our copy of BlurPage loads; the EFB's own document can't make the world map's requests.
  - Join is unavailable, with a reason, before the pilot flying loads a flight, without their aircraft, or with no menu script.
  - Passed over: Go to from the main menu's home page (offered only at Free flight's world map).

### Taking control

**I39. Taking control from the button or a bound key**

- **Need:** "Pilot: what happens when I take control, and why does it sometimes refuse?"
- **For:** curious pilots to idea; developers to code.
- **Status:** built, stages 20 and 20b.
- **Sources:** `record/areas/control/01-take-control.md` (notes); `record/areas/interface/decisions.md` ("Take control is a held button under the tabs…"); `src/features/take-control/core/src/lib.rs` (`HOLD`), `src/features/take-control/efb/`.
- **Notes:**
  - The button under the EFB app's tabs, held 0.35s, or a bound key or hardware button, as a press or a 0.35s hold (hold is the default), asks for control.
  - Guards refuse it outside the flight, before preflight ends, and during this pilot's own catch-up or replay; a refusal plays a short cue and says why, such as "You're catching up with James."
  - Each pass plays a cue on both machines and shows "You have control" or "Adam has control"; a pilot flying whose link came back finds "Adam took control while you were disconnected".
  - Passed over: a 1s long press (one number for both the button and the key); no default key (any key we picked may be bound in the sim; this stood).
  - Overlap: the pilots' section's "who's flying" page covers use; this item covers the why.

**I40. Two presses at once, and taking control during a cut**

- **Need:** "Developer: if both pilots press within a few milliseconds, or the link is down, how do the machines agree who flies?"
- **For:** developers to mechanism; curious pilots to idea.
- **Status:** built, stages 9 and 20.
- **Sources:** decisions 036, 037, 039; `record/areas/network/01-between-machines.md` ("Control", "While a link is lost").
- **Notes:**
  - Each press makes a new control value; of two from the same generation, the lower pilot ID wins on every machine, so each plays the cue once or twice but all agree.
  - During a cut the pilot monitoring may take control with the warning that the other's aircraft will jump to theirs on reconnecting; when the link returns, the ex-PF's solo changes not in the new pilot flying's vector clock are dropped, and the ex-PF catches up.
  - A pilot flying who leaves passes control as an ordinary handover and closes only once the other's messages carry it, or after 1s.
  - Passed over (036): the earlier press wins (two machines' clock estimates can order two presses differently); the flying machine decides (can still pick the later press); messages tagged by generation alone (two takers from one generation would be indistinguishable).

**I41. Reading the key without the sim's bindings**

- **Need:** "Developer: why read the take-control key through Windows rather than the sim's own input mapping?"
- **For:** developers to mechanism.
- **Status:** built, stages 6 and 20.
- **Sources:** decision 006; `record/areas/core/04-core-helper.md` ("Raw Input"); `src/apps/core-helper/`.
- **Notes:**
  - The Windows helper reads keys, buttons, and the mouse through Raw Input in sink mode, which sits in nobody's input path, and only while the sim's window is in front; a key is bound by scan code and shown by name.
  - Passed over (006): a shortcut API such as Electron's `globalShortcut` (no release event, and it stops with the optional app); `SimConnect_MapInputEventToClientEvent_EX1` (ruled out by the user as a hack).

### Recordings and replays

**I42. What Dual Input records and what we ask you to send**

- **Need:** "Pilot: what does Dual Input record, where is it, how big does it get, and what's in it?"
- **For:** curious pilots to idea; developers to mechanism.
- **Status:** built, stages 2, 8, and 2b; uploads designed only, after v1.
- **Sources:** `record/areas/recording/01-recording-and-bug-reports.md` (summary, notes, "What each PC keeps", "The home folder's path"); `record/areas/core/01-loop-and-edge.md` ("Logging"); `src/platform/recording/src/lib.rs` (`KEEP`), `src/apps/core/src/recording/writer.rs` (`FLOOR`), `src/apps/core/src/log.rs` (`CAP`).
- **Notes:**
  - Every run of the core records every input it takes, in `recordings\` in the data folder with the run's `log.txt`; the core deletes the oldest runs at its start while all of them pass 1 GB, and a recording stops when the drive has under 1 GB free.
  - A busy flight's recording takes about 42.6 MB an hour; the log stops at 16 MB.
  - We ask for the log first and the recording only when the log isn't enough, and the pilot sends the run's folder by hand; v1 uploads nothing.
  - The log replaces the home folder's path and keeps display names, and the clipboard's read hands up only an invite code.
  - Passed over: a minimal recording mode, and a partial recording that left out high-rate inputs (it caused three bugs in stage 4; CLAUDE.md's example).

**I43. How a replay reproduces a bug**

- **Need:** "Developer: how does one pilot's recording reproduce a bug on our PC?"
- **For:** developers to code. The deep mechanism is I65.
- **Status:** built, stages 2, 3, and 22 (`tools/replay.ts`).
- **Sources:** `record/areas/core/01-loop-and-edge.md` ("Running a replay"); `tools/replay.ts`; `src/apps/core/src/recording/replay.rs`.
- **Notes:**
  - `node tools/replay.ts <file>` fetches the `dualinput-core.exe` that the recording's release shipped and replays on it; a build of the header's commit replays too, with added logging, and warns on another compiler or SDK.
  - The replay starts no edge thread, binds nothing, and compares a hash of every unit's outputs each second, naming the first second that differs.

### Installing and updating

**I44. How installs and updates work, and why updates wait for the sim**

- **Need:** "Pilot: why does an update wait until I close the sim, and why does it need no administrator?"
- **For:** curious pilots to idea; developers to mechanism. The pilots' section covers the steps.
- **Status:** built, stages 15 and 22; the cases that need a second release (deltas through `GithubSource`) and a fresh PC's firewall prompt wait on stage 23.
- **Sources:** `record/areas/install/01-installing-and-updating.md` (summary, notes, "On disk", "Updates", "Our package", "The firewall rule"); `record/areas/build/01-the-build.md` ("What a release holds", "A release"); decision 026; `src/apps/desktop/src/jobs/`.
- **Notes:**
  - Velopack installs Dual Input for the pilot's own account in `%LOCALAPPDATA%\DualInput\current\`, so no update asks for an administrator; the core's data folder sits apart, in `%APPDATA%\DualInput\`, so updates leave it alone, and the uninstall hook deletes it with our Community package and the Run value, while the firewall rule stays.
  - Every program and the Community package carry one version, and pilots on different versions can't fly together, so an update applies only with the sim closed, no session held, and no core running; the EFB app's Install and restart closes the sim, installs, and starts it again.
  - The tray app writes our Community package at its start and each sim close wherever it's missing or of another version, into every packages folder the sim's `UserCfg.opt` names.
  - The firewall rule is added on the first run through one UAC prompt, and the EFB app's header offers Fix while it's missing.
  - Passed over: reasons for Velopack over other installers are in `record/areas/install/log.md` and its results, not read for this inventory.

### Where it all lives in the code

**I45. The repository's map**

- **Need:** "Developer: where do I find the code for the feature I'm reading about?"
- **For:** developers to code; profile authors to idea (`profiles/`).
- **Status:** built.
- **Sources:** `record/areas/architecture/02-code-map.md` ("The units", "The workspace"); `src/` and `tools/` as they stand.
- **Notes:**
  - `src/engines/` (libraries that know nothing of the app), `src/platform/` (the services every feature uses, in the core and outside it), `src/features/<name>/` with up to four parts, `core/`, `routines/`, `panel/`, and `efb/`, `src/apps/` (the three programs), `src/sim-package/` (the WASM module, its list of routines, the pages, the banner's panel, and the stock files), `src/packages/` (the kit `ui` and `crew`), `src/backend/`, `src/relays/`, and `src/docs-site/`; `profiles/` and `tools/` at the root.
  - v1's features: state-sync, pointer-sync, flight-model, avatars, traffic, atc-audio, take-control, rate-and-pause, go-to; `src/apps/core/src/main.rs` lists them in registration order.
  - The code map's features table is out of date for several features' parts; pages take the folders as they are (disagreement list).
  - Diagram: the tier picture from 02-code-map, redrawn from the tree.

---

## Part 3: The architecture

### The core's one loop

**I46. One thread, one queue, every input stamped**

- **Need:** "Developer: why does the core run every feature on one thread from one recorded queue instead of async tasks or actors?"
- **For:** developers to code.
- **Status:** built, stages 2 and 2b.
- **Sources:** `record/areas/architecture/02-code-map.md` ("One loop"); `record/areas/core/01-loop-and-edge.md` ("Threads", "The queue", "Inputs"); `record/areas/architecture/log.md` (2026-10-14 entry on sans-I/O cores, LMAX, and TigerBeetle); decision 027; `src/apps/core/src/queue.rs`, `src/apps/core/src/run.rs`, `src/platform/kernel/src/run.rs`.
- **Notes:**
  - One thread owns every unit's state and handles one input at a time; edge threads (the SimConnect thread, tokio's two workers for sockets, iroh, HTTPS, and the helper's pipe, the timer thread, and tokio's blocking pool for jobs) do the waiting and push inputs.
  - `push` stamps each input with `QueryPerformanceCounter` under the queue's lock, so stamps rise in the order the loop takes inputs; an input is its source and its unparsed bytes, parsed on the loop, so a run and its replay take one path.
  - Handlers are synchronous and read no clock, draw no random number, do no I/O, and iterate no `HashMap`; Clippy's `disallowed_methods` and `iter_over_hash_type` enforce it in the loop's crates.
  - Costs: a many-step flow such as catch-up is a state machine written out; a slow handler delays every input behind it; a replay needs the same build.
  - Passed over: actors on tokio, one per feature (the order between features would be the scheduler's, so a replay would need every delivery recorded); simulation runtimes (they replay a seeded world, not a pilot's run); a channel instead of the locked queue (a stamp and a send are two steps, the bug FS Copilot's review found as "R15").
  - Diagram: the code map's "one loop" picture.

**I47. Timers, jobs, and random IDs that replay**

- **Need:** "Developer: if handlers can't read the clock or wait, how do timeouts, file reads, and random IDs work?"
- **For:** developers to code.
- **Status:** built, stages 2 and 8.
- **Sources:** `record/areas/core/01-loop-and-edge.md` ("Timers, jobs, and IDs"); `src/platform/kernel/src/run.rs`.
- **Notes:**
  - A timer is an output whose firing comes back as an input, and slow work, such as fetching a profile or reading an aircraft's model, leaves as a job whose result comes back as an input; each handler checks that what it started still holds.
  - Every handle comes from one counter, and every random ID from one ChaCha20 generator seeded by 256 bits the edge puts in the core's first input, so a replay draws the same ones.
  - The map check keeps `getrandom` and every crate on its I/O list out of the loop's crates.
  - The timer thread waits on a high-resolution waitable timer, since tokio's sleep woke up to 16.9ms late and the timer at most 1.46ms.

**I48. A panic, and the core's math**

- **Need:** "Developer: what happens when a handler panics, and why does the core turn off FMA3?"
- **For:** developers to mechanism.
- **Status:** built, stages 2 and 15.
- **Sources:** `record/areas/core/01-loop-and-edge.md` ("A panic", "The core's math"); decision 041; `src/apps/core/src/panic.rs`.
- **Notes:**
  - A release build aborts on a panic; the hook logs the input and the unit, flushes the recording, the tray app restarts the core, and the pilot comes back as a late joiner, while a replay reproduces the panic at the same input.
  - Rust's `f64` math and QuickJS-ng's `Math` call the C runtime, whose results changed with its FMA3 switch and its version, so the core links the C runtime statically and turns FMA3 off before any thread starts.
  - Passed over: catching a feature's panic and turning that feature off (a session half working, such as a following machine flying on its own).
  - Open: whether two CPUs give the same bits with FMA3 off is unverified (02-code-map, "Left open").

**I49. Budgets and the loop's stats**

- **Need:** "Developer: how fast must a handler be, and how do I see whether the loop kept up?"
- **For:** developers to mechanism.
- **Status:** built.
- **Sources:** `record/areas/architecture/02-code-map.md` ("Budgets"); `record/areas/core/01-loop-and-edge.md` ("Logging", "Budgets"); `src/apps/core/src/loop_stats.rs`.
- **Notes:**
  - The queue stays under one sim frame at p99, 11.2ms at 89 updates a second; a handler takes at most 1ms, apart from calls into QuickJS-ng; the loop is busy under 20% of a core.
  - Once a minute the log has the loop's stats: inputs handled, share busy, queue waits at p50, p99, p99.9, and the slowest input.

### Engines, platform, and features

**I50. The three tiers and the deletion test**

- **Need:** "Developer: what's the difference between an engine, the platform, and a feature, and what may each depend on?"
- **For:** developers to code; profile authors to idea.
- **Status:** built.
- **Sources:** `record/areas/architecture/02-code-map.md` ("Tiers", "The units", "The registry and moments"); `record/areas/architecture/decisions.md` ("Dual Input's code is a platform, engines, and features…", "A feature reaches other features only through the platform…"); `tools/map-check.ts`.
- **Notes:**
  - An engine knows nothing of the app and builds and runs outside the core, so the IDE (Later) can link it; the platform is the services every feature uses; a feature is one thing a pilot gets.
  - Three tests stand in for a definition: deleting a feature's folder leaves everything else building and passing; an engine runs outside the core; CI checks every crate's and TypeScript folder's dependencies against the map.
  - Features reach each other only through moments the platform raises, a feature never raises one of its own, and a feature that can block a request registers a guard.
  - The platform is called the platform, not the host, because "the host" names the pilot who starts a session.
  - Diagram: tiers with arrows pointing down.

**I51. What a feature registers**

- **Need:** "Developer: how does a feature plug in, and what can it register?"
- **For:** developers to code.
- **Status:** built.
- **Sources:** `record/areas/architecture/02-code-map.md` ("What a feature registers", "What a handler sees and does", "Guards"); `record/areas/core/01-loop-and-edge.md` ("The kernel's interface"); `src/platform/kernel/src/registry.rs`; any feature's `core/src/lib.rs`, such as `src/features/take-control/core/src/lib.rs`.
- **Notes:**
  - One `register` function per feature, called from `src/apps/core/src/main.rs` in order after the platform's crates.
  - Hooks: moments, session keys, channels, cockpit stream kinds, catch-up steps, guards, client slices and commands, settings, notifications, match-check items, and the helper's bindings, captures, and sounds.
  - A handler gets its own state, a read-only view of every other unit's, and an outbox; it asks the platform rather than changing its state.
  - After every input the kernel runs each request's guards as this pilot would make it, so the take-control button says why not before it's pressed.
  - Names to explain: unit, moment, request, guard, slice, outbox.

### Messages and versions

**I52. One message crate, many encodings**

- **Need:** "Developer: where is every message defined, and how do the TypeScript pages get matching types?"
- **For:** developers to code.
- **Status:** built, stage 1 on.
- **Sources:** decision 025; `record/areas/architecture/01-spine.md` ("Messages and their types"); `src/engines/messages/`, `src/engines/messages/ts/`.
- **Notes:**
  - One Rust crate defines every message: JSON over the WebSockets, typed for TypeScript by ts-rs with 64-bit integers as `number`; fixed-width structs in the data slots, their layout asserted for x86_64 and wasm32; postcard between cores and on the helper's pipe.
  - IDs cross as text where JSON reads them, since a JavaScript number is exact only to 2^53 and Coherent GT lacks `BigInt`.
  - Passed over (025): types written by hand (two definitions drift, as fsc-editor's did); specta (two opt-ins, release candidate); typeshare (can't express an internally tagged enum); ts-rs on its defaults (`bigint` failed every time-carrying message). (035) MessagePack, bitcode, and wincode against postcard (larger, or no stable format, or no serde).

**I53. One version and the message crate's hash**

- **Need:** "Developer: what stops two builds that speak different messages from talking, and what does a pilot see?"
- **For:** developers to code; curious pilots to idea ("Add-on version mismatch").
- **Status:** built.
- **Sources:** decision 026; `record/areas/build/01-the-build.md` ("The message crate's hash", "Each component's version and hash"); `src/engines/messages/build.rs`, `src/engines/messages/ts/stamp.ts`.
- **Notes:**
  - Every program and the package carry one version written from the root `Cargo.toml`, and a hash of the message crate, SHA-256 over its source and the locked versions of what it depends on.
  - Between pilots, the backend and each first message refuse a different version or hash; on one PC the core logs a page that differs and goes on talking to it, the EFB app shows "Add-on version mismatch", and the WASM module runs no routine from a feed of another build.
  - Passed over (026): a version per component (drifts, as fsc-editor's did); one version and no hash (two development builds with different messages would pass); pilots on different versions flying together (v1's scope rules it out).

**I54. IDs and time**

- **Need:** "Developer: how are sessions, pilots, and moments named across machines and restarts?"
- **For:** developers to mechanism.
- **Status:** built.
- **Sources:** decisions 022, 023, 024; `record/areas/architecture/01-spine.md` ("IDs", "The session file, and a core that restarts", "Times").
- **Notes:**
  - Sessions and pilots are random version 4 UUIDs; a pilot keeps their ID through a core restart, and the core counts its restarts in the session file, flushed before any link opens, so others can tell a restarted core from one back from an outage.
  - Stamps are whole µs on the sender's monotonic counter, taken when a value is read, not when it arrives.
  - Passed over (022): 64 random bits (1 in 370,000 chance of a collision over 10 million sessions). (023): a restarted core as a new peer, as FS Copilot did (events applied twice, history lost); saving every message's number (a disk write before every send). (024): wall-clock or frame-count stamps; stamping on arrival (carried network jitter into drawn paths).

### Talking to the sim

**I55. The sim seam at SimConnect's own calls**

- **Need:** "Developer: where does the core's code meet the sim, and why can the bench and a replay take the sim's place?"
- **For:** developers to code.
- **Status:** built, stages 3 and 4.
- **Sources:** `record/areas/architecture/02-code-map.md` ("The sim seam", "Why the seam sits at SimConnect's calls"); `record/areas/core/03-sim-seam-and-wasm-module.md` ("The edge", "The sim client"); `record/areas/build/02-testing.md` ("The stand-in sim"); `src/engines/sim-edge/`, `src/engines/sim-client/`, `src/engines/stand-in-sim/`, `src/platform/sim-service/`.
- **Notes:**
  - One edge thread holds every SimConnect connection, makes each call through the SDK's `SimConnect.dll`, and hands up each message, open, loss, and change in the sim's process, copied whole; everything that makes sense of them runs on the loop.
  - So a stand-in sim takes the edge's place on the bench, and a replay feeds the recorded inputs, and nothing above the seam changes.
  - Passed over, from earlier sim layers: fsc-editor's positional reads shifted values after one bad entry, and its replay ran a path of its own beside the live one, so a bug shipped that captured values and showed none; FS Copilot's sim client never saw an exception, and its bench couldn't run with the sim open.
  - Cost: a stand-in that answers each kind of call our code makes.
  - Diagram: the code map's seam picture.

**I56. A SimConnect connection for each feature, and sim awareness**

- **Need:** "Developer: why does each feature get its own SimConnect connection, and how does the core know whether the sim is loading, at the menu, or flying?"
- **For:** developers to code.
- **Status:** built, stages 4 and 22b.
- **Sources:** `record/areas/architecture/02-code-map.md` ("A connection for each feature, for each load", "What the platform keeps", notes); `record/areas/core/03-sim-seam-and-wasm-module.md` ("Sim awareness", "A crash and a close"); `src/engines/sim-awareness/`.
- **Notes:**
  - The platform holds one connection from the sim's start; a feature's opens at its first call, and closing it takes its definitions, AI objects, and masks with it, so a feature's teardown needs no list.
  - Since 2026-11-21, only features that mark their sim work as ending with the profile, state sync and avatars, have their connections closed at an unload, so a test session's reload leaves flight-model sync running.
  - Sim awareness is an engine that turns signals into six stages and the sim service raises one `SimChanged` per change, however many `AircraftLoaded` messages a load sends; a process that ends with no quit message counts as a crash.
  - Cost: the sim's order between two connections' messages is lost; no feature needs it.

**I57. Work in the sim: routines and panel modules**

- **Need:** "Developer: how does a feature run code inside the sim's frame or in a cockpit panel, and what keeps it safe?"
- **For:** developers to code; profile authors to mechanism.
- **Status:** built, stages 4, 5, 16b, and 19.
- **Sources:** `record/areas/architecture/02-code-map.md` ("Work in the sim", "Routines in our WASM module", "What a routine can ask for", "Modules in the panel bridge", "What the bridge owns", "Names the sim shares"); decisions 005, 011, 020; `src/platform/routine-host/`, `src/sim-package/routines/src/lib.rs`, `src/platform/panel-bridge/`, `src/sim-package/stock/VCockpit.js`.
- **Notes:**
  - A routine is a small crate of its feature's, compiled into the module's one binary; it never calls the sim but asks the routine host each frame for wants: read or write named variables, freeze the aircraft, send events with values, report, fire an `H:` event, read the camera.
  - v1's routines: `Hold` and `Camera` (the platform's), `Lead` and `Follow`, `Figure`, `Traffic`, and `NamedEvents`.
  - The freeze is the one want that outlasts the frame, so it's the one the routine host undoes; each routine's crate denies Clippy's panic lints, since one routine's error would stop every routine.
  - Our `VCockpit.js` is the sim's file plus a few guarded lines that load the bridge, which loads each panel module from its own file and runs its `start` and `stop` in a `try`; the bridge owns only what can block input: locks, later wrappers, and `window.DUALINPUT_BRIDGE_UNLOCK()`.
  - Every name the sim shares is `DUALINPUT_<KIND>_<NAME>`, since every package shares those namespaces.
  - Overlap: Contributing covers Coherent GT's limits and the check (decisions 030, 031).

### The network

**I58. Links, connections, and the first message**

- **Need:** "Developer: how does the network crate decide everything on the loop while iroh runs at the edge?"
- **For:** developers to code.
- **Status:** built, stage 7.
- **Sources:** `record/areas/network/02-units.md` (summary, notes, "The network crate", "The transport"); decision 032; `src/platform/network/src/links.rs`, `src/engines/transport/src/lib.rs`.
- **Notes:**
  - The network crate makes every decision, each link's state and timers, every dial and close, which connection stays, what goes on which channel, so a replay reproduces them; the transport keeps only what turns on real time and bytes.
  - Of two connections between a pair, a higher restart count wins, then the one the lower endpoint ID dialed, then the newer; each side applies it from what it holds itself.
  - Each connection's first message carries the version, the hash, the invite code, and every session key, and nothing else applies until it passes.
  - A core keys what it knows of a sender by pilot ID and restart count, never by connection.
  - Passed over (032): settling by who is pilot flying (both sides count themselves so after a takeover during a cut); settling by listing held connections (each side could close the other's); an endpoint key that outlives a session (the backend and relays could link every session a pilot joins).

**I59. Channels and how each travels**

- **Need:** "Developer: why do the cockpit, the flight model, and ATC audio travel differently?"
- **For:** developers to code.
- **Status:** built, stages 7 and 13.
- **Sources:** decision 035; `record/areas/network/01-between-machines.md` ("Channels", "Sending", note at top); `src/engines/messages/src/net.rs`.
- **Notes:**
  - The cockpit stream is the one replayed log; session keys and traffic's identities carry each key's newest value, whole on every new connection; the flight model, avatars, traffic's states, ATC audio, the heartbeat, and the cockpit stream's clocks ride one-off packets.
  - The transport keeps only the newest packet of each channel and key, and hands them to QUIC in a fixed order: heartbeat, flight model, ATC audio, avatars, traffic, then the clocks; a traffic batch stays under 1,162 bytes, QUIC's starting packet size.
  - Through a relay, every channel shares TCP's lateness, streams and packets alike.
  - Passed over (035): replaying every channel that must arrive; streams that depend on each other's order; the yoke and rudder on the cockpit stream (they'd flood it); handing every packet to QUIC as made (a traffic batch could push out a flight sample); a batch sized to the discovered path.
  - Origin: FS Copilot's fork found every cockpit update waiting behind about 130 traffic identities on its one ordered channel.

**I60. The backend and the relay, as code**

- **Need:** "Developer: what runs on our servers, and what could a group run themselves?"
- **For:** developers to code.
- **Status:** built, stages 7 and 22.
- **Sources:** decisions 033, 034; `record/areas/network/02-units.md` ("The backend", "The relays", notes); `src/backend/`, `src/relays/`.
- **Notes:**
  - The backend is a Cloudflare Worker on D1 with four requests under `/v1/` (sessions, lookup, members, leave), each a core makes about itself signed by its endpoint key, and an hourly cleanup.
  - The relay is `iroh-relay` unmodified; each release carries the default relay list, compiled from `src/relays/relays.toml`, and a setting overrides it, so a group can point Dual Input at relays of its own.
  - Tokens live in a private repository, since this one is public; a relay lists the old and new token until the old release is out of use.

### Order and catch-up

**I61. The cockpit stream: one causal order**

- **Need:** "Developer: how does every machine apply cockpit changes in an order they all agree on?"
- **For:** developers to code.
- **Status:** built, stage 13.
- **Sources:** decision 042; `record/areas/sync/02-live-sync.md` ("One stream, in causal order"); `record/areas/sync/04-order-and-recovery.md` ("The cockpit stream"); `record/areas/sync/05-units.md` ("The cockpit stream"); `src/platform/cockpit-stream/src/lib.rs`, `src/platform/cockpit-stream/src/order.rs` (`GAP_CAP`).
- **Notes:**
  - Each message carries a vector clock with a counter per pilot ID and restart count, named in full; a receiver holds a message until everything it depended on has applied, and its clock is its one record of what it applied, which it acknowledges once a second.
  - A message counts as applied once its write is made, its event fired, or its press played through its release, and a skipped message counts as applied too.
  - Each state entry's newest value goes at most 20 times a second; every message waits only what's left of the gap its sender left, capped at 2s.
  - Passed over (042): counting a message at hand-over, as FS Copilot's acknowledgment did (the next event could land before its click); a separate count of applied messages (a late joiner's queue applied again); entries and pilots named by index (27 bytes against 84, but an encoding that depends on what the receiver holds); every change as it happens (a jittering axis could send 360 messages a second).
  - Diagram: the page-key-then-press example (A, B, C).

**I62. Replay after a cut, late join after a crash**

- **Need:** "Developer: why does a cut link come back by replay but a crashed sim or core by catch-up?"
- **For:** developers to mechanism.
- **Status:** built, stage 13.
- **Sources:** decisions 037, 039, 041; `record/areas/sync/04-order-and-recovery.md` ("What comes back after what", "The replay", "A change of control").
- **Notes:**
  - Each core keeps every sender's applied cockpit messages until every member has acknowledged them, for up to 30 minutes, and sends the other what it lacks on reconnecting.
  - A replay keeps the sender's spacing, capped at 2s a gap, and of each run of pilot-flying changes with only pilot-flying changes between them applies only the last, in its place.
  - A cockpit whose sim kept running still holds its pages and FMS, so a replay finishes it; a sim that closed lost them, so a catch-up of state is all that can be done.
  - At a change of control, messages the old pilot flying made that the new one's vector clock doesn't include are dropped, and the ex-PF catches up from the new pilot flying.
  - Passed over (039): every change at full spacing (a throttle's every movement replayed with its gap); state entries at their newest value (a lever would hold a later value at an earlier event, such as the mixture behind a starter press); the panel pacing presses itself.

**I63. Catch-up's order and its end**

- **Need:** "Developer: in what order does catch-up write, and when is a catch-up done?"
- **For:** developers to code; profile authors to mechanism (interlocks).
- **Status:** built, stages 13, 14, and 14c.
- **Sources:** decisions 040, 048; `record/areas/sync/03-catch-up.md` ("Choosing the order", "While catch-up runs", "Settling after a load"); `record/areas/sync/05-units.md` ("Catch-up's order", "Catch-up", notes); `src/engines/sync-engine/src/state.rs` (`first_took`, `HISTORY`).
- **Notes:**
  - The catching-up machine asks for its catch-up; the flying machine gives each entry's value and stamp in the order its cockpit first took each of those values, those held before the session first, which each machine keeps in memory, up to 16 values per entry.
  - Catch-up ends once its last write is made and the aircraft has settled, whichever is later; a write still waiting on a first reading 1.5s in counts as made and is flagged.
  - While it runs, this pilot's own changes are put back and not sent, and control can't pass to them.
  - Passed over (040): the order the pilot flying last changed each entry (a battery cycled after the APU master would be written after it, and an interlocked APU stays off); ending when the aircraft has settled (a settled aircraft would end before its writes landed).

### The sandbox

**I64. How a profile's JavaScript runs safely and replayably**

- **Need:** "Profile author: what can my write functions do, and what happens if one loops forever?" and "Developer: why QuickJS-ng?"
- **For:** profile authors to mechanism; developers to code.
- **Status:** built, stage 12; plugins' runtime designed only.
- **Sources:** decisions 018, 046, 047; `record/areas/plugins/01-plugins.md` ("The sandbox"); `record/areas/architecture/02-code-map.md` ("One loop"); `src/engines/sandbox/`, `src/engines/profile-engine/javascript/sandbox.json`.
- **Notes:**
  - Write functions run in QuickJS-ng through rquickjs 0.14.0, in a runtime of the profile's own, capped at 64 MB, with each call stopped after a fixed count of QuickJS-ng's interrupt checks, about 100ms on our development machine, and each value at 4 KB.
  - The context has no `Date`, `Performance`, `Math.random`, or `queueMicrotask`, deletes the promise globals, and pins the stack's top at each call, so a replay repeats every call exactly.
  - A write function at a limit fails that write, and its entry stops syncing on that machine for the rest of the load, since one stuck call holds every input behind it.
  - Level 1's declarations type a write function by exactly the globals the sandbox defines, so naming what it lacks fails the type check.
  - Passed over (018, 046): V8 (its process died on an endless allocation unless TurboFan was off, and its heap limit missed ArrayBuffers); Node's `vm` (no memory limit). (047): 100ms by the clock (a busy PC could stop a healthy call, and the replay needs the stop recorded).

### Recordings and the build

**I65. What a recording holds, and finding the second it diverged**

- **Need:** "Developer: what exactly is in a recording, and how does a replay find where it went wrong?"
- **For:** developers to code.
- **Status:** built, stages 2, 8, and 2b.
- **Sources:** `record/areas/core/01-loop-and-edge.md` ("What a recording holds", "Running a replay"); `record/areas/recording/01-recording-and-bug-reports.md` ("Why it records every input", "The files"); `src/engines/recording-format/`, `src/apps/core/src/recording/`.
- **Notes:**
  - A header names the build: commit, a hash of any uncommitted diff, profile, `rustc`, MSVC, the Windows SDK, the MSFS SDK, and the CPU and whether it has FMA3.
  - Then every input before the loop handles it, and a checkpoint once a second: the first 8 bytes of a running SHA-256 over every unit's outputs, so a replay names the first second that differs.
  - All in one zstd frame for the run, flushed each second; a killed core loses at most its last second.
  - Passed over: recording only some features' inputs (three bugs in stage 4's sim service); a hash such as xxh3 or `DefaultHasher` (must match across Rust releases; SHA-256 already in the build).

**I66. One repository, one release**

- **Need:** "Developer: how does one repository build the core, the WASM module, the pages, and the backend, and ship them as one release?"
- **For:** developers to mechanism; procedure belongs to Contributing.
- **Status:** built, stages 1, 15, and 22.
- **Sources:** `record/areas/architecture/02-code-map.md` ("The workspace", "Building every target", "CI"); `record/areas/build/01-the-build.md` (summary, "What a release holds", "Our package", "A release"); decisions 018, 030, 031.
- **Notes:**
  - One Cargo workspace builds every Rust crate, the WASM module through cargo-msfs against the SDK version `msfs-sdk.txt` names; the tray app is a Cargo workspace of its own; one npm lockfile covers the TypeScript.
  - Every x86_64 program links the C runtime statically through one line of Cargo config, for the math (I48).
  - A release is merging the release pull request; once CI passes on that commit, a job that can't write builds and packs it, and a job that can uploads it as a draft, checks it, and publishes it.
  - The release folder holds the three programs, the SDK's `SimConnect.dll` with the three C runtime DLLs it imports, and our package.
  - Overlap: Contributing's build and release pages own the steps.

**I67. Testing without a second sim**

- **Need:** "Developer: how is a two-pilot product tested on one PC with one sim?"
- **For:** developers to mechanism; Contributing owns running it (open question 8).
- **Status:** built, stage 3 on.
- **Sources:** `record/areas/build/02-testing.md` (summary, "The four levels", "The stand-in sim", "Dropped"); `tools/bench/`, `src/engines/stand-in-sim/`.
- **Notes:**
  - Four levels: unit tests, the bench (two or three real cores on one PC, each on a stand-in sim, with fake pages, a stand-in helper, and local relays, backend, and profiles' site), our own MSFS with a bench core as the second pilot, and friends on two PCs.
  - The bench reaches a core only where a pilot's surroundings do, and runs only builds it made from the tree under test.
  - Passed over: a second MSFS with its own Dual Input in a virtual machine on the same PC (02-testing, "Dropped": a bench core on a stand-in plays the second pilot, and friends bring two real sims).

---

## Needs the decisions entry doesn't name

These four came up from the sources; each has an item above or is listed here for the outline to place.

**I68. What leaves the PC**

- **Need:** "Pilot: what does Dual Input send off my PC, and to whom?"
- **For:** curious pilots to idea; developers to code.
- **Status:** built.
- **Sources:** decision 034; `record/areas/network/02-units.md` (backend rows); `record/areas/recording/01-recording-and-bug-reports.md` ("The home folder's path", "The clipboard"); `src/backend/src/index.ts`.
- **Notes:**
  - To the backend while in a session: the session's ID, invite code, version, relay list, and each member's pilot ID, display name, and endpoint ID; rows go on leave or after 30 minutes without renewal.
  - To the crewmate: the session over a QUIC connection, which TLS 1.3 encrypts end to end, directly or through our relay (`record/areas/network/01-between-machines.md`, "Encryption"); that the relay sees only encrypted packets follows from QUIC, and no source states it outright.
  - Recordings and logs stay on the PC until the pilot sends one by hand; the profiles' site and GitHub serve downloads.
  - No telemetry in v1 (the spine lists it as a later backend use).

**I69. What v1 leaves room for**

- **Need:** "Developer: which parts are groundwork for features v1 doesn't ship, so I don't remove them as unused?"
- **For:** developers to mechanism.
- **Status:** designed only for the later features; the groundwork is built.
- **Sources:** `record/areas/product/04-room-for-later.md` (summary); CLAUDE.md ("Weigh every mechanism…": groundwork a later feature needs isn't cut).
- **Notes:**
  - v1 "gives up features, never design": channels that declare how they travel, catch-up as a pipeline of steps, hosts in the sim that load modules by name, one table of roles, members of a kind (passengers later), one protocol for every client, a profile format with levels, a recording of every input, a core that starts with every sim run and takes a masking group.
  - Later picks named in the sources: the input layer (soft takeover, mixed controls), voice phrases, plugins, the IDE, bug-report uploads, passengers.

**I70. Interplay with other add-ons**

- **Need:** "Pilot: can Dual Input clash with other add-ons, and does it change my aircraft?"
- **For:** curious pilots and profile authors to idea; developers to mechanism.
- **Status:** built.
- **Sources:** decision 001; `record/areas/install/01-installing-and-updating.md` ("How package trouble shows"); `record/areas/build/01-the-build.md` ("The sim's stock files", "Our package"); `record/areas/architecture/02-code-map.md` ("Names the sim shares").
- **Notes:**
  - Another package's `VCockpit.js` can override ours, which shows as the notification that no cockpit panel connected; the core searches no other package for it and turns no package off.
  - Our `VCockpit.js` and BlurPage copy start from the sim's stock files kept in the tree, and a build on a PC with the sim compares them, so a sim update that changes them shows.
  - Dual Input never changes another developer's package or ships their files.

**I71. The names a pilot sees for the parts**

- **Need:** "Pilot: the EFB app says 'Dual Input service' and the tray says 'Windows helper', so which programs are those?"
- **For:** curious pilots to idea.
- **Status:** built.
- **Sources:** `docs/glossary.yaml`; the name table at the top of this file.
- **Notes:** each Inside page that names a part by its code name for developers needs the app's name first, or a `<Term>` that maps them (open question 3).

**I72. A walk through the architecture**

- **Need:** "Developer: I'm new to the code; in what order should I read the architecture?"
- **For:** developers.
- **Status:** the decisions entry names this page; nothing to build in code.
- **Sources:** `record/areas/docs/decisions.md` ("Inside Dual Input goes from the parts…").
- **Notes:** a path through I46 to I67 in the order given, each with one line on what it answers; the frameworks research found developers first build an overall picture, then look for details.

---

## Record and code disagree

Pages follow the code; each line gives the record's claim, then the code.

1. **The tray app and the core:** `record/areas/architecture/01-spine.md` ("Communication" table, "The desktop app and the core") and decisions 014 and 016 have the desktop app hold a WebSocket to the core while its window is open and edit settings by command; `src/apps/desktop/src/jobs/core.rs` reads the port file only to find, wait on, start, and Quit the core, and settings are edited in the EFB app.
2. **A direct link that doesn't end at the core:** decision 008 has every link end at the core, with no amendment; `src/apps/desktop/src/port.rs`, `src/engines/messages/src/desktop.rs` (`DESKTOP_PORT` 47914), and `src/platform/efb-shell/src/desktop-link.ts` link the EFB app to the tray app directly, as `record/areas/interface/decisions.md` records.
3. **The core starting the tray app:** `record/areas/architecture/01-spine.md` ("The desktop app and the core") has the core start the desktop app's program from the EFB app's button; no code in `src/apps/core` or `src/platform/clients` starts `dualinput-desktop.exe` (stage 11b took it out).
4. **When the tray app wants a core:** decision 002 and `record/areas/install/01-installing-and-updating.md` ("The sim and the core", "One program from login" bodies) count an open window; `src/apps/desktop/src/jobs/keeper.rs` wants one only while the sim runs or a session file exists.
5. **The watcher:** decisions 002, 003, 008, 010, 014, 015, 016, 017, 018, 026, and 041 name a watcher program; there is none, the tray app does its jobs, and the BlurPage copy ships in our package (`src/sim-package/stock/`) rather than being made by a watcher (decision 003).
6. **The helper's keepalive:** decisions 010 and 019 have the helper message the core every 2s and the core restart it after 8s of silence; `src/platform/core-helper-service/src/life.rs` restarts it 2s after it exits and sends no `Alive`, as 04-core-helper's note says.
7. **The control slot:** decisions 005 and 017 have the core write one control slot every 200ms with the session's state; the code has a slot per routine with a header (`src/engines/messages/src/module.rs`, `src/platform/routine-host/`), and the module never learns the session's state.
8. **State sync's routine:** `record/areas/architecture/02-code-map.md` (body sketch and "Names the sim shares", `DUALINPUT_ROUTINE_H_EVENTS`) and `record/areas/architecture/01-spine.md` (`HEvents` through `fsEventsHEventCall`); the code has `NamedEvents`, `DUALINPUT_ROUTINE_NAMED_EVENTS`, firing as calculator code (`src/engines/messages/src/state_sync.rs`), and the list in `src/sim-package/routines/src/lib.rs` also holds `Camera`, which the body omits.
9. **Features' parts:** the features table in `record/areas/architecture/02-code-map.md` gives go-to "core, desktop", take-control "core, efb, desktop", and state-sync, traffic, and atc-audio "apps"; `src/features/` has go-to `core, efb`, take-control `core, efb`, and `efb` parts for the other three; `src/sim-package/panel/` (the banner's in-game panel) is missing from the code map's workspace picture.
10. **Relays:** `record/areas/network/01-between-machines.md` ("Who does what"), the summary of `record/areas/network/02-units.md`, and decision 033 ("at least two regions") give New York and Frankfurt; `src/relays/relays.toml` lists `fra` alone, as 02-units' note of 2026-11-20 says.
11. **One traffic and ATC switch:** decision 044, the body of `record/areas/session/01-roles-and-members.md`, and `record/areas/architecture/02-code-map.md` ("The traffic and ATC switch") give one switch and one host for both; the code has separate roles and switches, with `session.share` claiming one role's key (`src/platform/session/src/slice.rs`).
12. **A stale traffic copy's identity:** decisions 035 and 044 have it forgotten after 15s; `src/features/traffic/core/src/receive.rs` (`STALE`) keeps it, as `record/areas/session/01-roles-and-members.md` says.
13. **Where catch-up's order comes from:** decisions 040 and 041 read it from the flying machine's recording, and name a recording "minimal mode"; `src/engines/sync-engine/src/state.rs` keeps it in memory (up to 16 values per entry), as 05-units says, and no minimal recording mode exists.
14. **Take-control's binding:** the body of `record/areas/control/01-take-control.md` binds in the desktop app with a long press off at first and held 1s; `src/features/take-control/core/src/lib.rs` defaults to a hold of 0.35s, bound in the EFB app's Settings tab, as its notes say.
15. **Opening the banner:** decision 012 opens the banner when the core says there's something to show, and closes it after; `src/platform/efb-shell/src/frame.tsx` (`useBannerPanel`) keeps it open through each of the pilot's flights in a session, as 01-spine says.
16. **The menu's world map page:** a note in `record/areas/core/03-sim-seam-and-wasm-module.md` says `src/sim-package/pages/menu.ts` doesn't report the world map yet; it does (`menu.ts`, the `FreeFlightPage` check).
17. **Bodies overturned by their notes:** `record/areas/architecture/01-spine.md`, `02-code-map.md`, `record/areas/control/01-take-control.md`, `record/areas/session/01-roles-and-members.md` and `02-units.md`, `record/areas/install/01-installing-and-updating.md`, and `record/areas/traffic-atc/01-traffic-and-atc.md` each carry notes that overturn parts of their body; a page writer reading a body without its notes gets the old design.

## Left out

- Probe IDs, probe-by-probe measurements, and their dates (p01 to p40): readers need the finding a choice rests on, not the trail.
- Stage-by-stage build history, bench pass counts, and code-review findings: they say when, not why.
- The record's own process: architecture plan nodes, tentative versus numbered decisions, "where answers go", stage maps.
- Cases for the bench and budget-measurement runs, apart from the few numbers a pilot notices (400ms, 1s, 0.35s, 30s, 30 minutes).
- SimConnect plumbing below a feature's view: exception tagging by `SimConnect_GetLastSentPacketID`, group-clearing rules, packet layouts.
- The map check's list of I/O crates and Clippy lint names, beyond saying the rules exist: Contributing's.
- Coherent GT's measured limits and the check's rules: Contributing's ("rules a newcomer can't guess").
- FS Copilot and fsc-editor file and function names: keep only "an earlier approach did X, which failed Y" where it explains a choice (open question 5).
- The 58P's gauge internals (KR87A, KAS297B, the tablet's failure rows): profile authors' section, if anywhere.
- The figure's look tuning and the viewer tool, and the avatar drawing process: internal tooling; the memory keeps the drawing method off the record.
- The CommBus research on the A220's bus and the bus bridge, the voice phrases' recognizer research, and plugins' unbuilt API: after v1.
- Relay tokens, droplets, DNS, and deploy keys: operations, not documentation, and partly private.
- The docs' own research notes in `record/areas/docs/results/`: they shaped the guide, not the product.
- Anything from the private studies or decompiled code, and any license or EULA position.
- Superseded designs (the watcher, the control slot, partial recording, one traffic and ATC switch) except as one-line "passed over" entries.

## Open questions

1. **Superseded numbered decisions:** decisions 002, 003, 005, 008, 010, 012, 014 to 017, 035, 040, 041, and 044 describe mechanisms the code no longer has, with no reversal note; should pages cite them for "what we passed over" with the change explained, and should the record gain amendment notes first, outside 22e?
2. **"The pointer" and "displays":** the decisions entry lists "switches, knobs, and displays" and "the pointer, the figures, traffic, and ATC audio" as subjects; is "the pointer" pointer sync's presses on displays, or the figure's hand, and do displays' presses go with switches or with the pointer?
3. **Which names pages use:** do developer-depth passages use the code's names (core, core helper, desktop app) once a page has given the apps' names (Dual Input service, Windows helper, tray app), and should the glossary map the last two to their code names as it does the core?
4. **Two needs the entry doesn't name:** what happens in the cockpit when Dual Input stops (I11) and what leaves the PC (I68); pages of their own, or folded into the parts' page and the network's?
5. **Naming FS Copilot and YourControls:** many reasons are "FS Copilot did X, which failed Y"; may Inside pages name it, in the diplomatic tone the profile authors' section takes, or should they say "an earlier approach"?
6. **Room for later:** should pages describe designed-but-unbuilt parts (plugins, voice phrases, the input layer's masking group, the IDE, uploads) as groundwork (I69), or leave them out until built?
7. **Known limits:** listed on each subject's page with their reasons, or kept in the pilots' known-limits reference and linked?
8. **The bench:** does the architecture explain the stand-in sim (I67), since it shaped the sim seam, or does Contributing hold all of it?
