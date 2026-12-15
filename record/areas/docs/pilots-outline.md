# Docs: the pilots' outline

What each page in the pilots' section is for, and what its writer needs besides the guide.
A writer's brief for a page is its entry here, the list of every other page with what it owns, and the inventory as a map: [2026-11-22-inventory-pilots.md](results/2026-11-22-inventory-pilots.md), whose item numbers each entry's map gives.
The section's pages and why are in [the docs' decisions](decisions.md#the-pilots-pages-follow-the-order-a-pilot-meets-them).

Each entry has:

- **Need:** the pilot's question, in their words.
  It decides what the page covers.
- **Owns:** what other pages link here for, so they say a line and link rather than explain it.
  It isn't a list of the page's sections: Requirements turned each item of its list into a heading, and Install Dual Input gave each of the welcome window's screens a step.
- **Decisions:** the user's calls for the page.
- **Settled:** answers to what the sources don't settle, so a writer doesn't make one up.
- **Map:** the inventory's items around the page.

Update or remove Dual Input, Common issues, Notifications, and Known limits are off the site for now, as [the docs' decisions](decisions.md#the-pilots-pages-follow-the-order-a-pilot-meets-them) say, and their entries wait here for them to come back.
A page's title is the word pilots search for, such as Requirements or Common issues, where "What you need" and "Fix a problem" were ours.
Before writers start, the outline's review asks of each Decision that has a page say something whether that page's reader needs it there: Requirements' line that profiles arrive by themselves, and Supported aircraft's paragraph on what the badges mean, both went once the user read them.

## For every page

- A page covers Dual Input with any aircraft, not one aircraft's behavior, such as the Baron 58P's autopilot after a handover (user, 2026-11-22).
- Pages say nothing yet about the Windows version, the Microsoft Store edition, or voice chat (user, 2026-11-22).
- A subject belongs to the page that owns it, and another page says what its reader needs in a line and links there.

## Getting started

### Requirements, `/pilots`

- **Need:** "Can my crewmate and I fly together, and what do we each need?"
- **Owns:** what both pilots need: MSFS 2024 on each PC, the same aircraft in the same variant, the same version of Dual Input, multiplayer off, and the same scenery.
- **Decisions:** what Dual Input does is the site's home page's. Profiles arrive by themselves, so a line says so.
- **Settled:** multiplayer off is a requirement, because with multiplayer on, each pilot sees the aircraft twice: their own, and their crewmate's through the sim's multiplayer (user, 2026-11-22).
- **Map:** 1, 2, 4.

### Supported aircraft, `/pilots/supported-aircraft`

- **Need:** "Does Dual Input support the aircraft we want to fly?"
- **Owns:** the list of supported aircraft, the badge each one carries, and what still works in an aircraft with no profile.
- **Decisions:** the site's build generates the list from `profiles/`, and the page's words sit around it. The list should be something nicer than a plain table, whose design is settled when it's built (user, 2026-11-22), and building it is part of the site, not the page's writer's. A pilot reads this page while choosing an aircraft, outside the sim, so it says what works without a profile though the Session tab says it too.
- **Settled:** the site reads the list from each profile in `profiles/aircraft/` as it builds, so it shows the profiles there are, the Baron 58P alone on 2026-11-29 (user, 2026-11-29). Each aircraft carries its profile's status, Flawless, Complete, Partial, or Experimental, by how well a shared cockpit works in it, with the EFB app's badge for each (921e2112 on main, which closed issue 5); the page doesn't define them (user, 2026-11-22 and 2026-11-26).
- **Map:** 3.

### Install Dual Input, `/pilots/install-dual-input`

- **Need:** "How do I install Dual Input, and where do I find it in the sim?"
- **Owns:** downloading, Windows' warning about an unsigned app, the welcome window, adding the firewall rule when you install, and finding Dual Input in the sim's EFB.
- **Decisions:** the page ends at Dual Input in the sim's EFB, which Tab opens. First-time setup in the EFB app gets no page time, since it checks the PC by itself and asks only for a name and a color (user, 2026-11-22).
- **Settled:** the download is on GitHub Releases, until a homepage exists.
- **Map:** 5, 6, 7, 16.

### Start a flight together, `/pilots/start-a-flight-together`

- **Need:** "How do we start a session and get into the same flight?"
- **Owns:** hosting, sending the invite code, joining, and getting into the pilot flying's flight.
- **Decisions:** the page is about starting a flight, not about leaving one (user, 2026-11-22). Join is a convenience: it lets a following pilot spawn in at the pilot flying with a single click. Preflight gets a line and a link. Who's in the session isn't covered, since the crew rows show it (user, 2026-11-22).
- **Settled:** Set up only's reason is left for the user to write by hand after the batch.
- **Map:** 19 to 21.

### Preflight, `/pilots/preflight`

- **Need:** "Why is my aircraft held still before the flight starts, and what do preflight's differences mean?"
- **Owns:** why preflight exists and what it does, Ready and why it waits, Go without, and the differences between the pilots' setups.
- **Decisions:** what preflight is for, not steps for its Ready button (user, 2026-11-22).
- **Map:** 22, 23.

## Flying together

### Who flies, `/pilots/who-flies`

- **Need:** "How do I take control, or hand it to my crewmate?"
- **Owns:** taking control, the take-control key, and taking control while the connection is down.
- **Map:** 25, 26, 35, 37.

### What syncs, `/pilots/what-syncs`

- **Need:** "What does my crewmate see when I move something, and what stays mine?"
- **Owns:** what syncs and what doesn't, a display's lock, and "Couldn't sync".
- **Decisions:** a short table, then a section for each kind of thing Dual Input syncs, each starting with how it works; a kind's details, such as a display's lock, inside its section (user, 2026-11-22).
- **Settled:** after "Couldn't sync", the pilot checks with their crewmate whether the control differs, and tells the profile's author either way, on our Discord, since it can be a false alarm (user, 2026-11-22).
- **Map:** 27, 28, 33.

### Figures, `/pilots/figures`

- **Need:** "How do the crew's figures take seats, when do they reach for things, and how do I hide the sim's own avatar?"
- **Owns:** figures, how they take seats, how they interact with the aircraft, and hiding the sim's own avatar.
- **Decisions:** hiding the sim's own avatar has a section of its own, with the same steps as the Figures tab's guide (user, 2026-12-15).
- **Map:** 31.

### Sharing AI traffic, `/pilots/sharing-ai-traffic`

- **Need:** "How do we see the same AI traffic?"
- **Owns:** sharing traffic, and the counts that say some is missing.
- **Map:** 29.

### Sharing ATC audio, `/pilots/sharing-atc-audio`

- **Need:** "How do we hear the same ATC?"
- **Owns:** sharing ATC audio, and where Dual Input plays it.
- **Map:** 30, 32.

### Catching up, `/pilots/catching-up`

- **Need:** "One of us dropped out, crashed, or joined late: how does Dual Input get us back in step?"
- **Owns:** how Dual Input brings a cockpit back in step after a dropped connection, after a crewmate's sim closes or crashes and they come back, and when a pilot joins a crew that's already flying.
- **Decisions:** the page is about recovery, not about dropping out or leaving (user, 2026-11-22).
- **Map:** 34 to 36.

### Direct vs. Relay, `/pilots/direct-vs-relay`

- **Need:** "What does Relay mean on our connection, and can we get a direct one?"
- **Owns:** what Direct and Relay mean, why a connection ends up relayed and the header's Fix for the firewall, what keeps a connection on a relay and what to check, where our relays are and which one a connection uses and what distance to one costs, and self-hosting a relay.
- **Decisions:** the list of relays is a table written by hand while there's one (user, 2026-11-26). A group who wants its own relay contacts us for help, since there are no instructions yet (user, 2026-11-22). How a direct connection gets through is explained only as far as a pilot stuck on Relay needs, with checks they can make; the rest is How things work's (user, 2026-11-26).
- **Map:** 7, 24, 34.

## Your PC

### What runs on your PC, `/pilots/what-runs-on-your-pc`

- **Need:** "Does all of Dual Input run inside the sim? What runs where, what does each part do, and what does it cost me?"
- **Owns:** what runs inside the sim and outside it, and what each part does; what the tray app does for the pilot, quitting it, and Start with Windows; other add-ons that replace `VCockpit.js`; and what Dual Input costs when idle.
- **Decisions:** the page explains what runs where, since with an app in the sim's EFB, pilots may take all of Dual Input to run inside the sim (user, 2026-11-26). Its reader is only mildly curious, so the parts are a table or two, and the page gives a section only to what a pilot may run into; the rest goes to How things work (user, 2026-11-29).
- **Map:** 11 to 15, 44.

### Update or remove Dual Input, `/pilots/update-or-remove-dual-input`

- **Need:** "How do I update Dual Input, or remove it?"
- **Owns:** updates and why both pilots need the same version, uninstalling, and repairing.
- **Map:** 9, 10.

## When something's wrong

### Common issues, `/pilots/common-issues`

- **Need:** "Something's wrong right now: how do I fix it?"
- **Owns:** problems that show no banner message, such as Dual Input missing from the EFB, the EFB app's screens for a missing service, a key that does nothing, or no ATC or traffic, and the header's warnings.
- **Decisions:** a banner message links to Notifications, and a relayed connection to Direct vs. Relay.
- **Map:** 18, 39, 41.

### Notifications, `/pilots/notifications`

- **Need:** "Dual Input showed me a message I don't understand: what does it mean, and what do I do?"
- **Owns:** the banner's messages that have something behind them to explain, and what to do about each.
- **Decisions:** a message that says all there is to say, such as "You have control", isn't listed. How the banner's cards behave isn't covered, since every pilot knows it from other apps (user, 2026-11-22).
- **Map:** 17, 40.

### Send a bug report, `/send-a-bug-report`

The page sits at the docs' top level, since anyone running Dual Input reports bugs the same way, and the pilots' sidebar links to it ([the docs' decisions](decisions.md#the-pilots-pages-follow-the-order-a-pilot-meets-them)).

- **Need:** "How do I send the team what they need to fix a problem?"
- **Owns:** the recordings in the Settings tab, sending a run's `log.txt`, and our Discord.
- **Map:** 42.

## Reference

### Known limits, `/pilots/known-limits`

- **Need:** "What can't Dual Input do yet?"
- **Owns:** the list of Dual Input's limits, a line each, with a link to the page that explains it.
- **Decisions:** Dual Input's own limits, not one aircraft's.
- **Map:** 45, 46, 47.
