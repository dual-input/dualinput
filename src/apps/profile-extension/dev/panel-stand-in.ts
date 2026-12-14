// The panel's scenes, each state an author looks at, and a stand-in for the extension that answers the panel's calls as
// `serve` and `authoring` would: a value typed gets its preview, a Run moves the live value, and the picker's rows move
// and tick. The entries are the Black Square Baron 58P's, from tools/test-profiles/aircraft/bksq-baronpro.yaml, except the counting
// entry, which is hypothetical since that profile has none, and every reading is made up.

import type { Action, AddView, BuildView, ChangedFile, ChangesPage, ChangesView, DisplayRow, FieldItem, InspectorView, McpView, PanelHost, PanelView, Pending, PickerGroup, PickerView, Preview, RecorderView, RunView, Stage, Standing, Status } from "../panel/src/view.ts"
import { appliedNotice, discardDialog } from "../src/profiles-folder/submit-words.ts"
import type { VsCodeMessage } from "./window.tsx"
import { AS530, KAS297B, KR87A, KR87A_WITH_COMMON, rows } from "./inspector-fields.ts"
import type { Node } from "./inspector-fields.ts"

export type Scene = Omit<PanelView, "palette" | "syntax">

const BARON = "Black Square Baron 58P Professional"
const flying: Status = { kind: "in-flight", aircraft: BARON, runs: true, crew: false }
const withJames: Status = { ...flying, crew: true }

/** The recorder as a status leaves it with nothing recorded: ready alone in a flight, and off otherwise. */
function recorderFor(status: Status): RecorderView {
  if (status.kind !== "in-flight") return { kind: "off", why: "no-flight", lengthMs: null }
  return status.crew ? { kind: "off", why: "crew", lengthMs: null } : { kind: "empty" }
}

/** The bundle the sim runs, and a save after it, each as its 64 hex digits, made up. */
const PINNED = "1a2b3c4".padEnd(64, "0")
const SAVED = "7c9e01f".padEnd(64, "0")
/** The profile's build as the sim runs it, built at 14:32 on the day the island was drawn. */
const IN_SIM: BuildView = { hash: PINNED, errors: 0, builtAt: new Date(2026, 10, 27, 14, 32, 5).toISOString(), building: false, sim: PINNED, why: null }
/**
 * A save the sim still doesn't run once its 10s have passed, built at 14:32 the day before `CLOCK` in
 * tools/screenshots.ts, whose pictures read the time from that clock, so its 10s have passed in a picture too.
 */
const NOT_IN_SIM: BuildView = { ...IN_SIM, hash: SAVED, builtAt: new Date(2026, 10, 20, 14, 32, 5).toISOString() }

/** The build as a status leaves it: one the sim runs in the session's flight in its profile, and otherwise one no sim does. */
const buildFor = (status: Status): BuildView => (status.kind === "in-flight" && status.runs ? IN_SIM : { ...IN_SIM, sim: null })

/** The MCP server's island before it's set up, which every scene but the island's own shows. */
const NOT_SET_UP = { kind: "not-set-up" } as const

/** Where Set up puts the launcher, for a hypothetical author named Sam. */
const LAUNCHER = "C:\\Users\\Sam\\AppData\\Roaming\\DualInput\\mcp\\dualinput-mcp-launcher.exe"
const SET_UP: McpView = { kind: "set-up", launcher: LAUNCHER }
/** The reason `serve` gives when it can't write the folder, with the words Windows gives for error 5. */
const FAILED: McpView = { kind: "failed", why: "C:\\Users\\Sam\\AppData\\Roaming\\DualInput\\mcp: Access is denied. (os error 5)" }

const nothing: Scene = { status: flying, unpinned: false, body: { kind: "nothing" }, recorder: { kind: "empty" }, build: IN_SIM, mcp: NOT_SET_UP, changes: null }
const at = (status: Status): Scene => ({ ...nothing, status, recorder: recorderFor(status), build: buildFor(status) })

/** A recording of 42s, the length the recorder's scenes show. */
const RECORDED_MS = 42_000
const recorded = (rest: Partial<Extract<RecorderView, { kind: "recorded" }>> = {}): RecorderView => ({ kind: "recorded", lengthMs: RECORDED_MS, stopped: null, ...rest })

const act = (does: Action["does"], name: string, values: string[] = [], times = 1, apart: string | null = null): Action => ({ does, name, values, times, apart })
const sends = (...actions: Action[]): Preview => ({ kind: "sends", actions })
const waiting: Preview = { kind: "waiting" }
const number = (text: string) => (text.trim() !== "" && Number.isFinite(Number(text)) ? Number(text) : null)

/** A plain write to one variable, as `write: L('var_FrictionLock')` gives. */
const setsTo = (name: string) => (text: string) => (text.trim() ? sends(act("set", name, [text.trim()])) : waiting)

/** Steps of 100 from the reading, as the 58P's armed vertical speed function counts them, with its knob pulled. */
function kasSteps(from: number) {
  return (text: string): Preview => {
    const to = number(text)
    if (to === null) return waiting
    const steps = Math.round((to - from) / 100)
    if (steps === 0) return sends()
    return sends(act("fire", steps > 0 ? "H:kas297b_100_INC" : "H:kas297b_100_DEC", [], Math.abs(steps), "1 frame"))
  }
}

