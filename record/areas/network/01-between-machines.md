# Network: between machines

How a session's cores reach each other moved into the [project memory](https://github.com/dual-input/memory) on 2026-12-18, under its parts on the network: the link and its states, joining, the backend, the relays, the way through home routers, encryption, how each channel travels and what goes out first, paths, clock offsets, two cores on one PC, and iroh as a dependency.
So a link to one of those sections finds no heading here: `node tools/memory.ts search <words>` finds what it said.
What's left is what the session, the flight model, and the apps hold, for their own moves: the session channel's keys and their stamps, how control travels, what a session does while a link is lost, what a leaving PF does, a session file after a long outage, and softening a short gap.

```text
Purpose:     How a session's cores reach each other, the relay, and the backend.
Depends on:  ../architecture/01-spine.md, ../product/01-aims.md, ../product/03-v1-scope.md, ../product/04-room-for-later.md, ../sync/02-live-sync.md, ../sync/03-catch-up.md, log.md
Decides:     The topology, the transport, the way through home routers, the relay and its language, encryption, how a crew finds each other, how each channel travels and tells a copy from a late message, how control travels, what a session does while a link is lost and when it comes back, which ways to soften a short gap v1 builds, two cores on one PC, and how a receiver estimates a sender's clock offset.
```

> **Note**
> Since 2026-11-24, in [a session file after a long outage](#a-session-file-after-a-long-outage), a core whose file holds no crew has nobody to dial, so it posts its own entry to the backend as it opens, which lists it again and renews it every 10 minutes, and asks the backend about its code 10s later, as when nobody answers ([session log](../session/log.md#2026-11-24-a-core-that-restarted-alone-in-its-session-never-learned-who-flies-so-it-takes-control-again-as-a-host-does); user, 2026-11-24).
> With no other member, its code still holds the session while the backend finds it at all, its own entry included, and the core deletes the file once the backend finds no session under the code.

> **Note**
> In [leaving](#leaving), a PM whose PF's close arrives before the new control value can take control with no warning only once preflight has ended ([session log](../session/log.md#2026-11-24-two-cores-that-both-restarted-never-learned-who-flies-so-each-makes-control-itself-and-a-pfs-leave-in-preflight-whose-close-outruns-its-pass-is-a-known-limit); user, 2026-11-24).
> A PF who leaves during preflight leaves that PM holding a control value that names a pilot who has gone, and the session crate refuses take-control until preflight ends, which only the PF's core can end, so preflight never ends.
> We accept it as a known limit, since the flight hasn't begun and the PM is alone in the session: they leave and host again.

> **Note**
> Since 2026-11-25, in [while a link is lost](#while-a-link-is-lost), the PM's warning reads "If you take control, your session might desync.", and its Learn more opens the docs for pilots, which name what follows, as [take control](../interface/decisions.md#take-control-is-a-held-button-under-the-tabs-with-one-hold-of-035s) has it, so the warning itself no longer names the jump that [decision 037](../../decisions/037-while-a-link-is-lost.md) has it name (user, 2026-11-25).

## Channels

How each channel travels, and the session channel's place among them, is [What channels carry a session?](https://github.com/dual-input/memory/blob/main/notes/how-it-works/what-channels-carry-a-session.md) in the memory now.
What stays here is the session's: the keys the session channel carries, and how two writes to one are settled.

- The session channel's keys are the session's state: the control value ([control](#control)); each member's entry, its pilot ID, display name, kind, and endpoint ID, which it writes itself; Ready and the countdown; the traffic host and the ATC host, two keys, which one request claims together ([02-code-map](../architecture/02-code-map.md#the-traffic-and-atc-switch)); the simulation rate and pause, but no time of day or date, which v1 doesn't sync; the PF's position and stand; the match check's comparison; a sim crash or a flight left; the plugin channel instances; and whom each member is connected to and who left ([03-v1-scope](../product/03-v1-scope.md#a-session-from-start-to-finish)).
  A pilot's seat claim rides their avatar's pose on the avatars channel, each pose carrying the whole figure ([the pose](../avatars/01-avatars.md#the-pose)).
- Every key but control carries a stamp: the control value its writer held, a number one past the highest its writer has seen on that key, and the writer's pilot ID.
  A receiver keeps the value with the highest stamp, comparing control values first, as [control](#control) orders them, then the numbers, with the lower pilot ID winning a tie.
  So of two changes to a key several pilots write, such as active pause, made at once or during a cut, every machine keeps the same one.
  A key only one member writes, such as its entry, its Ready, or whom it's connected to, needs nothing more, since each of its writer's changes stamps higher than the last.
- A core that makes a change of control writes every session-wide key again, every key that isn't one member's own, under the new control value, so nothing the ex-PF set during a cut, such as a sim rate or a pause, outranks the new PF's session, as its cockpit messages don't ([control](#control)).
  A key added later is either one member's own or session-wide, and the rule covers it either way.
- The PF's engine levers and trim move far less often than the yoke, so they stay entries on the cockpit stream, owned by the PF, and the following machine writes the PF's last value back at once when its own sim reports that the PM moved one, which keeps [the take-control key](../product/03-v1-scope.md#take-control-key)'s rule that the PM's hardware can't hold them away (user, 2026-10-11).
- Every cockpit message carries the control value it was made under, its generation and its PF, and a flight-model sample carries nothing of it ([control](#control)).

## Control

Control is one value: a generation and the PF's pilot ID.
Every change of PF raises the generation to one past the highest its maker has seen: the take-control key, a PF leaving the flight or their sim closing, and a takeover while a link is lost.
Of two changes with the same generation, the one naming the lower pilot ID wins, so every machine compares the same two numbers and reaches the same answer, where comparing the moments of two presses through each machine's own clock estimate could order them differently on two machines.
This replaces [the take-control key](../product/03-v1-scope.md#take-control-key)'s rule that the earlier press wins, however small the gap: two presses within one round trip of each other are settled by pilot ID, which no pilot can notice (user, 2026-10-11).
Who may change control, and when, is the table of roles that [node 3](../architecture/plan.md#3-sync-and-the-session) designs; this design says how the value travels.

The value rides the session channel as one key, so a new connection's first message carries it, and a receiver applies nothing else from that connection until the first message has passed ([What does a connection's first message check?](https://github.com/dual-input/memory/blob/main/notes/how-it-works/what-does-a-connections-first-message-check.md)).
Control changes only through that key (user, 2026-10-18).
Every cockpit message carries the whole value it was made under, so a receiver can tell apart two pilots who took control from the same generation, and a flight-model sample carries nothing of the value ([the sample](../flight-model/01-flight-model-sync.md#the-sample); user, 2026-10-23; [architecture log](../architecture/log.md#2026-10-23-a-review-against-the-simplicity-rule-cut-eight-guards-and-kept-every-designed-feature-it-questioned)).
QUIC can deliver a new PF's first lever change or flight-model sample before the control key it rode after, so the cockpit stream waits for the `CONTROL` message that carries the change ([What does a change of control drop?](https://github.com/dual-input/memory/blob/main/notes/how-it-works/what-does-a-change-of-control-drop.md)), and which samples a following machine takes is flight-model sync's ([taking a sample](../flight-model/01-flight-model-sync.md#taking-a-sample)).

- Each change of control carries its maker's vector clock, and of cockpit messages, a receiver drops those a superseded value's PF made under that value only when that clock doesn't include them, whether they arrive live or in a replay ([What does a change of control drop?](https://github.com/dual-input/memory/blob/main/notes/how-it-works/what-does-a-change-of-control-drop.md)), so an ex-PF's solo flying through a cut never replays into the new PF's cockpit, as FS Copilot once replayed a pilot's solo input into a fresh session (FS Copilot fork, `record/pointer-forwarding/docs/12-pre-pr-review.md`, R04).
  A switch the PF flipped in the round trip before it learned of a handover is dropped too, and every machine that applied a dropped message catches up from the new PF, which undoes the switch in the ex-PF's own cockpit.
- A dropped message counts as delivered for the cockpit stream's causal order, so no later message waits on it; how the order marks it is node 3's.

A PF who leaves the flight, for the main menu or another flight, passes control to the PM, as [the connection](../product/03-v1-scope.md#the-connection)'s rules for a pilot who leaves the flight say.
A PF who leaves the session passes control the same way first ([leaving](#leaving)).
A sim that closes, by a crash or by its pilot, counts as leaving the flight, so a PF whose sim crashes passes control to the PM at once, and the pilot comes back as a late joiner ([What comes back after something goes down?](https://github.com/dual-input/memory/blob/main/notes/how-it-works/what-comes-back-after-something-goes-down.md)).

## While a link is lost

While a core has lost a link, the session is degraded for it, and no core decides who lost the connection (user, 2026-10-11):

- The PF flies on.
- A PM that has lost the flying machine locks its synced displays, and its aircraft carries on and then holds, as a short gap's does ([softening a short gap](#softening-a-short-gap)); FS Copilot's pointer sync locks the following pilot's displays during a long outage the same way, and taking control unlocks them ([pointer sync](../product/03-v1-scope.md#pointer-sync)).
  A lost link to any other member only marks that member, which matters once crews pass two.
- Every pilot's banner lists each crew member with the state of this core's link to them, and whether this PC reaches the internet, from a fresh request to a relay with a 2s timeout, which informs the pilots and decides nothing.
- Any pilot whose role may hold control can take it, as at any time ([take-control key](../product/03-v1-scope.md#take-control-key)), and a PM who does gets a warning that names what follows, such as "James may still be flying. If he is, his aircraft will jump to yours when he reconnects."

## Leaving

How a core tells a pilot who left from a lost link, by the code its connection closes with, is [How does a core tell a pilot who left from a lost link?](https://github.com/dual-input/memory/blob/main/notes/how-it-works/how-does-a-core-tell-a-pilot-who-left-from-a-lost-link.md) in the memory now.
What stays here is what a leaving PF does with control:

- A PF who leaves first passes control to the PM as an ordinary handover, and closes 1s after passing it, since the leaving core writes the new control value itself and the PM sends nothing carrying it promptly (user, 2026-10-18).
  If the close reaches the PM before the new control value does, the PM's machine locks and holds as when it has lost the flying machine ([while a link is lost](#while-a-link-is-lost)), and the PM can take control with no warning, since the close's Leave code says the PF has gone.
- Closing Dual Input any other way, from the tray or for an update, passes control the same way before it closes (user, 2026-10-11).
- The session channel tells any member who can't reach the leaver that they left, since whom each member is connected to and who left are session keys ([channels](#channels)).

## A session file after a long outage

A core that starts and finds a session file can't tell how long it was gone, because the file holds no time the core measures with ([01-spine](../architecture/01-spine.md#left-open)).
So it dials the crew from the file, and whenever a member answers, however long it was gone, it rejoins as a late joiner, with a catch-up and no replay ([Why does a crashed core come back as a late joiner?](https://github.com/dual-input/memory/blob/main/notes/decisions/why-does-a-crashed-core-come-back-as-a-late-joiner.md)), since a late join gives it what retyping the code would, and in a crew of two the member who counted it out has left the session (user, 2026-10-18).
What it asks the backend when nobody answers is [How does a pilot join a session?](https://github.com/dual-input/memory/blob/main/notes/how-it-works/how-does-a-pilot-join-a-session.md)'s.

Dual Input installs no update while a session file exists.
Otherwise it installs a waiting update when the sim closes, and a crash closes the sim too, so a core could restart mid-session on a new version that can't rejoin a crew still on the old one ([installing and updating](../product/03-v1-scope.md#installing-and-updating)).

## Softening a short gap

A short gap is a stretch in which the following machine gets no flight-model samples although the flying machine sent them: one lost packet, or the 2s in which a dead direct path gives way to the relay ([How fast does a connection move to the relay when its direct path dies?](https://github.com/dual-input/memory/blob/main/notes/findings/how-fast-does-a-connection-move-to-the-relay-when-its-direct-path-dies.md)).
[The connection](../product/03-v1-scope.md#the-connection) lists three ways to soften one, for the architecture to weigh, and v1 builds the first:

- The following machine carries the aircraft through the gap along the line through its last two samples, and eases it to the true position when samples come again, rather than holding it still and jumping (user, 2026-10-11).
  Through a 2s move to the relay, that's about 1.6s of carrying, the 2s less the 0.4s the following machine draws behind, plus the relay route's extra one-way delay, 0ms to 75ms in 2.3 (arithmetic, p03's results in `experiments/areas/network/results/p03-home-networks-2026-10-10/`).
  The flying machine sends samples at a fixed rate even while nothing changes; how far the following machine carries before holding, how it eases, and how it tells a pause or a load from a gap the network made are flight-model sync's ([the following machine](../flight-model/01-flight-model-sync.md#the-following-machine)).
- Sending the last few samples in each packet, which v1 doesn't build: the following machine draws the aircraft 0.4s in the past ([flight-model sync](../product/03-v1-scope.md#flight-model-sync)), so when one sample is lost, the samples 50ms before and after it, at 2.3's 20 a second, have already arrived to draw between.
  In the friends' runs, flight-model samples later than 0.4s came to 0.4% or less in every run but one, the friend near New York through Frankfurt at 3% loss, at 1.6%; in our own run, with loss on both legs, they reached 1.1% in one direction and 2.7% in the other through New York at 3% ([How late do packets run through the relay on a lossy connection?](https://github.com/dual-input/memory/blob/main/notes/findings/how-late-do-packets-run-through-the-relay-on-a-lossy-connection.md); p03's digest).
  Those late samples were held back by the relay's TCP, not lost, so copies of them in later packets would arrive no sooner.
- Sending copies through the relay while the direct path is in doubt, which iroh can't do on one connection, since it sends on one path at a time ([How do the pilots' PCs connect?](https://github.com/dual-input/memory/blob/main/notes/how-it-works/how-do-the-pilots-pcs-connect.md)).

## Left open

- How the status list looks, which waits for the apps' stage, and node 6.16 settles only how the apps reach the network's and the session's slices ([the apps](../interface/01-apps.md#left-to-the-apps-stage)), and how a pilot sees which kind of connection they have, which [the connection](../product/03-v1-scope.md#the-connection) leaves to a design for later.
- Whether a pilot's seat claim moves from their avatar's pose to a session key ([channels](#channels)), which [avatars](../avatars/01-avatars.md#left-open) leaves open too (user, 2026-10-21; [recording log](../recording/log.md#2026-10-21-partial-recording-caused-three-bugs-in-stage-4s-sim-service-while-recording-every-input-costs-45-to-126-mb-an-hour)).
