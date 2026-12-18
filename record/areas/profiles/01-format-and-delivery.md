# Profiles: format and delivery

```text
Purpose:     How a profile's script is limited, and how profiles are delivered to pilots.
Depends on:  ../sync/02-live-sync.md, ../sync/04-order-and-recovery.md, ../sync/05-units.md, ../architecture/01-spine.md, ../architecture/02-code-map.md, ../architecture/decisions.md, ../product/03-v1-scope.md, ../product/04-room-for-later.md, ../plugins/01-plugins.md, ../session/02-units.md, ../core/03-sim-seam-and-wasm-module.md, 02-units.md
Decides:     The sandbox's limits, and how profiles reach pilots, with the level of the format each needs.
```

> **Note**
> From 2026-12-18, the format itself, what this page said from "A profile" to "What fails a load" and in its notes on those sections, is in the project memory, under [Profiles](https://github.com/dual-input/memory/blob/main/parts/profiles.md), with its [variants](https://github.com/dual-input/memory/blob/main/parts/profiles/variants.md) and [modules](https://github.com/dual-input/memory/blob/main/parts/profiles/modules.md).
> What's left here, the sandbox, the repository, delivery, and levels, moves later, and the notes below keep only what they say of those sections.

> **Note**
> From 2026-12-16, a profile may hold `notes:`, what its pilots should know before they fly together ([the slip](../interface/decisions.md#the-authors-notes-are-a-handwritten-slip-on-home-before-a-session); user, 2026-12-16).
> In [levels](#levels), the block joins level 1 in place, as `checklist` did.
> A core of release 0.4.0 or earlier refuses a bundle that holds one, as an unknown block (read in Dual Input 0.4.0, `src/engines/profile-engine/src/blocks.rs` and `check.rs`), so a live profile gains one only once the release after it is out.

> **Note**
> From 2026-12-16, a profile or a module holds no `authors`: nobody owns a profile (user, 2026-12-06).
> In [levels](#levels), the field leaves level 1 in place, since no release before 1.0.0 freezes a level.
> The live files lose the line, and are published, before the release that drops it: that release's core refuses a bundle that has the line, and its builder, which the profiles' CI takes up within an hour, refuses the files.
> Release 0.4.0 reads a file and a bundle without the line, since the field was optional (read in Dual Input 0.4.0, `src/engines/profile-engine/src/blocks.rs` and `check.rs`).

> **Note**
> From 2026-12-15, a profile or a module may hold `checklist:`, whatever every pilot should do before they start flying ([issue 14](https://github.com/dual-input/dualinput/issues/14); user, 2026-12-15).
> In [levels](#levels), the block joins level 1 in place, as `exclude` did, and the levels example's `checklist:` at level 2 stays an example.
> A core of release 0.4.0 or earlier refuses a bundle that holds one, as an unknown block (read in Dual Input 0.4.0, `src/engines/profile-engine/src/blocks.rs` and `check.rs`), so a live profile gains one only once the release after it is out.

> **Note**
> From 2026-12-08, a module holds `maker` and `name` as a profile does ([09-getting-and-submitting](09-getting-and-submitting.md#a-profiles-post); user, 2026-12-08).
> In [levels](#levels), both stay at level 1: a release's builder from before 2026-12-08 refuses either in a module, so the profiles' modules gain them once the next release is out, whose builder the profiles' CI runs, and a bundle holds neither, so a core of any release reads it.

> **Note**
> From stage 25d, the profiles and modules live in a public repository of their own, `dual-input/profiles`, with `aircraft/` and `modules/` at its root, under the MIT license, and an author changes one through the profile extension, which submits it, rather than through a pull request of their own ([09-getting-and-submitting](09-getting-and-submitting.md); user, 2026-12-06):
>
> - In [the repository](#the-repository), the submission bot opens each pull request and merges it once someone allowed to approve it does, in place of the core team's review of each one, and the extension gets the profiles, in place of a sparse clone or GitHub's editor.
> - In [delivery](#delivery), the profiles' repository's CI builds and publishes with the profile builder of Dual Input's newest release ([02-units' note of stage 25d](02-units.md)).

> **Note**
> From 2026-12-06, a profile's import written as a key takes `exclude`, which lists the keys of the module's entries the profile leaves out (user, 2026-12-05 and 2026-12-06).
> In [delivery](#delivery) and [levels](#levels), `exclude` joins level 1 in place, as `variants` did.
> A bundle holds no `import`, and the builder writes into it only the entries the profile keeps, so `exclude` puts nothing in a bundle, and a core of release 0.2.0, whose checker refuses an `import` in a bundle too, needs no change (read in Dual Input 0.2.0, `src/engines/profile-engine/src/bundle.rs` and `check.rs`).

> **Note**
> From 2026-12-05, a variant's path may hold `*`, and an aircraft carries every variant that covers it (user, 2026-12-05).
> In [delivery](#delivery), a bundle writes each `variants` list as written, and an entry a module brings through imports with different lists keeps each list, so a core of release 0.2.0 refuses a bundle that holds one.
> CI refuses two profiles whose paths can cover one aircraft.

> **Note**
> From 2026-12-04, an `instrument()` may end in `.fallback(value)` (user, 2026-12-04).
> In [levels](#levels), the method joins level 1, and a core of release 0.2.0, whose name reader takes nothing after a call's `)`, refuses a bundle that holds one ([raw results](../../../experiments/areas/profiles/results/2026-12-04-fallback-on-0.2.0.txt)).

> **Note**
> From 2026-12-02, an item of `import` or `displays` may be a list item written as a key with its fields below it, as `- gns-430:` (user, 2026-12-02).
> In [levels](#levels), the key form joins level 1 itself.
> A core of release 0.2.0 reads each display as a name, so it refuses a bundle with a display written as a key, including one that an import brings.

> **Note**
> From 2026-12-02, a write function may call `wait(pace)`, which puts `pace` between the writes before it and the writes after it (user, 2026-12-02).
> `wait()` is part of level 1, so a core of release 0.2.0, whose write functions have no `wait()`, runs one that calls it as a function that throws, which writes nothing.

> **Note**
> From 2026-12-02, every entry may carry `notes` (user, 2026-12-02).
> In [levels](#levels), `notes` is a field of level 1, so a core of release 0.2.0, which reads level 1 without it, refuses a bundle whose entry carries notes.

> **Note**
> From 2026-11-28, both kinds of entry go in one block, `state:` since 2026-11-30, and in [delivery](#delivery) a bundle writes the state entries first and the event entries after them, each kind in its source's order (user, 2026-11-28 and 2026-11-30).

> **Note**
> From stage 22c, the format's audit before level 1 freezes (user, 2026-11-21):
>
> - In [levels](#levels), each level has a schema for a profile and one for a module, and a release that lets a profile do what a level's checker refused, such as `variants` in a module, raises the level, as a new field does, since a core on an earlier release would refuse the bundle.
> - In [the repository](#the-repository), CI holds a level's files only to release tags from 1.0.0 on, since nobody flies a release before it.
> - A profile's variants share its `name`, and once a profile has a second variant, the aircraft picker asks which one to load, naming each by its own `aircraft.cfg`'s `ui_type`, such as "Baron 58TC Professional" (read in bksq-aircraft-baronpro 0.1.1); v1's aircraft is the 58P alone.

> **Note**
> From stage 22d, which builds the profile extension ([03-the-extension](03-the-extension.md); user, 2026-11-22), the extension is the tool in [testing an edit](#testing-an-edit) that builds each save into the local folder, and does what this document asks of the IDE until the IDE comes.

Profiles live as flat files in `profiles/` in Dual Input's own public repository, where CI checks each one, works out the level of the format it needs, and publishes it on GitHub Pages as one file, with its modules in it, under its hash.
Each time the core starts, it brings its cache up to date from the published index, it loads every profile from that cache, and a session, which flies one aircraft, pins by its hash the PF's choice for it: a local bundle that covers the aircraft, or else the bundle the PF's cached index gives its level.

This answers node 4 of the [architecture plan](../architecture/plan.md#4-profiles-and-plugin-delivery).
The user chose each part of it with us on 2026-10-11 and 2026-10-12, and the reasons below are the ones that decided it.

## The sandbox

Each loaded aircraft gets one QuickJS-ng runtime in the core, for its profile's script, with the limits below, and a plugin's runtime waits for plugins' design ([no plugins in v1](../plugins/01-plugins.md#no-plugins-in-v1)).
The limits are for bugs, such as a loop that never ends or an array that never stops growing, not for bad actors, whom what a profile can reach already stops ([delivery](#delivery)).
Without them, an endless loop would stop every write from that profile, and a runaway allocation could run the PC short of memory, with the sim the likeliest thing to crash.

A profile's script gets no clock: its runtime leaves out `Date`, `performance`, and `Math.random`, so a script that has to wait asks the host for a timer ([one loop](../architecture/02-code-map.md#one-loop)).

| Limit | Value | Why that value |
| --- | --- | --- |
| Memory | 64 MB per runtime | QuickJS stopped a runaway allocation at this limit in 88ms, and the host ran on; an idle runtime held 0.9 MB, and a profile's state object should take a few MB at most (an estimate the 58P's profile measures) |
| Time | A count of QuickJS-ng's interrupt checks per call, about 100ms of a call on our development machine ([decision 047](../../decisions/047-sandbox-time-limit-counts-interrupt-checks.md)) | QuickJS stopped an endless loop at a limit of 100ms by the clock, and the host ran on; a call that does little can still wait behind other work on a PC MSFS keeps busy, so the limit sits far above what a healthy call takes, 100 write functions in 75µs, and a stuck call, a bug, holds up every input behind it for no longer |
| One entry's value | 4 KB, as sent | Numbers and switches never come near it; the KNS-81's 10 waypoints, the largest value we know of, would be a few hundred bytes (an estimate), and a cockpit change naming its entry and two pilots in full took 84 bytes ([network log](../network/log.md#2026-10-10-postcard-packs-every-v1-message-smallest-but-one-and-which-fields-a-message-carries-changes-its-size-more-than-the-format-does)) |

The memory and time figures were measured on our development machine, 2026-10-08, in a host doing nothing else, not inside a core at work ([architecture log](../architecture/log.md#2026-10-08-embedded-in-rust-quickjs-runs-100-write-functions-a-frame-in-75µs-idles-under-1-mb-and-holds-its-memory-and-time-limits-while-v8s-memory-limit-failed-until-turbofan-was-off)).
The state object needs no cap of its own, because a profile fixes its entries when it loads, and 4 KB bounds each.
All three values are starting values, and the 58P's profile shows what real use needs.

At a limit:

- A write function fails that write, and its entry is flagged as for a write that never landed.
  The entry also stops syncing on its own machine for the rest of the load, skipping arriving changes to it and sending none, because the core runs its features on one loop, where a stuck call holds up every input behind it ([budgets](../architecture/02-code-map.md#budgets)).
  The function runs only on a receiving machine, and the entry is still read from the sim ([a write function that hits its limit](../architecture/decisions.md#a-write-function-that-hits-its-limit-stops-its-entry-syncing-for-the-rest-of-the-load)).
- A value over 4 KB isn't sent, and its entry is flagged.

## The repository

Profiles and modules live as flat files in `profiles/` in Dual Input's own public repository, with each aircraft's profile in `aircraft/` ([profiles in this repository](../architecture/02-code-map.md#profiles-in-this-repository)):

```text
profiles/
  aircraft/
    bksq-baronpro.yaml
    a2a-pa24.yaml
  modules/
    gns-430.yaml
    gtn-650-750.yaml
```

- A profile's file is named for its developer, then its aircraft, with the developer's prefix as the developer's packages carry it, so Black Square's Baron Pro, in `bksq-aircraft-baronpro`, is `bksq-baronpro.yaml` (user, 2026-10-24).
- Each profile's latest version is always at its one path, and git keeps the rest.
- Nobody outside the core team gets write access, so no `CODEOWNERS` file names a profile's maintainers: the core team reviews and merges each pull request, and the profile's authors can review it too.
- An author finds a profile by browsing `profiles/aircraft/`, or by searching the repository for the aircraft's SimObjects folder, which the profile lists under `variants`, and the desktop app can link to the file of the profile it loaded.
- A pull request goes through CI's checks, which check and build the profiles against the profile engine at the same commit and fail when a released level's schema or declarations differ from its release tag, and once merged, CI publishes it.

### Testing an edit

- The author's local folder holds bundles that the profile builder, the profile extension, or the IDE wrote, and the core reads it before the published profiles: a bundle there overrides the published one for its variants ([the local folder](02-units.md#the-local-folder)).
- The builder is the same code CI runs, and type-checks and compiles with TypeScript 6.0.3 inside QuickJS-ng (measured on our development machine, 2026-10-16, [profiles log](log.md#2026-10-16-typescript-603s-compiler-type-checks-and-compiles-inside-quickjs-ng-as-under-node-in-09s-for-300-write-functions-on-a-1-mb-stack)), so a local bundle is the one CI would build from the same files.
  The core builds no bundle, and the match check shows a local one as "unpublished".

A test session is a session in which the author saves, their tool builds a new bundle into the local folder, and the author's core sends it to the crew, which reloads the session's profile on every machine, so a profile changes during a test flight with no new session (user, 2026-10-12 and 2026-11-21; [test sessions](02-units.md#test-sessions)).
The one-file bundle makes each reload one message, and a crewmate's core runs the author's exact bytes with no folder or compiler of its own.
Any member can be the author, and the newest save wins.
Node 4's review found three things a reload needs, and a reload is a load like any other, which has each:

- A plugin turned off starts again: v1 has no plugins, and an entry that stopped syncing for the rest of the last load syncs again under the new one.
- The reload skips catch-up's settling window, since the aircraft didn't load again: it counts as settled 30s after Ready to fly, not after the load ([an aircraft that loaded before its session](../sync/04-order-and-recovery.md#an-aircraft-that-loaded-before-its-session)).
- A pilot who joins or rejoins gets the current bundle, which isn't on Pages, from the PF's core.

## Delivery

On each merge, CI builds every profile into a bundle and publishes static files on the repository's GitHub Pages site, apart from Dual Input's releases, from a branch it only adds files to ([publishing](02-units.md#publishing)):

- **A bundle** is a profile in this same YAML format, with its modules merged in, so it has no `import`.
  It gets one hash, over its bytes, and one [level](#levels), which the index carries rather than its bytes.
  A bug report can carry the exact profile a session ran as one text file.
- **`index.json`** lists only the bundles some level takes, each with its profile's path, the variants it covers, its hash, the date CI published it, and its level.
- **Every bundle** at a level a release supports is published under its hash and kept for good.

The core uses them:

1. Each time it starts, the core fetches `index.json` and downloads, for each profile, the newest bundle at or below its own level that its cache lacks, and checks that the bytes match the hash; it builds no bundle.
   The core starts with every sim run ([tentative decisions](../architecture/decisions.md#the-core-starts-with-every-sim-run)), so a bundle CI publishes reaches a pilot at their next sim start.
2. It loads a profile from its cache whenever the spine's [what moves them](../architecture/01-spine.md#what-moves-them) says to, such as when a session starts with the aircraft already loaded, so a load never waits on the network.
3. A session flies one aircraft, its PF's ([roles and members](../session/01-roles-and-members.md#the-pf)), and the PF's profile loader pins by its hash a local bundle that covers that aircraft, or else the bundle its cached index gives its level ([the pin](02-units.md#the-pin)).
   It writes the pin as a session key whenever the aircraft changes before preflight ends, and whenever the key holds none and its choice becomes one ([which bundle a session pins](../session/02-units.md#which-bundle-a-session-pins)).
   After preflight ends, the pin changes only from none, or to a new local bundle in a test session, so outside one a pinned bundle stays for the rest of the session; a pilot whose cache lacks a published pin fetches it by its hash, and no core fetches a local one, which the PF's core sends to the crew instead ([tentative decisions](../architecture/decisions.md#profiles-and-plugins-reach-pilots-apart-from-dual-inputs-releases), [test sessions](02-units.md#test-sessions)).
4. Offline, the core uses what it has cached.

- **Why Pages:** GitHub Pages "sites have a soft bandwidth limit of 100 GB per month", and a published site "may be no larger than 1 GB" (documented, [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)), while GitHub's REST API allows an unauthenticated address 60 requests an hour (documented, [rate limits for the REST API](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)).
  FS Copilot's 58P profile, merged but for its five modules, is 59 KB (read on disk, FS Copilot profiles, `profiles/bksq-aircraft-baronpropress.yaml`), and a pilot downloads each bundle once, so 1,000 pilots taking 50 bundles that size, a hypothetical count, take about 3 GB once, and after that only what CI publishes, plus the index at each start (arithmetic).
  Pages answers a repeat fetch of an unchanged file with a 304 and no body, so a start with nothing new published costs one answer of headers (measured on 2026-10-16, [profiles log](log.md#2026-10-16-github-pages-answers-a-repeat-fetch-of-an-unchanged-file-with-a-304-and-no-body-and-compresses-what-it-sends-when-asked)).
- **Nothing is signed.** A profile's script can't touch files or the network, so a bundle published from a hijacked repository could spoil flights and do nothing more.
  The hash check guarantees that pilots pinned to one bundle run identical bytes.
  If a later plugin needs the pilot's files, signing comes back with it, with a key kept off GitHub, since a key CI holds would sign whatever a hijacked repository asks.

A profile carries no version or date of its own: the core computes the hash, and the date is when CI published it, so neither can be forgotten or wrong, and a copy passed around for testing shows as "unpublished".

## Levels

The format has one level, an integer that goes up by 1 whenever a Dual Input release adds anything to it: a block, a field, a name call, or a method on the chain.
Levels only add, so a Dual Input runs every bundle at its own level and below, and each release carries the highest level it supports.

CI works out each bundle's level, so no author writes one.
It checks the profile's YAML against each level's schema and type-checks its script against each level's declarations, and the lowest level that passes both is the bundle's.

For example, with hypothetical releases and dates:

1. Dual Input 1.0 ships at level 1, and on 2026-10-20 the 58P's profile is published using level 1 alone, so the index lists its bundle, hash `a1b2…`, at level 1.
2. Dual Input 1.1 ships at level 2, adding a `checklist:` block, and on 2026-11-05 the profile gains one; level 1's schema refuses the unknown block and level 2's passes, so the index adds hash `c3d4…` at level 2.
3. Two pilots on 1.1 both take `c3d4…`, and a pilot still on 1.0 takes `a1b2…`, the bundle from before the checklist, which loads, and flies with pilots on 1.0, who take the same.

A fix published after the checklist reaches only pilots on 1.1 or later, so a pilot who doesn't update Dual Input keeps the older bundle, bug included.
FS Copilot shows what levels prevent: its fork's new `pointer:` key "bricks profile loading on older releases" (FS Copilot fork, `record/pointer-forwarding/docs/11-fsc-implementation-plan.md`, item 6), because an unknown key emptied the whole profile (fsc-editor, `docs/sim-vars/18-language-core.md`, `key-unknown`).

## Deferred

Each of these waits until a profile or plugin needs it, and adding it takes a new level and changes no profile already written:

- **Settings on following machines,** such as a failure rate of 0 on the Baron's tablet, which also need a rule for what happens when control passes.
- **A request field** for ground operations.
- **How a plugin changes an aircraft's files.**
- **Libraries** that plugins share.
- **Reading an aircraft's client data,** among the plugin APIs that plugins' design brings.
- **Locations for a module's entries,** given by the profile that imports it.

## Left open

Nothing in this design is left open.
