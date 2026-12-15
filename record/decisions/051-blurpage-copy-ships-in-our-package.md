# 051: The BlurPage copy ships in our package

Our package carries one copy of the sim's BlurPage component, built from the sim's stock file as our `VCockpit.js` is, and a release follows any sim update that changes either file.
No program makes, watches, or remakes the copy on a pilot's PC.
This changes [decision 003](003-watcher-keeps-blurpage-copy-current.md), whose watcher made the copy on each pilot's PC.
Decided by the user on 2026-10-18, in node 6.17 of the [architecture plan](../areas/architecture/plan.md), and numbered on 2026-12-15 from its [tentative decision](../areas/architecture/decisions.md#the-desktop-app-writes-our-finished-package-wherever-its-missing-or-of-another-version-and-the-blurpage-copy-ships-in-it).

## Context

Our script gets into the main menu through a copy of BlurPage, one of the sim's UI components.
From there it does the work of the EFB app's Join button, taking a pilot from the world map into the crew's flight (measured on MSFS 2024, 2026-10-06, [interface log](../areas/interface/log.md#2026-10-06-our-copy-of-blurpage-brings-our-script-into-the-menu-from-the-first-screen-and-from-there-it-runs-the-whole-join-to-ready-to-fly)).
Decision 003 had a program on the pilot's PC make the copy from the sim's own file, so it would never fall behind a sim update.
By the time we designed how Dual Input installs, the stock files on our Steam install had last been written on 2025-11-04 (read on our development machine, 2026-10-18, [install log](../areas/install/log.md#2026-10-18-the-sims-blurpage-files-havent-changed-since-2025-11-04)).

## Options

1. **A program on the pilot's PC makes the copy and watches the sim's file,** as decision 003 had it.
   It has to read the sim's install folder, which a program may not be able to do for the Microsoft Store edition (unverified).
2. **One copy ships in our package.**
   It falls behind when a sim update changes BlurPage, until the release that follows it.

## Decision

Option 2.
The file rarely changes, every pilot gets the same copy, the Store edition's among them, and no PC reads or watches the sim's files.

## What it commits us to

- The stock files live in `src/sim-package/stock/`, and a build on a PC with the sim compares the sim's own with them ([the sim's stock files](../areas/build/01-the-build.md#the-sims-stock-files)).
- A sim update that changes BlurPage needs a release of ours, and until then pilots run a copy made from the older file.
- Quitting the desktop app, or turning off Start with Windows, has no effect on the copy.
- Decision 003's choice of BlurPage stands, and so does its rule that nothing falls back to another component.