/** Each entry a Run scene opens on, with what its write sends for a value, as the sync engine's `plan` would give it. */
const PLANS: Record<string, (text: string) => Preview> = {
  prop_sync: setsTo("L:var_PropSyncSwitch"),
  friction_lock: setsTo("L:var_FrictionLock"),
  mixture_1: setsTo("L:BKSQ_MixtureLeverPosition_1"),
  ignition_1: (text) => {
    const value = text.trim()
    if (!value) return waiting
    return value === "4" ? sends(act("set", "L:starterKnobReturnTime_L", ["1000000000"]), act("set", "L:BKSQ_IgnitionPosition_1", ["4"])) : sends(act("set", "L:BKSQ_IgnitionPosition_1", [value]))
  },
  kas_armed_vs: kasSteps(1200),
  flaps: (text) => (text.trim() ? sends(act("fire", "K:FLAPS_CONTINUOUS_SET", [text.trim()])) : waiting),
  gear_pump: (text) => sends(act("fire", "K:GEAR_PUMP", text.trim() ? [text.trim()] : [])),
  kas_vs_knob: (text) => {
    const steps = /^[+-]?\d+$/.test(text.trim()) ? Number(text.trim()) : null
    if (steps === null) return waiting
    if (steps === 0) return sends()
    return sends(act("fire", steps > 0 ? "H:kas297b_100_INC" : "H:kas297b_100_DEC", [], Math.abs(steps), "1 frame"))
  },
}

/** A scene of Run on one entry, in a flight alone unless `status` says otherwise. */
function entry({ status = flying, ...run }: Omit<RunView, "preview" | "refused" | "revert"> & Partial<RunView> & { status?: Status }): Scene {
  return { status, unpinned: false, body: { kind: "run", run: { preview: PLANS[run.key]!(run.field), refused: null, revert: null, ...run } }, recorder: recorderFor(status), build: buildFor(status), mcp: NOT_SET_UP, changes: null }
}

const SWITCH = entry({ name: "Prop sync", key: "prop_sync", takes: "value", live: [{ of: null, value: "0" }], field: "", seen: ["0", "1"] })
const LEVER = entry({ name: "Left mixture", key: "mixture_1", takes: "value", live: [{ of: null, value: "0.82" }], field: "0.5", seen: "many" })
const IGNITION = entry({ name: "Left ignition", key: "ignition_1", takes: "value", live: [{ of: null, value: "3" }], field: "4", seen: ["0", "1", "2", "3", "4"] })

const row = (key: string, rest: Partial<DisplayRow> = {}): PickerGroup => ({ kind: "single", row: { key, fullKey: key, panels: 1, ticked: false, ...rest } })
const shared = (identifier: string, keys: string[], ticked: string[] = []): PickerGroup => ({
  kind: "shared",
  identifier,
  rows: keys.map((key) => ({ key, fullKey: key, panels: 1, ticked: ticked.includes(key) })),
})

/**
 * The 58P's cockpit panels as their `hello`s name them, by identifier (record/areas/core/results/2026-10-22-stage-5-session.txt),
 * with `BlackSquareTablet` already in `displays`. The 58P holds no identifier that several instruments share, so its
 * `WTT1` and `WTT2`, and `KX155B_1` and `KX155B_2`, are written here as the hypothetical shared `WTT` and `KX155B`, and of
 * its two WASM instruments one is left out.
 */
const PANELS: PickerGroup[] = [
  row("AS330"),
  row("bksq_wradar1"),
  row("BlackSquareTablet", { ticked: true }),
  row("EDM760_1"),
  row("GNS_DISABLED", { panels: 2 }),
  row("GTN650_INT_2"),
  row("GTN750_INT"),
  row("KAS297B_1", { fullKey: "KAS297B_1|Index=1" }),
  row("KDI572R"),
  row("KLN90B"),
  row("KNS81_1"),
  row("KR87A"),
  shared("KX155B", ["KX155B|Index=1", "KX155B|Index=2"], ["KX155B|Index=1"]),
  row("WasmInstrument|wasm_module=Gauge/TDSGTNXiGaugeModule.wasm&wasm_gauge=GTNXI750U1"),
  row("WeatherSquare4000_int"),
  shared("WTT", ["WTT|side=1", "WTT|side=2"]),
]

/**
 * The C172 IFD Passengers' panels, for the docs' Displays page: the C172 Classic's instruments as the instrument
 * inspector read them (record/areas/profiles/log.md, 2026-11-28), with its GNS 530 and 430 swapped for the IFDs'
 * `wt-ifd_1` and `wt-ifd_2`, as the C172's profile names them, a list made up from those rather than read, since a
 * docs picture's example needn't be real (user, 2026-12-13). None is in `displays` yet, and the two touchscreens are
 * ticked.
 */
const IFD_PANELS: PickerGroup[] = [row("KAP140"), row("KR87"), row("KT76C"), row("M803"), row("wt-ifd_1", { ticked: true }), row("wt-ifd_2", { ticked: true })]

/**
 * The inspector's instruments: each of the picker's rows by its full key, and the C172's AS530, which the 58P doesn't
 * hold, for a Working Title instrument's deep list (dev/inspector-fields.ts).
 */
const INSTRUMENTS = [...PANELS.flatMap((group) => (group.kind === "single" ? [group.row] : group.rows)).map((row) => ({ key: row.fullKey, panels: row.panels })), { key: "AS530", panels: 1 }].sort((a, b) => a.key.localeCompare(b.key))

/**
 * Each instrument's tree, with common fields hidden and shown, and how many common fields it holds, by its full key; any
 * other holds nothing of its own. The C172's Asobo gauges held 63 common fields and its AS530 64, and the 58P's instruments
 * are taken to hold the same 63.
 */
