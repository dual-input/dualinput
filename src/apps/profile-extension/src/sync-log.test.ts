// Tests the extension's copy of the Sync log between `serve` and the log's webview, and the rows as the webview holds and
// says them (record/areas/profiles/06-the-sync-log.md, "What `serve` keeps" and "The Sync log view").
//
//   node --test src/apps/profile-extension/src/sync-log.test.ts

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import type { ToSyncLog } from "../sync-log/src/messages.ts"
import { actionParts, causeOf, filtered, type Held, isBug, later, namesIn, noteOf, noteText, playbackCatchUp, shows, type StepPart, stepParts, take, timeOfDay, whyNone } from "../sync-log/src/rows.ts"
import type { RowView, StepView, SyncLogOptions } from "../sync-log/src/view.ts"
import type { Command } from "./bridge.ts"
import { type Palette, palettes } from "./palette.ts"
import { type Clock, PACE, SyncLogMirror } from "./sync-log.ts"
import { logFileName, logText } from "./sync-log-text.ts"
import { SCOPES, type Syntax, syntaxOf } from "./syntax.ts"
import { textOf, WORDS } from "./words.ts"

/** A row of the battery's from Ana that landed, as `serve` sends one, with `id` and `verdict` to vary. */
function row(id: number, verdict: RowView["verdict"] = "landed"): RowView {
  return {
    id,
    time: new Date(2026, 10, 25, 14, 2, 11, 384).getTime(),
    entry: "battery",
    cause: { kind: "arrived", from: "Ana", playback: false },
    value: "1",
    verdict,
    open: false,
    steps: [
      { ms: 0, word: "arrived", detail: "1", also: null, links: [] },
      { ms: 0, word: "pending", detail: "1", also: null, links: [] },
      { ms: 84, word: "read-back", detail: "1", also: "landed", links: [] },
    ],
    notes: [],
  }
}

/** A clock whose time moves only when the test says, running what waits for it as it passes. */
function fakeClock() {
  let now = 1_000
  const waiting: { at: number; run: () => void }[] = []
  const clock: Clock = { now: () => now, after: (ms, run) => void waiting.push({ at: now + ms, run }) }
  const pass = (ms: number) => {
    now += ms
    for (const due of waiting.filter((one) => one.at <= now)) {
      waiting.splice(waiting.indexOf(due), 1)
      due.run()
    }
  }
  return { clock, pass }
}

/** Token colors for each palette, one part each, to tell which palette's the mirror posted. */
const SYNTAX: Record<Palette, Syntax> = {
  dark: { entry: { color: "#81b4f6", bold: true, italic: false } },
  light: { entry: { color: "#025eb8", bold: true, italic: false } },
}

/** The settings' defaults, each option on. */
const DEFAULTS: SyncLogOptions = { clearOnPlay: true, hidePlaybackCatchUp: true }

/** A mirror in the dark palette with the default options and a webview attached, and what it posted, sent, exported, and set. */
function mirrored() {
  const posted: ToSyncLog[] = []
  const sent: Command[] = []
  const exported: { how: "copy" | "save"; text: string }[] = []
  const set: [keyof SyncLogOptions, boolean][] = []
  const { clock, pass } = fakeClock()
  const ends = { execute: (command: Command) => sent.push(command), exported: (how: "copy" | "save", text: string) => exported.push({ how, text }), option: (name: keyof SyncLogOptions, on: boolean) => set.push([name, on]) }
  const mirror = new SyncLogMirror("dark", DEFAULTS, ends, SYNTAX, "0.1.0", clock)
  const detach = mirror.attach((message) => posted.push(message))
  return { mirror, posted, sent, exported, set, pass, detach }
}

test("a webview that's ready gets the palette, the options, and every row the mirror holds", () => {
  const { mirror, posted } = mirrored()
  mirror.show({ rows: [row(0), row(1)], first: 0 })
  posted.length = 0
  mirror.heard({ kind: "ready" })
  assert.deepEqual(posted, [
    { kind: "palette", palette: "dark", syntax: SYNTAX.dark },
    { kind: "options", options: DEFAULTS },
    { kind: "rows", rows: [row(0), row(1)], first: 0, whole: true },
  ])
})

