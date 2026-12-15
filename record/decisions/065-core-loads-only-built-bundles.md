# 065: The core loads only bundles that the profile builder built, and the index lists only the newest at each level

A bundle is one profile with its modules merged in and its scripts compiled.
The core never builds one: a published bundle comes from the profiles' site, and an author's own from a local folder the profile builder writes into.
A level is a number that says which releases can read a bundle, and the site's index lists, for each profile, only the newest bundle each level takes.
This changes [decision 021](021-profiles-and-plugins-apart-from-releases.md), whose core builds an author's bundle itself and whose index lists every bundle ever published.
Decided by the user on 2026-10-16, in node 6.8 of the [architecture plan](../areas/architecture/plan.md), and numbered on 2026-12-15 from the tentative decisions on [the builder](../areas/architecture/decisions.md#the-core-loads-only-bundles-which-the-profile-builder-builds-with-typescript-603-inside-quickjs-ng) and [publishing](../areas/architecture/decisions.md#ci-publishes-bundles-from-a-branch-it-only-adds-to-at-released-levels-and-the-index-lists-the-bundle-each-level-takes).

## Context

Building a bundle type-checks and compiles its scripts, which takes TypeScript.
Decision 021 had CI do it for published profiles, and the core do it for a local folder, so an author could test without publishing.

## Options

For an author's own bundle:

1. **The core builds it.**
   A compiler then ships to every pilot, for the few who author.
2. **A builder of its own builds it into a folder the core watches.**
   The profile extension carries that builder anyway, for its errors and completions.

For the index:

1. **Every bundle ever published.**
   It grows with each merge, and every core fetches it at each start.
2. **The newest bundle each level takes.**
   It grows with profiles and levels, not with merges.

## Decision

The last option in each group.
No pilot carries a compiler they'd never use, and one on an older release still finds the newest bundle they can read.

## What it commits us to

- CI, the builder's program, and the profile extension build with one engine, so a bundle comes out the same from each.
- CI publishes a bundle only at a level some release supports, since a level can still change until it ships.
- A published bundle's file stays on the site for good, whether or not the index still lists it, so a session pinned to it can fetch it.
- A local bundle wins over a published one for the aircraft it covers, and one that changes during a session goes to the crew as a test session.
- The rest of decision 021 stands: profiles update apart from releases, one repository holds them, nothing is signed, and a session pins one bundle by its hash.
