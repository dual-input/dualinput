// The bench's scenes, each a moment in the VS Code window: the Dual Input panel's state from panel-stand-in.ts, the Sync
// log's rows from sync-log-rows.ts, the Testing panel's notes from tests-notes.ts, and the editor, its breadcrumbs, and
// the status bar, which follow from the panel's state as `serve` and the extension would draw them. Each scene has a
// fixed ID, which names its picture in docs/screenshots/profile-extension/, so a doc's link stays put when a scene's
// label changes, and the navigator lists every one, in blocks of a situation's scenes.

import type { BoxKind } from "../src/boxes.ts"
import { appliedNotice, discardDialog } from "../src/profiles-folder/submit-words.ts"
import { PICK_PLACEHOLDER, PICK_TITLE, pickItems } from "../src/variant-filter.ts"
import type { EditorView, Lens } from "./editor.tsx"
import { SCENES as PANEL } from "./panel-stand-in.ts"
import type { Scene as PanelScene } from "./panel-stand-in.ts"
import { ADF87, BARON, C172, C172_ADD, C172_DISPLAYS, C172_FILTER, C172_FILTERING, C172_FIRST, C172_NEW, C172_TESTS, type Entry, type Profile } from "./profile.ts"
import type { Pick } from "./quick-pick.tsx"
import { SCENES as LOG } from "./sync-log-rows.ts"
import type { Scene as LogScene } from "./sync-log-rows.ts"
import { SCENES as TESTS, type TestsScene } from "./tests-notes.ts"
import type { StatusBar, VsCodeMessage } from "./window.tsx"

/**
 * A scene: the panel's state, the Sync log's rows, and the Testing panel's notes, each by its name in its own file. A scene
 * with notes opens the Testing panel in the bottom panel, where the others show the Sync log. `message` names a dialog or
 * a notification of VS Code's in `MESSAGES` that the scene opens on. A docs page's own scene also says how the window
 * frames the part its picture shows.
 */
type Scene = { panel: string; log?: string; tests?: string; message?: string; docs?: Docs }

/**
 * How a docs page's scene frames its picture, rather than following the panel's state as the bench's other scenes do:
 * the profile the editor holds, from which line and with the cursor on which, and its readings; a window narrower than
 * the user's, with its own side bar's width and the bottom panel closed, so the editor's text runs beside the side bar
 * from top to bottom in a picture of both; the Extensions view; and a part of the panel blurred, which the picture
 * takes in but isn't about.
 */
export type Docs = {
  profile: Profile
  /** An empty untitled file in the editor instead, as before the extension is installed. */
  untitled?: boolean
  /** The secondary side bar closed, as before the Dual Input view is opened. */
  noSideBar?: boolean
  /** The Explorer of a window with no folder open, where the extension offers to get the profiles, in place of the Explorer's tree. */
  noFolder?: boolean
  /** The profile's file empty, with this typed and VS Code's suggestion list open under it, instead of its lines. */
  suggest?: string
  /** The Explorer in the primary side bar, with the profiles folder open. */
  explorer?: boolean
  /** In adding an aircraft, the choice to show picked, as an author's click picks it, where the island picks the first. */
  pick?: "folder"
  first: number
  cursor: number
  readings: Record<string, string>
  width?: number
  sideBar?: number
  noBottomPanel?: boolean
  /** The bottom panel's height, taller than the user's, so the editor above it holds only the lines the picture is about. */
  panel?: number
  extensions?: boolean
  /** A part of the panel to blur: the MCP server's island, or everything under the status island and the build's. */
  blur?: "mcp" | "below-status"
  /** The variants the filter shows, whose entries stay open while it folds the rest. */
  filter?: string[]
  /** The filter's list open over the window: the profile's variants, those ticked, and those the loaded aircraft carries. */
  picking?: { ids: string[]; ticked: string[]; loaded: string[] }
}

