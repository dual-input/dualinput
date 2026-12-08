// What the Dual Input panel shows, and what it calls back. The extension builds a `PanelView` from `serve`'s messages and
// posts it to the webview, and the panel draws from it alone, so the panel holds none of the sim's state and the dev page
// can feed it any state by hand. A call on `PanelHost` goes back to the extension, which sends `serve` the matching
// `authoring.panel` or `authoring.run` (record/areas/profiles/04-the-extension-in-the-sim.md, "The Dual Input panel").

import type { Syntax } from "../../src/syntax.ts"

/** The look of VS Code's theme, picked as the extension picks the profile's token colors, `dualInput.colors` included. */
export type Palette = "dark" | "light"

export type PanelView = {
  palette: Palette
  /** The profile's token colors in `palette`, which the panel paints a variant's ID and a path in. */
  syntax: Syntax
  status: Status
  /** Whether the open text differs from the bundle the session pinned, so a Run runs edits the crew's cockpits don't have until a save. */
  unpinned: boolean
  body: Body
  /** The recorder's island, at the panel's bottom. */
  recorder: RecorderView
  /** The profile's build, the status island's lower part, or null when the panel's file is a module outside the session's profile. */
  build: BuildView | null
  /** The MCP server's island, under the recorder's. */
  mcp: McpView
  /**
   * The files the author changed in their profiles folder, which the extension finds itself, not `serve`, or null
   * outside a profiles folder and in a checkout of a repository, where git submits.
   */
  changes: ChangesView | null
}

/**
 * The author's changes: each file that differs from the version it started from, which the extension keeps in
 * `.dualinput\` (record/areas/profiles/09-getting-and-submitting.md, "Staying current"), and where it stands. The panel
 * shows them as a tile over its islands while there are any, and as pages in the islands' place once the author opens
 * the tile.
 */
export type ChangesView = {
  files: ChangedFile[]
  /**
   * The author's Discord account on this PC, which submitting needs, so a file's page asks for it where they'd write what
   * they changed: not linked, linking in the browser, or linked.
   */
  account: "unlinked" | "linking" | "linked"
  /**
   * The contributor name of the account this PC linked, as `Kai`, which the composer shows under Submit, or null for no
   * account, or one the bot hasn't named yet. The bot gives it at linking and again at each check, so a rename with
   * `/profiles name` shows.
   */
  contributor: string | null
  /**
   * What's on its way for each file, by its path, from the press until it's done. The file's page shows it on the button
   * that started it, which stays off meanwhile, so a second press doesn't send the bot a second version.
   */
  pending: Record<string, Pending>
  /**
   * The page the panel shows in place of its islands, or null for the islands. The extension keeps it, the words typed
   * on a file's page, and what's on its way, so all three survive VS Code hiding the panel, which ends its webview.
   */
  page: ChangesPage | null
}

/** A Submit, or "Add changes", on its way to the bot, or a "Bring in" downloading the live version and merging it. */
export type Pending = "submitting" | "bringing-in"

/** The overview of every changed file, or one file's page, where the author writes what they changed and submits it. */
export type ChangesPage = { kind: "overview" } | { kind: "file"; path: string; words: string }

/** Where a call takes the panel: the islands, the overview, or a file's page. */
export type Going = null | { kind: "overview" } | { kind: "file"; path: string }

export type ChangedFile = {
  /** Its path in the profiles folder, as `aircraft/asobo-c172sp.yaml`, which the extension opens it by. */
  path: string
  kind: "profile" | "module"
  /** Its `name:`, as `Cessna 172 Skyhawk`, or null for a new file with none yet. */
  name: string | null
  /** Its `maker:`, as `Asobo`, which its post's title shows after its name, or null for `none` or none yet. */
  maker: string | null
  /** Whether nothing of it is live yet, as a new profile or module. */
  fresh: boolean
  /** The lines it adds and takes out, against the version it started from. */
  added: number
  removed: number
  stands: Standing
}

