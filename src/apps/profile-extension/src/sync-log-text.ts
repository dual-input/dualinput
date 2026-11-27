// The Sync log as plain text, which its Export menu copies or saves, so an author can send us the log of what went wrong
// in a message or an issue, where we read it with no tool (user, 2026-11-27). It reads as the log does: a line for each
// row, by its time, entry, cause, value, and latest step, with each of its steps and notes under it, in the same words
// the view takes from words.ts and rows.ts. It holds every row the log keeps, whatever its filters hide, since the row
// someone filtered out is often the one that explains the rest. It imports nothing of VS Code's, so Node's test runner
// tests it alone.

import { causeOf, later, noteOf, stepParts, timeOfDay } from "../sync-log/src/rows.ts"
import type { RowView } from "../sync-log/src/view.ts"
import { textOf, WORDS } from "./words.ts"

/** The longest value a row's line shows, in characters, since a text such as an ATIS runs to 4 KB, which its first step carries whole. */
const VALUE_WIDTH = 32
/** The indent of a row's steps and notes, under its entry, past the time's 12 characters and a gap. */
const INDENT = " ".repeat(14)

/** The log as text, `rows` in the order `serve` numbers them, headed by the extension's `version` and the time `at`, in ms since the epoch. */
export function logText(rows: RowView[], version: string, at: number): string {
  const counted = `${rows.length.toLocaleString("en-US")} ${rows.length === 1 ? "row" : "rows"}`
  const lines = [`Dual Input Sync log · profile extension ${version} · exported ${dateTime(at)} · ${counted}`, ""]
  const width = (of: (row: RowView) => string) => Math.max(0, ...rows.map((row) => of(row).length))
  const cause = (row: RowView) => textOf(causeOf(row.cause))
  const value = (row: RowView) => clipped(row.value ?? "")
  const [entryWidth, causeWidth, valueWidth] = [width((row) => row.entry), width(cause), width(value)]
  for (const row of rows) {
    const verdict = WORDS[row.verdict].label + (row.open ? ", under way" : "")
    lines.push([timeOfDay(row.time), row.entry.padEnd(entryWidth), cause(row).padEnd(causeWidth), value(row).padEnd(valueWidth), verdict].join("  ").trimEnd())
    row.steps.forEach((step, place) => {
      const parts = stepParts(row, step, place).map((part) =>
        "word" in part ? WORDS[part.word].label : "also" in part ? WORDS[part.also].label : "link" in part ? part.link : "detail" in part ? part.detail : part.text,
      )
      lines.push(`${INDENT}${(later(row, place) ?? "").padEnd(8)}${parts.join("")}`.trimEnd())
    })
    for (const note of row.notes) {
      const parts = noteOf(row, note).map((part) => ("key" in part ? part.key : "time" in part ? part.time : part.text))
      lines.push(`${INDENT}Note: ${parts.join("")}`)
    }
  }
  return `${lines.join("\n")}\n`
}

/** A value cut to `VALUE_WIDTH` characters, with an ellipsis where it was cut. */
function clipped(value: string): string {
  return value.length > VALUE_WIDTH ? `${value.slice(0, VALUE_WIDTH - 1)}…` : value
}

/** A time as the author's local date and time, as `2026-11-27 19:42:10`. */
function dateTime(at: number): string {
  const time = new Date(at)
  const two = (n: number) => String(n).padStart(2, "0")
  return `${time.getFullYear()}-${two(time.getMonth() + 1)}-${two(time.getDate())} ${two(time.getHours())}:${two(time.getMinutes())}:${two(time.getSeconds())}`
}

/** A file name for a log exported at `at`, as `sync-log-2026-11-27-1942.txt`. */
export function logFileName(at: number): string {
  const time = new Date(at)
  const two = (n: number) => String(n).padStart(2, "0")
  return `sync-log-${time.getFullYear()}-${two(time.getMonth() + 1)}-${two(time.getDate())}-${two(time.getHours())}${two(time.getMinutes())}.txt`
}