const TREES: Record<string, { own: Node[]; withCommon: Node[]; commonCount: number }> = {
  KR87A: { own: KR87A, withCommon: KR87A_WITH_COMMON, commonCount: 63 },
  "KAS297B_1|Index=1": { own: KAS297B, withCommon: KAS297B, commonCount: 63 },
  AS530: { own: AS530, withCommon: AS530, commonCount: 64 },
}

const inspecting = (inspector: InspectorView): Scene => ({ ...nothing, body: { kind: "inspector", inspector } })

/** An instrument's fields, its objects open as `open` says by path, or else as each starts. */
function fieldsOf(instrument: string, rest: { showCommon?: boolean; at?: string | null; open?: Record<string, boolean>; reading?: boolean } = {}): Scene {
  const tree = TREES[instrument]
  const showCommon = rest.showCommon ?? false
  const items = rest.reading ? null : tree ? rows(showCommon ? tree.withCommon : tree.own, rest.open) : []
  return inspecting({ kind: "fields", instrument, showCommon, commonCount: tree?.commonCount ?? 63, items, at: rest.at ?? null, cut: false })
}

/** The objects the author opened or closed from how they start, read back from the rows. */
const choices = (items: FieldItem[]): Record<string, boolean> => Object.fromEntries(items.flatMap((item) => (item.kind === "object" && item.open === item.big ? [[item.path, item.open]] : [])))

/** The inspector's scenes, each opened from `kas_armed_vs`'s `read:` line. */
const INSPECTING: Record<string, Scene> = {
  "Pick from the cockpit, instruments": inspecting({ kind: "instruments", instruments: INSTRUMENTS, active: "KR87A" }),
  "Pick from the cockpit, no instruments yet": inspecting({ kind: "instruments", instruments: [], active: "" }),
  "Pick from the cockpit, on its line": fieldsOf("KAS297B_1|Index=1", { at: "armedVerticalSpeed" }),
  "Pick from the cockpit, a small instrument": fieldsOf("KR87A"),
  "Pick from the cockpit, common fields": fieldsOf("KR87A", { showCommon: true }),
  "Pick from the cockpit, reading": fieldsOf("KR87A", { reading: true }),
  "Pick from the cockpit, a deep instrument": fieldsOf("AS530"),
  "Pick from the cockpit, an object opened": fieldsOf("AS530", { open: { "mainScreen._instance": true }, at: "mainScreen._instance.cdiNavSource.gnsCdiMode.value" }),
  "Pick from the cockpit, by position": fieldsOf("AS530", { open: { settingSaveManager: true, "settingSaveManager.entries": true }, at: "settingSaveManager.entries.12.setting._value" }),
}

/**
 * Adding the loaded aircraft, from aircraft loaded on 2026-11-26 and the paths and titles the core logged for them
 * (record/areas/aircraft/results/2026-11-26-c172-and-pc-6-loads.txt), the Baron's title from 2026-11-17
 * (record/areas/session/log.md). The profiles' variants are hypothetical, and each suggestion is what the design's rule
 * gives: a preset's title words that its folder's name doesn't hold, separators aside, and a folder's last part.
 */
function adding(view: Omit<AddView, "cover" | "named" | "variants"> & Partial<AddView>, status: Status): Scene {
  return { status, unpinned: false, body: { kind: "add", add: { cover: null, named: { preset: null, folder: null }, variants: [], ...view } }, recorder: recorderFor(status), build: buildFor(status), mcp: NOT_SET_UP, changes: null }
}

const SKIS = {
  title: "C172SP G1000 Passengers Skis",
  folder: "asobo_c172sp_g1000",
  preset: "asobo_c172sp_g1000/presets/asobo/c172sp_avionics_passengers_skis",
  suggested: { preset: "passengers_skis", folder: "g1000" },
}
const C172: Status = { kind: "in-flight", aircraft: "Asobo Cessna 172 Skyhawk", runs: true, crew: false }
const CLASSIC: Status = { kind: "in-flight", aircraft: "C172SP Classic Passengers", runs: true, crew: false }
const IFD: Status = { kind: "in-flight", aircraft: "C172SP IFD Passengers", runs: true, crew: false }
const noProfile = (title: string): Status => ({ kind: "no-profile", title, crew: false })

const ADDING: Record<string, Scene> = {
  "Add, covered by its folder": adding({ ...SKIS, cover: { variant: "g1000", by: "folder", path: "asobo_c172sp_g1000" }, named: { preset: null, folder: "g1000" }, variants: ["classic", "g1000"] }, C172),
  "Add, covered by a pattern": adding(
    {
      ...SKIS,
      cover: { variant: "skis", by: "pattern", path: "asobo_c172sp_g1000/presets/asobo/c172sp_*_skis" },
      named: { preset: null, folder: "g1000" },
      variants: ["classic", "g1000", "skis"],
    },
    C172,
  ),
  "Add, its preset already in the profile": adding({ ...SKIS, cover: { variant: "skis", by: "preset", path: SKIS.preset }, named: { preset: "skis", folder: "g1000" }, variants: ["classic", "g1000", "skis"] }, C172),
  "Add, nothing covers it": adding(
    {
      title: "C172SP Classic Skydive",
      folder: "asobo_c172sp",
      preset: "asobo_c172sp/presets/asobo/c172sp_classic_skydive",
      suggested: { preset: "classic_skydive", folder: "c172sp" },
      variants: ["g1000"],
    },
    noProfile("C172SP Classic Skydive"),
  ),
  "Add, an aircraft with no preset": adding(
    {
      title: "Black Square Baron 58P Professional N515MR",
      folder: "bksq-aircraft-baronpropress",
      preset: null,
      suggested: { preset: "", folder: "baronpropress" },
      variants: ["base"],
    },
    noProfile("Black Square Baron 58P Professional N515MR"),
  ),
  "Add, a profile with no variants yet": adding(
    {
      title: "Pilatus PC-6 Gauge Wheels",
      folder: "microsoft-pilatus-pc6",
      preset: "microsoft-pilatus-pc6/presets/microsoft/pc-6_gauge_wheels",
      suggested: { preset: "gauge_wheels", folder: "pc6" },
    },
    noProfile("Pilatus PC-6 Gauge Wheels"),
  ),
}