test("an option the webview sets goes to the extension to write, and the settings it then holds go to the webview once", () => {
  const { mirror, posted, sent, set } = mirrored()
  mirror.heard({ kind: "option", name: "clearOnPlay", on: false })
  assert.deepEqual(set, [["clearOnPlay", false]])
  assert.deepEqual(sent, [], "serve reads the setting itself")
  const after = { ...DEFAULTS, clearOnPlay: false }
  mirror.choose(after)
  mirror.choose({ ...after })
  assert.deepEqual(posted, [{ kind: "options", options: after }])
  mirror.heard({ kind: "ready" })
  assert.deepEqual(posted.find((message, at) => at > 0 && message.kind === "options"), { kind: "options", options: after }, "a reloaded webview gets them as they stand")
})

test("rows that change within a pace of the last post go together, once the pace has passed, each as it last stood", () => {
  const { mirror, posted, pass } = mirrored()
  mirror.show({ rows: [row(0, "pending")], first: 0 })
  mirror.show({ rows: [row(1, "pending")], first: 0 })
  mirror.show({ rows: [row(0, "landed")], first: 0 })
  assert.deepEqual(posted, [{ kind: "rows", rows: [row(0, "pending")], first: 0, whole: false }], "the first goes at once")
  pass(PACE - 1)
  assert.equal(posted.length, 1)
  pass(1)
  assert.deepEqual(posted[1], { kind: "rows", rows: [row(0, "landed"), row(1, "pending")], first: 0, whole: false })
  pass(PACE * 3)
  assert.equal(posted.length, 2, "nothing more changed")
})

test("rows before serve's first go from the mirror, and a Clear, which sends none, still reaches the webview", () => {
  const { mirror, posted, pass } = mirrored()
  mirror.show({ rows: [row(0), row(1), row(2)], first: 0 })
  pass(PACE)
  mirror.show({ rows: [], first: 3 })
  assert.deepEqual(posted.at(-1), { kind: "rows", rows: [], first: 3, whole: false })
  mirror.heard({ kind: "ready" })
  assert.deepEqual(posted.at(-1), { kind: "rows", rows: [], first: 3, whole: true })
})

test("a mirror with no webview keeps the rows and posts nothing, and the webview gets them all when it's ready", () => {
  const { mirror, posted, pass, detach } = mirrored()
  detach()
  mirror.show({ rows: [row(0)], first: 0 })
  pass(PACE)
  assert.deepEqual(posted, [])
  const again: ToSyncLog[] = []
  mirror.attach((message) => again.push(message))
  mirror.heard({ kind: "ready" })
  assert.deepEqual(again.at(-1), { kind: "rows", rows: [row(0)], first: 0, whole: true })
})

test("a stopped server empties the log, and another palette goes to the webview once", () => {
  const { mirror, posted } = mirrored()
  mirror.show({ rows: [row(0)], first: 0 })
  mirror.reset()
  assert.deepEqual(posted.at(-1), { kind: "rows", rows: [], first: 0, whole: true })
  mirror.repaint("dark")
  mirror.repaint("light")
  assert.deepEqual(posted.at(-1), { kind: "palette", palette: "light", syntax: SYNTAX.light })
  assert.equal(posted.filter((message) => message.kind === "palette").length, 1)
})

test("Clear and a link's reveal go to serve as its commands", () => {
  const { mirror, sent, posted } = mirrored()
  mirror.heard({ kind: "clear" })
  mirror.heard({ kind: "reveal", entry: "ap_altitude_hold" })
  assert.deepEqual(sent, [
    { command: "dualInput.syncLog.clear", arguments: [] },
    { command: "dualInput.syncLog.reveal", arguments: ["ap_altitude_hold"] },
  ])
  assert.deepEqual(posted, [])
})

test("the webview's rows take each message in place, and drop every row before its first", () => {
  const held: Held = new Map()
  take(held, { rows: [row(0), row(1), row(2)], first: 0, whole: true })
  take(held, { rows: [row(1, "never-landed"), row(3)], first: 1, whole: false })
  assert.deepEqual([...held.values()], [row(1, "never-landed"), row(2), row(3)])
  take(held, { rows: [row(7)], first: 7, whole: true })
  assert.deepEqual([...held.keys()], [7])
})

/** A step's pieces as the log reads them, each word by its label. */
function said(parts: StepPart[]): string {
  return parts.map((part) => ("word" in part ? WORDS[part.word].label : "also" in part ? WORDS[part.also].label : "link" in part ? part.link : "detail" in part ? part.detail : part.text)).join("")
}

