# 052: The EFB app is Dual Input's one full window, and the settings are edited there

Every screen a pilot uses Dual Input through is in the EFB app: hosting and joining, the crew, preflight, take-control and its binding, the settings, traffic, ATC audio, figures, and the recordings.
The desktop app's window shows only its own screens, and needs nothing from the core.
The core still keeps the settings.
This changes [decision 016](016-core-keeps-pilots-settings.md), whose desktop app edits the settings and whose EFB app offers none, and with it what decisions [006](006-core-catches-take-control-input.md), [007](007-core-runs-audio.md), [014](014-apps-find-core-through-port-file.md), and [019](019-input-and-audio-run-in-helper.md) have the desktop app do with the core.
Decided by the user on 2026-10-17, in node 6.16 of the [architecture plan](../areas/architecture/plan.md), for who may change a setting, and on 2026-10-25, in [stage 11b](../areas/build/plan.md#11b-the-apps), for where, and numbered on 2026-12-15 from two tentative decisions: [any client changes any setting](../areas/architecture/decisions.md#any-client-changes-any-setting-and-quits-and-a-setting-registers-its-label-and-what-its-type-doesnt-say), and [the one full window](../areas/interface/decisions.md#dual-inputs-one-full-window-is-its-efb-app).

## Context

Decision 016 kept the settings in the core, because the core acts on them in flight while the desktop app may be closed, and left the desktop app as the place to edit them, before the headset goes on.
That gave Dual Input two full apps, one on the desktop and one in the EFB.

## Options

1. **Two full apps,** with the settings only in the desktop app.
   A pilot in VR has to set everything before the headset goes on, as decision 016 has it.
2. **One full app, in the EFB.**
   Hosting and joining then wait until the sim is up, which costs a pilot little, since flying needs the sim anyway (user, 2026-10-25).

## Decision

Option 2.
The sim's EFB opens with the Tab key in every flight, whatever tablet the aircraft has of its own, and at the world map (reported by the user, 2026-10-25), and clicks, the wheel, focus, and typing reach our elements inside an EFB app (measured on MSFS 2024, 2026-10-25, [interface log][p19]).

## What it commits us to

- Any client may change any setting with one command, since every client is ours and on this PC, so a rule on which app may change which would guard nothing.
- The pilot binds the take-control input and picks the output device in the EFB app, so with no session, the core's helper runs only while the EFB app binds a key or lists the output devices.
- The desktop app holds no socket to the core.
  It opens one only to send Quit, when the pilot quits it or starts an update, and it finds the core for that through the port file.
- Start with Windows is the desktop app's own setting, which the EFB app shows and changes through [the link between the two](053-efb-app-links-to-desktop-app.md).
- No button in the EFB app brings the desktop app's window forward.

[p19]: ../areas/interface/log.md#2026-10-25-inside-an-efb-app-clicks-the-wheel-hover-focus-and-typing-reach-our-elements-and-a-127001-frame-as-mouse-and-keyboard-events-geist-loads-as-ttf-but-not-woff2-and-p18s-page-renders-there-with-tailwind-3
