# 055: The helper sends no sign of life, and the core sends its clients a message every 2s, as they do to it

The helper, the program that does the core's Windows input and audio work, sends no message to show it's alive.
The core starts it again 2s after it exits, for as long as a feature wants something of it, and kills and restarts one whose first message carries another build's version or hash.
On the WebSockets, the core as well as each client sends something at least every 2s, and only the core closes a socket that has been quiet for 8s.
This changes [decision 010](010-clients-message-core-every-2s.md), and [decision 019](019-input-and-audio-run-in-helper.md)'s restart of a helper that has been silent for 8s.
Decided by the user on 2026-10-15 and 2026-10-16, in nodes 6.2 and 6.5 of the [architecture plan](../areas/architecture/plan.md), and on 2026-10-18, in the design review after node 6, and numbered on 2026-12-15 from the tentative decisions on [the sockets](../areas/architecture/decisions.md#the-core-and-each-client-send-at-least-every-2s-only-the-core-closes-a-quiet-socket-and-client-state-reaches-the-clients-that-show-it-on-a-timer) and [the helper](../areas/architecture/decisions.md#the-core-helper-runs-while-a-feature-wants-something-of-it-and-the-core-sends-it-every-want-whole).

## Context

Decision 010 gave the sim's pages, the desktop app, and the helper one sign of life, a message to the core every 2s, and had the core close a socket or restart the helper after 8s without one.
Designing each link showed where that sign falls short:

- The helper writes its messages from a thread of its own, which kept sending while any other thread hung, so 8s of silence could only mean that the writing thread itself had deadlocked.
- A page heard nothing from the core between the core's own messages, so it couldn't tell a hung core from a quiet one, and an overlay that locks a display has to go when the core hangs.

## Options

For the helper:

1. **Its message every 2s, and a restart after 8s without one.**
   It catches a deadlock of our own writer, and no other hang.
2. **Its exit alone.**
   A hung helper that doesn't exit stays hung.

For the sockets:

1. **Only the clients send.**
   A client can't see a core that hangs.
2. **Both send, and either side closes a quiet socket.**
   A page that closed its socket while the core hung would drop its panel's locks and modules.
3. **Both send, and only the core closes a quiet socket.**

## Decision

The last option in each group.
A crash is what we expect to go wrong in the helper, and a crashed helper exits.
A page that can see the core go quiet turns its own locks into a warning that blocks nothing, and keeps its socket for when the core comes back.

## What it commits us to

- The pilot sees a notification once the helper has been down for 5s while something wants it.
- A helper that hangs without exiting costs the take-control input, the figure's hand, and the audio for as long as it hangs.
- Decision 010 stands for every client on a WebSocket: each sends something every 2s, and the core closes a socket it hasn't heard from in 8s.
