# 054: Each routine in our WASM module has a slot of its own, and the module never learns the session's state

A routine is one feature's work inside our WASM module, such as holding the aircraft in preflight or drawing a figure.
Each has a SimConnect client data area, a slot, that the core writes, and it runs while the core writes it: from the first write until the feature ends it, or until 1s passes with no write.
This changes [decision 017](017-core-writes-control-slot-every-200ms.md), whose one control slot carried the session's state, and how the module in [decision 005](005-wasm-module-writes-following-aircraft.md) learns when to stop.
Decided by the user on 2026-10-15, in node 5.3 of the [architecture plan](../areas/architecture/plan.md), and numbered on 2026-12-15 from its [tentative decision](../areas/architecture/decisions.md#a-routine-runs-while-its-feature-feeds-it-and-the-routine-host-undoes-only-the-freeze).

## Context

Decision 017 had the core write one control slot every 200ms, with the session's state and a counter, and the module act on that state: hold the aircraft in preflight, follow in flight, and undo everything when the session ended or the core went quiet for 1s.
The code map then split Dual Input into features that can each be deleted whole, so the module holds routines from several features, and one state that every routine reads would tie them together.

## Options

1. **One control slot with the session's state,** which each routine reads to decide what to do.
   Every routine then knows the session's phases, and a change to them reaches all of them.
2. **A slot for each routine, whose writes are the routine's life.**
   Each routine does what its own slot says while the slot is written, and stops when it isn't.

## Decision

Option 2.
A routine starts at the first write and ends at its feature's end mark, or 1s after the last write when the core is gone, so nothing in the module needs the session's state (user, 2026-10-15).

## What it commits us to

- The core writes each routine's last message again every 200ms, until its feature sends another or ends it, so a running core never lets a routine lapse.
- The module undoes one thing, the freeze: it freezes the aircraft while any routine asks, and unfreezes it once none does, if the module froze it.
  A routine asks for everything else again each frame, so nothing else needs clearing.
- The module leaves its version and a counter in a status slot of its own, and the core takes it as stopped when the counter hasn't moved for 3s in a flight that isn't loading or paused, with a routine running.
  The core then unfreezes the aircraft itself once the last routine that holds the freeze ends.
- The module ignores a slot written by a core whose slots are laid out differently, since it reads a slot in place.
- Decision 005 stands otherwise: our WASM module holds the aircraft in preflight and writes the following aircraft inside the sim's frame.
