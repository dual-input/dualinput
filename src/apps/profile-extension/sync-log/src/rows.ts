// The Sync log's rows as the webview holds them, and each one's words as it shows them. It imports no React, so a test
// or the extension can take it alone.

import { apart, type Part, reasoned, type Word } from "../../src/words.ts"
import type { Cause, Note, RowView, StepView } from "./view.ts"

/** The rows by id, in rising order, as `serve` numbers them. */
export type Held = Map<number, RowView>

/**
 * Takes a message's rows into `held`: with `whole`, in place of every row, and otherwise after dropping each row before
 * `first`, each in place of the row of its id. A new row's id is higher than every row held, so a map's order of
 * insertion stays the order of ids.
 */
export function take(held: Held, { rows, first, whole }: { rows: RowView[]; first: number; whole: boolean }): void {
  if (whole) held.clear()
  for (const id of held.keys()) {
    if (id >= first) break
    held.delete(id)
  }
  for (const row of rows) held.set(row.id, row)
}

/** A row's time of day, on this PC's clock, to the millisecond, as `14:02:11.384`. */
export function timeOfDay(time: number): string {
  const at = new Date(time)
  const two = (n: number) => String(n).padStart(2, "0")
  return `${two(at.getHours())}:${two(at.getMinutes())}:${two(at.getSeconds())}.${String(at.getMilliseconds()).padStart(3, "0")}`
}

/**
 * A step's time from its row's first, as `+212ms`, and past a second `+1.71s`, or null where no time passed since the
 * step before, since most steps take none and an author reads their order, not their milliseconds. The first step
 * shows none.
 */
export function later(row: RowView, at: number): string | null {
  const ms = row.steps[at]?.ms ?? 0
  if (at === 0 || ms <= (row.steps[at - 1]?.ms ?? 0)) return null
  return ms < 1000 ? `+${ms}ms` : `+${(ms / 1000).toFixed(2)}s`
}

/** Who a catch-up's value came from, after its word, as ` from Ana` or `, playback`. */
function source(from: string | null, playback: boolean): string {
  if (from !== null) return ` from ${from}`
  return playback ? ", playback" : ""
}

/** A row's cause, as `local change`, `from Ana`, `playback`, `catch-up from Ana`, or `control passed`. */
export function causeOf(cause: Cause): Part[] {
  switch (cause.kind) {
    case "local-change":
    case "control-passed":
      return [{ word: cause.kind }]
    case "arrived":
      if (cause.from !== null) return [{ text: `from ${cause.from}` }]
      return cause.playback ? [{ text: "playback" }] : [{ word: "arrived" }]
    case "catch-up":
      return [{ word: "catch-up" }, { text: source(cause.from, cause.playback) }]
  }
}

/**
 * A piece of a step as the log says it: one of the engine's words, text, muted where it only says who, an entry's key
 * that opens its line, what the step carries, which the view draws by the step's word, or a second word, muted.
 */
export type StepPart = { word: Word } | { text: string; muted?: true } | { link: string } | { detail: string; of: Word } | { also: Word }

/**
 * A step in pieces: its word, then what it carries, as `pending 1` and `read back 1, landed`. The row's first step names
 * who sent its value, as `arrived from Ana 1`; a second word that says why follows a colon, as `withdrawn: lost`, as
 * `reasoned` in words.ts decides; and a step that names entries shows their keys, as `waits for ap_altitude_hold`, which
 * its detail also carries.
 */
export function stepParts(row: RowView, step: StepView, at: number): StepPart[] {
  const parts: StepPart[] = [{ word: step.word }]
  const carried = (detail: string | null): StepPart[] => (detail ? [{ text: apart(step.word) }, { detail, of: step.word }] : [])
  const why = step.also !== null && reasoned(step.word)
  if (why && step.also) parts.push({ text: ": " }, { word: step.also })
  if (at === 0 && (row.cause.kind === "arrived" || row.cause.kind === "catch-up")) {
    const from = row.cause.from !== null ? `from ${row.cause.from}` : row.cause.playback ? "from the playback" : null
    if (from) parts.push({ text: ` ${from}`, muted: true })
    return [...parts, ...carried(step.detail)]
  }
  step.links.forEach((link, place) => parts.push({ text: place ? ", " : " " }, { link }))
  if (!step.links.length) parts.push(...carried(step.detail))
  if (step.also && !why) parts.push({ text: ", ", muted: true }, { also: step.also })
  return parts
}

/**
 * A piece of a write's actions as the log colors it, after the parts the profile grammar gives a name call in the editor:
 * the call's kind, as `K`, its name, a text among its other arguments, as a unit, a number or `value` among them, the
 * punctuation around them, and the values the write sends after the call.
 */
