# 050: Dual Input has no watcher, and the desktop app does its jobs

The desktop app runs from the pilot's login as a tray icon and does the jobs the watcher had: it notices the sim, starts the core with every sim run and again after a crash, and keeps Dual Input up to date.
It keeps a core running while the sim runs, or while there's a session file, which the core keeps on disk for as long as its pilot is in a session, so its window neither starts a core nor keeps one running.
No Windows notification warns of a waiting update.
This changes [decision 002](002-core-starts-with-every-sim-run.md), whose watcher it replaces, and drops [decision 015](015-watcher-reads-files-core-writes.md), whose file only the watcher read.
Decided by the user on 2026-10-18, in node 6.17 of the [architecture plan](../areas/architecture/plan.md), and on 2026-10-25, in [stage 11b](../areas/build/plan.md#11b-the-apps), which took the open window out of what wants a core, and numbered on 2026-12-15 from its [tentative decision](../areas/architecture/decisions.md#dual-input-has-no-watcher-and-the-desktop-app-runs-from-login-as-a-tray-icon-doing-its-jobs).

## Context

The watcher was to be a small program that starts with Windows, beside the desktop app, a window the pilot opens when they want it.
Designing how Dual Input installs and updates showed what two programs cost:

- The watcher opened no socket to the core ([decision 014](014-apps-find-core-through-port-file.md)), so whatever either needed from the other took a file.
- The watcher would find and install the updates, while the apps were to show them.
- A pilot whose sim closed while the crew flies on still holds the session ([in the flight](../areas/session/02-units.md#in-the-flight)), and needs a core that comes back after a crash, with no sim to say so.

A week later, every screen that shows the core's state moved to the EFB app ([decision 052](052-efb-app-is-the-one-full-window.md)), so nothing in the desktop app's window needs a core.

## Options

For which program does the jobs:

1. **A watcher beside the desktop app,** as decision 002 had it.
   It needed a file each way, a quit message of its own, and a relay of its update's state to the apps (user, 2026-10-18).
   A Rust program showing only a tray icon took 1.0 MB (measured on our development machine, 2026-10-08, [architecture log](../areas/architecture/log.md#2026-10-08-a-tray-icon-alone-costs-10-mb-of-memory-in-rust-16-mb-in-net-native-aot-51-mb-in-winforms-and-397-mb-over-three-processes-in-electron)).
2. **The desktop app, from login, hiding its window when the pilot closes it.**
   A hidden window kept 72.3 MB (measured on our development machine, 2026-10-18, [install log][tray]).
3. **The desktop app, from login as a tray icon, destroying its window when the pilot closes it.**
   It took 2.2 MB before its first window, and 3.7 MB once that window was destroyed (same entry).

For when it wants a core:

1. **While the sim runs, its window is open, or a session file exists,** as it was settled first, on 2026-10-18.
   An open window then holds the core, and the core holds back an update.
2. **While the sim runs or a session file exists.**

For the warning of a waiting update, the one job that read decision 015's file:

1. **A Windows notification as the sim loads,** for a pilot whose last session was recent.
   Focus assist turns on by default while a game runs, and Do Not Disturb sends other apps' banners to the notification center (documented, [Focus](https://support.microsoft.com/en-us/windows/turn-off-notifications-in-windows-during-certain-times-81ed1b25-809b-741d-549c-7696474d15d3), [Notifications and Do Not Disturb](https://support.microsoft.com/en-us/windows/experience/notifications-and-do-not-disturb-in-windows)), so a pilot would rarely see it.
2. **No notification.**
   A pilot who is behind learns it when they join a crew on a newer version, which is when it matters ([installing and updating](../areas/install/01-installing-and-updating.md#when-the-app-checks)).

## Decision

The last option in each group.
One program shows its own state and sends the core the commands any client can, for a few MB more than the watcher would take.
Across four builds of how it looks for the sim, it took 3.8 MB to 4.9 MB with no window open, started the core 1.8s after the sim's process appeared, and started it again 2.0s to 2.4s after a crash (measured on our development machine with a stand-in for the sim, 2026-11-10, [install log][built]).

## What it commits us to

- The rest of decision 002 stands: the core starts with every sim run, and no code in the sim starts it.
- The desktop app starts the core again 2s after it exits with a code other than 0.
  An exit with 0 means the core chose to stop, so the app starts none until the sim next starts.
- The core exits once the sim has closed and no session is held, whatever window is open.
- A pilot who quits the desktop app, or turns off Start with Windows, has no core with the sim until they open the desktop app.
- One desktop app runs for each data folder, and starting a second opens the first one's window.
- The desktop app reads the port file to find a core it didn't start, and to quit one.
  Its figures leave the core out, since the core runs for the sim and isn't what a pilot asks about when they ask why the tray app is always running (user, 2026-11-03).
- The core writes no date of the pilot's last session.
- Keeping the BlurPage copy current isn't one of the jobs it took over, since the copy ships in our package ([decision 051](051-blurpage-copy-ships-in-our-package.md)).

[tray]: ../areas/install/log.md#2026-10-18-a-tauri-2-app-idles-as-a-tray-icon-in-22-mb-and-gives-back-webview2s-69-mb-once-its-window-is-destroyed-but-not-while-its-hidden
[built]: ../areas/install/log.md#2026-11-10-the-desktop-app-starts-the-core-18s-after-the-sim-and-20s-to-24s-after-a-crash-and-holds-its-02-of-a-core-only-with-a-walk-cheaper-than-toolhelps