/** A situation's scenes, under its label, each with the label the navigator gives it. */
type Block = { situation: string; entries: { label: string; scene: string }[] }

type Extra = { message?: string }

const block = (situation: string, entries: [label: string, scene: string, panel: string, log?: string, tests?: string, extra?: Extra][]): Block => {
  for (const [, scene, panel, log, tests, extra] of entries) SCENES[scene] = { panel, log, tests, ...extra }
  return { situation, entries: entries.map(([label, scene]) => ({ label, scene })) }
}

/** The dialogs and notifications of VS Code's that the changes' scenes open on, with the files those scenes show. */
export const MESSAGES: Record<string, VsCodeMessage> = {
  Applied: { kind: "notice", notice: appliedNotice(["Mia"], 0) },
  "Applied, with clashes": { kind: "notice", notice: appliedNotice(["Mia"], 2) },
  "Discard changes": { kind: "dialog", dialog: discardDialog("Baron 58P Professional") },
}

/** Each scene by its ID. */
export const SCENES: Record<string, Scene> = {}

/**
 * The docs' Overview page's scenes, each a tile's picture, cropped from a corner of the part it shows: the C172's
 * parking brake and the clock's mode in the editor, made up readings beside them, and for a picture of the panel, a
 * window 820px wide with the bottom panel closed, so a crop from the panel's corner takes in the end of the editor's
 * lines beside it (user, 2026-12-06).
 */
const C172_ENTRIES: Docs = { profile: C172, first: 71, cursor: 77, readings: { parking_brake: "100", clock_top_mode: "1", clock_bottom_mode: "0" } }
const BESIDE: Docs = { ...C172_ENTRIES, width: 820, sideBar: 380, noBottomPanel: true }
/** The ADF's module from its `state:`, with the cursor on its first `instrument()` read. */
const ONE_ENTRY: Docs = { profile: ADF87, first: 46, cursor: 49, readings: { adf87_ant_mode: "1", adf87_bfo: "0", adf87_right_display_mode: "0" } }
/** A docs scene's bottom panel: the Sync log's rows, or the Testing panel's notes, by their names in their own files. */
type Bottom = { log?: string; tests?: string }
const docsBlock = (situation: string, entries: [label: string, scene: string, panel: string, docs: Docs, bottom?: Bottom][]): Block => {
  for (const [, scene, panel, docs, bottom] of entries) SCENES[scene] = { panel, docs, ...bottom }
  return { situation, entries: entries.map(([label, scene]) => ({ label, scene })) }
}

/**
 * The docs' Your first entry page's scenes, a profile for the C172 written from nothing: the new file with the snippet
 * suggested, the snippet's text with the aircraft being added, and the beacon's entry before and after a session.
 */
const FIRST: Docs = { profile: C172_FIRST, first: 1, cursor: 12, readings: { lights_beacon: "true" } }

/**
 * The docs' Variants page's filter scenes, in the order an author meets them: the top of the C172's profile with the
 * filter's lens over its variants; the filter's list open over it with g1000 ticked, in the IFD aerial advertising
 * preset, whose variants it marks; and the C172's panel lights and cabin air once the filter shows g1000, which folds
 * the entries for base. The user's own window lets the editor alone fill a picture as wide as the page's.
 */
const LENS: Docs = { profile: C172_FILTERING, first: 1, cursor: 6, readings: {}, width: 1300, sideBar: 350, noBottomPanel: true }
const FILTER: Docs = { profile: C172_FILTER, first: 291, cursor: 292, readings: {}, width: 1300, sideBar: 350, noBottomPanel: true }
const C172_VARIANTS = ["base", "g1000", "ifd", "aerial_advertising", "floats", "skis", "tow"]

/**
 * The docs' Displays page's scene: Your first entry's new C172 profile with `displays:` just typed, and the list of the
 * C172 IFD Passengers' panels open beside it, with its two IFDs ticked, in the window that page's pictures use, so a
 * picture of the list takes in the block it adds to (user, 2026-12-13).
 */