/** Where a changed file stands, the first of these that holds. */
export type Standing =
  /** Ready to submit. */
  | { kind: "changed" }
  /** Clashes left by updating it with the live version's changes, each between conflict markers, so Submit is off. */
  | { kind: "clashes"; count: number }
  /** It doesn't build, so Submit is off. */
  | { kind: "errors"; count: number }
  /**
   * Another person's submission waits for the file, so Submit is off. `opened` is whether the file is that submission's
   * version, which "Open in VS Code" downloaded, rather than the author's own edits.
   */
  | { kind: "taken"; submitter: string; card: string; opened: boolean }
  /** Its live version changed since the author started, through the submissions of `by`, or from outside them when it's empty, so it needs an update before Submit. */
  | { kind: "moved-on"; by: string[] }
  /**
   * The author's own submission, on its card at `card`, with its pull request at `pullRequest`. `since` is whether they
   * changed the file after sending it, and `errors` counts the file's errors, which keep them from sending it again.
   */
  | { kind: "submitted"; card: string; pullRequest: string; stage: Stage; since: boolean; errors: number }

/**
 * Where a submission stands, as its card says, but for Live and its ends, which take the file out of the list or put it
 * back to changed. The bot's Waiting request gives it, and `Stage` in src/bot/src/profiles/card.ts names the same stages,
 * so change both together.
 */
export type Stage = "checking" | "checks-failed" | "modules" | "waiting" | "outdated" | "approved" | "publish-failed"

/**
 * The profile's build, as the status island shows it: its bundle in the local folder, its last build's errors, and
 * the bundle the sim runs, so an author sees whether a save reached the sim.
 */
export type BuildView = {
  /** The hash of the profile's bundle in the local folder, as 64 hex digits, or null when it holds none. */
  hash: string | null
  /** The last build's count of errors, which kept the bundle before it in the local folder. */
  errors: number
  /** When the bundle in the local folder was built, as an ISO time. */
  builtAt: string | null
  /** Whether a build of the profile is running, from a save until its bundle is written or its errors are found. */
  building: boolean
  /**
   * The hash of the bundle the sim runs, while the profile is the session's and you're in its flight, or null. It's empty
   * between two loads, as through a save's reload, while the sim runs no bundle of the profile.
   */
  sim: string | null
  /** Why the sim runs another bundle than the one in the local folder, where Dual Input knows, which the island says once the bundle has had its time to load. */
  why: NotLoaded | null
}

/**
 * Why the sim doesn't run the profile's bundle in the local folder (record/areas/profiles/log.md, "2026-12-04: The status
 * island says why a saved profile isn't in the sim"). `uncovered` names the loaded aircraft by its `A:TITLE`, which none of
 * the bundle's variants cover, so Dual Input never offers the bundle to the session. `unreadable` gives the first error
 * Dual Input found in the bundle, such as "`O` isn't a name" from a profile engine older than the extension's. And
 * `other-build` is a Dual Input of the extension's release, `version`, from another build.
 */
export type NotLoaded = { kind: "uncovered"; aircraft: string } | { kind: "unreadable"; error: string } | { kind: "other-build"; version: string }

/**
 * Whether the MCP server is set up for an AI tool, from `serve`'s check of `mcp\` in the core's data folder
 * (record/areas/profiles/08-the-mcp-server.md, "The island"). `launcher` is the full path an AI tool's config runs, and
 * `why` the file or folder that failed and the error, as `C:\...\mcp: Access is denied. (os error 5)`.
 */
export type McpView = { kind: "not-set-up" } | { kind: "set-up"; launcher: string } | { kind: "failed"; why: string }

/**
 * The recorder's state, from `tape`'s slice and `serve`'s saved check (record/areas/profiles/05-the-recorder.md). Its
 * times are in milliseconds as the core last counted them, and the island counts on from there between views, so its
 * readout moves every second whatever the rate views come at.
 */
export type RecorderView =
  /** Nothing recorded since the session started. */
  | { kind: "empty" }
  | { kind: "recording"; elapsedMs: number }
  /** A recording ready to play. `stopped` says why it stopped, until the next press, when something other than Stop stopped it. */
  | { kind: "recorded"; lengthMs: number; stopped: Stopped | null }
  | { kind: "putting-back"; lengthMs: number }
  | { kind: "playing"; atMs: number; lengthMs: number }
  /** Record and Play can't act now, and why. `lengthMs` is the recording's, when there is one, which Play plays once they can. */
  | { kind: "off"; why: RecorderOff; lengthMs: number | null }

