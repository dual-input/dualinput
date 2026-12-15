# 057: Traffic and ATC audio are two roles, each a session key taken by a switch of its own

The traffic host and the ATC host are two roles: "Share my traffic" takes one and "Share my ATC" the other, and one pilot may hold both, either, or neither.
Each role is a session key, a named value every core in the session holds a copy of, and the key's value names the role's holder, so the code holds no table of roles.
The other pilots' sims each show a copy of every aircraft the traffic host shares.
A copy that hears nothing from the host for 15s is removed, but each machine remembers which aircraft it was, its identity, so the host's next sample of it brings it back.
This changes [decision 044](044-table-of-roles.md), whose one role covered both and whose stale copy lost its identity, and the same rule for a stale copy in [decision 035](035-channels-declare-how-they-travel.md).
Decided by the user on 2026-10-14, in node 5.1 of the [architecture plan](../areas/architecture/plan.md), for roles as session keys, and on 2026-10-31, in [stage 11b](../areas/build/plan.md#11b-the-apps), for the two switches, with a stale copy's identity kept since 2026-10-17, in node 6.14, and numbered on 2026-12-15 from the tentative decisions on [the two switches](../areas/interface/decisions.md#traffic-and-atc-audio-are-shared-apart-each-by-a-switch-of-its-own) and [roles as session keys](../areas/architecture/decisions.md#a-role-is-a-session-key-that-names-its-holder), and from [roles and members](../areas/session/01-roles-and-members.md#the-traffic-and-atc-host).

## Context

Decision 044 had one pilot host traffic and ATC audio together, taken by one switch, "Share my traffic and ATC", because two hosts looked too rare to support in v1.
Three things changed that:

- Traffic and ATC audio became two features, each deletable whole, so each declares a key of its own.
- The EFB app gave each a tab, and one switch had no clean place on two tabs.
- Some crews want one without the other: ATC without traffic suits a pilot whose traffic packs or scenery don't match the host's, and traffic without ATC suits a host whose injector has no ATC voice (user, 2026-10-31).

## Options

For the switch:

1. **One switch for both,** as decision 044 had it.
2. **One host, who picks either half.**
   Both keys would then have to name the same pilot, which takes a rule of its own.
3. **A switch for each, with no rule between them.**
   A crew whose ATC and traffic come from two pilots may hear ATC talk about aircraft they don't see, which they settle by voice.

For a copy that's gone 15s with no sample:

1. **Remove it and forget its identity,** as decision 044 had it.
   The host sends each object's sample at least every 5s and its identity once, so two lost in a row would take a parked aircraft away for the rest of the session.
2. **Remove it and keep its identity.**

## Decision

The last option in each group.
A session key already does what each role needs: any crew member may write it, the stamp settles two writes at once, it outlives a lost link, and the platform clears it when its holder leaves the session.

## What it commits us to

- Any pilot takes either role at any time by turning its switch on, which turns the old holder's off, and only leaving the session or turning it off releases it.
- A limit on who may hold a later role is a guard on writing its key, rather than a row in a table.
- The table in [roles and members](../areas/session/01-roles-and-members.md#the-table-of-roles) is documentation.
- The rest of decision 044 stands: how control moves, though not by voice, since the voice phrases left v1 (user, 2026-10-17), what makes a pilot in the flight, and that a role stays with its holder through a lost link, a flight left, or a crash.
