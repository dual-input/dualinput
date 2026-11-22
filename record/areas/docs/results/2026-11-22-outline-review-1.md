# The pilots' outline, first review

A review of [the pilots' outline](2026-11-22-pilots-outline.md) on 2026-11-22, before the section's pages are written as one batch, against what three rounds of the first pages taught ([log](../log.md)).
The user asked for it, and for a second pass after.

## The row's shape

Each row has the pilot's need and a "What it covers" column.
Most of those cells are lists of contents, such as "sharing and taking over; the rules for the receiving pilot; the counts", and round 1 showed writers cover whatever a list hands them.
Rounds 2 and 3 got better from three other things the briefs carried: the user's decisions for the page, what each neighboring page owns, and the inventory called a map.
The writers' reports also show what they still had to guess: every round, each writer flagged something the sources didn't settle, and wrote its own answer.

So each row would hold:

- **Need:** the pilot's question, in their words.
- **Owns:** the subjects only this page covers, which other pages link to, and which goes into every other writer's list of neighbors.
- **Decisions:** the user's calls for the page, such as what's in or out where it isn't obvious, and what a feature is for.
- **Settled:** the answers to what the sources don't settle, so a writer doesn't make one up.
- **Map:** the inventory's items around the page.

## Who owns what

Four pairs of pages cover the same things today, and the writers would each cover them in full:

1. Fix a problem and Notifications. A banner card such as "Dual Input's WASM module is missing" also shows in the header, so both pages hold its fix.
   Proposed: Notifications owns each banner message, what it means and what to do; Fix a problem owns the problems that show no banner message, such as Dual Input missing from the EFB or a key that does nothing, and the header's warnings, and links to Notifications for a message.
2. Known limits and every other page. Each page meets its own limits, such as the autopilot after a handover.
   Proposed: Known limits is a short list, a line for each limit with a link to the page that explains it, and a page says a limit only where its reader meets it.
3. Direct versus relay connections, Install Dual Input, and Fix a problem all touch the firewall rule.
   Proposed: Install owns adding it when you install; Direct versus relay connections owns why a connection is relayed and the header's **Fix**; Fix a problem links there.
4. When a connection drops or a crewmate leaves, Notifications, and What syncs all touch catching up and the locks.
   Proposed: When a connection drops owns what happens and what to do; the others link to it.

## Pages to look at again

- The EFB app owns nothing of its own: each tab has its page, the header is Fix a problem's, the take-control button is Hand the controls', and the test session's card has its message on Notifications.
  Proposed: drop it.
- When a connection drops or a crewmate leaves also holds leaving a session on purpose, which a pilot wouldn't look for under that title.
  Proposed: keep it, and give leaving a line in Start a flight together that links there.
- Supported aircraft covers what still works without a profile, which the Session tab already lists in the sim.
  Proposed: keep it, since a pilot reads this page while choosing an aircraft, outside the sim.

## Questions to settle before writing

Each one has been guessed at by a writer at least once, or waits on a decision; each gets a proposal.

| Page | Question | Proposed |
| --- | --- | --- |
| What you need | Do we tell crews to bring their own voice chat? The apps never say Dual Input carries none. | Yes, one line: talk over Discord or another voice app. |
| What you need | Windows 11 only, or 10 too? | Say Windows 10 or 11, if 10 works; ATC capture on 10 is untested. |
| What you need | The Microsoft Store edition | Say it's untried, on Known limits. |
| What you need | Multiplayer off: a rule, or advice? | A rule, with its reason: other players would see the aircraft twice. |
| Supported aircraft | The list holds one profile, the experimental 58P, authored "Dual Input" | Show it as it is. |
| Install Dual Input | Which download link? | GitHub Releases, until a homepage exists. |
| Your crewmate's figure | Hiding the sim's own avatar waits on issue 7 | Leave it out until issue 7 is settled. |
| What syncs | What should a pilot do after "Couldn't sync"? Writers have said "move it again", "set yours to match", and "send a bug report". | The user's call. |
| Hand the controls | The 58P's autopilot after a handover: a limit only, or advice? | The user's call. |
| Direct versus relay connections | The relay list has a region code, `fra`, not a city | The generated list names the city; mine to build. |
| Start a flight together | Set up only's fuel and payload | Fixed by hand after the batch (user). |

## The batch

The user wants each audience's pages written as one batch, pilots first, then profile authors once stage 22d's extension lands, then How things work.
Eighteen pilots' pages, at about 300,000 tokens a writer, cost about 5 million tokens, and would run in waves of six.
Start a flight together has its round 3 draft, which could be fixed by hand rather than written again.

## The user's answers

- Notifications: "maybe we don't actually need notifications as a reference necessarily ... some of the notifications are just so simple that they don't really need an explanation ... maybe we just limit it to the few notifications that are actually complicated, or that actually have something behind them that needs explaining." Done.
- The EFB app: "Okay", dropped.
- Voice chat: "I don't think we need to talk about this ... they will choose on their own."
- Windows: "Just defer saying anything about this. We will see with further testing." The Store edition: "Same."
- After "Couldn't sync": "verify and report to the profile author whether it's actually not syncing or if it's a false positive." How a pilot reaches the author stays open.
- The 58P's autopilot after a handover: "What does 58 Papa have anything to do with the general documentation?" So no page covers one aircraft's behavior.
- The proposals the user didn't answer stand: the owners of the four overlaps, the download link, the 58P shown as it is on Supported aircraft, and hiding the sim's avatar left out until issue 7.

The second pass is [the pilots' outline](../pilots-outline.md), in the new entry shape.