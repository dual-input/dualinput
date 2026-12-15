# 066: The core's timers run on a thread of their own, and nothing of it listens beyond the PC

The timers the core's loop sets wait on a high-resolution Windows timer, in a thread of their own, rather than on tokio.
The core listens only on 127.0.0.1, with no setting to open it further.
This changes [decision 027](027-core-runs-on-tokio.md), which runs the core's timers on tokio and lets the core listen beyond the PC, off by default.
Decided on 2026-10-15, in nodes 6.1 and 6.2 of the [architecture plan](../areas/architecture/plan.md), the listener by the user, and numbered on 2026-12-15 from the tentative decisions on [the timers](../areas/architecture/decisions.md#the-cores-timers-wait-on-a-high-resolution-waitable-timer-and-the-core-links-the-c-runtime-statically-with-its-fma3-math-off) and [the listener](../areas/architecture/decisions.md#v1-builds-no-listener-beyond-the-pc-and-the-protocol-leaves-room-for-one).

## Context

Decision 027 put all of the core's waiting work on tokio.
Measured on Windows, tokio's sleep woke up to 16.9ms late, about a frame at 60 fps, and asking Windows for a finer clock with `timeBeginPeriod(1)` didn't help in three of four runs (measured on our development machine, 2026-10-15, [core log][timers]).

The listener was for a tablet in a browser, a pick for after v1.

## Options

For the timers:

1. **tokio's.**
2. **A high-resolution waitable timer, on a thread of its own.**
   It woke at most 1.46ms late (same entry).

For the listener:

1. **Build it in v1, off by default.**
   No client in v1 could use it or test it, and the tablet's own design decides how its page is served and let in.
2. **Build none, and keep the protocol free of anything that assumes the client is on this PC.**

## Decision

The last option in each group.
tokio's sleep can miss a whole frame, where the waitable timer's worst was 1.46ms, and a listener nothing can use or test is better built with the tablet.

## What it commits us to

- The rest of decision 027 stands: the core's sockets and its slow work run on tokio.
- Letting a client in from beyond the PC is the tablet's design to make.

[timers]: ../areas/core/log.md#2026-10-15-a-high-resolution-waitable-timer-wakes-within-15ms-where-tokios-wake-up-to-17ms-late-and-the-cores-math-changes-with-the-c-runtimes-fma3-switch-and-with-its-version
