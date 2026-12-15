# 053: The EFB app and the desktop app talk directly, over a fixed local port

The desktop app serves the state of updates, the firewall rule, and Start with Windows on 127.0.0.1:47914, and the EFB app connects to it there and asks it to act on them.
This changes [decision 008](008-every-link-ends-at-core.md), under which no two components talk to each other except through the core.
Decided by the user on 2026-10-25, in [stage 11b](../areas/build/plan.md#11b-the-apps), for updates and the firewall rule, with Start with Windows added as the link was built, and numbered on 2026-12-15 from its [tentative decision](../areas/interface/decisions.md#the-desktop-app-tells-the-efb-app-about-updates-and-the-firewall-over-a-fixed-local-port).

## Context

The desktop app finds and installs updates and adds the firewall rule, and the pilot sees both in the EFB app, [the one full window](052-efb-app-is-the-one-full-window.md).
The desktop app's window keeps no core running and needs none ([decision 050](050-desktop-app-does-watchers-jobs.md)), so it holds no socket to the core that could carry either.

## Options

1. **Through the core,** as decision 008 has every link.
   The desktop app would hold a socket to the core for facts the core has no use for.
2. **A direct link, on a fixed port.**
   Another program could take the port first, and the EFB app then shows no update.

The record weighed no other way for the EFB app to find the desktop app.

## Decision

Option 2.
What crosses is small, and missing it costs a pilot the update's notice and no part of a session.

## What it commits us to

- The EFB app can ask the desktop app to check for updates, install one, restart the sim, fix the firewall rule, and turn Start with Windows on or off, and for nothing else.
- The desktop app answers only a page with the sim's `Origin`, so no page in a browser reaches it, and it closes a socket that sends none, where the core accepts one ([decision 013](013-core-accepts-sim-origin-or-none.md)), since only the EFB app has a reason to connect.
- The port is written in two places, `DESKTOP_PORT` in `src/engines/messages/src/desktop.rs` and in `src/platform/efb-shell/src/desktop-link.ts`, which change together.
- With another program on the port, or no desktop app running, the EFB app shows no update, no firewall row, and no Start with Windows switch.
- A developer's second desktop app runs without this server.
- Two links don't end at the core: this one, and the desktop app's to the release host, which decision 008 gave the watcher.
  Every other link still does.