const DISPLAYS: Docs = { profile: C172_DISPLAYS, first: 1, cursor: 9, readings: { lights_beacon: "true" }, width: 880, sideBar: 380, noBottomPanel: true }

/**
 * The docs' Testing page's scenes, on the C172's levers and brake, each a picture as wide as the page: Run on the flaps
 * beside their lenses, the recorder playing with the played changes in the Sync log below, the Sync log of a flight with
 * Ana with the trim filtered out and a put-back opened, and the Testing panel under the switches that hold its notes
 * (user, 2026-12-14). Each window is as narrow as its lines and the log's columns allow,
 * so the picture's text stays large.
 */
const C172_READINGS = { mixture: "16383", throttle: "0", trim: "0", flaps: "0", parking_brake: "100", clock_top_mode: "1", clock_bottom_mode: "0" }
const TESTING_RUN: Docs = { profile: C172, first: 60, cursor: 65, readings: C172_READINGS, width: 960, sideBar: 380, noBottomPanel: true }
const TESTING_RECORDER: Docs = { profile: C172, first: 54, cursor: 65, readings: C172_READINGS, width: 1100, sideBar: 340 }
const TESTING_LOG: Docs = { profile: C172, first: 54, cursor: 54, readings: C172_READINGS, width: 1000, noSideBar: true, panel: 480 }
const TESTING_NOTES: Docs = { profile: C172_TESTS, first: 194, cursor: 199, readings: { apr_mode: "0", magnetos: "3", standby_battery: "1", alternator: "true" }, width: 880, noSideBar: true, panel: 480 }

/**
 * The docs' Submit your profile page's scene: the C172's page among the author's changes, with what they changed
 * written, beside the profile's flaps, in the window the page's pictures use, so the picture takes in the panel whole.
 */
const SUBMITTING: Docs = { profile: C172, first: 60, cursor: 65, readings: {}, width: 880, sideBar: 380, noBottomPanel: true }

