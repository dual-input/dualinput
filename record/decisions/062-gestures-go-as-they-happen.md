# 062: A press on a display goes to the crew as it happens, part by part

A press or drag on a synced display, a gesture, crosses as a down, its moves, a message each second it's held still, and an up, each its own message on the cockpit stream, and the other machines play each part as it arrives.
A display also locks while its own machine catches up.
This changes [decision 042](042-vector-clock-records-what-applied.md), under which a press is one message that counts as applied once it has played through to its release and every catch-up skips presses, and adds to when [decision 037](037-while-a-link-is-lost.md) locks a display.
Decided by the user on 2026-10-17, in node 6.11 of the [architecture plan](../areas/architecture/plan.md), and numbered on 2026-12-15 from the tentative decisions on [gestures](../areas/architecture/decisions.md#pointer-sync-sends-each-gesture-as-it-happens-and-the-panel-bridge-sends-no-span) and [locks](../areas/architecture/decisions.md#a-display-takes-no-press-while-another-pilots-gesture-plays-on-it-and-a-machine-other-than-the-pfs-locks-its-displays-while-it-has-no-link-up-to-the-pf-or-is-catching-up).

## Context

FS Copilot sends a gesture whole, at its release, with a hold capped at 1.5s, and v1's scope carried that over, long presses left out.
Decision 042 counted such a press as applied once the display's panel had played it through, so the next event couldn't land before its click.

## Options

1. **The whole gesture at its release.**
   A map pan reaches the other display only after it ends, late by its whole length, while the figure's hand follows the drag as it happens.
   FS Copilot's record turned live streaming down for "More packets, more reordering risk, and no proven benefit" (FS Copilot fork, `record/pointer-forwarding/docs/13-pr-prep.md`, 4.7).
2. **Each part as it happens.**
   It costs more messages, and the cockpit stream's one causal order already settles the reordering.

## Decision

Option 2.
A long press plays for as long as it's held, and a switch flipped on hardware during a held press lands between the down and the up, as it happened.

## What it commits us to

- Moves go at most every 33ms, once the pointer has moved 2px.
- A down, a move, or a held message counts as applied once it's handed to the display's panels, and an up once they're done with it, or after 1s, so a broken panel holds back no later message for longer.
- The catch-up that runs as preflight ends plays the gestures that queued behind its writes, since nobody has touched a display yet, and any other catch-up skips them, since the pages may differ.
- On any machine but the pilot flying's, every synced display locks while that machine has no link to the pilot flying, and while it replays or catches up.
- A pilot's press on a display does nothing while another pilot's gesture plays on it, and the display flashes one solid color to say so.