export type ActionPart = { part: "kind" | "name" | "argument" | "number" | "given" | "punctuation" | "value" | "space"; text: string }

/**
 * The kinds a name call opens with, as the profile grammar's `name-call` reads them. `Call::ALL` in
 * src/engines/profile-engine/src/names.rs lists the calls, so change both together.
 */
const CALL = /^(L|Z|O|A|B|K|H|instrument)\(/
const QUOTED = /^(['"])((?:\\.|(?!\1).)*)\1/
/** Where the next action starts after an action's values: `, ` before a name call. */
const NEXT = /, (?=(?:L|Z|O|A|B|K|H|instrument)\()/

/**
 * A `writes` step's detail in pieces. `serve` writes each action as the profile writes its name, then the values it
 * sends, and joins the actions with `, `, as `K('FLAPS_SET') 8192, B('LIGHTING_BEACON_1_Toggle')`; a comma inside a
 * call's brackets separates its arguments instead. An action's values run to the next action as one piece, so a 4 KB
 * text, spaces and all, is one value the log can clip.
 */
export function actionParts(text: string): ActionPart[] {
  const parts: ActionPart[] = []
  const add = (part: ActionPart["part"], piece: string) => {
    const last = parts[parts.length - 1]
    if (last && last.part === part && part !== "name" && part !== "kind") last.text += piece
    else parts.push({ part, text: piece })
  }
  let at = 0
  let depth = 0
  // Whether the call's next quoted string is its name, which only the first is.
  let named = false
  while (at < text.length) {
    const rest = text.slice(at)
    const char = text[at]!
    if (depth === 0) {
      const call = CALL.exec(rest)
      if (call) {
        add("kind", call[1]!)
        add("punctuation", "(")
        depth = 1
        named = true
        at += call[0].length
      } else if (char === "," || char === " ") {
        add(char === "," ? "punctuation" : "space", char)
        at += 1
      } else {
        const next = NEXT.exec(rest)
        const value = next ? rest.slice(0, next.index) : rest
        add("value", value)
        at += value.length
      }
      continue
    }
    const quoted = QUOTED.exec(rest)
    if (quoted) {
      add("punctuation", quoted[1]!)
      add(named ? "name" : "argument", quoted[2]!)
      add("punctuation", quoted[1]!)
      named = false
      at += quoted[0].length
    } else if (char === "(" || char === ")" || char === "," || char === " ") {
      if (char === "(") depth += 1
      if (char === ")") depth -= 1
      add("punctuation", char)
      at += 1
    } else {
      const argument = /^[^\s,()'"]+/.exec(rest)?.[0] ?? char
      add(argument === "value" ? "given" : /^-?(?:\d+\.?\d*|\.\d+)$/.test(argument) ? "number" : "argument", argument)
      at += argument.length
    }
  }
  return parts
}

/**
 * A piece of a note: text, an entry's key, which the view draws as a key and opens its line, a time to stand out, a value
 * as a step shows one, a function Dual Input gives a script, by its name, which the view draws as the editor does, or a
 * link to a page of the docs.
 */
export type NotePart = { text: string } | { key: string } | { time: string } | { value: string } | { call: string } | { link: string; href: string }

/** The docs' section on `expect()`, its heading in docs/profile-authors/functions.mdx, so change both together. */
export const EXPECT_DOCS = "https://docs.dualinput.app/profile-authors/functions#expect"

/** A note under a row, in pieces. */
export function noteOf(row: RowView, note: Note): NotePart[] {
  switch (note.kind) {
    case "ran":
      return [
        { text: "You ran " },
        { key: row.entry },
        { text: "'s write " },
        { time: `${note.ms}ms` },
        { text: " before this. Run writes outside the sync, so its write shows as a local change, without a sync's steps. To see those steps, record a change and play it back." },
      ]
    case "unloaded":
      return [{ text: "The profile unloaded before this finished." }]
    // The log can't see why the two differ, so the note says what might be and what to do if it is. A write line takes
    // no `expect()`, so its entry needs a write function first.
    case "near":
      return [
        { key: row.entry },
        { text: " was set to " },
        { value: note.wrote },
        { text: " but reads " },
        { value: note.reads },
        { text: `. This might be a difference between how it's written and how it's read. If so, ${note.function ? "call " : "make its write a function that calls "}` },
        { call: "expect" },
        { text: `${note.function ? " in its write function" : ""} with the value it will read. ` },
        { link: "Learn more", href: EXPECT_DOCS },
      ]
  }
}

/** A note as plain text, as the log's Export writes it, a link with its address after it. */
export function noteText(row: RowView, note: Note): string {
  return noteOf(row, note)
    .map((part) => ("key" in part ? part.key : "time" in part ? part.time : "value" in part ? part.value : "call" in part ? `${part.call}()` : "link" in part ? `${part.link}: ${part.href}` : part.text))
    .join("")
}

/**
 * The names a filter's text gives, each as its words: those that find rows, as `alt hold, battery` gives two, the first of
 * two words, and those that hide the rows they'd find, each a word with a dash in front, as `-trim`. An author types
 * roughly what they remember of a key, so `alt hold` finds `ap_altitude_hold` and so does `hold alt`.
 */
export type Names = { find: string[][]; hide: string[][] }

/**
 * A filter's names. Commas separate the names that find, and a word that starts with a dash hides, wherever it sits, so
 * `-trim, -yoke` hides both and `light, -taxi` finds the lights but the taxi light. A dash inside a word separates, as
 * `alt-hold` still finds `ap_altitude_hold`.
 */
export function namesIn(filter: string): Names {
  const find: string[][] = []
  const hide: string[][] = []
  for (const name of filter.split(",")) {
    const words = name.split(/\s+/)
    find.push(wordsOf(words.filter((word) => !word.startsWith("-")).join(" ")))
    for (const word of words) if (word.startsWith("-")) hide.push(wordsOf(word))
  }
  const some = (words: string[]) => words.length > 0
  return { find: find.filter(some), hide: hide.filter(some) }
}

/**
 * A key's or a filter's words, in lowercase: the runs of letters and digits, split where a lowercase letter or a digit
 * meets a capital, as `bksq_PilotDoor` gives `bksq`, `pilot`, and `door`.
 */
function wordsOf(text: string): string[] {
  return text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

/**
 * Whether a row is a playback's catch-up, one of the writes a playback makes as it starts, to put each entry where the
 * recording began, which the log hides until asked, since a profile of 200 entries makes 200 rows of it.
 */
export function playbackCatchUp(row: RowView): boolean {
  return row.cause.kind === "catch-up" && row.cause.playback
}

/**
 * The rows the log shows: those the filter's names show, less a playback's catch-up while the author hides it. The two
 * filters apply apart, so a word with a dash hides a catch-up's row only by its entry.
 */
export function filtered(rows: RowView[], names: Names, hideCatchUp: boolean): RowView[] {
  return rows.filter((row) => !(hideCatchUp && playbackCatchUp(row)) && shows(row, names))
}

/** Whether a filter's names show a row: a name that finds finds its entry, or the filter has none, and no name that hides does. */
export function shows(row: RowView, { find, hide }: Names): boolean {
  if (!find.length && !hide.length) return true
  const key = wordsOf(row.entry)
  return (!find.length || finds(key, find)) && !finds(key, hide)
}

/**
 * Whether one of `names` finds a key, given as its words: each word of the name is part of a word of the key, in any
 * order, or the name's letters and digits run together in the key's, as `battery1` finds `battery_1`.
 */
function finds(key: string[], names: string[][]): boolean {
  const joined = key.join("")
  return names.some((words) => words.every((word) => key.some((part) => part.includes(word))) || joined.includes(words.join("")))
}

/**
 * Why the log shows none of its rows: it has none; the filter's names find none; its words with a dash hide every row
 * its names find, or every row, where it has no names that find; or the rows the filter shows are all a playback's
 * catch-up, which the author hides.
 */
export type Why = "empty" | "unfound" | "hid-found" | "hid-all" | "catch-up"

/** Why the log shows none of `rows` under the filter's `names`, which the log asks only once it shows none. */
export function whyNone(rows: RowView[], names: Names): Why {
  if (!rows.length) return "empty"
  if (rows.some((row) => shows(row, names))) return "catch-up"
  if (!names.find.length) return "hid-all"
  return rows.some((row) => shows(row, { find: names.find, hide: [] })) ? "hid-found" : "unfound"
}

/**
 * Whether a step says the profile has a bug to fix, which the log draws in the trouble color rather than the warning
 * color the aircraft's and the sim's trouble takes: a write function that threw, an entry stopped since its function
 * failed to compile or ran out of time or memory, which `serve` sends as the error's words, a read the sim refused, and
 * an event entry whose write sets a variable from an event that carried no value to set it to.
 */
export function isBug(step: StepView): boolean {
  if (step.word === "stopped") return step.also !== "driven" && step.detail !== null
  return step.word === "function-failed" || step.word === "dropped-refused" || step.word === "no-value"
}

/** The verdicts the log draws in the warning color, since each says a write or a change didn't do what it set out to. */
export const TROUBLE = new Set<Word>(["never-landed", "lost", "differs", "stopped", "function-failed", "too-large", "dropped-refused", "token-expired", "ignore-expired", "no-value", "skipped-stopped"])