/**
 * The changed files the changes island's scenes show, among the copies in tools/test-profiles/, with a new profile for
 * the PC-6, which is hypothetical, as are the people, Mia and Kai, and every card's address.
 */
const CARD = "https://discord.com/channels/0/0/0"
const changed = (path: string, kind: ChangedFile["kind"], name: string | null, maker: string | null, added: number, removed: number) => (stands: Standing = { kind: "changed" }, fresh = false): ChangedFile => ({ path, kind, name, maker, fresh, added, removed, stands })
const BARON_FILE = changed("aircraft/bksq-baronpro.yaml", "profile", "Baron 58P Professional", "Black Square", 12, 3)
const C172_FILE = changed("aircraft/asobo-c172sp.yaml", "profile", "Cessna 172 Skyhawk", "Asobo", 4, 4)
const GNS530_FILE = changed("modules/asobo_mpa_gns530.yaml", "module", "GNS 530", "Asobo", 7, 1)
const IFD550_FILE = changed("modules/workingtitle_ifd550.yaml", "module", "IFD 550", "Working Title", 20, 0)
const PC6 = changed("aircraft/microsoft-pilatus-pc6.yaml", "profile", "PC-6 Porter", "Microsoft", 184, 0)
const PC6_FILE = PC6(undefined, true)
const PULL_REQUEST = "https://github.com/dual-input/profiles/pull/0"
const submitted = (stage: Stage, since = false, errors = 0): Standing => ({ kind: "submitted", card: CARD, pullRequest: PULL_REQUEST, stage, since, errors })
const MOVED_ON: Standing = { kind: "moved-on", by: ["Mia"] }

/** What the author wrote on the Baron's page, in the scenes that show it written. */
const BARON_WORDS = "The left fuel selector skipped OFF. It now stops at each position, as the cockpit's does."

/** The author's contributor name, the hypothetical Sam's, as the MCP server's scenes name them. */
const AUTHOR = "Sam"

/**
 * The changes' scenes, in a flight in the Baron, since the tile shows with or without the sim, with Discord linked
 * unless a scene says not, and nothing on its way.
 */
const withChanges = (files: ChangedFile[], page: ChangesPage | null = null, account: ChangesView["account"] = "linked", pending: ChangesView["pending"] = {}): Scene => ({
  ...nothing,
  changes: { files, page, account, contributor: account === "linked" ? AUTHOR : null, pending },
})
const overview = (files: ChangedFile[]) => withChanges(files, { kind: "overview" })
/** The first file's page, with `pending` on its way for it, if anything. */
const onPage = (files: ChangedFile[], words = "", pending?: Pending) => withChanges(files, { kind: "file", path: files[0]!.path, words }, "linked", pending ? { [files[0]!.path]: pending } : {})
const MIXED = [BARON_FILE(), PC6_FILE, GNS530_FILE(MOVED_ON), IFD550_FILE({ kind: "errors", count: 2 }), C172_FILE(submitted("waiting"))]
const CHANGING: Record<string, Scene> = {
  "Changes, tile, to submit": withChanges([BARON_FILE(), PC6_FILE]),
  "Changes, tile, needs you": withChanges([BARON_FILE(), GNS530_FILE(MOVED_ON)]),
  "Changes, tile, a submission": withChanges([BARON_FILE(submitted("waiting"))]),
  "Changes, tile, a submission and changes": withChanges([C172_FILE(submitted("checking")), BARON_FILE(), PC6_FILE]),
  "Changes, overview": overview(MIXED),
  "Changes, not linked": withChanges([BARON_FILE(), PC6_FILE], { kind: "file", path: "aircraft/bksq-baronpro.yaml", words: "" }, "unlinked"),
  "Changes, linking": withChanges([BARON_FILE(), PC6_FILE], { kind: "file", path: "aircraft/bksq-baronpro.yaml", words: "" }, "linking"),
  "Changes, overview, submitted": overview([BARON_FILE(submitted("waiting", true)), C172_FILE(submitted("outdated")), GNS530_FILE(submitted("checks-failed")), IFD550_FILE(submitted("approved")), PC6(submitted("modules"), true)]),
  "Changes, a file": onPage([BARON_FILE(), PC6_FILE]),
  "Changes, a file, written": onPage([BARON_FILE(), PC6_FILE], BARON_WORDS),
  "Changes, a file, submitting": onPage([BARON_FILE(), PC6_FILE], BARON_WORDS, "submitting"),
  "Changes, a file, moved on": onPage([GNS530_FILE(MOVED_ON), BARON_FILE()]),
  "Changes, a file, bringing in": onPage([GNS530_FILE(MOVED_ON), BARON_FILE()], "", "bringing-in"),
  "Changes, a file, clashes": onPage([GNS530_FILE({ kind: "clashes", count: 2 })]),
  "Changes, a file, someone else's": onPage([BARON_FILE({ kind: "taken", submitter: "Mia", card: CARD, opened: false })]),
  "Changes, a file, submitted": onPage([BARON_FILE(submitted("waiting"))]),
  "Changes, a file, checks running": onPage([C172_FILE(submitted("checking"))]),
  "Changes, a file, checks failed": onPage([GNS530_FILE(submitted("checks-failed"))]),
  "Changes, a file, edited since": onPage([BARON_FILE(submitted("waiting", true))]),
  "Changes, a file, edited since, errors": onPage([BARON_FILE(submitted("waiting", true, 2))]),
  "Changes, a file, out of date": onPage([C172_FILE(submitted("outdated"))]),
  "Changes, a file, publishing": onPage([IFD550_FILE(submitted("approved"))]),
  "Changes, a file, errors": onPage([IFD550_FILE({ kind: "errors", count: 2 })]),
  "Changes, a file, new": onPage([PC6_FILE]),
  "Changes, a file, updated": onPage([GNS530_FILE(), BARON_FILE()]),
}

