# 061: Catch-up's order comes from memory, and each entry's write waits for its first reading

An entry is one thing a profile syncs, such as the battery switch.
Each machine's sync engine remembers when its cockpit first took each of an entry's last 16 distinct values, and the flying machine's memory gives a catch-up its order.
The machine that's behind asks for its catch-up, and holds the write to each entry until it has read that entry once.
This changes [decision 040](040-catch-up-first-final-value-order.md), which reads the order from the flying machine's recording and writes an entry whose first reading hasn't come.
Decided by the user on 2026-10-16, in node 6.9 of the [architecture plan](../areas/architecture/plan.md), and on 2026-10-18, in the design review after node 6, and numbered on 2026-12-15 from the tentative decisions on [catch-up](../areas/architecture/decisions.md#the-catching-up-machine-asks-for-its-catch-up-whose-order-each-machine-keeps-in-memory) and [the design review](../areas/architecture/decisions.md#the-design-review-after-node-6-trims-parts-of-decisions-019-036-and-037-and-holds-each-entrys-writes-until-its-first-reading).

## Context

The flying machine is the one whose pilot flies, and catch-up brings another machine's cockpit to its state.
Decision 040 writes each entry in the order the flying machine's cockpit first took its present value, so a battery goes on before the APU master that needs it, and took that order from the recording, which holds the session's history.
A recording holds the inputs a core took in, though, not when the cockpit took each value.

## Options

For where the order comes from:

1. **The flying machine's recording.**
   Working the order out means running the sync engine over the whole run again at each catch-up.
2. **The sync engine's memory of each entry's recent values.**
   An entry that has held more than 16 distinct values since may lose the moment it first took its present one.

For an entry whose first reading hasn't come:

1. **Write it anyway,** as decision 040 had it for an input event.
   A toggle can't compare against a reading that hasn't come, so the Baron 58P's battery and beacon could flip the wrong way.
2. **Hold the write until the reading comes.**

## Decision

The last option in each group.
Memory gives the order without running the whole recording again, and a held write can't flip a toggle the wrong way.

## What it commits us to

- A following machine asks for a catch-up when its profile loads after preflight, when preflight ends with its profile loaded, when control passes to another pilot during one, and after a change of control drops a message it had applied.
  After such a pass, only the catching-up machine knows that a catch-up was running.
- When the sim refuses to read an entry, its held write is dropped, and a write still held 1.5s after its catch-up starts counts as made and is flagged, so an entry that never reads can't hold a catch-up open.
- An entry with no reading to wait for, which counts events or fires one, is written at once.
- The rest of decision 040 stands, as [decision 048](048-settled-30s-after-ready-to-fly.md) changed it: the order is first-taken first, and a catch-up ends once it has made its last write and its aircraft has settled.
