# 063: v1 builds no plugins, and a profile reads a gauge's JavaScript through `instrument()`

v1 has no plugin API, no plugin code, and no second runtime for one.
A profile reads a setting that lives only in a gauge's JavaScript with `instrument(key, path)`, and changes it only through the `H:` events the gauge already takes.
This changes [decision 020](020-plugin-code-runs-only-in-core.md), which had v1 build plugins for the Baron 58P, and [decision 046](046-sandbox-runtimes-and-limits.md), which gave each aircraft a runtime for its plugin beside its profile's, and it leaves the plugins in [decision 021](021-profiles-and-plugins-apart-from-releases.md)'s bundles for later.
Decided by the user on 2026-10-17, in node 6.15 of the [architecture plan](../areas/architecture/plan.md), and numbered on 2026-12-15 from its [tentative decision](../areas/architecture/decisions.md#v1-builds-no-plugins-and-a-profile-reads-a-gauges-javascript-through-instrument-and-writes-it-only-through-the-gauges-h-events).

## Context

v1 was to have one plugin, for the Baron 58P, whose job was to find the radio settings its gauges keep in their own JavaScript and hand them to the profile.
Reading those gauges showed that each such setting is a field the gauge's constructor sets and its `H:` events change (read in bksq-aircraft-baronpro 0.1.1, `KR87A.js`, `KAS297B.js`, and `bksq_wradar1.js`).
Profiles already fire `H:` events, so reading was the one thing the plugin could do that a profile couldn't.

## Options

1. **Build the plugin API for the 58P's plugin.**
   The design so far wasn't the one the user had in mind (user, 2026-10-17).
2. **Give profiles that read, and design plugins afresh when something needs them.**

## Decision

Option 2.
Reading was the one thing the plugin would do that a profile couldn't, and a profile can now do it.

## What it commits us to

- Our panel code reads each path every 250ms in the gauge's own panel.
  A path names the instrument's own data fields, ends in a number, text, or a boolean, and calls nothing, so a profile still can't reach files or the network.
- A profile that changes a gauge's setting checks the mode the gauge is in first, because the 58P's radar events do other things on its other pages, among them repairing an engine (read in the same files).
- The 58P's tablet failures and its ADF's elapsed seconds don't sync in v1.
- When plugins come, decision 020's rule still holds: their code runs only in the core, and never reaches the pilot's files or the network.