/** Each state an author looks at, by name, which the bench's scenes in scenes.ts take the panel's from. */
export const SCENES: Record<string, Scene> = {
  ...CHANGING,
  "Not running": at({ kind: "not-running" }),
  "No session": at({ kind: "no-session" }),
  "In a session, not in its flight": at({ kind: "not-in-flight" }),
  "In a flight": nothing,
  "In a flight, mismatching aircraft": at({ kind: "in-flight", aircraft: "Fenix A320", runs: false, crew: false }),
  "In a flight, no profile": at(noProfile("C172SP Classic Skydive")),
  "Dual Input of an older release": at({ kind: "other-release", extension: "0.4.0", dualInput: "0.3.2", update: "dual-input" }),
  "Extension of an older release": at({ kind: "other-release", extension: "0.3.2", dualInput: "0.4.0", update: "extension" }),
  "Unsaved edits, with a crew": { ...IGNITION, status: withJames, unpinned: true, recorder: recorderFor(withJames) },
  "Unsaved edits, alone": { ...IGNITION, unpinned: true, recorder: { kind: "off", why: "unsaved", lengthMs: RECORDED_MS } },
  "Recorder, nothing recorded": nothing,
  "Recorder, recording": { ...nothing, recorder: { kind: "recording", elapsedMs: 12_000 } },
  "Recorder, recorded": { ...SWITCH, recorder: recorded() },
  "Recorder, restoring": { ...nothing, recorder: { kind: "putting-back", lengthMs: RECORDED_MS } },
  "Recorder, playing": { ...nothing, recorder: { kind: "playing", atMs: 15_000, lengthMs: RECORDED_MS } },
  "Recorder, stopped by a save": { ...nothing, recorder: recorded({ stopped: { what: "recording", by: { kind: "reload" } } }) },
  "Recorder, stopped by a join, once alone": { ...nothing, recorder: recorded({ stopped: { what: "playback", by: { kind: "joined", who: "James" } } }) },
  "Recorder, with a crew": { ...at(withJames), recorder: { kind: "off", why: "crew", lengthMs: RECORDED_MS } },
  "Recorder, before Ready": { ...nothing, recorder: { kind: "off", why: "preflight", lengthMs: null } },
  "Recorder, waiting for the profile": { ...nothing, recorder: { kind: "off", why: "loading", lengthMs: RECORDED_MS } },
  "Run, a switch": SWITCH,
  "Run, a lever": LEVER,
  "Run, a write function": IGNITION,
  "Run, a chain": entry({ name: "Armed vertical speed", key: "kas_armed_vs", takes: "value", live: [{ of: null, value: "1200" }], field: "1500", seen: "many" }),
  "Run, an event": entry({ name: "Gear crank pump", key: "gear_pump", takes: "event", live: [{ of: null, value: "×3" }], field: "", seen: [] }),
  "Run, a counting entry": entry({ name: "Vertical speed knob", key: "kas_vs_knob", takes: "steps", live: [{ of: "inc", value: "×4" }, { of: "dec", value: "×1" }], field: "+3", seen: [] }),
  "Run, put back": entry({ name: "Friction lock", key: "friction_lock", takes: "value", live: [{ of: null, value: "0" }], field: "1", seen: ["0", "1"], revert: { to: "0", afterMs: 120 } }),
  "Run, pilot flying only": entry({ status: withJames, name: "Left mixture", key: "mixture_1", takes: "value", live: [{ of: null, value: "0.82" }], field: "0.5", seen: "many", refused: { kind: "pilot-flying-only", pilotFlying: "James" } }),
  "Run, doesn't build": entry({ name: "Left ignition", key: "ignition_1", takes: "value", live: [{ of: null, value: "3" }], field: "4", seen: ["0", "1", "2", "3", "4"], preview: { kind: "error", message: "Cannot find name 'valu'. Did you mean 'value'?", where: "bksq-baronpro.yaml:270:45" } }),
  "Pick displays": { ...nothing, body: { kind: "picker", picker: { groups: PANELS, active: "KX155B|Index=1" } } },
  ...INSPECTING,
  ...ADDING,
  "Build, in the sim": nothing,
  // A save's build, after which the island reads as loading.
  "Build, building": { ...nothing, build: { ...IN_SIM, building: true } },
  // Built as the scene shows, so it reads as loading for its first 10s, then as not in the sim.
  get "Build, loading"(): Scene {
    return { ...nothing, build: { ...IN_SIM, hash: SAVED, builtAt: new Date().toISOString() } }
  },
  "Build, not in the sim": { ...nothing, build: NOT_IN_SIM },
  // The Baron's profile once its variants lost the path of the aircraft the author flies, which the sim titles as here.
  "Build, not in the sim, aircraft not covered": { ...nothing, build: { ...NOT_IN_SIM, why: { kind: "uncovered", aircraft: "Black Square Baron 58P Professional N515MR" } } },
  // A profile that uses `O()`, which Dual Input 0.2.0's profile engine doesn't know, in that engine's words.
  "Build, not in the sim, Dual Input can't read it": { ...nothing, build: { ...NOT_IN_SIM, why: { kind: "unreadable", error: "`O` isn't a name" } } },
  "Build, not in the sim, another build": { ...nothing, build: { ...NOT_IN_SIM, why: { kind: "other-build", version: "0.2.0" } } },
  "Build, failed": { ...nothing, build: { ...IN_SIM, errors: 2 } },
  "Build, failed, nothing built": { ...nothing, build: { hash: null, errors: 1, builtAt: null, building: false, sim: PINNED, why: null } },
  "Build, not built yet": { ...nothing, build: { hash: null, errors: 0, builtAt: null, building: false, sim: PINNED, why: null } },
  "Build, outside a session": at({ kind: "no-session" }),
  "MCP server, not set up": at({ kind: "not-running" }),
  "MCP server, set up": { ...SWITCH, mcp: SET_UP },
  "MCP server, failed": { ...at({ kind: "no-session" }), mcp: FAILED },
  // The docs' Your first entry page's states, in the C172 Classic Passengers, for a profile written from nothing: its
  // path as the core matches it (measured, record/areas/aircraft/log.md, 2026-11-26), the preset's variant ID the rule
  // for a suggestion gives, and `base` for the folder, the ID a profile's first variant takes when it's a whole folder
  // (user, 2026-12-07).
  "First, adding": adding(
    {
      title: "C172SP Classic Passengers",
      folder: "asobo_c172sp",
      preset: "asobo_c172sp/presets/asobo/c172sp_classic_passengers",
      suggested: { preset: "classic_passengers", folder: "base" },
    },
    noProfile("C172SP Classic Passengers"),
  ),
  // The docs' Variants page's adding, in the G1000 on skis, to a profile whose `g1000` already covers it by its folder.
  "Variants, adding": adding({ ...SKIS, cover: { variant: "g1000", by: "folder", path: "asobo_c172sp_g1000" }, named: { preset: null, folder: "g1000" }, variants: ["base", "g1000"] }, C172),
  "First, no session": at({ kind: "no-session" }),
  "First, in a flight": at(CLASSIC),
  "First, recording": { ...at(CLASSIC), recorder: { kind: "recording", elapsedMs: 12_000 } },
  // The docs' Displays page's picker, in the C172 IFD Passengers, which the new profile's `base` folder covers, on
  // `wt-ifd_2`, the second of the two IFDs an author ticks in order (user, 2026-12-13).
  "First, picking displays": { ...at(IFD), body: { kind: "picker", picker: { groups: IFD_PANELS, active: "wt-ifd_2" } } },
  // The docs' What to expect page's states, in the C172's flight, whose profile its scenes' editor holds.
  "Building, in a flight": at(C172),
  get "Building, loading"(): Scene {
    return { ...at(C172), build: { ...IN_SIM, hash: SAVED, builtAt: new Date().toISOString() } }
  },
  "Building, recording": { ...at(C172), recorder: { kind: "recording", elapsedMs: 12_000 } },
  // The C172's submission waiting for approval, its steps from Submitted to Live, for the page's publishing tile.
  "Building, waiting for approval": onPage([C172_FILE(submitted("waiting"))]),
  // The docs' Use an AI tool page's MCP server island, set up, in the C172's flight.
  "AI, set up": { ...at(C172), mcp: SET_UP },
  // The docs' Submit your profile page's C172, with what its author changed written and Submit ready.
  "Submitting, written": onPage([C172_FILE()], "Fixed flaps not syncing"),
  // The docs' Testing page's Run on the C172's flaps, at their four notches in Position 16k, the third typed in, and its
  // recorder playing.
  "Testing, running": entry({ status: C172, name: "Flaps", key: "flaps", takes: "value", live: [{ of: null, value: "0" }], field: "10922", seen: ["0", "5461", "10922", "16383"] }),
  "Testing, playing": { ...at(C172), recorder: { kind: "playing", atMs: 15_000, lengthMs: RECORDED_MS } },

}