/** Why the recorder's buttons are off (record/areas/profiles/05-the-recorder.md, "When the recorder works"). */
export type RecorderOff = "no-flight" | "preflight" | "crew" | "loading" | "unsaved"

/** What stopped a recording or a playback other than Stop: a save, by the profile's reload, or a crewmate joining. */
export type Stopped = { what: "recording" | "playback"; by: { kind: "reload" } | { kind: "joined"; who: string } }

/** The status line's state, from your Dual Input, the session, and the open file. */
export type Status =
  | { kind: "not-running" }
  /** The extension and Dual Input are of different releases, so the extension sends nothing until `update` names the side that catches up. */
  | { kind: "other-release"; extension: string; dualInput: string; update: "extension" | "dual-input" }
  | { kind: "no-session" }
  | { kind: "not-in-flight" }
  /**
   * In the session's flight. `aircraft` is its maker and model, as the EFB app names it. `runs` is whether the open file
   * is the profile the session flies or a module it imports: a file for another aircraft still shows live values, and
   * Run is off. `crew` is whether anyone else is in the session, whose cockpit runs the bundle it pinned.
   */
  | { kind: "in-flight"; aircraft: string; runs: boolean; crew: boolean }
  /** In the session's flight, in an aircraft no profile covers, named by its `A:TITLE`. */
  | { kind: "no-profile"; title: string; crew: boolean }

/** What sits under the status line: nothing, Run for one entry, the display picker, the instrument inspector, or adding the loaded aircraft. */
export type Body =
  | { kind: "nothing" }
  | { kind: "run"; run: RunView }
  | { kind: "picker"; picker: PickerView }
  | { kind: "inspector"; inspector: InspectorView }
  | { kind: "add"; add: AddView }

/**
 * The instrument inspector, for the `read:` line it opened on: first the cockpit's instruments, with the one you're on
 * outlined in the sim, then one instrument's fields with their live values, and a pick writes the field's
 * `instrument()` into that line (record/areas/profiles/log.md, "2026-11-28: The instrument inspector shows an
 * instrument's fields as a tree, and names the instrument as the display picker does"). A line that already names an
 * instrument the cockpit holds opens on that instrument's fields.
 */
export type InspectorView =
  | { kind: "instruments"; instruments: InstrumentRow[]; active: string }
  /**
   * `items` is null until the instrument's panel has sent its first reading. `at` is the path the list starts on: the
   * one the `read:` line names, when it names this instrument, or null for the list's first row. `commonCount` is how
   * many common fields the instrument holds, those like `m_visible` and `eventBus` that many instruments hold and no
   * profile reads, which the filter's button shows while it hides them. `cut` is whether the panel's walk stopped at
   * its ceiling, so the list ends short of what the instrument holds.
   */
  | { kind: "fields"; instrument: string; showCommon: boolean; commonCount: number; items: FieldItem[] | null; at: string | null; cut: boolean }

/** One of the cockpit's instruments, by the full key its panel's `hello` names it by, as `KAS297B_1|Index=1`, which `instrument()` takes. */
export type InstrumentRow = {
  key: string
  /** How many of the cockpit's panels hold it, all of which the sim outlines. */
  panels: number
}

/**
 * One row of an instrument's tree, in the instrument's field order, `depth` levels in from its own fields at 0, with
 * `name` the part of `path` the row shows. An open object's rows follow it, a level deeper. A chain of objects that each
 * hold only the next is one row, named as `mainScreen._instance`.
 */
export type FieldItem =
  /**
   * `big` is an object of more than 50 rows, where counting stops, which starts closed; any other starts open, and the
   * author can open or close either.
   */
  | { kind: "object"; path: string; name: string; depth: number; open: boolean; big: boolean }
  /** `common` marks one of the common fields, which show only while `showCommon` is on. */
  | { kind: "field"; path: string; name: string; depth: number; value: FieldValue; common: boolean }

/**
 * A field's value as the list shows it. A `number`, a `boolean`, and `text` read, `text` through `instrument()`'s
 * `'string'`; `empty` is `null` or `undefined`, which can take a value later; `object` holds nothing a path reaches, as
 * a `Map`, and `text` names its class, or it's a text longer than an `instrument()` reads, and `text` gives its length.
 */