/** The navigator's two columns, beside the window, so every block shows at once. */
export const NAVIGATOR: Block[][] = [
  [
    block("Status", [
      ["Not running", "status-not-running", "Not running"],
      ["No session", "status-no-session", "No session"],
      ["Not in its flight", "status-not-in-flight", "In a session, not in its flight"],
      ["In a flight", "status-in-flight", "In a flight"],
      ["Another aircraft", "status-mismatching-aircraft", "In a flight, mismatching aircraft"],
      ["No profile", "status-no-profile", "In a flight, no profile"],
      ["Older Dual Input", "status-older-dual-input", "Dual Input of an older release"],
      ["Older extension", "status-older-extension", "Extension of an older release"],
    ]),
    block("Unsaved edits", [
      ["With a crew", "unsaved-with-crew", "Unsaved edits, with a crew"],
      ["Alone", "unsaved-alone", "Unsaved edits, alone"],
    ]),
    block("Build", [
      ["In the sim", "build-in-sim", "Build, in the sim"],
      ["Building", "build-building", "Build, building"],
      ["Loading", "build-loading", "Build, loading"],
      ["Not in the sim", "build-not-in-sim", "Build, not in the sim"],
      ["Aircraft not covered", "build-not-in-sim-uncovered", "Build, not in the sim, aircraft not covered"],
      ["Dual Input can't read it", "build-not-in-sim-unreadable", "Build, not in the sim, Dual Input can't read it"],
      ["Another build", "build-not-in-sim-other-build", "Build, not in the sim, another build"],
      ["Failed", "build-failed", "Build, failed"],
      ["Failed, nothing built", "build-failed-nothing-built", "Build, failed, nothing built"],
      ["Not built yet", "build-not-built", "Build, not built yet"],
      ["Outside a session", "build-outside-session", "Build, outside a session"],
    ]),
    block("MCP server", [
      ["Not set up", "mcp-not-set-up", "MCP server, not set up"],
      ["Set up", "mcp-set-up", "MCP server, set up"],
      ["Failed", "mcp-failed", "MCP server, failed"],
    ]),
    block("Sync log", [
      ["Every word", "sync-log-every-word", "In a flight", "Every word"],
      ["Empty", "sync-log-empty", "In a flight", "Empty"],
      ["A busy log", "sync-log-busy", "In a flight", "A busy log"],
      ["A row opened", "sync-log-row-opened", "In a flight", "A row opened"],
      ["Filtered", "sync-log-filtered", "In a flight", "Filtered"],
      ["The Run note", "sync-log-run-note", "In a flight", "The Run note"],
      ["The unloaded note", "sync-log-unloaded-note", "In a flight", "The unloaded note"],
      ["The expect() note", "sync-log-expect-note", "In a flight", "The expect() note"],
      ["Nothing for the filter", "sync-log-nothing-for-filter", "In a flight", "Nothing for the filter"],
      ["10,000 rows", "sync-log-10000-rows", "In a flight", "10,000 rows"],
    ]),
    block("Testing", [
      ["Some checked", "tests-some-checked", "In a flight", undefined, "Some checked"],
      ["All checked", "tests-all-checked", "In a flight", undefined, "All checked"],
      ["None in the file", "tests-none-in-file", "No session", undefined, "None in the file"],
    ]),
  ],
  [
    block("Run", [
      ["A switch", "run-switch", "Run, a switch"],
      ["A lever", "run-lever", "Run, a lever"],
      ["A write function", "run-write-function", "Run, a write function"],
      ["A chain", "run-chain", "Run, a chain"],
      ["An event", "run-event", "Run, an event"],
      ["A counting entry", "run-counting-entry", "Run, a counting entry"],
      ["Put back", "run-put-back", "Run, put back"],
      ["Pilot flying only", "run-pilot-flying-only", "Run, pilot flying only"],
      ["Doesn't build", "run-doesnt-build", "Run, doesn't build"],
    ]),
    block("Pick displays and Add", [
      ["Pick displays", "pick-displays", "Pick displays"],
      ["Add, covered by its folder", "add-covered-by-folder", "Add, covered by its folder"],
      ["Add, its preset in the profile", "add-preset-in-profile", "Add, its preset already in the profile"],
      ["Add, nothing covers it", "add-nothing-covers-it", "Add, nothing covers it"],
      ["Add, no preset", "add-no-preset", "Add, an aircraft with no preset"],
      ["Add, no variants yet", "add-no-variants-yet", "Add, a profile with no variants yet"],
    ]),
    block("Pick from the cockpit", [
      ["Instruments", "inspector-instruments", "Pick from the cockpit, instruments"],
      ["No instruments yet", "inspector-no-instruments", "Pick from the cockpit, no instruments yet"],
      ["On its line", "inspector-on-its-line", "Pick from the cockpit, on its line"],
      ["A small instrument", "inspector-small", "Pick from the cockpit, a small instrument"],
      ["Common fields", "inspector-common-fields", "Pick from the cockpit, common fields"],
      ["Reading", "inspector-reading", "Pick from the cockpit, reading"],
      ["A deep instrument", "inspector-deep", "Pick from the cockpit, a deep instrument"],
      ["An object opened", "inspector-object-opened", "Pick from the cockpit, an object opened"],
      ["By position", "inspector-by-position", "Pick from the cockpit, by position"],
    ]),
    block("Recorder", [
      ["Nothing recorded", "recorder-nothing-recorded", "Recorder, nothing recorded"],
      ["Recording", "recorder-recording", "Recorder, recording"],
      ["Recorded", "recorder-recorded", "Recorder, recorded"],
      ["Restoring", "recorder-restoring", "Recorder, restoring"],
      ["Playing", "recorder-playing", "Recorder, playing"],
      ["Stopped by a save", "recorder-stopped-by-save", "Recorder, stopped by a save"],
      ["Stopped by a join", "recorder-stopped-by-join", "Recorder, stopped by a join, once alone"],
      ["With a crew", "recorder-with-crew", "Recorder, with a crew"],
      ["Before Ready", "recorder-before-ready", "Recorder, before Ready"],
      ["Waiting for the profile", "recorder-waiting-for-profile", "Recorder, waiting for the profile"],
    ]),
    docsBlock("Docs: Overview", [
      ["Install", "building-install", "Building, in a flight", { ...C172_ENTRIES, extensions: true, untitled: true }],
      ["Entries", "building-entries", "Building, in a flight", ONE_ENTRY],
      ["Loading", "building-loading", "Building, loading", { ...BESIDE, blur: "below-status" }],
      ["Recording", "building-recording", "Building, recording", { ...BESIDE, blur: "mcp" }],
      ["Publishing", "building-publishing", "Building, waiting for approval", BESIDE],
    ]),
    docsBlock("Docs: Install the tools", [
      ["Get the profiles", "install-get-profiles", "No session", { ...FIRST, untitled: true, noFolder: true, noSideBar: true, noBottomPanel: true }],
    ]),
    docsBlock("Docs: Your first entry", [
      ["New file", "first-new-file", "First, no session", { ...FIRST, profile: C172_NEW, cursor: 1, suggest: "new", explorer: true }],
      ["Add the aircraft", "first-add", "First, adding", { ...FIRST, profile: C172_NEW, cursor: 7, width: 880, sideBar: 380, noBottomPanel: true, pick: "folder" }],
      ["The entry", "first-entry", "First, no session", { ...FIRST, width: 880, sideBar: 380, noBottomPanel: true }],
      ["Its live value", "first-live", "First, in a flight", { ...FIRST, width: 880, sideBar: 380, noBottomPanel: true }],
      ["Recording", "first-recording", "First, recording", { ...FIRST, blur: "mcp" }],
    ]),
    docsBlock("Docs: Variants", [
      ["Add a preset", "variants-add", "Variants, adding", { profile: C172_ADD, first: 1, cursor: 7, readings: {}, width: 880, sideBar: 380, noBottomPanel: true }],
      ["The filter's lens", "variants-filter-lens", "First, no session", LENS],
      ["The filter's list", "variants-filter-list", "First, no session", { ...LENS, width: 880, sideBar: 380, picking: { ids: C172_VARIANTS, ticked: ["g1000"], loaded: ["base", "ifd", "aerial_advertising"] } }],
      ["Filtered", "variants-filtered", "First, no session", { ...FILTER, first: 296, cursor: 296, filter: ["g1000"] }],
    ]),
    docsBlock("Docs: Displays", [["Pick displays", "displays-pick", "First, picking displays", DISPLAYS]]),
    docsBlock("Docs: Testing", [
      ["Run", "testing-run", "Testing, running", TESTING_RUN],
      ["Recorder", "testing-recorder", "Testing, playing", TESTING_RECORDER, { log: "Docs: a playback" }],
      ["Sync log", "testing-sync-log", "Building, in a flight", TESTING_LOG, { log: "Docs: a flight with Ana" }],
      ["Notes", "testing-notes", "Building, in a flight", TESTING_NOTES, { tests: "Docs: two notes" }],
    ]),
    docsBlock("Docs: Submit your profile", [["Written", "submit-written", "Submitting, written", SUBMITTING]]),
    docsBlock("Docs: Use an AI tool", [["Set up", "ai-set-up", "AI, set up", { ...TESTING_RUN, cursor: 60 }]]),
  ],
  [
    block("Changes: the tile", [
      ["To submit", "changes-tile-to-submit", "Changes, tile, to submit"],
      ["Needs you", "changes-tile-needs-you", "Changes, tile, needs you"],
      ["A submission", "changes-tile-a-submission", "Changes, tile, a submission"],
      ["A submission and changes", "changes-tile-a-submission-and-changes", "Changes, tile, a submission and changes"],
    ]),
    block("Changes: the overview", [
      ["Changed files", "changes-overview", "Changes, overview"],
      ["Submitted", "changes-overview-submitted", "Changes, overview, submitted"],
    ]),
    block("Changes: an edit", [
      ["Discord not linked", "changes-not-linked", "Changes, not linked"],
      ["Linking", "changes-linking", "Changes, linking"],
      ["Ready", "changes-file", "Changes, a file"],
      ["Written", "changes-file-written", "Changes, a file, written"],
      ["Submitting", "changes-file-submitting", "Changes, a file, submitting"],
      ["New profile", "changes-file-new", "Changes, a file, new"],
      ["Out of date", "changes-file-moved-on", "Changes, a file, moved on"],
      ["Bringing in", "changes-file-bringing-in", "Changes, a file, bringing in"],
      ["Clashes", "changes-file-clashes", "Changes, a file, clashes"],
      ["Errors", "changes-file-errors", "Changes, a file, errors"],
      ["Someone else's", "changes-file-someone-elses", "Changes, a file, someone else's"],
    ]),
    block("Changes: a submission", [
      ["Running checks", "changes-file-checks-running", "Changes, a file, checks running"],
      ["Checks failed", "changes-file-checks-failed", "Changes, a file, checks failed"],
      ["Waiting for approval", "changes-file-submitted", "Changes, a file, submitted"],
      ["Edited since", "changes-file-edited-since", "Changes, a file, edited since"],
      ["Edited since, with errors", "changes-file-edited-since-errors", "Changes, a file, edited since, errors"],
      ["Out of date", "changes-file-out-of-date", "Changes, a file, out of date"],
      ["Publishing", "changes-file-publishing", "Changes, a file, publishing"],
    ]),
    block("VS Code's messages", [
      ["Changes applied", "message-applied", "Changes, a file, updated", undefined, undefined, { message: "Applied" }],
      ["Applied, with clashes", "message-applied-with-clashes", "Changes, a file, clashes", undefined, undefined, { message: "Applied, with clashes" }],
      ["Discard changes", "message-discard-changes", "Changes, a file", undefined, undefined, { message: "Discard changes" }],
    ]),
  ],
]

