# Profiles: format and delivery

```text
Purpose:     How a profile is written, checked, limited, and delivered to pilots.
Depends on:  ../sync/01-profile-entries.md, ../sync/02-live-sync.md, ../sync/04-order-and-recovery.md, ../sync/05-units.md, ../architecture/01-spine.md, ../architecture/02-code-map.md, ../architecture/decisions.md, ../product/03-v1-scope.md, ../product/04-room-for-later.md, ../plugins/01-plugins.md, ../avatars/01-avatars.md, ../session/02-units.md, ../core/03-sim-seam-and-wasm-module.md, 02-units.md
Decides:     A profile's syntax, fields, and file layout; how its script names and writes things; how a write is checked; what fails a load; the sandbox's limits; and how profiles reach pilots, with the level of the format each needs.
```

> **Note**
> From 2026-12-16, a profile may hold `notes:`, what its pilots should know before they fly together, which home in the EFB app shows before a session ([the slip](../interface/decisions.md#the-authors-notes-are-a-handwritten-slip-on-home-before-a-session); user, 2026-12-16):
>
> ```yaml
> notes: |                                      # hypothetical
>   Set the tablet's **failure rate to 0** on every PC, since each sim rolls its own failures.
>
>   What doesn't sync yet:
>   - The tablet's own pages
>   - The ADF's elapsed timer
> ```
>
> - Its text takes a little markup: paragraphs, a blank line apart; `- ` lists; `1. ` lists, counted from their first number; `**bold**`; and `_underline_`.
>   A line break inside a paragraph or an item reads as a space.
>   It's a little of Markdown, which authors know from Discord and GitHub, with underline where Markdown has italic, since the slip's handwriting has no italic.
> - What an author types out of habit reads too, `*word*` and `__word__` as an underline and `* ` and `+ ` as a list item, and the formatter writes each in the form above.
> - An underscore inside a word underlines nothing, so `fuel_pump_1` stays a name.
> - An entry's `notes` take the same markup.
> - In [what fails a load](#what-fails-a-load), what the markup doesn't take fails nothing: it's a warning, `notes-markup`.
>   Pilots see a heading, a link, or a table as typed, and the items of a list inside a list level with the ones above them.
>   Text over several lines with no `|` gets the same warning, since YAML joins its lines, which runs paragraphs and a list's items together.
>   A YAML list under `notes:`, with no `|`, fails with `type`.
> - In [modules](#modules), a module holds no `notes:` block, and its entries' notes show with the profile's.
> - In [layout](#layout), `notes` goes between `status` and `aircraft`, with a blank line before it, so what pilots read of the whole profile is at the top of the file (user, 2026-12-16).
> - In [levels](#levels), the block joins level 1 in place, as `checklist` did.
>   A core of release 0.4.0 or earlier refuses a bundle that holds one, as an unknown block (read in Dual Input 0.4.0, `src/engines/profile-engine/src/blocks.rs` and `check.rs`), so a live profile gains one only once the release after it is out.

> **Note**
> From 2026-12-16, a profile or a module holds no `authors`: nobody owns a profile, so the line of names at the top of the file goes (user, 2026-12-06):
>
> - A profile's contributors are the people whose submissions to it merged, whom the submission bot keeps and the docs' Supported aircraft page shows ([linking Discord](09-getting-and-submitting.md#linking-discord)).
> - In [layout](#layout), `aircraft` follows `status`.
> - In [what fails a load](#what-fails-a-load), a file or a bundle that still has the line fails with `unknown-block`.
> - In [levels](#levels), the field leaves level 1 in place, since no release before 1.0.0 freezes a level.
>   The live files lose the line, and are published, before the release that drops it: that release's core refuses a bundle that has the line, and its builder, which the profiles' CI takes up within an hour, refuses the files.
>   Release 0.4.0 reads a file and a bundle without the line, since the field was optional (read in Dual Input 0.4.0, `src/engines/profile-engine/src/blocks.rs` and `check.rs`).

> **Note**
> From 2026-12-15, a profile or a module may hold `checklist:`, whatever every pilot should do before they start flying, for the best experience of the aircraft, such as a display's page to open or a setting to turn off ([issue 14](https://github.com/dual-input/dualinput/issues/14); user, 2026-12-15):
>
> ```yaml
> checklist:
>   ifd_page:                                   # hypothetical
>     name: IFD 1 and 2
>     value: Map page
>     description: Press the page knob until the map shows
>     variants: ifd
> ```
>
> - `name` and `value` are required, and `description` and `variants` optional.
>   An item's key takes an entry's form, and is unique among the checklist items of the profile and its modules, though an entry may share it.
> - `value` is text, shown as written, so a number or a boolean goes in quotes, as `'29.90'`, since YAML reads a plain one as 29.9; in [what fails a load](#what-fails-a-load), one without quotes fails with `type`.
> - In [modules](#modules), a module's items follow its entries' rules: they apply where its imports do, and can't name `variants`.
>   `exclude` names entries alone, so a profile can't leave out a module's item until one needs to.
> - In [layout](#layout), `checklist` goes between `displays` and `state`, since hundreds of entries would bury it below them, and an item's fields go in the order above.
> - In [counting into a shadow value](#counting-into-a-shadow-value), a `default` goes on every pilot's checklist, above these items ([sync log](../sync/log.md#2026-12-15-a-control-set-to-its-default-during-preflight-turned-back-as-the-flight-started-since-its-turns-moved-its-shadow-value)).
> - In [levels](#levels), the block joins level 1 in place, as `exclude` did, and the levels example's `checklist:` at level 2 stays an example.
>   A core of release 0.4.0 or earlier refuses a bundle that holds one, as an unknown block (read in Dual Input 0.4.0, `src/engines/profile-engine/src/blocks.rs` and `check.rs`), so a live profile gains one only once the release after it is out.

> **Note**
> From 2026-12-13, in [state entries](#state-entries), "on that machine" is every machine where the entry fires or Dual Input writes it, as [01-profile-entries](../sync/01-profile-entries.md)' note of 2026-12-13 has it ([sync log](../sync/log.md#2026-12-13-an-entrys-ignore-held-only-on-the-machine-that-sent-the-change-so-a-replayed-press-would-send-its-consequence-back); user, 2026-12-13).

> **Note**
> From 2026-12-08, in [modules](#modules), a module holds `maker` and `name` as a profile does, and needs both, since they title its post on Dual Input's Discord server, "GNS 530 · Asobo", and two makers can build the same instrument ([09-getting-and-submitting](09-getting-and-submitting.md#a-profiles-post); user, 2026-12-08):
>
> - A module of the sim's own systems, such as fuel, has `maker: none`, a word an author reads as YAML's `null` isn't, and its post goes by its name alone.
> - In [what fails a load](#what-fails-a-load), a module without `maker` or `name`, or with `maker: null`, fails the load.
> - In [levels](#levels), both stay at level 1: a release's builder from before 2026-12-08 refuses either in a module, so the profiles' modules gain them once the next release is out, whose builder the profiles' CI runs, and a bundle holds neither, so a core of any release reads it.

> **Note**
> From stage 25d, the profiles and modules live in a public repository of their own, `dual-input/profiles`, with `aircraft/` and `modules/` at its root, under the MIT license, and an author changes one through the profile extension, which submits it, rather than through a pull request of their own ([09-getting-and-submitting](09-getting-and-submitting.md); user, 2026-12-06):
>
> - In [the repository](#the-repository), the submission bot opens each pull request and merges it once someone allowed to approve it does, in place of the core team's review of each one, and the extension gets the profiles, in place of a sparse clone or GitHub's editor.
> - In [delivery](#delivery), the profiles' repository's CI builds and publishes with the profile builder of Dual Input's newest release ([02-units' note of stage 25d](02-units.md)).

> **Note**
> From 2026-12-06, a profile's import written as a key takes `exclude`, which lists the keys of the module's entries the profile leaves out ([profiles log](log.md#2026-12-06-an-imports-exclude-leaves-out-entries-its-module-brings-and-the-profile-may-define-its-own-under-their-keys); user, 2026-12-05 and 2026-12-06):
>
> - In [modules](#modules), a profile that takes the G1000 module without two of its buttons writes:
>
>   ```yaml
>   import:
>     - asobo_mpa_g1000:
>         variants: g1000
>         exclude:
>           - g1000_softkey_1_mfd
>           - g1000_map_range_mfd
>   ```
>
>   Each item is an entry's exact key, with no `*`, so a module's new entry never drops out unseen.
>   `exclude` also reaches the entries of the modules its module imports, as `variants` does.
>   An excluded entry is in none of the profile's files, so a write function that reads it, the profile's or another of the module's, fails TypeScript's check as a read of a key no entry has.
>   A profile replaces the module's entry by excluding it and defining its own under the same key, and those reads then reach the profile's entry.
>   When two imports reach one module, an entry that one of them excludes stays wherever the other applies: where `gns` imports `adf`, a profile that imports `gns` for `basic`, excluding the entry `adf`, and imports `adf` for `g1000`, keeps that entry on `g1000` aircraft and not on `basic` ones.
>   A module can't use `exclude`, as it can't use `variants`.
>   Excluding a module's displays, and excluding an entry from some variants alone, wait for a profile that needs them.
>   The checker skips an excluded entry, so a mistake in an entry that every importing profile excludes shows no error until a profile keeps it, though the check of a module's quotes still reads the whole file.
> - In [layout](#layout), an import's fields run `variants`, then `exclude`, and the formatter writes `exclude` a line to a key, as it writes `ignore`.
> - In [what fails a load](#what-fails-a-load), an excluded key that names no entry the import brings fails with `exclude-missing`, so a module that renames an entry fails every profile that excludes it.
>   The error names the key, the module, and the nearest key the import does bring.
>   An import of a missing module adds no error for its keys beside its `module-missing`.
> - In [delivery](#delivery) and [levels](#levels), `exclude` joins level 1 in place, as `variants` did.
>   A bundle holds no `import`, and the builder writes into it only the entries the profile keeps, so `exclude` puts nothing in a bundle, and a core of release 0.2.0, whose checker refuses an `import` in a bundle too, needs no change (read in Dual Input 0.2.0, `src/engines/profile-engine/src/bundle.rs` and `check.rs`).

> **Note**
> From 2026-12-05, in [what fails a load](#what-fails-a-load), `variant-overlap` refuses a profile whose presets and patterns in one folder would have the checks across variants walk more than 1,000 aircraft, as ten patterns that can each match anywhere in a part do ([profiles log](log.md#2026-12-05-each-write-function-is-checked-once-for-each-way-what-it-reads-differs-and-a-save-checks-only-what-changed); user, 2026-12-05).

> **Note**
> From 2026-12-05, a preset's path may hold `*`, and an aircraft carries every variant that covers it, which replaces the inheritance, the expanded lists, and the copied points of the note of 2026-12-04 below ([profiles log](log.md#2026-12-05-a-variants-path-may-be-a-pattern-and-an-aircraft-carries-every-variant-that-covers-it); user, 2026-12-05):
>
> - In [the aircraft and its variants](#the-aircraft-and-its-variants), a `*` after a path's folder stands for any text, none included, within one part of the path, and a folder is named exactly.
>   An aircraft carries every variant one of whose paths covers it, the most specific first: a preset, then a pattern, then a folder.
>   So the IFD's aerial advertising preset, `asobo_c172sp/presets/workingtitle/c172sp_ifd_aerialad`, carries `basic`, `ifd: asobo_c172sp/presets/workingtitle/c172sp_ifd_*`, and `aerial_advertising: asobo_c172sp/presets/*/c172sp_*_aerialad`.
> - In [state entries](#state-entries), [event entries](#event-entries), [seats](#seats), [modules](#modules), and [displays](#displays), a `variants` list applies to an aircraft when it names a variant the aircraft carries, or names none, and leaves out none it carries.
>   A preset gets whatever names its folder's variant because that variant covers it too, so `[basic, -ifd]` loads in every aircraft of `basic`'s folder but the IFD's presets.
> - In a `location` map, an aircraft takes the point of the most specific variant it carries that the map gives one, and two patterns that give an entry a point each and can cover one aircraft fail with `location-tie`.
> - In [what fails a load](#what-fails-a-load), `variant-path` refuses a `*` in a folder and `**`, and `variant-none` refuses a list that applies on no aircraft the profile covers, as `[ifd, -basic]`.
> - In [delivery](#delivery), a bundle writes each list as written, under `variants`, and an entry a module brings through imports with different lists keeps each list, so a core of release 0.2.0 refuses a bundle that holds one.
>   CI refuses two profiles whose paths can cover one aircraft, a pattern and a preset it matches included.

> **Note**
> From 2026-12-04, a variant that names a preset inherits each variant that names the preset's folder, and the field this document and its notes call `only` is `variants`, a list that leaves a variant out with `-<id>` ([profiles log](log.md#2026-12-04-a-presets-variant-inherits-its-folders-variants-replaces-only-and-a-020-core-reads-the-expanded-bundle); user, 2026-12-04):
>
> - In [the aircraft and its variants](#the-aircraft-and-its-variants), loading `asobo_c172sp/presets/workingtitle/c172sp_ifd_passengers` makes its variant, `ifd_passengers`, and the variant that names `asobo_c172sp`, `basic`, both active, so whatever names `basic` reaches the IFD's preset too.
> - In [state entries](#state-entries), [event entries](#event-entries), [seats](#seats), [modules](#modules), and [displays](#displays), `variants` takes the IDs `only` took, and `-ifd_passengers` leaves that variant out, with whatever inherits it, so `-basic` leaves out the IFD's preset too.
>   A list that only leaves variants out, as `variants: -ifd_passengers`, applies to every variant but those.
>   In [layout](#layout), `variants` takes `only`'s place among an entry's fields.
> - In a `location` map, a preset's variant with no point of its own takes the point of the variant that names its folder, as `ifd_passengers` takes `basic`'s.
> - In [what fails a load](#what-fails-a-load), `only` in a profile or a module fails with `unknown-field`, as any field the format lacks does; a list that leaves out every variant it names, as `[ifd_passengers, -basic]`, fails with `variant-none`; and a `-` with no ID fails with `variant-unknown`.
>   Where inheriting makes two entries watch one name in a preset's variant, as when `gns`, imported for `basic`, brings an entry that watches a name an `ifd_passengers` entry also watches, `watch-twice` goes on that import, or on the entry's own `variants` when the profile wrote the entry, and says to leave the variant out with `-ifd_passengers`.
> - In [delivery](#delivery), a bundle writes each list as the plain variant IDs it applies to, under the key `only`, which the checker reads as `variants` in a bundle alone, and gives `location` a point for each variant that takes its folder variant's, so a core loads whatever lists the one variant it picks, with no inheritance of its own.
>   A core of release 0.2.0 reads such a bundle as the builder meant it.

> **Note**
> From 2026-12-02, an item of `import` or `displays` may be a list item written as a key with `only:` below it, as `- gns-430:`, so a profile limits a module or a display to some of its variants ([profiles log](log.md#2026-12-02-an-import-or-a-display-takes-only-and-a-020-core-refuses-a-bundle-whose-display-has-one); user, 2026-12-02):
>
> - In [modules](#modules), an import with `only` brings its module's entries, displays, and imports to those variants alone, and a module two imports reach applies to the variants of both, or to every variant once either has no `only`.
>   A module still can't use `only`, in its own `import` and `displays` as on its entries.
> - In [displays](#displays), a display takes `only`, and one named twice applies wherever either does.
> - In [what fails a load](#what-fails-a-load), `only` on a display loads, and `only` naming an unknown variant fails, as on an entry.
>   An item written as a key fails with `type` when it has no dash, when it holds more than one key, or when what's below the key isn't fields, and a field other than `only` fails with `unknown-field`.
> - In [delivery](#delivery), a bundle writes its import's variants as the `only` of each entry a module brought, and a display with `only` as a key with `only:` below it.
> - In [levels](#levels), the key form joins level 1 itself.
>   A core of release 0.2.0 reads each display as a name, so it refuses a bundle with a display that has `only`, including one that an import with `only` brings, and reads a bundle whose imports alone take `only`, since it already reads `only` on a bundle's entries.

> **Note**
> From 2026-12-02, in [write functions](#write-functions), `wait(pace)` puts `pace` between the writes before it and the writes after it, so a write function can hold a button between its push and its release, for the cockpit's animation and sound ([sync's units](../sync/05-units.md)' note of 2026-12-02; user, 2026-12-02):
>
> - It takes a pace as `.every()` does, which TypeScript checks as it's typed and the sync engine fails the write over when it doesn't read as one, and returns nothing.
>   A wait with no write after it does nothing, since it has nothing to space.
> - It's there for looks, and its hover says to avoid it: while it waits, every later cockpit change from the crew waits behind it on the receiving PC, so a press written as the event the cockpit acts on, where there is one, syncs without the lag.
> - The function doesn't pause, so `state` after a `wait()` still reads the cockpit as it was when the function ran.
> - The cockpit stream holds every later arrival behind a write that waits but the next of the same entry, which it hands over at once.
>   For an event entry, that newer firing replaces the write, as a new value cuts a stepping write short, so the actions after the wait never go: a crew member's second long press during a hold sends a push, a push, and a release.
>   For a state entry, the newer value waits for the write's last action, and then works out its own writes from where that write lands ([sync's units](../sync/05-units.md)' note of 2026-12-02).
>   The author writes the release in every path the function takes, and a profile's reload during a wait leaves the button held until someone presses it.
> - In [what fails a load](#what-fails-a-load), a script that declares `wait` fails the build, as one that declares `write` does, and a write line's expression that calls it fails with `line-expression`, since a line is one action.
> - `wait()` is part of level 1, so a core of release 0.2.0, whose write functions have no `wait()`, runs one that calls it as a function that throws, which writes nothing.
>
> The C172's long press of its autopilot's BARO button asked for it: written as a push, 16 writes of a dummy `L:` variable 100ms apart, and a release, the hold wrote 16 times to the sim and showed 16 writes in the Sync log for each press.

> **Note**
> From 2026-12-02, in [what fails a load](#what-fails-a-load), a `B()`, `K()`, or `H()` that a profile sends, in a `write`, a `toggle`, a stepping write's `inc` or `dec`, or a write function's `write()`, fails with the error `sent-name` when its name is empty or holds any character but letters, digits, and `_ - . : [ ]`, since our module fires nothing for such a name; a write function's fails as it runs ([profiles log](log.md#2026-12-02-calculator-code-calls-the-presets-of-the-c172-classics-uid-input-events-so-our-module-sends-their-names); user, 2026-12-02).
> A name a profile only watches takes any character, since the sim reports it by its own spelling.

> **Note**
> From 2026-12-02, the field this document calls `description` is `notes`, and every entry may carry it, an event entry as well as a state entry ([profiles log](log.md#2026-12-02-an-entrys-description-is-notes-on-every-entry-which-a-020-core-refuses-in-a-bundle); user, 2026-12-02):
>
> - In [layout](#layout), `notes` comes right after `name`, so a formatted state entry's fields run `name`, `notes`, `read`, `tolerance`, `write`, `default`, `owner`, `only`, `ignore`, `location`, and `deadband`, and an event entry's `name`, `notes`, `on`, `write`, `only`, `ignore`, and `location`.
> - In [what fails a load](#what-fails-a-load), `description` fails with `unknown-field`, as any field the format lacks does.
> - In [levels](#levels), `notes` is a field of level 1, so a core of release 0.2.0, which reads level 1 without it, refuses a bundle whose entry carries notes.

> **Note**
> From 2026-11-30, in [modules](#modules), an import is the module's path from `profiles/modules/` without `.yaml`, as `gns-430` or `garmin/gns-430`, so a module may sit in a subfolder there ([profiles log](log.md#2026-11-30-an-import-completes-on-the-line-enter-makes-and-names-its-module-from-profilesmodules); user, 2026-11-30).
> The examples below still write `modules/` before a module's path, which names a file in `profiles/modules/modules/` and fails the load as a missing module, so read `modules/gns-430` there as `gns-430`.
> In [what fails a load](#what-fails-a-load), a missing module's error names the nearest module, and a module imported twice in one file is a warning.

> **Note**
> From 2026-11-29, a name's text on a YAML line takes double quotes when it holds more single quotes than double, as a script's strings do, where the note of stage 22d below has single quotes alone outside scripts ([03-the-extension](03-the-extension.md)'s note of it; user, 2026-11-29).

> **Note**
> Since 2026-10-25, two forms fail at build or load rather than at every run, where [writing](#writing) and [event entries](#event-entries) allow them (user, 2026-10-24 and 2026-10-25; [sync log](../sync/log.md#2026-10-24-stage-13s-sync-engine-passes-every-case-that-needs-no-sim-and-its-cockpit-stream-replays-a-cut-at-its-senders-gaps-and-catches-a-late-joiner-up-between-bench-cores)):
>
> - An event entry's `write` takes no `toggle` or stepping map, since an event has no value of the cockpit's to compare or step from: a toggle event is written as a name on its own, `write: K('TOGGLE_BEACON_LIGHTS')`, a value the aircraft keeps out of sight is a state entry counting into a shadow value, and an event carrying a count of steps takes a write function.
> - A write function's `write()` on an `L:` or `A:` variable needs a value, which level 1's declarations require, so TypeScript refuses `write(L('X'))`; and a `K:` event with `value` among its values, written with none, takes the function's own value there.

> **Note**
> Stage 11b's tentative decision that [the profile format gains a name, a status, and an entry's notes](../interface/decisions.md#the-profile-format-gains-a-name-a-status-and-an-entrys-notes) adds `maker` and `name`, the aircraft's maker and model apart, and `status`, how well a shared cockpit works in the aircraft, to [a profile's top-level keys](#a-profile) at level 1, and an optional `description` to a state entry, until the apps' design confirms it (user, 2026-10-26, 2026-10-30, 2026-11-01, and 2026-11-25).

> **Note**
> In [write functions](#write-functions), a state entry's function may return the value its entry will read once the write lands, a number or a text of the entry's type, and the sync engine waits for that reading in place of the value it gave the function; an event entry's function still returns nothing.
> The Baron 58P's heading-bug preset turns degrees into 1/16,384ths of a turn, so a written 1° read back as 1.0107°, which matched no write and went back to the crew as the pilot's own turn ([sync log](../sync/log.md#2026-11-16-the-drift-after-a-handover-was-the-hosts-heading-bug-which-no-write-moved-after-its-first-and-every-_set-preset-that-missed-took-the-value-of-its-first-call); user, 2026-11-17).

> **Note**
> From stage 22c, the format's audit before level 1 freezes ([profiles log](log.md#2026-11-21-the-formats-audit-before-level-1-freezes-puts-maps-on-their-own-lines-types-instrument-readings-and-names-one-layout); user, 2026-11-21):
>
> - A map goes on its own lines, and a bracketed map, `{…}`, anywhere in a profile fails the load, with an error that shows the map written out, since YAML splits one at its commas: `{toggle: K('X', 2, 6)}` reads the name's values as keys.
>   So [writing](#writing)'s `toggle` example is `write:` with `toggle: K('TOGGLE_BEACON_LIGHTS')` on the line below it, and a list keeps both of the forms in [a profile](#a-profile).
> - A file may start with a UTF-8 byte-order mark, which the reader skips.
> - In [names](#names), `instrument(key, path)` reads a number, and `instrument(key, path, 'string')` reads text, as a string unit does on `A()`; a reading of the other kind is an error ([its values](../plugins/01-plugins.md#its-values)).
> - [Layout](#layout) gives the one layout a formatter writes.
> - In [levels](#levels), each level has a schema for a profile and one for a module, and a release that lets a profile do what a level's checker refused, such as `only` in a module, raises the level, as a new field does, since a core on an earlier release would refuse the bundle.
> - In [the repository](#the-repository), CI holds a level's files only to release tags from 1.0.0 on, since nobody flies a release before it.
> - A profile's variants share its `name`, and once a profile has a second variant, the aircraft picker asks which one to load, naming each by its own `aircraft.cfg`'s `ui_type`, such as "Baron 58TC Professional" (read in bksq-aircraft-baronpro 0.1.1); v1's aircraft is the 58P alone.

> **Note**
> From stage 22d, which builds the profile extension ([03-the-extension](03-the-extension.md); [profiles log][22d]; user, 2026-11-22):
>
> - In [layout](#layout), the top-level keys come in this order: `maker`, `name`, `status`, `authors`, `aircraft`, `import`, `displays`, `state`, `events`, `seats`, since an airliner's profile may hold hundreds of seats, and a bundle's keys follow it.
> - Outside scripts, a profile takes single quotes only: a double-quoted string in a YAML value, or in a name call on a YAML line, is an error, which shows it in single quotes, while a script takes any string JavaScript takes.
>   A formatter writes a value plain where YAML reads it as the same text, and in single quotes where it doesn't.
> - In [layout](#layout), a heading's rule runs on to column 100, as in `# ═══ ELECTRICAL ═══…`, so a section shows as a line across the file in any editor, and a formatter writes fsc-editor's forms of a heading that way too.
> - A formatter reflows each paragraph of a comment to 100 columns, and a line holding only `#` ends a paragraph, while a heading, a line laid out by hand, an entry set aside in a comment, and a comment after a value keep their lines, as [comments](03-the-extension.md#comments) gives them.
> - In [what fails a load](#what-fails-a-load), a script that declares `state`, `write`, `L`, `A`, `B`, `K`, or `H`, the names Dual Input gives every script, fails the build, so a script's `state` and `write` are always Dual Input's; `value` stays free, since every write function names its parameter `value` ([checks](03-the-extension.md#checks)).
> - What this document asks of the IDE's editor, such as filling in `dec`, `wrap`, and `range` once `inc` is typed, the profile extension does until the IDE comes, and the extension is the tool in [testing an edit](#testing-an-edit) that builds each save into the local folder.

> **Note**
> In [layout](#layout), a formatter lays out a script's JavaScript rather than leaving its lines as they are, and writes a script it finds on the `write:` line as a `|` block, as [scripts](03-the-extension.md#scripts) gives (user, 2026-11-23).

> **Note**
> In [what fails a load](#what-fails-a-load), a script in an author's files that isn't a `|` block fails with the error `script-block`: a folded block, `>`, and a plain or quoted script, each of which YAML reads with its line breaks as spaces (user, 2026-11-25).
> An author then learns one form, and the formatter lays out only that one.

> **Note**
> In [displays](#displays), a `WasmInstrument|` key loads as any display does, and [what fails a load](#what-fails-a-load) holds no `WasmInstrument|` display, since whether a WASM instrument takes a replayed press depends on how its aircraft builds it, which the profile's author tests ([profiles log][wasm]; user, 2026-11-26).

> **Note**
> From stage 22l, in [names](#names), `B(name, value)` names an input event's preset with the value it always sends, as `B('UNKNOWN_COVER_PITOT_Set', 1)`, since the Cessna 172's pitot cover flips only when its preset gets 1, and a `toggle` fires its name with no value ([profiles log][22l]; user, 2026-11-27):
>
> - It goes only where the engine sends a name with no value of the entry's: a `toggle`, a stepping write's `inc` and `dec`, and `write()` in a function, which then takes no value of its own.
>   In a `watch`, an `ignore`, or a `write` that's a name, it fails the load.
> - It takes at most one value, a number, since a preset's first, `p0`, is the only one we've measured.
> - The probe that found this sent `K:COVER_SET` through `_EX1` as `[2 1]`, the order [names](#names)' `K('SOME_EVENT', 3, value)` sends, and the C172 ignored it, while it acted on the same values from calculator code, so that form failed for this event; whether an index sent through `_EX1` works for other events, `K:KOHLSMAN_SET` among them, stays unverified.

> **Note**
> From stage 22m, every `K:` event a profile writes goes as calculator code from our module, where [which call sends an event](#which-call-sends-an-event) sends it by SimConnect's legacy call or `_EX1`, since the C172's covers ignored `K:COVER_SET` through SimConnect and took it as calculator code ([profiles log][22m]; user, 2026-11-27):
>
> - The engine writes the event's values last to first, with calculator code's count of them before the name when there's more than one, so `K('COVER_SET', 2, value)` with 1 runs `1 2 (>K:2:COVER_SET)`.
> - In [names](#names), a `K()` name that starts with a count, as `'2:COVER_SET'`, fails the load, since a count an author writes goes stale when they add a value.
> - FS Copilot, which [which call sends an event](#which-call-sends-an-event) cites as sending every `K:` event with `_EX1`, runs each one as calculator code too, as it runs every write it makes.

> **Note**
> From stage 22n, in [names](#names), `Z(name, unit)` names a `Z:` variable, which the SDK also calls `L:1:`: a local variable of which each instance of an aircraft has its own copy, where an `L:` is one for the whole sim, and in which MSFS 2024's own behavior templates keep their state ([profiles log][22n]; user, 2026-11-27):
>
> - It takes a unit as `L()` does, `Number` if left out, and goes wherever `L()` goes.
> - A `Z:` variable has one spelling: an `L()` name that starts with `1:`, as `L('1:X')`, fails the load, with an error that names `Z('X')`, though SimConnect reads `L:1:X` as the same variable.
> - In [what fails a load](#what-fails-a-load), a script that declares `Z` fails the build, as one that declares `L` does.

> **Note**
> From 2026-11-28, a profile holds every entry in one block, `entries:`, in place of `state:` and `events:`, so a section's heading holds a panel's switches and its buttons together (user, 2026-11-28).
> The Baron 58P's autopilot modes and its go-around button sat 650 lines apart, one in each block, and a block of each kind under every heading would have kept them split inside each section, with YAML refusing the repeated keys.
>
> - A state entry reads its value with `read:`, in place of `watch:`, and an event entry follows its event with `on:`, so an entry's kind shows on its own line: `read: L('X')` is a value, and `on: L('X')` a pulse.
> - In [what fails a load](#what-fails-a-load), an entry with both `read` and `on` fails, and one with neither fails with an error that names both.
> - A script's `state` holds the entries with `read:`, since an event entry has no value.
> - `write: none` marks a read-only entry, which this document calls watch-only.
> - In [layout](#layout), the top-level keys come in this order: `maker`, `name`, `status`, `authors`, `aircraft`, `import`, `displays`, `entries`, `seats`; a bundle writes the state entries first and the event entries after them, each kind in its source's order.
> - The examples below still write `state:`, `events:`, and `watch:`, which read as `entries:`, and `read:` or `on:`.

> **Note**
> From 2026-11-29, in [what fails a load](#what-fails-a-load), an `instrument()` path fails only with an empty name in it, as `a..b`, since a path is names separated by dots whatever each name holds ([01-plugins](../plugins/01-plugins.md)'s note of 2026-11-29; [profiles log](log.md#2026-11-29-an-instrument-path-takes-any-name-between-its-dots-and-the-inspectors-review-fixed-five-bugs); user, 2026-11-29).

> **Note**
> From stage 24, a formatter places each line of a file by its key before it reads the file as YAML, so a line at the wrong indent no longer leaves the whole file as typed ([03-the-extension](03-the-extension.md)'s note of stage 24; user, 2026-11-29):
>
> - In [what fails a load](#what-fails-a-load), a key the formatter would place somewhere else fails, with an error that names where it would go, since the formatter places a line by its key alone: an entry keyed `range` right after a stepping write would move into that write's map.
>   So an entry's key can't be an entry's field, such as `name` or `write`, a key of a write's or a count's map, such as `toggle` or `range`, or a top-level key; a seat's key can't be a seat's field or a top-level key; and a variant ID can't be `variants`, `pace`, or a top-level key.
> - In [pace](#pace), a pace may also be written with a space before `ms`, as `40 ms`, and with `frame` or `frames` whatever its number, as `2 frame`, and a formatter writes them `40ms` and `2 frames`.
>   A chain's `.every()` takes only `1 frame`, `<number> frames`, and `<number>ms`, which its type checks as it's typed.
> - In [layout](#layout), a name call takes one space after each comma and none inside its brackets, as `K('COVER_SET', 0, value)`; a value YAML reads as a boolean is `true` or `false`, never `True`; a heading's ASCII forms take two characters too, `# -- Title` and `# == TITLE`; and a comment holding only a heading's rule, as `# ═══` or `# ──`, is a divider, a rule to column 100 that no outline holds and that ends no section.

> **Note**
> From stage 25, one rule says where a write's value goes, a write line can convert the value, and a state entry's function says what its entry will read with `expect()` ([the build plan's stage 25](../build/plan.md#25-a-writes-value-its-expressions-and-expect); user, 2026-11-29):
>
> - In [names](#names), a name call gives its event's or variable's values in the order the SDK documents them, and the written value goes where `value` stands, or after the call's other arguments when it holds no `value`, where names puts it first.
>   So `K('COVER_SET', 2)` sends 2, then the value, as the SDK's "[0]: Cover ID [1]: Boolean" orders them, and names' `K('KOHLSMAN_SET', 2)`, meant for altimeter 2, is `K('KOHLSMAN_SET', value, 2)`, since the SDK's text for it is "[0]: Value to set [1]: Altimeter index" (read in fsc-editor, `src/main/catalog/sdk-var-catalog.json`, which holds the SDK's text for each event); written `K('KOHLSMAN_SET', 2)`, it sends 2 as the setting.
>   In a script, `write(K('X', 2), v)` sends 2, then `v`.
> - `value` may stand in any call that takes a value, so `B('X_Set', value)` and `L('X', value)` write as `B('X_Set')` and `L('X')` do, and `H()` takes none.
> - In `L()`, `A()`, and `Z()`, the unit comes before the value, and a text in quotes is the unit while anything else is the value, so `L('X', Math.round(value))` sets `L:X` in its default unit, and `A('X', 'Percent', value * 100)` sets `A:X` in percent.
>   A variable that holds text names its unit, `'string'`, so a text in quotes is never its value.
> - In [writing](#writing), a write line's name call takes JavaScript expressions of `value` among its values, as `write: K('KOHLSMAN_SET', Math.round(value * 16), 0)`, so a write that only converts the value needs no function.
>   An expression names `value` and JavaScript's own names, such as `Math.round`, and none of the names Dual Input gives a script, `state`, `write`, `expect`, or a name call, so a write that reads another entry or writes twice stays a function.
>   A call's other values are texts in quotes and numbers as written, and anything else is an expression, which names `value`: `K('X', 2 * 8, value)` fails the load with `line-expression`, since `2 * 8` is a constant, and a constant in place of the value stays out until a profile needs one.
>   YAML reads a colon followed by a space in a plain value as the start of a map, so a line whose expression holds one, as a ternary's `? 1 : 0` does, goes in a `|` block, which takes a name call as the line does.
>   `B()` with a number of its own, as `B('UNKNOWN_COVER_PITOT_Set', 1)`, keeps the places stage 22l's note gives it: a toggle, a stepping write, and `write()`.
> - In [write functions](#write-functions), a state entry's function calls `expect(reading)` to say what its entry will read once its writes land, in place of the value the note above on a returned value has it return, and what a function returns goes unused.
>   A run that calls `expect()` a second time fails, since an entry has one reading to check, so an `expect()` on each branch of an `if` loads, and a function that calls none leaves the engine waiting for the value it gave the function.
>   A write line takes no `expect()`, so a write that the sim reads back as another value is a function, as the C172's altimeter and the Baron 58P's heading bug are.
> - In [what fails a load](#what-fails-a-load), an event entry's function that names `expect` fails the build, since an event has no reading, and a script that declares `expect` fails it, as one that declares `write` does.

> **Note**
> From 2026-11-29, in [names](#names), a variable's unit in a profile's fields that's a letter or two off one of the SDK's units, as `Feeet`, warns, an empty unit is a missing one, and any other unit loads as written, with a unit inside a script unchecked ([profiles log](log.md#2026-11-29-the-units-changes-review-found-a-bracketed-lists-unit-completing-as-a-call-and-an-empty-unit-warning-as-a-typo-of-meters)), since the SDK's own variable pages name units its units page leaves out, as `Feet per second` ([profiles log](log.md#2026-11-29-a-names-unit-completes-from-the-sdks-158-units-and-only-a-unit-a-letter-or-two-off-one-of-them-warns-since-the-sdk-names-units-its-list-leaves-out); user, 2026-11-29).
> `src/engines/profile-engine/units.txt` holds the units, and `A()` still takes one every time.

> **Note**
> From stage 25c, in [names](#names), a text among a `K()` name's values is the name of one of the aircraft's components, such as an electrical line, which our module writes as calculator code's `'BUS_1_To_AVIONICS_BUS_1'_n`, so the sim turns it into the component's index, as the cockpit's own code has it do: `K('ELECTRICAL_LINE_CONNECTION_SET', 'BUS_1_To_AVIONICS_BUS_1', value)` with 1 runs `1 'BUS_1_To_AVIONICS_BUS_1'_n (>K:2:ELECTRICAL_LINE_CONNECTION_SET)` ([the build plan's stage 25c](../build/plan.md#25c-a-components-name-among-a-k-events-values); user, 2026-11-29).
>
> - A name takes letters, digits, and `_` only, and [what fails a load](#what-fails-a-load) fails any other with an error that says so, since a quote in it would end the code's text.
> - In a script, `write(K('X', 'BUS_1'), v)` sends the name, then `v`, as a write line does.

> **Note**
> From stage 25b, a state entry may take `tolerance`, a positive number in the units its `read` gives, under which the sync engine counts two of the entry's values as the same, by the rules of [05-units' note of stage 25b](../sync/05-units.md), while catch-up's order, and `state` outside the case below, still take every reading ([the build plan's stage 25b](../build/plan.md#25b-a-tolerance-on-a-state-entry); user, 2026-11-29):
>
> - In [state entries](#state-entries), `tolerance` goes after `read`, so a formatted entry's fields run `name`, `description`, `read`, `tolerance`, `write`, `default`, `owner`, `only`, `ignore`, `location`, and `deadband`, and a hover gives the tolerance in the read's unit.
> - It's for a value the aircraft moves slowly on its own, as the C172's gyro drifts the heading indicator's setting about 7° an hour in one run with the engine idling ([profiles log](log.md#2026-11-29-the-c172s-heading-indicator-keeps-its-setting-as-the-gyros-drift-which-moves-on-its-own-so-a-state-entry-gains-a-tolerance)).
>   The C172's entry takes `tolerance: 0.1`, so the flying machine sends it once for each 0.1° of drift, where without one it sends at every reading.
> - A change smaller than the tolerance can go unseen on the other cockpit, so two cockpits can differ by up to the tolerance on each side, plus however far a write lands from its value.
>   In the C172 that's 0.1° on each side, plus up to 0.5° from where its write lands, since its write turns the card by a whole degree, as our routine host sends a `K:` event's values as integers.
>   That 0.5° holds if `K:GYRO_DRIFT_SET` adds exactly what it's given, which the user read by eye to about a degree, as Runs of 5, 2, 0, 20, and -9 moved the drift by those values (measured on MSFS 2024, 2026-11-29, [raw readings](results/2026-11-29-c172-heading-indicator.txt)); a fraction it adds or loses is unmeasured.
> - In [write functions](#write-functions), while an entry has a value pending from a run of its own function that wrote something, that function reads the newest such value as its own entry's property of `state`, with or without a tolerance, so a function that turns its entry by a difference, as the C172's heading indicator turns its card with `K('GYRO_DRIFT_SET')`, adds each arrival's turn once; every other function reads the reading.
> - A tolerance the value crosses at every reading acts as none, and so does one finer than `f32` can tell apart at the entry's values.
> - In [what fails a load](#what-fails-a-load), `tolerance` fails the load when it isn't a positive number, and on an event entry, a counting read, or a read of text, such as `A('TITLE', 'string')`, each with an error that names the field.

> **Note**
> From 2026-11-30, the block that holds every entry, which the note of 2026-11-28 above names `entries:`, is `state:`, named for state sync, the feature that reads it, as `displays:` holds what pointer sync replays into and `seats:` what the avatars sit in (user, 2026-11-30).
>
> - An event entry goes in `state:` too, though a press isn't state, and a script's `state` still holds only the entries with `read:`, so TypeScript refuses `state.go_around` when `go_around` is an event entry.
> - In [layout](#layout), the top-level keys come in this order: `maker`, `name`, `status`, `authors`, `aircraft`, `import`, `displays`, `state`, `seats`.
> - An entry's key can't be `state`, since it's a top-level key, and can be `entries`.
> - The examples below write state entries in `state:` and event entries in `events:`, and both kinds go in `state:`.

> **Note**
> From 2026-12-03, in [names](#names), `O(name, unit)` names an `O:` variable, a cockpit component's own, by the component's path and the variable's name after it, as `O('CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON:_ButtonAnimVar')`, so a profile can play the press of a button whose own code sends only an `H:` or `K:` event ([profiles log][o]; user, 2026-12-02):
>
> - It takes a unit as `L()` does, `Number` if left out, and goes wherever `L()` goes; the core reads and writes it through SimConnect as `O:` and the name.
> - In [what fails a load](#what-fails-a-load), an `O()` name with no path before its variable, with an empty part between its `:`s, or with `O:` in front fails the load, and a script that declares `O` fails the build.
> - SimConnect takes any path, so only the sim can say whether one names a component: authoring checks each `O()` path while the author is in a session's flight, and a wrong one shows in its name's box and in Run's preview, and Run won't send it ([04-the-extension-in-the-sim](04-the-extension-in-the-sim.md)'s note of 2026-12-03).

> **Note**
> From 2026-12-04, in [names](#names), an `instrument()` may end in `.fallback(value)`, which it reads where its path meets `null` or `undefined` ([01-plugins](../plugins/01-plugins.md)'s note of 2026-12-04; [profiles log][fallback]; user, 2026-12-04).
>
> - In [what fails a load](#what-fails-a-load), each of these fails the load:
>   - a `.fallback()` after any call but `instrument()`
>   - a `.fallback()` whose value isn't text on a read of text, or a number on a read of a number
>   - any method but `.fallback()` after a name call
> - In [levels](#levels), the method joins level 1, and a core of release 0.2.0, whose name reader takes nothing after a call's `)`, refuses a bundle that holds one.

[fallback]: log.md#2026-12-04-an-instrument-ending-in-fallback-reads-its-value-where-its-path-meets-null-or-undefined-and-a-020-core-refuses-the-bundle
[o]: log.md#2026-12-03-profiles-name-a-components-o-variable-with-o-and-authoring-checks-its-path-in-the-flight
[22n]: log.md#2026-11-27-l1-is-z-msfs-2024s-own-templates-keep-their-state-in-it-and-the-format-gains-z
[22m]: log.md#2026-11-27-the-baron-took-each-index-event-of-its-profile-through-simconnect-and-as-calculator-code-so-a-profiles-k-events-go-as-calculator-code
[wasm]: log.md#2026-11-26-a-wasminstrument-display-loads-and-ticks-like-any-other-and-its-profiles-author-tests-whether-it-syncs
[22l]: log.md#2026-11-27-the-c172s-pitot-cover-takes-kcover_set-from-calculator-code-and-not-through-simconnect-and-flips-only-when-its-preset-gets-1-so-b-takes-a-value-of-its-own
[22d]: log.md#2026-11-22-the-profile-extensions-design-finds-what-vs-code-reads-of-a-vsix-and-a-language-what-vsce-costs-and-what-zed-allows-and-the-format-puts-seats-last-and-takes-single-quotes

A profile is one YAML file, and wherever a value names or writes something in the sim, it's JavaScript calling functions Dual Input defines.
`L('BKSQ_MixtureLeverPosition_1')` names a variable, and `write()` is the one call that writes.
Profiles live as flat files in `profiles/` in Dual Input's own public repository, where CI checks each one, works out the level of the format it needs, and publishes it on GitHub Pages as one file, with its modules in it, under its hash.
Each time the core starts, it brings its cache up to date from the published index, it loads every profile from that cache, and a session, which flies one aircraft, pins by its hash the PF's choice for it: a local bundle that covers the aircraft, or else the bundle the PF's cached index gives its level.
v1 has no plugins: a profile watches a setting in a gauge's JavaScript through `instrument()`, and writes it through the gauge's `H:` events.

This answers node 4 of the [architecture plan](../architecture/plan.md#4-profiles-and-plugin-delivery).
A profile's shape, a block of state entries, a block of event entries, and a writer, is [01-profile-entries](../sync/01-profile-entries.md)'s, and this document gives it a syntax; a note at the top of 01-profile-entries says where this document changes it.
The user chose each part of the format with us on 2026-10-11 and 2026-10-12, and the reasons below are the ones that decided it.

## A profile

```yaml
authors: James Smith                          # hypothetical

aircraft:
  variants:
    press: bksq-aircraft-baronpropress

import: modules/kfc-150                       # hypothetical module

state:
  mixture_1:
    name: Left mixture
    watch: L('BKSQ_MixtureLeverPosition_1')
    write: L('BKSQ_MixtureLeverPosition_1')
    owner: pilot_flying
    location: [0.21, 0.55, 1.92]              # hypothetical

events:
  radar_alert:
    name: Radar alert
    watch: H('bksq_wradar1_radarAlertToggle')
    write: H('bksq_wradar1_radarAlertToggle')

displays: BlackSquareTablet                   # hypothetical identifier

seats:
  pilot:
    name: Pilot
    hip: [0.31, 0.12, 1.40]                   # hypothetical numbers
    knees: [-0.044, 0.218]
    feet: [-0.198, 0.51]
    eye: [0.643, -0.054]
```

The 58P's mixture lever drags `L:BKSQ_MixtureLeverPosition_1`, and the aircraft's behavior code writes the stock mixture from it, and its weather radar's gauge fires `H:bksq_wradar1_radarAlertToggle` (read in bksq-aircraft-baronpro 0.1.1, `model.base\BaronProfessional_Base_INT.xml` and `bksq_wradar1.js`).

| Top-level key | What it holds |
| --- | --- |
| `authors` | Who wrote the profile, as free text, shown wherever the profile is credited |
| `aircraft` | The variants the profile covers, and a pace for the whole aircraft |
| `import` | The modules it uses |
| `state` | [State entries](#state-entries) |
| `events` | [Event entries](#event-entries) |
| `displays` | The panels pointer sync replays presses into |
| `seats` | Where each seated figure sits |

A field that takes a list also takes one item on its own, so `only: press` means `only: [press]`, and a list can be written in YAML's block form or its bracketed form.
The loader ignores comments, and the IDE reads and writes section headings in them by fsc-editor's convention, `# ═══ TITLE` for a section and `# ── Title` for a subsection, so one file holds what would otherwise be a folder of files (fsc-editor, `docs/profile-format.md`).

## Layout

Every profile and module takes one layout, which a formatter writes and a reviewer can expect:

- The top-level keys come in this order: `maker`, `name`, `status`, `authors`, `aircraft`, `import`, `displays`, `seats`, `state`, `events`, with a blank line before `aircraft` and before each key after it.
- An entry's fields come in the order of its table in [state entries](#state-entries) or [event entries](#event-entries), with `description` after `name`.
- Each level indents 2 spaces.
- A map goes on its own lines.
  A list of numbers or variant IDs goes on one line in brackets, as `range: [0, 359]`, and a list of names takes a line for each.
- A script is a `|` block, indented 2 spaces from its key, and a formatter leaves its lines as they are.
- A heading is `# ═══ TITLE` for a section and `# ── Title` for a subsection, at its entries' indent, with a blank line before it unless it opens its block.
  A formatter reads fsc-editor's forms as headings too: those that pad the line to 78 columns with `═` or `─`, and the ASCII forms, `# === TITLE ===` and `# --- Title ---` (fsc-editor, `docs/profile-format.md`).
- A comment above an entry stays with the entry.
- Entries have no blank line between them but before a heading, lines have no trailing spaces, and the file has LF line ends and one newline at its end.

## Names

A name says what something in the sim is, and never acts.

| Call | Names | Arguments after the name |
| --- | --- | --- |
| `L(name, unit)` | An `L:` variable | A unit, `Number` if left out |
| `A(name, unit)` | An `A:` variable, with its index in the name, as in `'GENERAL ENG THROTTLE LEVER POSITION:1'` | A unit, always |
| `B(name)` | An input event: watched, its value; written, the preset its name gives, such as `B('ELECTRICAL_Battery_1_Toggle')` | None |
| `K(name, ...values)` | A `K:` event | The event's other values |
| `H(name)` | An `H:` event | None |
| `instrument(key, path)` | A value in a gauge's JavaScript, which a state entry may watch and nothing may write ([the instrument name](../plugins/01-plugins.md#the-instrument-name)) | A dotted path from the instrument's object, after the instrument's key |

- `A()` takes a unit every time, because the unit sets the scale and more than one resolves.
  Of the 2,464 `A:` lines in FS Copilot's profiles that carry both a written unit and a documented one, 549 disagree, such as `Position 16k` for a percentage, and they work, since both machines run the same profile (counted by fsc-editor, `docs/sim-vars/18-language-core.md`, the struck row on unit categories).
  The IDE fills in the documented unit.
- A unit on `B()`, `K()`, or `H()` is an error.
  60 `H:` lines in FS Copilot's profiles carry a `Bool` that the calculator ignores (same document, `get-unit-meaningless`); that a unit means nothing on `B:` and `K:` names too is unverified.
- A string unit reads text, as in `A('TITLE', 'string')`.
- `K()`'s other values go after the value a write passes: `K('KOHLSMAN_SET', 2)` is meant to set altimeter 2 only.
  As calculator code, `2 16272 (>K:2:KOHLSMAN_SET)` set only altimeter 2 on the Baron 58P (measured on MSFS 2024, 2026-08-29, fsc-editor, `docs/sim-vars/build/v1-log.md`, "The arity probes: bare K: pops one and broadcasts; bare B: writes are per-preset dead air"); that the index sent as `_EX1`'s second value does the same is unverified.
  For an event that takes the written value later in its list, `value` marks the place: `K('SOME_EVENT', 3, value)`, for a hypothetical event, sends 3, then the value.
  Where each event takes its value is documented for only 662 of the SDK's 1,524 `K:` events (counted by fsc-editor, same document, "Confidence tiers").
- `none` names nothing, and `write: none` marks a watch-only entry ([state entries](#state-entries)).
- An aircraft's client data, such as the PMDG 777's `ELEC_Battery_Sw_ON` (documented in pmdg-aircraft-77w 2.4.143's SDK header, `PMDG_777X_SDK.h`), has no name call: what its bytes mean comes from a layout only that aircraft has, so a plugin would read it and export what the profile needs, and plugins wait for plugins' design ([plugins](#plugins)).

Names are JavaScript calls, rather than the sim's calculator code (RPN) that FS Copilot's profiles write, so an author never meets RPN's pitfalls, and Dual Input can check each call and add protections around it (user, 2026-11-21).
Names are quoted because they're JavaScript strings, and the same JavaScript runs everywhere a profile has script.

## Writing

`write:` is required on every entry, and takes a name, a map, a function, or `none`:

| Form | Example | What the engine does |
| --- | --- | --- |
| A name | `write: L('BKSQ_MixtureLeverPosition_1')` | Writes the value into it: sets the variable, or sends the event once |
| A map with `toggle` | `write: {toggle: K('TOGGLE_BEACON_LIGHTS')}` | Compares the wanted value with the local one, and flips only if they differ |
| A map with `inc` and `dec` | Below | Turns the difference into steps |
| A function | Below | Runs it |
| `none` | `write: none` | Nothing: the entry is watch-only, and every machine watches it and compares the values |

A sketch, with stock names, of a heading bug that steps:

```yaml
heading_bug:
  name: Heading bug
  watch: A('AUTOPILOT HEADING LOCK DIR', 'Degrees')
  write:
    inc: K('HEADING_BUG_INC')
    dec: K('HEADING_BUG_DEC')
    wrap: true
    range: [0, 359]
```

- An `inc` and `dec` map steps from the local value to the wanted one, `step` at a time, which defaults to 1.
  Both values are the aircraft's own readings, so the steps never ask the control to pass its ends.
- `wrap` is required in the map, except on a counted entry, whose write steps by the count's `wrap` and `range` ([counting](#counting-into-a-shadow-value)): `true` for a control that goes from its top straight back to its bottom, like a heading, and `false` for one that stops.
  With `wrap: true`, `range` is required too, and the engine steps the shorter way round, so a turn from 359 to 0 is one step rather than 359 the other way.
  The load error for a missing `wrap` asks that question, and the IDE fills in `dec`, `wrap`, and `range` once `inc` is typed.
- An `inc` and `dec` map takes an optional `pace` ([pace](#pace)).
- Nothing else writes: two `write()` calls in a function do what a second action after the first would, and a name on its own is a set.

### Write functions

```yaml
fuel_pump_1_1:
  name: Fuel pump 1-1
  watch: L('SWITCH_FUEL_PUMP_1_1')
  write: |
    (value) => {
      write(L('SWITCH_FUEL_PUMP_1_1'), value)
      write(H('FUEL'))
    }
```

The L-1011's fuel pump click flips `L:SWITCH_FUEL_PUMP_1_1` and fires `H:FUEL` (read in inibuilds-aircraft-l1011 1.0.8, `L1011_COCKPIT.behavior.xml`), and its flight engineer's script acts only on `H:FUEL` (measured on MSFS 2024, 2026-11-09 and 2026-11-10, [sync log](../sync/log.md#2026-11-09-stage-14s-session-in-the-sim-passed-in-four-aircraft-and-no-aircraft-took-an-h-event-our-module-fired), and [sync log](../sync/log.md#2026-11-10-the-sdks-h-event-call-fails-on-msfs-2024-so-our-module-fires-h-events-as-calculator-code-which-reached-every-panel)).

- A write function takes the value to write, and returns nothing.
  `state`, the state object, is a global, and so are the names and `write()`, so nothing else is passed in.
- It reads only `state`, never through a name, and one that reads a key the profile doesn't have fails the load.
- `write(target)` sends the name's own arguments, and `write(target, value)` sends the value, then the name's arguments.
- Each `write()` hands the engine one action, and the engine sends a run's actions together, in call order, so it sees every action, as 01-profile-entries' writer required.
  Two writes to one variable in one frame landed in the order sent on six aircraft (measured on MSFS 2024, 2026-10-05, [sync log](../sync/log.md#2026-10-05-two-writes-in-one-frame-land-in-the-order-sent-and-a-write-shows-within-2-frames)); whether an aircraft's code sees writes to two different targets in the order sent is untested.
- Only a chain spaces actions out: `write(K('HEADING_BUG_INC')).repeat(steps)` sends the event `steps` times at the aircraft's [pace](#pace), and `.every('2 frames')` after it sets the spacing for that chain.
  `write()` offers only `.repeat()`, and `.repeat()` only `.every()`, so a completion shows what can come next, and `.every()` straight after `write()`, with no repeats to space, fails its type check (user, 2026-11-28).
- When the engine runs a function, and what it does with a run that writes nothing, belong to the sync engine ([checking a write](#checking-a-write)).

### Pace

A pace is written the same way in YAML and in a chain: `1 frame`, `<number> frames`, or `<number>ms`, as in `pace: 2 frames` and `.every('2 frames')`, and TypeScript checks the string in a chain.
TypeScript's type for it, `` `${number} frames` ``, also passes paces the format refuses, such as `'0ms'`, `'1.5 frames'`, or one built at runtime, so the sync engine fails a write whose chain's pace doesn't read as one (user, 2026-10-24).
A pace spaces the steps of an `inc` and `dec` map and the actions of a chain, one step a frame unless a pace says otherwise: `aircraft:`'s `pace` sets it for the whole aircraft, a map's `pace` for one entry, and `.every()` for one chain, each overriding the one before.
The A350 takes at most one command every 2 frames (measured on MSFS 2024, 2026-10-05, [sync log](../sync/log.md#2026-10-05-the-a220s-fcp-ignores-stock-autopilot-events-the-a350-takes-a-command-at-most-every-2-frames-and-the-fenix-reads-a-counters-jump-as-that-many-detents)), so its profile would set `pace: 2 frames` once.

### Which call sends an event

The engine sends an event that carries at most one value through SimConnect's legacy transmit call, and one that carries more through `_EX1`, which takes up to five where the legacy call "only permits one" (documented, [SimConnect_TransmitClientEvent_EX1](https://docs.flightsimulator.com/msfs2024/retail/programming-apis/simconnect/api-reference/events-and-data/simconnect_transmitclientevent_ex1/)), so a profile doesn't say which.
The PMDG 777's module dropped a yoke axis event sent with `_EX1` and acted on the same event sent with the legacy call (measured on MSFS 2024, 2026-10-01, [flight-controls log](../flight-controls/log.md#2026-10-01-the-pmdg-777-takes-a-value-sent-back-with-the-legacy-transmit-call)).
That every aircraft acts on an event sent with the legacy call is unverified: FS Copilot sends every `K:` event with `_EX1` (fsc-editor, `docs/fscopilot-behavior.md`, "How writes reach the sim"), and a case in the sim runs each v1 profile's events by the legacy call.
An aircraft that drops them gets a field naming the call for the whole aircraft at a later level ([reaching the sim](../sync/05-units.md#reaching-the-sim)).

## State entries

| Field | Required | What it says |
| --- | --- | --- |
| `name` | Yes | The control's name for people, used in the IDE, notifications, the PF's checklist, and the recording |
| `watch` | Yes | A variable or an `instrument()` value, which every machine reads, or a map that counts events into a [shadow value](#counting-into-a-shadow-value) |
| `write` | Yes | How to change the control ([writing](#writing)) |
| `default` | With a counting `watch` | The shadow value's starting value |
| `owner` | No | `pilot_flying`, or `shared`, the default |
| `only` | No | The variant IDs the entry applies to |
| `ignore` | No | The names this entry's action also fires |
| `location` | No | Where the control is, for the figure's hand |
| `deadband` | No | With a `location`, the smallest change that brings the hand |

- With `owner: pilot_flying`, only the flying machine sends the entry, and a following machine puts back its own pilot's change ([04-order-and-recovery](../sync/04-order-and-recovery.md#putting-back)).
  A profile's PF-owned entries are the engine levers and trim, and the yoke, rudder, and toe brakes travel in the flight model's samples instead ([01-between-machines](../network/01-between-machines.md#channels)).
  `owner` names a role from the [table of roles](../session/01-roles-and-members.md#the-table-of-roles), so a later crew role with a panel of its own needs no new field.
- A request, which 04-room-for-later keeps room for as a third direction, becomes a field of its own when ground operations need it.
  A pushback still belongs to the PF; what changes is what happens to another pilot's change, put back in v1 and forwarded to the PF as a request then ([04-room-for-later](../product/04-room-for-later.md#profiles)).
- An entry's key is lowercase snake_case starting with a letter, so a function reads it as `state.battery_1`, and it's unique across the profile and its modules, in both blocks.
- `only` lets one profile cover variants that differ.
  On the base Baron, the mixture lever drags `A:GENERAL ENG MIXTURE LEVER POSITION`, and on the 58TC and 58P it drags `L:BKSQ_MixtureLeverPosition_n` (read in bksq-aircraft-baronpro 0.1.1, `model.base\BaronProfessional_Base_INT.xml`), so two entries with different keys and `only` lists cover the mixture.
- After the entry fires, Dual Input ignores the next occurrence of each name in `ignore` on that machine, if it comes within 1s, as [01-profile-entries](../sync/01-profile-entries.md#ignoring-a-consequence) describes.
- `location` is `[x, y, z]` in meters from the aircraft's reference point, in the frame SimConnect's camera reports, with x to the left, y up, and z forward (measured on MSFS 2024, 2026-10-03, [avatars log](../avatars/log.md#2026-10-03-simconnect_cameraget-includes-a-tobii-head-trackers-rotation-and-its-position-is-in-meters)).
  Where a variant's cockpit puts a control elsewhere, `location` is a map from variant ID to a point, and a variant missing from the map gets no location.
  When a change arrives that no click made, such as one from a home cockpit's switch or a key binding, the figure's hand reaches for the location, and a click always wins, since it's where the pilot's hand went ([avatar sync](../product/03-v1-scope.md#avatar-sync)).
  Only an entry whose control a pilot moves with hardware or a key, and the aircraft never moves itself, gets a `location`, and the author leaves the rest out as the click tool walks the entries, since Dual Input can't tell a pilot's change from the aircraft's ([avatars' tentative decisions](../avatars/decisions.md#a-click-or-a-change-at-a-controls-spot-brings-the-hand-and-on-foot-the-hand-touches-up-to-3m)).
  The click tool, a command of `tools/profile-author`, writes it with each variant loaded, marking each control with a key rather than a click, so walking the entries changes nothing in the cockpit ([the authoring tool](../avatars/01-avatars.md#the-authoring-tool)).
- `deadband` is a change of the entry's number, in its own units, and the author sets it on an axis ([a change made without a click](../avatars/01-avatars.md#a-change-made-without-a-click)).

### Counting into a shadow value

When no variable shows a control's value, `watch` counts the events that change it, and Dual Input keeps the result as a shadow value, starting from `default`, as [01-profile-entries](../sync/01-profile-entries.md#keeping-a-shadow-value) designed it.

```yaml
fcu_heading:
  name: FCU heading
  default: 0
  watch:
    inc: K('SOME_AC_HDG_INC')                 # hypothetical aircraft and events
    dec: K('SOME_AC_HDG_DEC')
    wrap: true
    range: [0, 359]
  write:
    inc: K('SOME_AC_HDG_INC')
    dec: K('SOME_AC_HDG_DEC')
```

- A counting `watch` takes any of: `inc` and `dec`, each moving the shadow a `step`, which defaults to 1; `set`, an event whose value becomes the shadow; and `count`, a variable whose change is added, for a counter such as the Fenix's `L:E_FCU_HEADING`, which adds 1 for every detent of the heading knob (read in fnx-aircraft-320 2.4.0.4720, `ModelBehaviorDefs\fnx32x\Templates\Interactions.xml`).
- It requires `wrap` and `range`, because the count has to stop, or go round, where the aircraft's does: a shadow that kept counting past the top of a speed the aircraft holds at its top would stay wrong, and every following machine would take its value.
- The entry's stepping write steps by the count's `wrap` and `range`, since the shadow is where the write both starts and ends, and a stepping write on a counted entry that gives its own fails the load.
- `default` goes on the PF's preflight checklist under the entry's `name`, because the shadow is right only if the PF's aircraft starts there, and the shadow goes back to it whenever the aircraft reloads ([01-profile-entries](../sync/01-profile-entries.md#keeping-a-shadow-value)).
- A shadow has nothing to read back, so its writes get no [check](#checking-a-write) ([02-live-sync](../sync/02-live-sync.md#checking-that-a-write-landed)).

`wrap` and `range` appear only in a map that steps or counts, and nowhere else.

## Event entries

| Field | Required | What it says |
| --- | --- | --- |
| `name` | Yes | The event's name for people |
| `watch` | Yes | A `K:`, `H:`, `B:`, or `L:` name; an `L:` variable is a pulse, each rise from 0 one occurrence |
| `write` | Yes | What to do on the other machines, in any form but `none`; a function gets the event's value, if it carried one |
| `only`, `ignore`, `location` | No | As for a state entry |

```yaml
events:
  ap_master:
    name: Autopilot master
    watch: K('AP_MASTER')
    write: K('AP_MASTER')
    ignore: K('TOGGLE_FLIGHT_DIRECTOR')
```

The Bonanza's autopilot click fires `K:AP_MASTER`, and `K:TOGGLE_FLIGHT_DIRECTOR` too when the director is off (read in bksq-aircraft-bonanzapro 0.1.1, `model.base\BonanzaProfessional_Base_INT.XML`), which is what the `ignore` above is for.
The IDE fills `write` with the watched name.

## Checking a write

How the engine checks that a write landed, how it tells the echo of its own write from a pilot's change, whether it retries, how a stepped write follows a knob that's still moving, and when it runs a write function all belong to the sync engine inside the core, and none of them changes the format.
They're settled on a two-instance bench in the sim rather than on paper, because each turns on timing: a write shows in a reading within 2 frames, and a readout the aircraft computes can follow 1.2s later, as the Fenix's battery bus and lamp did after a write to its battery switch (measured on MSFS 2024, 2026-10-05, [sync log](../sync/log.md#2026-10-05-two-writes-in-one-frame-land-in-the-order-sent-and-a-write-shows-within-2-frames), and [sync log](../sync/log.md#2026-10-05-the-a220s-fcp-ignores-stock-autopilot-events-the-a350-takes-a-command-at-most-every-2-frames-and-the-fenix-reads-a-counters-jump-as-that-many-detents)).

The bench starts from [the sync engine](../sync/05-units.md#the-sync-engine)'s rules, among them two simplifications (user, 2026-10-12):

- A write gets one attempt, with no retry, since every write that landed in our tests landed on the first try, and the one that didn't, the A220's heading, didn't land after 3 retries either (measured on MSFS 2024, 2026-10-05, [sync log](../sync/log.md#2026-10-05-two-writes-in-one-frame-land-in-the-order-sent-and-a-write-shows-within-2-frames)).
- A write function runs once for each value it's given.

It tests the cases node 4's and node 3's reviews traced, each of which broke a rule written on paper or turns on frame timing:

- A knob turned a detent a frame, sending 100, 101, and 102: the receiving machine reads 100 when 102 is already wanted, so an echo rule that knows only the newest wanted value sends 100 back as a pilot's change, and a stepped write that starts again from a lagging reading overshoots.
- A pilot turning a knob back within 2s of a write that passed through the same values, whose change an echo rule that remembers those values would swallow, against [state sync](../product/03-v1-scope.md#state-sync)'s rule that such a change goes out.
- A `toggle` over a lamp that lights after the check gives up, or never lights, where a retry would flip the switch a second time.
- A write right behind the battery switch in catch-up's burst, before the bus has power, and a write function that checks for power and writes nothing, whose value is lost without a flag unless the engine checks it anyway.
- A press on a synced display that sets a variable the profile also syncs, whose change reaches the core through SimConnect before the press arrives over the panel's WebSocket, so the other machine writes the variable, then replays the press, which flips it back, and that later change wins everywhere (node 3's review, 2026-10-13).
  The 58P's tablet mirrors its settings to `L:` variables the profile syncs ([plugins](../product/03-v1-scope.md#plugins)), so its profile meets this if it also lists the tablet as a display.
- A button that sets an `L:` variable to 1 and back to 0 within one frame, which a reading once a frame may never see, so an event entry watching it never fires (node 3's review, 2026-10-13).
- A value written as 165 that reads back as 165.000002 (measured on MSFS 2024, 2026-10-02, [avatars log](../avatars/log.md#2026-10-02-writing-a-gsx-persons-animation-frame-makes-it-walk-and-a-seated-one-moves-on-its-own)), so a check compares within float32 precision.

## The aircraft and its variants

```yaml
aircraft:
  variants:
    base: bksq-aircraft-baronpro
    turbo: bksq-aircraft-baronproturbo
    press: bksq-aircraft-baronpropress
```

- `variants` maps a short ID, which `only` and `location` use, to a SimObjects folder, so each folder's name is written once.
  It's a map even with one variant, so adding a second is one more line.
  An ID starts with a letter or `_`, then takes letters, digits, `_`, and `-`, as `a320_cfm`, since one that starts with a digit, as `737`, reads as a number in `only: [737]`; the checker refuses any other (user, 2026-11-26).
- An aircraft built the MSFS 2024 way keeps its variants as presets inside one folder, so a variant can name presets instead, each by its path below `SimObjects\Airplanes\`, written with `/`, and one ID can list several.
  A bare folder covers every preset in it.

```yaml
aircraft:
  variants:
    a359: [A350/presets/inibuilds/A350-900_Default_Cabin, A350/presets/inibuilds/A350-900_No_Cabin]
    a35k: [A350/presets/inibuilds/A350-1000_Default_Cabin, A350/presets/inibuilds/A350-1000_No_Cabin]
```

- The iniBuilds A350's -900 and -1000 are presets of the folder `A350`, and the Fenix's A319, A320, and A321 are presets of `FNX_32X`, where both pilots must fly the same preset (read in inibuilds-aircraft-a350 1.2.6 and fnx-aircraft-320 2.4.0.4720, each preset's `config\aircraft.cfg`).
- The core matches a loaded aircraft by its folder and its preset, from the path the sim reports when it loads, and compares them ignoring case, since one load reported a relative, mixed-case path and then an absolute, lowercase one ([02-02](../../learn/foundations/02-02-aircraft.md#how-an-aircraft-is-identified)).
  FS Copilot keeps only the folder, the path's segment after `SimObjects\Airplanes\` (read in the FS Copilot fork, `FsCopilot/Connection/SimConnectConsumer.cs`, `PushAircraft`), though the PA-24's path named its preset too: `pa24-250\presets\a2a\pa24-250\config\aircraft.CFG` (measured on MSFS 2024, 2026-08-18, fsc-editor, `docs/sim-vars/build/v1-log.md`, "Stage 0 complete. Aircraft key confirmed; two findings about layout.").
  The PA-24 has one preset, while each of the L-1011's four presets gave a path of its own, and `A:TITLE` gave each preset's own title (measured on MSFS 2024, 2026-10-21, [core log](../core/log.md#2026-10-21-stage-4s-core-follows-the-sim-through-three-boots-and-five-loads-and-replays-all-of-it-but-ending-a-flight-sends-no-back_to_main_menu-and-a-failed-open-blocks-for-45s)); the profile names the preset either way.
  The core reads which preset loaded from the path `AircraftLoaded` reports, lowercased and cut below `simobjects/airplanes/`, and logs `A:TITLE` beside it ([the aircraft](../core/03-sim-seam-and-wasm-module.md#the-aircraft)).
- Two pilots fly together only in the same folder and preset: another aircraft, a different variant included, keeps a pilot out of the flight, while different versions and liveries stop nothing ([03-v1-scope](../product/03-v1-scope.md); user, 2026-10-12).
- The core finds the package that holds the folder from the same path, for the aircraft's version and the [preflight match check](../product/03-v1-scope.md#preflight-match-check), so a profile names no package.
  One package can hold several aircraft: `bksq-aircraft-baronpro` 0.1.1 holds all three Barons (read in its `layout.json`).
- A profile lists no aircraft versions, because authors would leave the list empty or wrong too often for its warning to mean anything, and the match check still compares the two pilots' aircraft versions with each other.
  The sim service reads an aircraft's version from its package's `manifest.json` ([the aircraft's facts](../core/03-sim-seam-and-wasm-module.md#the-aircrafts-facts)), and the match check shows a streamed copy, which keeps none on disk, as a warning when compared with an installed one ([the match check](../session/02-units.md#the-match-check)).
- `pace` sets the pace for the whole aircraft ([pace](#pace)).

## Displays

`displays` lists the panels pointer sync replays presses into, by the identifiers our FS Copilot fork's `pointer:` took.

- A bare identifier, such as `DisplayUnits`, opts in every panel that carries it, which survives liveries: a peer's press, opted in by `DisplayUnits` alone, drove the A220's ND to plan mode on livery N324DU, whose panel identifies as `DisplayUnits|config=N324DU` (measured on MSFS 2024, 2026-09-17, FS Copilot fork, `record/pointer-forwarding/docs/build/log.md`, "2026-09-17 — A peer's press drove the real A220 ND, opted in by identifier alone").
  A profile naming `DisplayUnits|config=Default` would match nothing on that livery (read, not flown, same log, "2026-09-17 — The A220's DisplayUnits key carries the livery, and the profile names only Default").
- A full key opts in exactly that panel, for an identifier several instruments share, such as the A220's CTPs, MKPs, and FCPs (FS Copilot fork, `record/pointer-forwarding/docs/13-pr-prep.md`, "4.10 Profile key shape: identifier by default, full key to narrow").
- A panel that isn't listed gets no replayed presses, so the format needs no list of panels to leave out, as FS Copilot's `ignore:` is, and no `only`, since a panel a variant lacks never appears.
- A `WasmInstrument|` key fails the load in v1, since v1's pointer sync reaches HTML displays only, and [WASM instrument sync](../product/ideas.md#wasm-instrument-sync) lifts that.
- The list holds identifiers, and a display's name for people, for something like "FO on the MCDU", can come later as a map form without breaking a profile.

## Seats

```yaml
seats:
  pilot:
    name: Pilot
    hip: [0.31, 0.12, 1.40]                   # hypothetical numbers
    knees: [-0.044, 0.218]
    feet: [-0.198, 0.51]
    eye: [0.643, -0.054]
  copilot:
    name: Copilot
    hip: [-0.31, 0.12, 1.40]
    knees: [-0.044, 0.218]
    feet: [-0.198, 0.51]
    eye: [0.643, -0.054]
    take_radius: 0.25
```

- A seat's key is its ID, which seat claims carry between machines, and `name` is what a pilot reads.
- `hip` is `[x, y, z]`, in the frame `location` uses.
  A GSX figure whose origin is at its feet sat a seat's height too high on a seat object, so a figure whose origin is at the hip should sit there with no offset (inferred from that run, measured on MSFS 2024, 2026-10-02, [avatars log](../avatars/log.md#2026-10-02-writing-a-gsx-persons-animation-frame-makes-it-walk-and-a-seated-one-moves-on-its-own); unverified until a hip-origin figure sits).
- `knees`, `feet`, and `eye` are `[up, forward]` in meters from the hip, in the seat's own frame.
  Legs and eyes don't go sideways from the hip, and measured from it they hold for a seat that faces sideways too, and move with the hip while it's tuned.
- The thigh and shin stretch to fit between the hip, the knees, and the feet, as the figure's neck stretches to reach the camera, so a deep cushion moves the knees forward; that stretched limbs look right is unverified, and the first cockpits we try settle it.
- `facing` is optional, in degrees from the nose, positive to the right, and defaults to 0.
- `take_radius`, in meters, is optional, for a seat where the default misjudges it: it's 0.4m unless the profile gives one, and of the seats whose radius holds the camera, the one with the nearest eye takes it, so no check limits a radius ([a seat](../avatars/01-avatars.md#a-seat)).
  It's the one radius a seat has: a seat has no `leave_radius`, because a pilot leaves a seat only by taking another, going on foot, or moving their camera, inside, more than 0.8m behind its hip along its facing, a constant ([a seat](../avatars/01-avatars.md#a-seat); [avatar sync](../product/03-v1-scope.md#avatar-sync)).
- Which hand rules a seat uses, the left seat's or the right's ([avatars' tentative decisions](../avatars/decisions.md#the-hands-follow-a-pilots-habits-with-the-right-hand-on-the-yoke-in-the-right-seat)), this document takes from the side of the centerline its hip is on, so a seat needs no field for it.
- A variant with a different cabin gets seats of its own, under keys of their own, with `only`.
- The seat tool, `tools/profile-author`'s other command, seeds the numbers, from the seat objects SimConnect lists, then the cockpit model's `PILOT_` nodes, then a click on the cushion, and the author tunes them in the sim; the tool writes them into the profile itself.

## Plugins

v1's level has no plugins, so it has no `plugin:` key, `plugin.state`, or `plugin.write` ([no plugins in v1](../plugins/01-plugins.md#no-plugins-in-v1)).
Plugins, a plugin's write method, and a plugin's runtime in [the sandbox](#the-sandbox) wait for plugins' design.
A setting that lives only in a gauge's JavaScript is watched through `instrument()` ([names](#names)) and written through the gauge's `H:` events.
How a plugin changes an aircraft's files waits until a plugin needs it, and [decision 001](../../decisions/001-changing-other-developers-packages.md) holds meanwhile.

## Modules

```yaml
import:
  - modules/gns-430                           # hypothetical names
  - modules/gtn-650-750
```

- A module is a profile without `aircraft:`: it holds `authors`, `state`, `events`, and `displays`.
  FS Copilot's 11 modules include the GNS 430, PMS50's and TDS's GTNs, the KFC 150 autopilot, and fuel and payload (read in the FS Copilot fork, `Definitions/modules/`).
- Dual Input ships a fuel module and a payload module, whose state entries the pilot flying owns, and a profile imports them, or leaves them out and syncs fuel and payload its own way (user, 2026-11-25).
  Each module is `profiles/modules/fuel.yaml` or `payload.yaml`: the older fuel system's 11 named tanks, `FUEL TANK <name> LEVEL`, with the newer one's `FUELSYSTEM TANK LEVEL:1` to `:20`, and `PAYLOAD STATION WEIGHT:1` to `:50`, while a tank or station an aircraft lacks reads 0 ([profiles log](log.md#2026-12-02-the-fuel-module-covers-the-newer-fuel-systems-numbered-tanks-and-the-payload-module-50-stations)).
  A burning tank would send a change at every tick, so each tank takes a `tolerance` of 0.002 of the tank, which paces it by the burn's share of the tank whatever the tank's size.
  An aircraft that writes the sim's tanks from its own fuel model, as the PMDG 777 does every frame, takes no fuel from the module, so its profile leaves the module out and its pilots start with the same zero fuel weight and fuel, a known limit until [its own route](../product/ideas.md#fuel-in-aircraft-with-their-own-fuel-model) is built (user, 2026-12-02; [profiles log](log.md#2026-12-02-the-pmdg-777-puts-a-tanks-level-back-within-a-frame-and-an-a-write-in-calculator-code-needs-its-unit)).
- An import is the module's path from `profiles/`, without `.yaml`, so `modules/gns-430` names `profiles/modules/gns-430.yaml`.
- A module can't use `only` or `location`: variant IDs belong to each profile, and a GNS 430 sits somewhere different in every cockpit.
  So an imported entry's control gets no reach from a hardware change, and a click on it still brings the hand; a profile could give its imported entries locations by key later, as an added field.
- A missing module, an import cycle, or a key defined in two files fails the load.
  FS Copilot skips a missing include with an information-level log line and never checks for cycles (read in the FS Copilot fork, `FsCopilot/Simulation/Definitions.cs`, `TryLoadTree`), and 2 of its 125 includes named files that don't exist, such as `modules/paload.yaml` (fsc-editor, `docs/sim-vars/build/v1-log.md`, "2026-08-29 — include-missing lands, after the level-3 entry point failed its own catalogue").
- A module for an add-on the pilot hasn't installed loads anyway: on that machine its variables never change and its displays never appear, so it does nothing.
  Which add-ons the match check compares between pilots stays its open question ([preflight match check](../product/03-v1-scope.md#preflight-match-check)).

## What fails a load

The core, CI, and the IDE run one checker.
An error stops a profile loading and stops CI publishing it, and a warning is the IDE's advice and blocks nothing.

Errors:

- YAML that doesn't parse, such as a key repeated in one map; some of FS Copilot's CRJ profiles are invalid YAML for that reason (fsc-editor, `docs/sim-vars/build/v1-log.md`, "2026-08-25 — A setter is a script, and most entries do not have one").
- An unknown block or field, or one above the core's [level](#levels).
- An entry with no `write`, an entry key that isn't lowercase snake_case starting with a letter, or a key defined twice across a profile and its modules.
- Two entries watching the same name on one variant.
  FS Copilot runs a repeated name as two subscriptions, and 197 of its entries are exact copies, which press twice for a button (fsc-editor, same log, "2026-08-29 — Level 3 opens, and a duplicate get: turns out to be two subscriptions"); one entry whose function writes several targets covers the deliberate cases.
- A name of the wrong kind for its field, such as a state entry watching a `K:` or `H:` event, an event entry watching an `A:` variable, or `toggle` given an `L:` or `A:` variable.
- `instrument()` in a `write`, an event entry's `watch`, or an `ignore`, and an `instrument()` path other than names and whole numbers separated by dots, such as one ending in a method call.
- A unit where a name takes none, or no unit on `A()`.
- A function that fails to type-check on any one variant, such as one that reads a key that variant doesn't have.
- In a map that steps or counts: no `wrap`, except in a counted entry's stepping write; `wrap: true` without `range`; a counting `watch` without `range` or without `default`; or a stepping write on a counted entry that gives its own `wrap` or `range`.
  Outside such a map, any `wrap` or `range`.
- `only`, or a `location` map, naming an unknown variant; `only` or `location` in a module; `only` on a display; a missing module or an import cycle; `value` twice in one name, or in a name that `write()` also gives a value; a pace in any other form than [pace](#pace) gives; and a `WasmInstrument|` display in v1.

Warnings:

- An `ignore` naming a variable a state entry watches, which needs no `ignore`, since a value written twice stays the same.
- A name the loaded aircraft doesn't know, which is weak evidence, because the sim's tables fill as add-ons load (fsc-editor, `docs/sim-vars/18-language-core.md`, `b-preset-unknown`).
- A state entry whose value changes on its own, which the IDE sees live, and which [the driven-entry test](../sync/04-order-and-recovery.md#entries-the-aircraft-drives-itself) catches in flight.
- A knob that went from 359 to 0 while the author turned it, on an entry marked `wrap: false`.

## The sandbox

Each loaded aircraft gets one QuickJS-ng runtime in the core, for its profile's script, with the limits below, and a plugin's runtime waits for plugins' design ([plugins](#plugins)).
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