export type FieldValue = { kind: "number" | "boolean" | "text" | "empty" | "object"; text: string }

/**
 * The loaded aircraft, by the path the core matches a profile on, and what in the open profile covers it
 * (record/areas/profiles/07-adding-an-aircraft.md, "The island").
 */
export type AddView = {
  /** Its `A:TITLE`, as `C172SP G1000 Passengers Skis`, which names it for a person and plays no part in a match. */
  title: string
  /** Its folder below `SimObjects\Airplanes\`, lowercased as the core reports it, as `asobo_c172sp_g1000`. */
  folder: string
  /** Its whole path, as `asobo_c172sp_g1000/presets/asobo/c172sp_avionics_passengers_skis`, or null for an aircraft built the MSFS 2020 way, which reports its folder alone. */
  preset: string | null
  /**
   * The most specific variant whose paths cover it, by its preset, by a pattern, or by its folder, with the path that
   * does, or null when none does.
   */
  cover: { variant: string; by: "preset" | "pattern" | "folder"; path: string } | null
  /** The variant that already names each path, if any, whose choice can't be picked. */
  named: { preset: string | null; folder: string | null }
  /** The profile's variants, by ID, in the file's order. */
  variants: string[]
  /** The ID the new variant's field starts with, for each choice. */
  suggested: { preset: string; folder: string }
}

/** What Add writes: the aircraft's preset or its folder, into the variant `id` names, a new one or one the profile has. */
export type Adding = { what: "preset" | "folder"; id: string }

export type RunView = {
  /** The entry's `name:`, as `Left mixture`. */
  name: string
  /** The entry's key, as `mixture_1`, which Run sends with the value. */
  key: string
  /** What the value field takes: a value; a value or none, for an event entry; or a step count, as `+3`, for a counting entry. */
  takes: "value" | "event" | "steps"
  /** What the entry's watch reads now, each as its box in the editor shows it, or none before its first reading. */
  live: Reading[]
  /** The value field's text as the panel opens on the entry. */
  field: string
  /** The values the watch has read since it was watched, in ascending order, at most 8, or `many` once it has read more. */
  seen: string[] | "many"
  /** What Run sends for the field's text, worked out as typing pauses. */
  preview: Preview
  /** Why Run is off for this entry whatever the field holds, or null when it runs. */
  refused: Refusal | null
  /** The aircraft's putting the value back after the last Run, or null when it held or moved nothing. */
  revert: Revert | null
}

/** One value of a watch, as `0.25`, `true`, or an event's firings, `×3`. */
export type Reading = {
  /** Which of the watch's names it's for, when it has several, as a counting map's `inc` and `dec`. */
  of: string | null
  value: string
  /** The last value an event carried, when it carried one. */
  carried?: string
  /** Whether `value` holds an error's words in place of a value, for a name the sim refused. */
  error?: boolean
}

export type Preview =
  /** Nothing typed yet, for an entry whose field needs a value. */
  | { kind: "waiting" }
  /** The actions in the order Run sends them, or none when the write sends nothing for this value. */
  | { kind: "sends"; actions: Action[] }
  /** The build's first error, since a file that doesn't build has no Run. `where` is its place, as `bksq-baronpro.yaml:270:42`. */
  | { kind: "error"; message: string; where: string }

/** One action of a Run, or a run of the same action from a chain's `.repeat()` or a counting entry's steps, or a write function's `wait()`. */
export type Action = {
  /** Sets an `L:`, `Z:`, `O:`, or `A:` variable, fires a `K:` or `H:` event, calls a `B:` input event's preset, or waits. */
  does: "set" | "fire" | "call" | "wait"
  /** The name with its prefix, as `L:BKSQ_MixtureLeverPosition_1`, or a wait's pace, as `1500ms`. */
  name: string
  /** The values it carries, as the `0.5` a set writes or an event's arguments. */
  values: string[]
  times: number
  /** The pace between repeats, as `1 frame` or `50ms`, or null for one action. */
  apart: string | null
}

/** A PM's Run on an entry the PF owns, which state sync would put back. */
export type Refusal = { kind: "pilot-flying-only"; pilotFlying: string }

