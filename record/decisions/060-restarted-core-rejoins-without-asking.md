# 060: A restarted core rejoins without asking whether it's still in, and makes control itself when nobody holds it

A core that starts and finds a session file, which a core keeps on disk for as long as its pilot is in a session, dials its crew and rejoins as a late joiner as soon as a member answers, however long it was gone.
When nobody holds control, because the core was alone in its session or the other pilot's core restarted too, it makes control itself, naming its own pilot.
This changes [decision 037](037-while-a-link-is-lost.md), whose restarted core first asked the crew whether its pilot was still in, and covers two cases [decision 041](041-core-crash-comes-back-as-late-joiner.md) doesn't reach.
Decided by the user on 2026-10-18, in the design review after node 6 of the [architecture plan](../areas/architecture/plan.md), and on 2026-11-24, and numbered on 2026-12-15 from [the review's tentative decision](../areas/architecture/decisions.md#the-design-review-after-node-6-trims-parts-of-decisions-019-036-and-037-and-holds-each-entrys-writes-until-its-first-reading) and the [session log](../areas/session/log.md#2026-11-24-a-core-that-restarted-alone-in-its-session-never-learned-who-flies-so-it-takes-control-again-as-a-host-does).

## Context

The PF is the pilot flying, who holds control.
Decision 037 had a restarted core ask, because only a crew member had timed how long it was gone, and 30 minutes cut off ends the session for a pilot.
Decision 041 then brought every restarted core back as a late joiner, which makes how long it was gone irrelevant, and has it pass control on if it held it.

Passing control on assumes someone else is there to hold it.
In the sim on 2026-11-24, a core that restarted alone in its session flew on for over 3 minutes with nobody holding control, so nothing set the session's aircraft, and nobody was in the flight (measured on MSFS 2024, 2026-11-24, [session log](../areas/session/log.md#2026-11-24-a-core-that-restarted-alone-in-its-session-never-learned-who-flies-so-it-takes-control-again-as-a-host-does)).
A bench case with both cores restarting at once stalled the same way, with both links up (measured on our development machine, 2026-11-24, [session log](../areas/session/log.md#2026-11-24-two-cores-that-both-restarted-never-learned-who-flies-so-each-makes-control-itself-and-a-pfs-leave-in-preflight-whose-close-outruns-its-pass-is-a-known-limit)).

## Options

For a core with a session file:

1. **Ask the crew whether the pilot is still in.**
   The crew would say no only after 30 minutes cut off.
   In a crew of two, the other core has been cut off just as long and has left the session too, so nobody is there to say it.
2. **Rejoin when a member answers.**

For a core that finds nobody holding control:

1. **End the session.**
   The invite code goes with it, for a pilot who hasn't joined yet.
2. **Make control, naming its own pilot.**

## Decision

The last option in each group.
One of the cores has to hold control, and when two make it at once, the rule for two changes of one generation settles it: the lower pilot ID wins.

## What it commits us to

- A core back alone lists itself with the backend again and looks its invite code up 10s later, and the session ends if the backend no longer has the code.
- A core back alone keeps control when a pilot joins, where a core back with a crew passes it on.
- Preflight runs again for either, ending at once in the air, so on the ground the aircraft holds until the pilot presses Ready, even after a crash that came once preflight had ended.
- Three known limits stand (user, 2026-11-24), since a crash is a bug to fix rather than a state to recover from (user, 2026-10-12): a PC crash and a core crash at once can leave the aircraft unset until the pilot loads one, neither pilot hears the cue that control passed, and a crew of three needs the rule looked at again ([the session's units](../areas/session/02-units.md)).
