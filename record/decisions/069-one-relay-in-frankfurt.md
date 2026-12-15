# 069: We run one relay, in Frankfurt

One relay of ours carries the sessions whose pilots can't connect directly, at `fra.relay.dualinput.app`.
This changes [decision 033](033-relays-run-iroh-relay-unmodified.md), which has at least two regions.
Decided by the user on 2026-11-20, for [stage 22](../areas/build/plan.md#22-github), and numbered on 2026-12-15 from the note in [the network's units](../areas/network/02-units.md).

## Context

Decision 033 chose at least two regions because a lost packet holds back the ones behind it longer the farther a pilot is from the relay.
With 3% of packets lost, the slowest packet in a hundred came 53ms late through a relay 22ms away, and 534ms late through one 131ms away (measured, 2026-10-10, [network log][n23]).
The design then named two servers, in New York and Frankfurt, at $4 to $6 a month each ([who hosts them](../areas/network/02-units.md#who-hosts-them)).

## Options

1. **Two relays, in New York and Frankfurt.**
   The second costs $4 to $6 a month, and one more server to keep running.
2. **One relay, in Frankfurt.**
   A relayed pilot in North America, on a connection that loses packets, hears ATC and sees traffic later than one in Europe.

## Decision

Option 2.
One relay costs less to run while Dual Input has no users (user, 2026-12-15).

## What it commits us to

- `src/relays/relays.toml` lists `fra` alone, so a relay added there reaches pilots with the next release.
- With one relay, every relayed session stops when it restarts or goes down, until the cores connect again.
- The rest of decision 033 stands: the relay is `iroh-relay` unmodified, it admits only Dual Input's tokens, it caps each client's rate, and a setting points a group at relays of its own.

[n23]: ../areas/network/log.md#2026-10-10-iroh-moves-to-the-relay-one-path-idle-timeout-after-a-direct-link-dies-and-back-within-60s-and-at-3-loss-its-tcp-relays-p99-lateness-grows-with-the-round-trip-to-the-relay-from-53ms-at-22ms-away-to-534ms-at-131ms