/** The watch's value left its reading from before the Run and came back to it, `afterMs` after the Run's last action. */
export type Revert = { to: string; afterMs: number }

export type PickerView = {
  groups: PickerGroup[]
  /** The row you're on, which the sim outlines: a row's key, or a shared identifier's heading. */
  active: string
}

/**
 * An identifier one instrument holds, or a full key several panels hold, is one row; an identifier several instruments
 * share is a heading over a row for each full key, since only a full key names one of them.
 */
export type PickerGroup = { kind: "single"; row: DisplayRow } | { kind: "shared"; identifier: string; rows: DisplayRow[] }

export type DisplayRow = {
  /** What a write puts in `displays` for the row: an identifier, as `KAS297B_1`, or a full key, as `KX155B|Index=1`. */
  key: string
  /** The instrument's full key, as its panel's `hello` names it, which differs from `key` when the row writes the identifier alone. */
  fullKey: string
  /** How many of the cockpit's panels hold it: more than 1 for a full key two panels hold, all of which the sim outlines. */
  panels: number
  /** Whether it's ticked, which a row already in `displays` starts as. */
  ticked: boolean
}

/** What the panel calls back on the extension. */
export type PanelHost = {
  /** The value field's text changed, for the preview. */
  typed(text: string): void
  /** Runs the open entry with the value field's text. */
  run(text: string): void
  /** Opens the file at a build error's place, as `Preview`'s `where` names it. */
  reveal(where: string): void
  /** Opens VS Code's Problems panel, which lists a failed build's errors. */
  problems(): void
  /** Moves the display picker, or the inspector's list of instruments, to a row or a heading, which the sim outlines in place of the last. */
  move(row: string): void
  /** Opens an instrument's fields in the inspector, by its full key. */
  inspect(key: string): void
  /** Goes back from an instrument's fields to the inspector's list of instruments. */
  instruments(): void
  /** Opens or closes an object in the inspector's tree. */
  expand(path: string, open: boolean): void
  /** Shows or hides the common fields, in the inspector's list. */
  showCommon(shown: boolean): void
  /**
   * Writes the field's `instrument()`, with `'string'` for text, into the `read:` line the inspector opened on, in
   * place of that line's value, and the island closes.
   */
  pick(path: string): void
  /** Ticks a row, or unticks a ticked one; on a heading, ticks every row under it, or unticks them all once all are ticked. */
  tick(row: string): void
  /**
   * Writes the ticked rows into `displays`, one to a line: a shared identifier whose every key is ticked as the
   * identifier alone, since it then names them all, and survives liveries as an identifier does.
   */
  write(): void
  /** Writes the loaded aircraft's preset or folder into `variants`, and the island closes. */
  add(adding: Adding): void
  /** Leaves the tool island open, Run, the picker, the inspector, or adding an aircraft, and for the picker and the inspector the sim clears its outline. */
  leave(): void
  /** Starts a recording, in place of the one there is. */
  record(): void
  /** Stops a recording, or a playback with its putting back. */
  stop(): void
  /** Puts the cockpit back as it was at Record, then plays the recording into it, first stopping a recording that runs. */
  play(): void
  /** Copies the MCP server's programs into `mcp\` in the core's data folder, or tries again after a failure. */
  setUpMcp(): void
  /** Puts `text` on the clipboard, through VS Code's own, which only the extension holds. */
  copy(text: string): void
  /** Takes the panel to the islands, the overview of the author's changes, or a file's page. */
  go(to: Going): void
  /** Opens a changed file in the editor, at its first clash when it has any. */
  open(path: string): void
  /** Opens VS Code's diff of a changed file against the version it started from. */
  diff(path: string): void
  /** Keeps the words typed on a file's page as the author types them. */
  describe(words: string): void
  /** Merges the live version's changes into a file, for a file that moved on or a submission gone outdated. */
  update(path: string): void
  /** Starts linking the author's Discord account in the browser, or stops one under way, with false. */
  link(start: boolean): void
  /** Sends a file with the author's words. */
  submit(path: string, words: string): void
  /** Withdraws the author's own submission for a file. */
  withdraw(path: string): void
  /** Asks, then puts a file back to its live version. */
  discard(path: string): void
  /** Opens a submission's card on Discord. */
  card(url: string): void
}