/** The message a scene opens on, or null. */
export const messageOf = (scene: string): VsCodeMessage | null => {
  const name = SCENES[scene]!.message
  return name ? MESSAGES[name]! : null
}
/** Each scene's ID with the name a person reads, as "Run: A switch", in the navigator's order. */
export const SCENE_NAMES: [scene: string, name: string][] = NAVIGATOR.flat().flatMap(({ situation, entries }) => entries.map(({ label, scene }): [string, string] => [scene, `${situation}: ${label}`]))

/** The panel's state a scene starts on, read when it's shown, since a scene such as "Build, loading" is built from the time. */
export const panelOf = (scene: string): PanelScene => PANEL[SCENES[scene]!.panel]!

/** The Sync log's rows a scene starts on: its own, or else a busy log in a flight and none outside one. */
export function logOf(scene: string): LogScene {
  const { panel, log } = SCENES[scene]!
  if (log) return LOG[log]!
  const status = PANEL[panel]!.status
  return status.kind === "in-flight" ? LOG["A busy log"]! : LOG.Empty!
}

/** The Testing panel's notes a scene starts on, none for a scene that shows the Sync log, and whether it opens the panel. */
export function testsOf(scene: string): { file: TestsScene; open: boolean } {
  const { tests } = SCENES[scene]!
  return { file: TESTS[tests ?? "None in the file"]!, open: tests !== undefined }
}


