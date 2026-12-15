# 067: Every screen of ours draws with React and one kit of our own components

The EFB app, the banner, and the desktop app's window draw with React and one kit of our own components, styled with Tailwind 3.
None of our pages bundles the MSFS Avionics Framework: the EFB app uses the EFB's own copy, and only to register itself.
This changes [decision 028](028-desktop-pages-react-vite-tailwind.md), which built the desktop app's pages with Vite and Tailwind 4 and shared no interface with the EFB app, and [decision 029](029-in-sim-interface-on-msfs-avionics-framework.md), which drew the EFB app and the banner with the framework, and it takes the framework out of what [decision 030](030-in-sim-code-es2017-esbuild.md) bundles.
Decided by the user on 2026-10-25 and 2026-11-01, in [stage 11b](../areas/build/plan.md#11b-the-apps), and numbered on 2026-12-15 from the tentative decisions on [the kit](../areas/interface/decisions.md#the-apps-draw-with-a-kit-of-our-own-components-styled-with-tailwind-3), [the banner](../areas/interface/decisions.md#the-banner-draws-with-react-and-the-kit), and [registering](../areas/interface/decisions.md#the-efb-app-touches-the-framework-only-to-register-through-the-efbs-own-copy).

## Context

Decisions 028 and 029 gave Dual Input two ways to draw: React on the desktop, and the framework's FSComponent in the sim, because Coherent GT, the sim's browser engine, lacks much of what a desktop interface uses.
Then the EFB app became [the one full window](052-efb-app-is-the-one-full-window.md), and its design grew to about 116 blocks that come and go and 65 lists.

## Options

1. **FSComponent in the sim, and React on the desktop.**
   FSComponent has no conditional rendering and no keyed list (read in `@microsoft/msfs-sdk` 2.3.3, `msfssdk.d.ts`), so we'd own a layer for both, and the desktop app's few screens would need a second set of components.
2. **React everywhere.**
   It costs a 196 KB bundle and about 12ms more when a page first draws (measured on MSFS 2024, 2026-11-01, [interface log][react]).
3. **Preact everywhere.**
   It's smaller, and it failed as shipped, since it calls `queueMicrotask`, which Coherent GT lacks (same entry).

Tailwind 4 was out for all three, since Coherent GT drops what its output is built on (measured on MSFS 2024, 2026-10-25, [architecture log][tailwind]).

## Decision

Option 2, with Tailwind 3.
React took a pilot's real clicks, wheel, and typing in the EFB's own document, and stayed within 0.1ms of FSComponent on a card-sized change (same entry as option 2).

## What it commits us to

- React is pinned to one version, and esbuild bundles it into each page in the sim at `es2017`, as decision 030 has our code in the sim compiled.
- Tailwind 3 reaches the kit through `msfs-tailwind`, a preset of ours that leaves out what Coherent GT can't draw.
- The kit is one package, `src/packages/ui`, and a component it lacks goes into it rather than into an app.
- The framework's rewrite of `for`-`of` loops, which decision 030 left open, has no framework code to rewrite.
- A sim update that changes the EFB's copy of the framework can reach our registration, and none of our screens.

[react]: ../areas/interface/log.md#2026-11-01-react-19-runs-in-the-efbs-own-document-and-takes-a-pilots-real-click-wheel-and-typing-and-on-a-card-sized-change-it-stays-within-01ms-of-fscomponent
[tailwind]: ../areas/architecture/log.md#2026-10-25-coherent-gt-drops-layer-oklch-color-mix-and-every-gap-but-grid-gap-so-tailwind-4s-output-cant-style-a-page-there