test("a row says its time of day, its cause, and each step, with the sender on its first", () => {
  assert.equal(timeOfDay(new Date(2026, 10, 25, 14, 2, 11, 384).getTime()), "14:02:11.384")
  assert.equal(timeOfDay(new Date(2026, 10, 25, 9, 5, 1, 7).getTime()), "09:05:01.007")
  assert.equal(textOf(causeOf({ kind: "local-change" })), "local change")
  assert.equal(textOf(causeOf({ kind: "arrived", from: "Ana", playback: false })), "from Ana")
  assert.equal(textOf(causeOf({ kind: "arrived", from: null, playback: true })), "playback")
  assert.equal(textOf(causeOf({ kind: "catch-up", from: "Ana", playback: false })), "catch-up from Ana")
  assert.equal(textOf(causeOf({ kind: "catch-up", from: null, playback: true })), "catch-up, playback")
  assert.equal(textOf(causeOf({ kind: "control-passed" })), "control passed")
  const battery = row(0)
  assert.deepEqual(
    battery.steps.map((step, at) => said(stepParts(battery, step, at))),
    ["arrived from Ana 1", "pending 1", "read back 1, landed"],
  )
  const behind = stepParts(battery, { ms: 0, word: "waits-for", detail: "ap_altitude_hold, yaw_damper", also: null, links: ["ap_altitude_hold", "yaw_damper"] }, 1)
  assert.equal(said(behind), "waits for ap_altitude_hold, yaw_damper")
  assert.deepEqual(
    behind.flatMap((part) => ("link" in part ? [part.link] : [])),
    ["ap_altitude_hold", "yaw_damper"],
  )
  assert.equal(said(stepParts(battery, { ms: 0, word: "stopped", detail: null, also: "driven", links: [] }, 1)), "stopped: driven")
  assert.equal(said(stepParts(battery, { ms: 0, word: "withdrawn", detail: null, also: "lost", links: [] }, 1)), "withdrawn: lost")
  assert.equal(said(stepParts(battery, { ms: 0, word: "stopped", detail: "Unexpected token", also: null, links: [] }, 1)), "stopped: Unexpected token")
  assert.equal(said(stepParts(battery, { ms: 0, word: "function-failed", detail: "ReferenceError: valu is not defined", also: null, links: [] }, 1)), "function failed: ReferenceError: valu is not defined")
})

test("a step shows its time from the row's first only where time passed since the step before", () => {
  const battery = row(0)
  assert.deepEqual([0, 1, 2].map((at) => later(battery, at)), [null, null, "+84ms"])
  const slow: RowView = { ...battery, steps: [...battery.steps, { ms: 1712, word: "never-landed", detail: "0", also: null, links: [] }] }
  assert.equal(later(slow, 3), "+1.71s")
})

test("a note says when you ran the entry, its key and time standing out, or that the profile unloaded", () => {
  const ran = noteOf(row(0), { kind: "ran", ms: 40 })
  assert.equal(
    noteText(row(0), { kind: "ran", ms: 40 }),
    "You ran battery's write 40ms before this. Run writes outside the sync, so its write shows as a local change, without a sync's steps. To see those steps, record a change and play it back.",
  )
  assert.deepEqual(
    ran.filter((part) => !("text" in part)),
    [{ key: "battery" }, { time: "40ms" }],
  )
  assert.deepEqual(noteOf(row(0), { kind: "unloaded" }), [{ text: "The profile unloaded before this finished." }])
})