/** Each value the editor's boxes show for an entry in view, all made up; an entry not here reads 0, and an event shows none. */
const READINGS: Record<string, string> = {
  battery: "1",
  alternator_1: "1",
  alternator_2: "1",
  avionics_master: "1",
  mixture_1: "0.82",
  mixture_2: "0.82",
  ignition_1: "3",
  ignition_2: "3",
  gear: "1",
  ap_altitude: "9000",
  kas_armed_vs: "1200",
  cabin_altitude_goal: "8000",
  cabin_climb_rate: "500",
  gear_pump: "×3",
}

/** The line the editor opens on with no entry to show, the doors, as the user's VS Code showed them (user, 2026-11-28). */
const DOORS = BARON.facts.entries.find((entry) => entry.key === "pilot_door")!.line
/** Each `read:` line that reads an `instrument()`, which `serve` gives the inspector's lens. */
const instrumentReads = ({ facts, lines }: Profile) =>
  facts.entries.filter((one) => one.watch !== null && /^\s*read:\s*instrument\(/.test(lines.find((line) => line.number === one.watch)!.text)).map((one) => one.watch!)
/** The line the inspector's scenes opened on, the armed vertical speed's `read:`. */
const INSPECTED = BARON.facts.entries.find((entry) => entry.key === "kas_armed_vs")!.watch!

/** How many lines the editor scrolls above the cursor's, which puts the doors where the user's VS Code had them. */
const ABOVE = 10

const indentOf = (text: string) => text.length - text.trimStart().length

/**
 * The scopes line `number` sits in, by their first lines: its block's key, as `state:`, its section's heading, and its
 * entry's key, the ranges `serve`'s symbols give sticky scroll.
 */
function scopesOf({ facts, lines }: Profile, number: number): number[] {
  const until = lines.slice(0, lines.findIndex((line) => line.number === number) + 1)
  const block = until.findLast((line) => /^[a-z_]+:/.test(line.text))
  if (!block) return []
  const inBlock = until.filter((line) => line.number >= block.number)
  const section = inBlock.findLast((line) => /^ {2}# ═══ /.test(line.text))
  const entry = facts.entries.findLast((one) => one.line <= number && one.line >= block.number)
  // An entry holds the lines under its key until one sits at its own indentation or less.
  const open = entry && inBlock.filter((line) => line.number > entry.line && line.text.trim() && indentOf(line.text) <= 2).length === 0
  return [block.number, ...(section ? [section.number] : []), ...(open ? [entry.line] : [])]
}

/**
 * The lines sticky scroll holds above `first`, VS Code's way: the scopes the first line under them sits in, that start
 * above it, until that set holds still.
 */
function stickyFor(profile: Profile, first: number): number[] {
  const { lines } = profile
  const at = lines.findIndex((line) => line.number === first)
  let held: number[] = []
  for (let tries = 0; tries < 5; tries++) {
    const top = lines[Math.min(at + held.length, lines.length - 1)]!.number
    const next = scopesOf(profile, top).filter((line) => line < top)
    if (next.join() === held.join()) break
    held = next
  }
  return held
}

/**
 * What a filter showing the variants `shown` does to the entries, by each one's `variants` as written, as `folded` in
 * tools/profile-builder/src/serve/sim.rs decides it, so change both together: it folds each that names none of them and
 * leaves none of them out, and dims each whose `-<id>` names one. One with no `variants` is every variant's.
 */
function filtered(entries: Entry[], shown: string[]): { folded: { line: number; last: number }[]; dimmed: { line: number; last: number }[] } {
  const folded: { line: number; last: number }[] = []
  const dimmed: { line: number; last: number }[] = []
  for (const { variants, line, last } of entries) {
    const named = variants.filter((id) => !id.startsWith("-"))
    const out = variants.filter((id) => id.startsWith("-")).map((id) => id.slice(1))
    if (out.some((id) => shown.includes(id))) dimmed.push({ line, last })
    else if (named.length > 0 && !named.some((id) => shown.includes(id))) folded.push({ line, last })
  }
  return { folded, dimmed }
}

/** The filter's list, with the items, title, and placeholder the extension gives it. */
export function pickOf(docs: Docs | undefined): Pick | null {
  if (!docs?.picking) return null
  const { ids, ticked, loaded } = docs.picking
  return { title: PICK_TITLE, placeholder: PICK_PLACEHOLDER, items: pickItems(ids, ticked, loaded) }
}

/**
 * The editor, its breadcrumbs, and the status bar for the panel's state as it stands, or as a docs page's scene frames
 * them, from its own line, with no sticky scroll, which would take lines a tile's picture has no room for.
 */
export function windowOf(panel: PanelScene, docs?: Docs): { editor: EditorView; breadcrumbs: string[]; status: StatusBar } {
  const { status, body } = panel
  const profile = docs?.profile ?? BARON
  const { facts, lines, file, folder } = profile
  const readings = docs?.readings ?? READINGS
  // `serve` draws Run and Pick displays, and each box, only in the session's profile while its flight runs it, and the
  // lens that adds the loaded aircraft in any profile.
  const here = status.kind === "in-flight" && status.runs && status.aircraft === profile.aircraft
  // The crew's scenes have James flying.
  const flying = !(status.kind === "in-flight" && status.crew)
  const run = body.kind === "run" ? body.run : null

  const lenses: Record<number, Lens[]> = {}
  const boxes: Record<number, { text: string; kind: BoxKind }> = {}
  const lens = (line: number, one: Lens) => (lenses[line] ??= []).push(one)
  if (body.kind === "add" && facts.variants !== null) lens(facts.variants, { icon: "add", title: `Add ${body.add.title}` })
  // A profile of more than one variant gets the filter's lens after Add's, as `serve` sends them, saying what it shows.
  if (facts.variants !== null && facts.ids.length > 1) {
    const shown = docs?.filter ?? []
    lens(facts.variants, { icon: "filter", title: shown.length > 0 ? `Showing entries for ${shown.join(", ")}` : "Showing all entries" })
  }
  if (here) {
    for (const entry of facts.entries) {
      if (entry.writes) lens(entry.line, { icon: "play", title: entry.pilotFlying && !flying ? "Run · pilot flying only" : "Run" })
      if (entry.watch === null) continue
      const live = run?.key === entry.key ? run.live[0]?.value : readings[entry.key]
      const kind: BoxKind = entry.event ? "firing" : "value"
      if (live !== undefined || kind === "value") boxes[entry.watch] = { text: live ?? "0", kind }
    }
    if (facts.displays !== null) lens(facts.displays, { icon: "inspect", title: "Pick displays" })
    for (const line of instrumentReads(profile)) lens(line, { icon: "inspect", title: "Pick from the cockpit" })
  }

  const entry = run && facts.entries.find((one) => one.key === run.key)
  const cursor = docs ? docs.cursor : entry ? entry.line : body.kind === "picker" ? facts.displays! : body.kind === "inspector" ? INSPECTED : body.kind === "add" ? facts.variants! : DOORS
  const region = lines.findIndex((line) => line.number === cursor)
  let first = docs ? lines.findIndex((line) => line.number === docs.first) : region
  while (!docs && first > 0 && region - first < ABOVE && lines[first - 1]!.number === lines[first]!.number - 1) first--

  const at = facts.entries.find((one) => one.line === cursor || one.watch === cursor)
  const breadcrumbs = at ? [folder, file, at.block, ...(at.section ? [at.section] : []), at.name ?? at.key] : cursor === facts.displays ? [folder, file, "displays"] : [folder, file, "aircraft", "variants"]
  const text = lines[region]!.text
  return {
    editor: { first: lines[first]!.number, cursor, sticky: docs ? [] : stickyFor(profile, lines[first]!.number), lenses, boxes, ...(docs?.filter ? filtered(facts.entries, docs.filter) : {}) },
    breadcrumbs,
    status: { line: cursor, column: text.length - text.trimStart().length + 1, errors: panel.build?.errors ?? 0 },
  }
}
