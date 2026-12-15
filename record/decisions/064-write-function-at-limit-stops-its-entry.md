# 064: A write function that hits its limit stops its entry syncing for the rest of the load

An entry is one thing a profile syncs, such as the battery switch, and its write function is the profile's JavaScript that sets it in the sim.
When a write function runs out of its time or its memory, that write fails, and its entry stops syncing on that machine until the aircraft next loads.
This changes [decision 046](046-sandbox-runtimes-and-limits.md), under which only the write fails, and [decision 047](047-sandbox-time-limit-counts-interrupt-checks.md), which repeats it.
Decided by the user on 2026-10-14, in node 5.1 of the [architecture plan](../areas/architecture/plan.md), and narrowed to the one machine on 2026-10-18, in the design review after node 6, and numbered on 2026-12-15 from its [tentative decision](../areas/architecture/decisions.md#a-write-function-that-hits-its-limit-stops-its-entry-syncing-for-the-rest-of-the-load).

## Context

The core runs as one loop, so a write function that never ends holds up everything else until the limit stops it, about 100ms.
Decision 046 counted that as cheap, since a stuck call is a bug.
It's cheap once, but a knob the pilot flying turns sends up to 20 values a second, and each runs the function again.

## Options

1. **Fail that write alone.**
   On a function that loops forever, the core would spend 100ms on each of 20 values a second: within 1s our WASM module would stop hearing from it and unfreeze the aircraft, and within 5s the crew would lose the link.
2. **Stop the entry on every machine.**
   The function runs only where a change is received, so the other machines have nothing wrong with them.
3. **Stop the entry on the machine where it hit the limit.**

## Decision

Option 3.
Failing each write alone would cost the crew the link, and stopping the entry everywhere would take it from machines where nothing failed.

## What it commits us to

- That machine skips changes that arrive for the entry and sends none, and the pilot sees it flagged as a write that never landed is.
- The entry syncs again once its profile next loads.
- The limits themselves are decisions 046's 64 MB and 047's count of interrupt checks.
