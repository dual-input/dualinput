# 068: A recording keeps every input, with no minimal mode

The core records every input it takes in, on every machine, and no setting records less.
Each PC keeps whole runs, and at each start the core deletes the oldest until the rest fit in 1 GB.
This changes [decision 016](016-core-keeps-pilots-settings.md), which lists a recording mode among the settings, and decisions [040](040-catch-up-first-final-value-order.md) and [041](041-core-crash-comes-back-as-late-joiner.md), which have a minimal mode keep the cockpit stream.
Decided by the user on 2026-10-16, in node 6.6 of the [architecture plan](../areas/architecture/plan.md), on 2026-10-21, and on 2026-10-23, and numbered on 2026-12-15 from its [tentative decision](../areas/architecture/decisions.md#each-pc-keeps-whole-runs-within-1-gb-with-no-minimal-recording) and the [recording log](../areas/recording/log.md#2026-10-21-partial-recording-caused-three-bugs-in-stage-4s-sim-service-while-recording-every-input-costs-45-to-126-mb-an-hour).

## Context

A recording is the log of what a core took in, which a replay runs again to reproduce a bug.
v1's scope gave pilots a choice of full or minimal recording, to save disk space and upload time, and the design then left features' high-rate inputs, such as traffic and the flight model, out of every recording.
The sync design leaned on the recording too, for catch-up's order, so even a minimal one had to keep the cockpit stream.

## Options

1. **A full and a minimal mode,** as decision 016 had it.
   A run recorded in the minimal mode couldn't replay whole, since it would lack inputs (inference).
2. **One mode that leaves out the high-rate inputs.**
   A replay then drifts wherever a crate's decision turned on an input the recording left out, so no platform crate may let one, and the first such crate we built had three bugs of that kind.
3. **One mode that keeps every input.**
   It takes 45 to 126 MB an hour by our first measurements, and 42.6 MB in a busy flight with the writer as built ([recording log][writer]).

## Decision

Option 3.
v1 uploads nothing, and a pilot's log comes before their recording when they report a problem, so a recording's size costs only disk space (user, 2026-10-21).

## What it commits us to

- A replay checks every unit's outputs, since none is left out.
- 1 GB holds about 17 hours of busy sessions (arithmetic, at the budget of 60 MB an hour).
- A recording stops when the drive has under 1 GB free.
- Catch-up takes its order from memory ([decision 061](061-catch-up-order-kept-in-memory.md)), so nothing in a session reads a recording.

[writer]: ../areas/recording/log.md#2026-10-23-one-zstd-frame-flushed-each-second-keeps-a-busy-flights-recording-at-426-mb-an-hour-where-a-frame-ended-each-second-takes-667-mb
