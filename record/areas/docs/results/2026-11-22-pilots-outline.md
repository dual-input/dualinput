# Stage 22e: the pilots' section, outline

A proposal, 2026-11-22, from 2026-11-22-inventory-pilots.md; the numbers in the last column are its items.
Pages are grouped as the sidebar would show them, in the order a pilot meets them.
Each page is named for what the pilot wants, and a writer's brief gives the page's need, its items, and nothing else.

## Getting started

| Page | The pilot's need | What it covers | Items |
| --- | --- | --- | --- |
| What you need (the section's first page) | know whether my crewmate and I can fly together | what both of us need: MSFS 2024, the same aircraft and Dual Input version, multiplayer off, the same scenery, a voice chat of our own; profiles arrive by themselves; where to start. What Dual Input does is the site's home page's, which says it already | 2, 4 |
| Supported aircraft | find out whether Dual Input supports the aircraft we want to fly | the list, which the build generates from `profiles/`; what Stable and Experimental mean; what still works in an aircraft with no profile | 3 |
| Install Dual Input | install it on my PC, and find it in the sim | downloading; Windows' SmartScreen warning; the welcome window (the firewall rule, the tray, the EFB); ending at Dual Input in the sim's EFB, which Tab opens, and a restart of the sim if it isn't there; not first-time setup in the EFB, which checks the PC by itself and asks for a name, and whose failures the header shows too (user, 2026-11-22) | 5, 6, 7, 16 |
| Start a flight together | start a session and get both of us into the same flight | hosting and sending the code; joining; getting into the pilot flying's flight (Join is a convenience: one click to spawn in at the pilot flying); a line and a link for preflight. Not who's in the session, which the crew rows show (user, 2026-11-22) | 19 to 21 |
| Preflight | know why my aircraft is held still before the flight starts, and what preflight's differences and quirks mean | why preflight exists, what it does, and its quirks, such as Ready waiting for the aircraft to settle; the differences it lists between your setups. Not steps for Ready (user, 2026-11-22) | 22, 23 |

## Flying together

| Page | The pilot's need | What it covers | Items |
| --- | --- | --- | --- |
| Hand the controls to your crewmate | hand over the controls, or take them | the button and a bound key; what happens at a handover; taking control while the link is down | 25, 26 |
| What moves in both cockpits | know what my crewmate sees when I move something, and what stays mine | what syncs and what doesn't; the levers that follow the pilot flying; two pilots on one control; presses on displays, and their locks; pause, sim rate, time, and weather; "Couldn't sync" | 27, 28, 33 |
| Your crewmate's figure | understand my crewmate's figure, and set how mine looks | figures, seats, and hands; the Figures tab; hiding the sim's own avatar | 31 |
| Share AI traffic | see the same AI traffic as my crewmate | sharing and taking over; the rules for the receiving pilot; the counts that say something's missing | 29 |
| Share ATC audio | hear the same ATC as my crewmate | sharing, the ATC app, volume, and the output device | 30, 32 |
| When a connection drops or a crewmate leaves | know what happens when one of us drops out, and what to do | a dropped connection and catching up; a crewmate who leaves the flight, closes the sim, or crashes; joining a crew that's already flying; leaving, and when a session ends | 34 to 37 |
| Direct versus relay connections | know what "Relay · 120ms" means for us, and whether we can do better | direct or relay and why a connection ends up relayed (the firewall rule, a router); where our relays are, generated from src/relays/relays.toml (Frankfurt alone, as of 2026-11-22), and what distance to one costs; running your own relay: contact us, no instructions yet (user, 2026-11-22). Not how the connection is made, which How things work covers | 7, 24, 34; How things work I13 |

## Your PC

| Page | The pilot's need | What it covers | Items |
| --- | --- | --- | --- |
| What Dual Input runs on your PC | understand the program that runs from login, and what it costs | the tray app, its window and menu; Start with Windows and quitting, and what each costs; the Dual Input service and the Windows helper; our Community package, and add-ons that replace `VCockpit.js`; what's on disk | 11 to 15, 44 |
| Update or remove Dual Input | keep Dual Input up to date, or remove it | updates, and why both pilots need one version; uninstalling and repairing | 9, 10 |

## When something's wrong

| Page | The pilot's need | What it covers | Items |
| --- | --- | --- | --- |
| Fix a problem | fix the thing that's wrong right now | by what the pilot sees, the header's warnings first; the EFB app's service screens; a connection marked Relay | 7, 18, 39, 41 |
| Notifications | look up a message Dual Input showed me | every message and what to do. Not how the banner's cards behave, which every pilot knows from any app (user, 2026-11-22) | 17, 40 |
| Send a bug report | send the team what they need to fix a problem | Settings' recordings, and sending a run's `log.txt` | 42 |

## Reference

| Page | The pilot's need | What it covers | Items |
| --- | --- | --- | --- |
| The EFB app | look up what a tab or button does | the header, the five tabs, the take-control button; a test session's card, with a line and a link to the profile authors' page | 16, 38, 43 |
| Known limits | know what Dual Input can't do yet, before I hit it mid-flight | the limits a pilot meets, VR and the Microsoft Store edition among them | 45, 46, 47 |

## Questions a page's writer will meet

None changes the outline; each waits for its page.

- **The site's home page,** `docs/index.mdx`, calls the Dual Input service "the core"; it gets the apps' words when the section's pages are written.
- **What you need:** do we tell crews to bring their own voice chat, given the apps never say Dual Input carries none? Windows 11 only, or 10 too? The Store edition: untried, or unmentioned? Multiplayer off: a rule, or advice?
- **Supported aircraft:** the list holds one experimental profile, the 58P, authored by "Dual Input".
- **Install Dual Input:** which link does it give, GitHub Releases or a homepage that doesn't exist yet?
- **Your crewmate's figure:** hiding the sim's avatar waits on #7.
- **What moves in both cockpits:** may it advise moving a control again after "Couldn't sync", which the code doesn't say? Is the autopilot's wind-up after a handover a limit only, or does it get advice, such as handing over with the autopilot off?
- **Links from the apps:** which spots in the apps link to which pages, and whether that ships with the docs.
