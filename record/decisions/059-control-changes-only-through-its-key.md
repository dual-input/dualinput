# 059: Control changes only through its session key, and a flight-model sample carries nothing of it

A machine learns who flies from the session's control key alone, the named value every core in the session holds a copy of.
A flight-model sample carries no control value, and a following machine takes samples only from the member the key names as the PF, the pilot flying.
A PF who leaves passes control and closes their connections 1s later, whatever the others have said by then.
This changes [decision 036](036-control-is-one-value.md), under which every sample carried the control value, a receiver adopted a newer value from any message, and a leaving PF waited for the other pilot's messages to carry the new one.
Decided by the user on 2026-10-17, in node 6.10 of the [architecture plan](../areas/architecture/plan.md), on 2026-10-18, in the design review after node 6, and on 2026-10-23, and numbered on 2026-12-15 from the tentative decisions on [samples](../areas/architecture/decisions.md#a-flight-model-sample-carries-nothing-of-control-and-a-receiver-drops-one-from-a-sender-who-isnt-the-pf) and [the design review](../areas/architecture/decisions.md#the-design-review-after-node-6-trims-parts-of-decisions-019-036-and-037-and-holds-each-entrys-writes-until-its-first-reading).

## Context

Decision 036 made control one value, a generation and the PF's pilot ID, and put the whole value on every message, so a receiver could adopt a newer one wherever it met it.
When the units were designed, none of them could: the session crate alone holds control, and flight-model sync and the cockpit stream can only read it.

## Options

For a sample:

1. **Carry the control value, and adopt a newer one from it.**
   Flight-model sync would change state the session crate owns.
2. **Carry nothing, and drop a sample from anyone but the PF.**
   The network already says who sent each message, so the check needs nothing in the sample.

For a PF who leaves:

1. **Close once the other pilot's messages carry the new value, or after 1s.**
   The other pilot may send nothing that carries it, so the close can't count on it.
2. **Close 1s after the pass.**

## Decision

The last option in each group.
One way in for a change of control leaves one place to look when two machines disagree about who flies.

## What it commits us to

- A following machine drops a new PF's samples that arrive before the key does, and takes the next one after it, at most a few samples later.
- A sample delayed across two handovers that give control back to its sender passes the check, and can draw one stale point.
- A cockpit message still carries the control value it was made under, which decides what a change of control drops.
- A PF who leaves during preflight, and whose close reaches the other pilot before the new control value does, leaves preflight unable to end, so the pilot who stayed leaves and hosts again, a known limit (user, 2026-11-24; [session log](../areas/session/log.md#2026-11-24-two-cores-that-both-restarted-never-learned-who-flies-so-each-makes-control-itself-and-a-pfs-leave-in-preflight-whose-close-outruns-its-pass-is-a-known-limit)).
- The rest of decision 036 stands: control is a generation and a pilot ID, a higher generation wins, and the lower pilot ID wins a tie.
  Control doesn't pass by voice, since the voice phrases left v1 (user, 2026-10-17).