test("a note on a write that ended near its value says how expect() would fix it, for a write function and a write line", () => {
  const bug = { ...row(0), entry: "heading_bug" }
  assert.equal(
    noteText(bug, { kind: "near", wrote: "253", reads: "252.993", function: true }),
    "heading_bug was set to 253 but reads 252.993. This might be a difference between how it's written and how it's read. If so, call expect() in its write function with the value it will read. Learn more: https://docs.dualinput.app/profile-authors/functions#expect",
  )
  assert.match(noteText(bug, { kind: "near", wrote: "71.6", reads: "72", function: false }), /If so, make its write a function that calls expect\(\) with the value it will read\./)
  // The link's anchor is the heading's, so a heading renamed in the docs would leave it at the page's top.
  assert.match(readFileSync(new URL("../../../../docs/profile-authors/functions.mdx", import.meta.url), "utf8"), /^### `expect\(\)`\r?$/m)
})

test("a write's actions split into the parts the profile grammar colors, a comma in a call's brackets separating its arguments", () => {
  const parts = (text: string) => actionParts(text).map(({ part, text }) => `${part}:${text}`)
  assert.deepEqual(parts("K('FLAPS_SET') 8192"), ["kind:K", "punctuation:('", "name:FLAPS_SET", "punctuation:')", "space: ", "value:8192"])
  assert.deepEqual(parts("L('BKSQ_Mixture_1', 'number') 0.75, H('BKSQ_Beacon')"), [
    "kind:L",
    "punctuation:('",
    "name:BKSQ_Mixture_1",
    "punctuation:', '",
    "argument:number",
    "punctuation:')",
    "space: ",
    "value:0.75",
    "punctuation:,",
    "space: ",
    "kind:H",
    "punctuation:('",
    "name:BKSQ_Beacon",
    "punctuation:')",
  ])
  assert.deepEqual(parts("K('HEADING_BUG_SET', 1, value) 270"), ["kind:K", "punctuation:('", "name:HEADING_BUG_SET", "punctuation:', ", "number:1", "punctuation:, ", "given:value", "punctuation:)", "space: ", "value:270"])
  assert.deepEqual(parts("K('BUS_TOGGLE', -2, 0.5)").slice(3, 6), ["punctuation:', ", "number:-2", "punctuation:, "])
  assert.deepEqual(parts("H('CARGO'), Z('Anim_CARGO_LEFT_Position') 1"), [
    "kind:H",
    "punctuation:('",
    "name:CARGO",
    "punctuation:'),",
    "space: ",
    "kind:Z",
    "punctuation:('",
    "name:Anim_CARGO_LEFT_Position",
    "punctuation:')",
    "space: ",
    "value:1",
  ])
  assert.deepEqual(parts("O('CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON:_ButtonAnimVar') 1"), [
    "kind:O",
    "punctuation:('",
    "name:CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON:_ButtonAnimVar",
    "punctuation:')",
    "space: ",
    "value:1",
  ])
  // A K event's arguments come after its call too, as its values, which `serve` joins with spaces, as one piece.
  assert.deepEqual(parts("K('BUS_TOGGLE', 2, 6) 2 6").slice(-2), ["space: ", "value:2 6"])
  // A text value, a tab and a comma among its words, is one value up to the next action.
  assert.deepEqual(parts("L('ATIS') KILO\t1350Z, WIND 270, K('GO')"), [
    "kind:L",
    "punctuation:('",
    "name:ATIS",
    "punctuation:')",
    "space: ",
    "value:KILO\t1350Z, WIND 270",
    "punctuation:,",
    "space: ",
    "kind:K",
    "punctuation:('",
    "name:GO",
    "punctuation:')",
  ])
  assert.equal(
    actionParts("instrument('PFD', 'altitude')")
      .map((part) => part.text)
      .join(""),
    "instrument('PFD', 'altitude')",
  )
})

test("the manifest gives every part the log paints in the profile's colors a color in both palettes", () => {
  const manifest: unknown = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"))
  const all = palettes(manifest)
  for (const palette of ["dark", "light"] as const) {
    const syntax = syntaxOf(all[palette])
    for (const part of Object.keys(SCOPES) as (keyof typeof SCOPES)[]) assert.match(syntax[part]?.color ?? "", /^#[0-9a-f]{6}$/i, `${palette} ${part}`)
  }
  assert.ok(syntaxOf(all.dark).entry?.bold, "an entry's key is bold, as in the editor")
})

test("a profile's bug is a step of its own apart from the aircraft's trouble: a function that threw or stopped its entry, and a refused read", () => {
  const step = (word: StepView["word"], detail: string | null = null, also: StepView["also"] = null): StepView => ({ ms: 0, word, detail, also, links: [] })
  assert.ok(isBug(step("function-failed", "ReferenceError: valu is not defined")))
  assert.ok(isBug(step("stopped", "Unexpected token")))
  assert.ok(isBug(step("dropped-refused")))
  assert.ok(isBug(step("no-value")), "an entry whose write needs a value its event doesn't carry")
  assert.ok(!isBug(step("stopped", null, "driven")), "an entry the aircraft drives is the aircraft's doing")
  assert.ok(!isBug(step("never-landed", "0")))
})

test("a filter's names, separated by commas, each find a key by its words in any order, separators and capitals aside", () => {
  assert.deepEqual(namesIn(" Battery, throttle ,, "), { find: [["battery"], ["throttle"]], hide: [] })
  assert.deepEqual(namesIn("Alt-Hold apMaster"), { find: [["alt", "hold", "ap", "master"]], hide: [] })
  const finds = (filter: string, entry: string) => shows(keyed(entry), namesIn(filter))
  assert.ok(finds("", "battery"), "an empty filter shows every row")
  assert.ok(finds("batt", "battery"))
  assert.ok(finds("gear, battery", "battery"))
  assert.ok(!finds("gear", "battery"))
  assert.ok(finds("alt hold", "ap_altitude_hold"), "each word part of a word of the key")
  assert.ok(finds("hold alt", "ap_altitude_hold"), "in any order")
  assert.ok(finds("altitude_h", "ap_altitude_hold"), "a separator typed is one more")
  assert.ok(finds("altitudehold", "ap_altitude_hold"), "words typed run together")
  assert.ok(!finds("alt gear", "ap_altitude_hold"), "every word has to be there")
  assert.ok(finds("battery1", "battery_1"))
  assert.ok(finds("battery 1", "battery_1"))
  assert.ok(finds("pilot door", "bksq_PilotDoor"), "a capital starts a word")
})

/** A row of `entry`'s, otherwise the battery's. */
function keyed(entry: string): RowView {
  return { ...row(0), entry }
}

test("a word with a dash in front hides the rows the word would find, and a dash inside a word separates", () => {
  assert.deepEqual(namesIn("-trim"), { find: [], hide: [["trim"]] })
  assert.deepEqual(namesIn("battery -trim,-yoke"), { find: [["battery"]], hide: [["trim"], ["yoke"]] }, "after a space or a comma")
  assert.deepEqual(namesIn("alt-hold"), { find: [["alt", "hold"]], hide: [] })
  assert.deepEqual(namesIn("battery -, - "), { find: [["battery"]], hide: [] }, "a dash typed alone hides nothing yet")
  const hides = (filter: string, entry: string) => !shows(keyed(entry), namesIn(filter))
  assert.ok(!hides("alt-hold", "ap_altitude_hold"), "alt-hold still finds it")
  assert.ok(hides("-trim", "elevator_trim"))
  assert.ok(hides("-trim", "aileronTrim"), "by its words, as a name finds")
  assert.ok(!hides("-trim", "battery"))
  assert.ok(hides("-elevator_trim", "elevator_trim"))
  assert.ok(!hides("-elevator_trim", "rudder_trim"), "the words after the dash hide together")
  assert.ok(hides("-elevatortrim", "elevator_trim"), "words typed run together")
})

test("a filter's hidden words apply to the whole filter, so names find rows and the hidden words take theirs away", () => {
  const entries = ["elevator_trim", "yoke_pitch", "battery", "taxi_light", "landing_light"]
  const showing = (filter: string) => filtered(entries.map(keyed), namesIn(filter), true).map((one) => one.entry)
  assert.deepEqual(showing("-trim, -yoke"), ["battery", "taxi_light", "landing_light"], "hidden words alone show every row but theirs")
  assert.deepEqual(showing("light, -taxi"), ["landing_light"], "the lights but the taxi light")
  assert.deepEqual(showing("-taxi, light"), ["landing_light"], "wherever the hidden word sits")
  assert.deepEqual(showing("light -taxi"), ["landing_light"], "inside a name too")
  assert.deepEqual(showing("battery, -battery"), [])
})

test("a playback's catch-up hides apart from the filter, which hides a catch-up's row only by its entry", () => {
  const caughtUp = (entry: string): RowView => ({ ...keyed(entry), cause: { kind: "catch-up", from: null, playback: true } })
  const rows = [caughtUp("elevator_trim"), caughtUp("battery"), keyed("flaps")]
  const showing = (filter: string, hideCatchUp: boolean) => filtered(rows, namesIn(filter), hideCatchUp).map((one) => one.entry)
  assert.deepEqual(showing("-trim", false), ["battery", "flaps"])
  assert.deepEqual(showing("-trim", true), ["flaps"])
  assert.deepEqual(showing("-flaps", true), [])
  assert.equal(whyNone(rows, namesIn("-flaps")), "catch-up", "the filter shows the catch-up's battery, which Filters hides")
})

test("a log that shows no rows says whether it has none, its filter finds none, its hidden words hide them all, or they're a playback's catch-up", () => {
  const rows = [keyed("elevator_trim"), keyed("rudder_trim"), keyed("taxi_light")]
  assert.equal(whyNone([], namesIn("-trim")), "empty")
  assert.equal(whyNone(rows, namesIn("gear")), "unfound")
  assert.equal(whyNone(rows, namesIn("gear, -trim")), "unfound", "the names find none, before the dash hides any")
  assert.equal(whyNone(rows, namesIn("trim, -trim")), "hid-found")
  assert.equal(whyNone(rows, namesIn("-trim, -light")), "hid-all", "hidden words alone hide every row")
  const caughtUp: RowView[] = rows.map((one) => ({ ...one, cause: { kind: "catch-up", from: null, playback: true } }))
  assert.equal(whyNone(caughtUp, namesIn("")), "catch-up")
  assert.equal(whyNone(caughtUp, namesIn("-trim")), "catch-up", "the taxi light shows once Filters shows the catch-up")
})

test("Export hands the extension every row the mirror holds as text, and sends the server nothing", () => {
  const { mirror, sent, exported } = mirrored()
  const caughtUp: RowView = { ...row(1), cause: { kind: "catch-up", from: null, playback: true } }
  mirror.show({ rows: [row(0), caughtUp], first: 0 })
  mirror.heard({ kind: "copy" })
  mirror.heard({ kind: "save" })
  assert.deepEqual(
    exported.map(({ how }) => how),
    ["copy", "save"],
  )
  assert.equal(exported[0]!.text, logText([row(0), caughtUp], "0.1.0", 1_000), "a playback's catch-up, which the view may hide, goes too")
  assert.deepEqual(sent, [])
})

test("the log's text reads as the log does: a line for each row, with its steps and notes under it", () => {
  const ran: RowView = { ...row(1), cause: { kind: "local-change" }, steps: [{ ms: 0, word: "local-change", detail: "0.6", also: null, links: [] }, { ms: 0, word: "sent", detail: null, also: null, links: [] }], verdict: "sent", value: "0.6", entry: "mixture_1", notes: [{ kind: "ran", ms: 40 }] }
  const lines = logText([row(0), ran], "0.1.0", new Date(2026, 10, 27, 19, 42, 10).getTime()).split("\n")
  assert.equal(lines[0], "Dual Input Sync log · profile extension 0.1.0 · exported 2026-11-27 19:42:10 · 2 rows")
  assert.equal(lines[2], `${timeOfDay(row(0).time)}  battery    from Ana      1    landed`)
  assert.equal(lines[3], "                      arrived from Ana 1")
  assert.equal(lines[5], "              +84ms   read back 1, landed")
  assert.equal(lines[6], `${timeOfDay(ran.time)}  mixture_1  local change  0.6  sent`)
  assert.match(lines[9]!, /^ {14}Note: You ran mixture_1's write 40ms before this\./)
  assert.equal(lines.at(-1), "", "the text ends with a line break")
  assert.equal(logFileName(new Date(2026, 10, 27, 19, 42).getTime()), "sync-log-2026-11-27-1942.txt")
})

test("a value past 32 characters is cut in its row's line, and its first step carries it whole", () => {
  const atis = "KILO 1350Z WIND 270 AT 12 VISIBILITY 10 SKY CLEAR"
  const long: RowView = { ...row(0), value: atis, steps: [{ ms: 0, word: "arrived", detail: atis, also: null, links: [] }] }
  const [, , line, step] = logText([long], "0.1.0", 0).split("\n")
  assert.ok(line!.includes(`${atis.slice(0, 31)}…`), line)
  assert.ok(step!.endsWith(atis), step)
})

test("only a playback's catch-up is the catch-up the log hides, not a crew member's or a playback's recorded change", () => {
  const caused = (cause: RowView["cause"]): RowView => ({ ...row(0), cause })
  assert.ok(playbackCatchUp(caused({ kind: "catch-up", from: null, playback: true })))
  assert.ok(!playbackCatchUp(caused({ kind: "catch-up", from: "Ana", playback: false })))
  assert.ok(!playbackCatchUp(caused({ kind: "arrived", from: null, playback: true })))
})