/** How long the 58P's stand-in takes to put a variable back after a Run of the scene that shows it. */
const PUTS_BACK_MS = 120

/** How long the stand-in takes to put the cockpit back before a Play plays. */
const PUTTING_BACK_MS = 1_200

/** How long the stand-in's bot takes to answer a Submit, and its merge to bring in a file's live version. */
const PENDING_MS = 1_500

/** When the recorder's state last changed, by the stand-in or by the page showing a scene, which a recording's time counts on from. */
let recorderSince = Date.now()
/** The stand-in's timers for a Play's steps, which a new scene or another press cancels. */
let playTimers: number[] = []

/** The page showed another scene, so a Play in the last one stops, and the new scene's times count from now. */
export function sceneShown(): void {
  playTimers.forEach((timer) => window.clearTimeout(timer))
  playTimers = []
  recorderSince = Date.now()
}

/**
 * The stand-in for the extension: `view` reads the panel's view as it stands, `show` replaces it, `heard` names each
 * call, and `ask` shows a dialog or a notification of VS Code's, whose answer comes back as the button pressed.
 */
export function standIn(view: () => Scene, show: (next: Scene) => void, heard: (call: string) => void, ask: (message: VsCodeMessage, answer: (button: string | null) => void) => void): PanelHost {
  const changes = (): ChangesView => view().changes ?? { files: [], page: null, account: "linked", contributor: AUTHOR, pending: {} }
  const fileAt = (path: string) => changes().files.find((one) => one.path === path)
  const withFiles = (files: ChangedFile[], page = changes().page) => show({ ...view(), changes: { ...changes(), files, page } })
  const stand = (path: string, stands: Standing, page = changes().page) => withFiles(changes().files.map((one) => (one.path === path ? { ...one, stands } : one)), page)
  /** Puts `pending` on its way for a file, or ends what was, with null. */
  const withPending = (path: string, pending: Pending | null) => {
    const all = { ...changes().pending }
    if (pending) all[path] = pending
    else delete all[path]
    show({ ...view(), changes: { ...changes(), pending: all } })
  }
  /** Puts `pending` on its way for a file, then after `PENDING_MS` ends it and runs `done`, unless it ended meanwhile, as when another scene shows. */
  const after = (path: string, pending: Pending, done: () => void) => {
    withPending(path, pending)
    window.setTimeout(() => {
      if (changes().pending[path] !== pending) return
      withPending(path, null)
      done()
    }, PENDING_MS)
  }
  const withRun = (change: (run: RunView) => Partial<RunView>) => {
    const { body } = view()
    if (body.kind === "run") show({ ...view(), body: { kind: "run", run: { ...body.run, ...change(body.run) } } })
  }
  const withPicker = (change: (picker: PickerView) => Partial<PickerView>) => {
    const { body } = view()
    if (body.kind === "picker") show({ ...view(), body: { kind: "picker", picker: { ...body.picker, ...change(body.picker) } } })
  }
  return {
    typed(text) {
      heard(`typed(${JSON.stringify(text)})`)
      withRun((run) => ({ field: text, preview: run.preview.kind === "error" ? run.preview : (PLANS[run.key]?.(text) ?? waiting) }))
    },
    run(text) {
      heard(`run(${JSON.stringify(text)})`)
      const value = text.trim()
      withRun((run) => {
        if (run.takes === "event") return { live: run.live.map((one) => ({ ...one, value: `×${Number(one.value.slice(1)) + 1}`, ...(value ? { carried: value } : {}) })), revert: null }
        if (run.takes === "steps") {
          const steps = Number(value)
          const of = steps > 0 ? "inc" : "dec"
          return { live: run.live.map((one) => (one.of === of ? { ...one, value: `×${Number(one.value.slice(1)) + Math.abs(steps)}` } : one)), revert: null }
        }
        const seen = run.seen === "many" || run.seen.includes(value) ? run.seen : [...run.seen, value].sort((a, b) => Number(a) - Number(b))
        return { live: [{ of: null, value }], seen: seen !== "many" && seen.length > 8 ? "many" : seen, revert: null }
      })
      const { body } = view()
      if (body.kind === "run" && body.run.key === "friction_lock") {
        const before = SCENES["Run, put back"]!.body
        const to = before.kind === "run" ? before.run.live[0]!.value : "0"
        window.setTimeout(() => withRun(() => ({ live: [{ of: null, value: to }], revert: { to, afterMs: PUTS_BACK_MS } })), PUTS_BACK_MS)
      }
    },
    move(id) {
      heard(`move(${JSON.stringify(id)})`)
      withPicker(() => ({ active: id }))
      const { body } = view()
      if (body.kind === "inspector" && body.inspector.kind === "instruments") show({ ...view(), body: { kind: "inspector", inspector: { ...body.inspector, active: id } } })
    },
    inspect(key) {
      heard(`inspect(${JSON.stringify(key)})`)
      show(fieldsOf(key))
    },
    instruments() {
      heard("instruments()")
      const { body } = view()
      const from = body.kind === "inspector" && body.inspector.kind === "fields" ? body.inspector.instrument : "KR87A"
      show(inspecting({ kind: "instruments", instruments: INSTRUMENTS, active: from }))
    },
    expand(path, open) {
      heard(`expand(${JSON.stringify(path)}, ${open})`)
      const { body } = view()
      if (body.kind !== "inspector" || body.inspector.kind !== "fields" || !body.inspector.items) return
      const { instrument, showCommon, items } = body.inspector
      show(fieldsOf(instrument, { showCommon, open: { ...choices(items), [path]: open }, at: path }))
    },
    showCommon(shown) {
      heard(`showCommon(${shown})`)
      const { body } = view()
      if (body.kind !== "inspector" || body.inspector.kind !== "fields") return
      show(fieldsOf(body.inspector.instrument, { showCommon: shown, open: choices(body.inspector.items ?? []) }))
    },
    pick(path) {
      const { body } = view()
      const instrument = body.kind === "inspector" && body.inspector.kind === "fields" ? body.inspector.instrument : ""
      heard(`pick(${JSON.stringify(path)}), writes instrument('${instrument}', '${path}')`)
      show({ ...view(), body: { kind: "nothing" } })
    },
    tick(id) {
      heard(`tick(${JSON.stringify(id)})`)
      withPicker((picker) => ({ groups: picker.groups.map((group) => tickIn(group, id)) }))
    },
    reveal(where) {
      heard(`reveal(${JSON.stringify(where)})`)
    },
    problems() {
      heard("problems()")
    },
    write() {
      const { body } = view()
      const written = body.kind === "picker" ? body.picker.groups.flatMap(writes) : []
      heard(`write(), displays: ${written.join(", ") || "none"}`)
      show({ ...view(), body: { kind: "nothing" } })
    },
    add(adding) {
      heard(`add(${JSON.stringify(adding)})`)
      show({ ...view(), body: { kind: "nothing" } })
    },
    leave() {
      heard("leave()")
      show({ ...view(), body: { kind: "nothing" } })
    },
    record() {
      heard("record()")
      setRecorder({ kind: "recording", elapsedMs: 0 })
    },
    stop() {
      heard("stop()")
      const r = view().recorder
      if (r.kind === "recording") setRecorder(recorded({ lengthMs: r.elapsedMs + (Date.now() - recorderSince) }))
      if (r.kind === "putting-back" || r.kind === "playing") setRecorder(recorded({ lengthMs: r.lengthMs }))
    },
    play() {
      heard("play()")
      const r = view().recorder
      // A Play during a recording stops it and plays what it kept, as `tape` does.
      if (r.kind !== "recorded" && r.kind !== "recording") return
      const lengthMs = r.kind === "recording" ? r.elapsedMs + (Date.now() - recorderSince) : r.lengthMs
      setRecorder({ kind: "putting-back", lengthMs })
      playTimers.push(
        window.setTimeout(() => setRecorder({ kind: "playing", atMs: 0, lengthMs }), PUTTING_BACK_MS),
        window.setTimeout(() => setRecorder(recorded({ lengthMs })), PUTTING_BACK_MS + lengthMs),
      )
    },
    setUpMcp() {
      heard("setUpMcp()")
      show({ ...view(), mcp: SET_UP })
    },
    copy(text) {
      heard(`copy(${JSON.stringify(text)})`)
      // The page's own clipboard, which a page at localhost may write; the extension writes VS Code's.
      void navigator.clipboard?.writeText(text).catch(() => {})
    },
    go(to) {
      heard(`go(${JSON.stringify(to)})`)
      // A file's page opens with its words field empty here, where the extension keeps what the author left in it.
      const page: ChangesPage | null = to === null || to.kind === "overview" ? to : { kind: "file", path: to.path, words: "" }
      withFiles(changes().files, page)
    },
    open(path) {
      heard(`open(${JSON.stringify(path)})`)
    },
    diff(path) {
      heard(`diff(${JSON.stringify(path)})`)
    },
    describe(words) {
      // The words stay on the page, and no keystroke shows in the list of calls.
      const { page } = changes()
      if (page?.kind === "file") withFiles(changes().files, { ...page, words })
    },
    // Updating merges cleanly here, and the scenes of clashes show the other outcome.
    update(path) {
      heard(`update(${JSON.stringify(path)})`)
      const file = fileAt(path)
      if (!file || changes().pending[path]) return
      const by = file.stands.kind === "moved-on" ? file.stands.by : []
      after(path, "bringing-in", () => {
        stand(path, { kind: "changed" })
        ask({ kind: "notice", notice: appliedNotice(by, 0) }, () => {})
      })
    },
    // Linking waits on the browser for 2s here, then finishes, and stopping goes back to the account there was, which
    // "Switch account" leaves linked.
    link(start) {
      heard(`link(${start})`)
      show({ ...view(), changes: { ...changes(), account: start ? "linking" : changes().contributor ? "linked" : "unlinked" } })
      if (start) window.setTimeout(() => view().changes?.account === "linking" && show({ ...view(), changes: { ...changes(), account: "linked", contributor: AUTHOR } }), 2_000)
    },
    submit(path, words) {
      heard(`submit(${JSON.stringify(path)}, ${JSON.stringify(words)})`)
      if (changes().pending[path]) return
      // A sent file's page stays open, on its new stage, with its words gone.
      after(path, "submitting", () => stand(path, submitted("checking"), { kind: "file", path, words: "" }))
    },
    withdraw(path) {
      heard(`withdraw(${JSON.stringify(path)})`)
      stand(path, { kind: "changed" })
    },
    discard(path) {
      heard(`discard(${JSON.stringify(path)})`)
      const file = fileAt(path)
      if (!file) return
      // A discarded file's page goes, and the overview shows the rest, or the islands once nothing's left.
      ask({ kind: "dialog", dialog: discardDialog(file.name ?? path) }, (button) => {
        if (button === null) return
        const rest = changes().files.filter((one) => one.path !== path)
        withFiles(rest, rest.length ? { kind: "overview" } : null)
      })
    },
    card(url) {
      heard(`card(${JSON.stringify(url)})`)
    },
  }

  /** The recorder's next state, which ends the timers of a Play before it. */
  function setRecorder(recorder: RecorderView) {
    if (recorder.kind !== "playing") sceneShown()
    recorderSince = Date.now()
    show({ ...view(), recorder })
  }
}

/** What a group puts in `displays`: its ticked rows' keys, or a shared identifier alone once every key under it is ticked. */
function writes(group: PickerGroup): string[] {
  if (group.kind === "single") return group.row.ticked ? [group.row.key] : []
  if (group.rows.every((one) => one.ticked)) return [group.identifier]
  return group.rows.filter((one) => one.ticked).map((one) => one.key)
}

/** A group with `id` ticked or unticked: a row on its own, or under a heading every row the heading holds. */
function tickIn(group: PickerGroup, id: string): PickerGroup {
  const flip = (one: DisplayRow) => (one.key === id ? { ...one, ticked: !one.ticked } : one)
  if (group.kind === "single") return { ...group, row: flip(group.row) }
  if (group.identifier !== id) return { ...group, rows: group.rows.map(flip) }
  const all = group.rows.every((one) => one.ticked)
  return { ...group, rows: group.rows.map((one) => ({ ...one, ticked: !all })) }
}
