// Takes the links to old record pages out of the code's comments, as each page moves into the project memory.
// A comment keeps what it says and how it's known, and loses only where in record/ that was written: an agent
// that opens the file is shown the memory's notes about it.
//
//   node tools/unlink-record.mjs [--write] <page or folder in record/>...
//
// Without --write it only shows what it would do. It lists every link it can't take out by itself, such as one
// in the middle of a sentence, for you to edit. It goes when record/ does.

import { execFileSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"

const args = process.argv.slice(2)
const write = args.includes("--write")
const pages = args.filter((arg) => !arg.startsWith("--")).map((page) => page.replaceAll("\\", "/").replace(/\/$/, ""))
if (pages.length === 0) {
  console.error("Name the pages whose links to take out, such as record/areas/sync/05-units.md")
  process.exit(1)
}

const FOLDERS = ["src", "tools", ".github"]
const escaped = pages.map((page) => page.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + (page.endsWith(".md") ? "" : "(?:/[\\w./-]*)?"))
/** A numbered decision also goes by its number alone, as `decision 042`. */
const numbered = pages.flatMap((page) => /^record\/decisions\/(\d{3})/.exec(page)?.[1] ?? []).map((number) => `decision ${number}`)
/** A page's path, which a comment that wraps can break after a slash. */
const PAGE = new RegExp(`(?:${[...escaped.map((path) => path.replaceAll("/", "/ ?")), ...numbered].join("|")})(?![\\w-])`)

/** What can follow a page's path and only says where in it: headings in quotes, dates, and notes by their names. */
const WHERE = /^(?:[\s,]|and\b|"[^"]*"|\d{4}-\d{2}-\d{2}|the notes? of (?:stages? )?[\w-]+(?: and [\w-]+)?)*$/

const MARK = /^(\s*(?:\/\/\/|\/\/!|\/\/|#|\*(?!\/)|\/\*\*?|--)\s?)(.*)$/

/** Days that only a link named, so a comment that needs one can be given it back. */
let dated = []

/** Takes the links out of one parenthesis's text. Nothing comes back if it can't. */
function cut(inside) {
  const parts = split(inside)
  const kept = []
  for (const part of parts) {
    const found = PAGE.exec(part)
    if (!found) {
      kept.push(part.trim())
      continue
    }
    if (!WHERE.test(part.slice(found.index + found[0].length))) return undefined
    const where = part.slice(found.index + found[0].length)
    const before = part.slice(0, found.index).trim()
    const day = /\d{4}-\d{2}-\d{2}/
    if (day.test(where) && !day.test(before)) dated.push(where.match(day)[0])
    if (before === "") continue
    if (!before.endsWith(",")) return undefined
    kept.push(before.slice(0, -1))
  }
  return kept.join("; ")
}

/** The parts of a parenthesis, which semicolons outside quotes part. */
function split(text) {
  const parts = [""]
  let quoted = false
  for (const char of text) {
    if (char === '"') quoted = !quoted
    if (char === ";" && !quoted) parts.push("")
    else parts[parts.length - 1] += char
  }
  return parts
}

/** The innermost parenthesis around `at`, as the places of its two ends. */
function around(text, at) {
  let depth = 0
  let open = at
  for (; open >= 0; open--) {
    if (text[open] === ")") depth++
    else if (text[open] === "(" && depth-- === 0) break
  }
  if (open < 0) return undefined
  depth = 0
  for (let close = open + 1; close < text.length; close++) {
    if (text[close] === "(") depth++
    else if (text[close] === ")" && depth-- === 0) return [open, close]
  }
  return undefined
}

/** The lines a text takes when none is longer than `width`. */
function wrap(text, width) {
  const lines = [""]
  for (const word of text.split(" ").filter(Boolean)) {
    const last = lines.length - 1
    if (lines[last] && lines[last].length + 1 + word.length > width) lines.push(word)
    else lines[last] += (lines[last] && " ") + word
  }
  return lines
}

/** Writes a file, and tries again for a moment when Windows has it open. */
function save(file, text) {
  for (let tries = 1; ; tries++) {
    try {
      return writeFileSync(file, text)
    } catch (error) {
      if (tries === 20) throw error
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100)
    }
  }
}

const grep = (pattern) => {
  try {
    return execFileSync("git", ["grep", "-lE", pattern, "--", ...FOLDERS, ":(exclude)tools/unlink-record.mjs"], { encoding: "utf8" }).split("\n").filter(Boolean)
  } catch {
    return []
  }
}

let taken = 0
const left = []
const look = []
for (const file of grep("record/|decision [0-9]{3}")) {
  const source = readFileSync(file, "utf8")
  const eol = source.includes("\r\n") ? "\r\n" : "\n"
  const lines = source.split(eol)
  // As wide as the file's own comments, up to 100, since a short paragraph doesn't show how wide it may be.
  const widest = Math.max(0, ...lines.filter((line) => MARK.test(line) && line.length <= 100).map((line) => line.length))
  const out = []
  for (let i = 0; i < lines.length; ) {
    const first = MARK.exec(lines[i])
    if (!first || first[2].trim() === "") {
      if (PAGE.test(lines[i])) left.push(`${file}:${i + 1}  ${lines[i].trim()}`)
      out.push(lines[i++])
      continue
    }
    // A paragraph goes on while its lines start alike. A list's item, or a line of another shape, starts its own.
    const [, opening] = first
    const prefix = /\/\*/.test(opening) ? opening.replace(/\/\*\*?/, " *") : opening
    const said = [first[2]]
    let end = i + 1
    for (; end < lines.length; end++) {
      const next = MARK.exec(lines[end])
      if (!next || next[1].trim() !== prefix.trim() || /\/\*/.test(next[1]) || next[2].trim() === "" || /^(?:[-*] |\d+\. |\||```)/.test(next[2])) break
      said.push(next[2])
    }
    const before = said.map((text) => text.trimEnd())
    let text = before.join(" ")
    const closing = /\s*\*\/$/.exec(text)?.[0] ?? ""
    text = text.slice(0, text.length - closing.length)
    let from = Infinity
    for (let found, at = 0; (found = PAGE.exec(text.slice(at))); ) {
      const place = at + found.index
      const ends = around(text, place)
      dated = []
      const rest = ends && cut(text.slice(ends[0] + 1, ends[1]))
      if (rest !== undefined && dated.length > 0) look.push(`  ${file}:${i + 1}  ${dated.join(", ")}  ...${text.slice(Math.max(0, ends[0] - 70), ends[0])}`)
      if (rest === undefined) {
        left.push(`${file}:${i + 1}  ...${text.slice(Math.max(0, place - 60), place + 110)}...`)
        at = place + found[0].length
        continue
      }
      text = rest === "" ? text.slice(0, ends[0]).trimEnd() + text.slice(ends[1] + 1) : `${text.slice(0, ends[0] + 1)}${rest}${text.slice(ends[1])}`
      from = Math.min(from, ends[0])
      at = 0
      taken++
    }
    if (from === Infinity) out.push(...lines.slice(i, end))
    else {
      // The lines before the change stay as they are, and the rest wraps again.
      let kept = 0
      for (let seen = 0; kept < before.length && seen + before[kept].length < from; kept++) seen += before[kept].length + 1
      // What's left of the sentence, such as its period, goes on the line before.
      if (kept > 0 && !text.slice(before.slice(0, kept).join(" ").length).startsWith(" ")) kept--
      const same = before.slice(0, kept).join(" ")
      const width = Math.max(...before.map((line) => line.length), widest - opening.length)
      const wrapped = [...before.slice(0, kept), ...wrap((text.slice(same.length) + closing).trim(), width)]
      wrapped.filter((line, n) => line || n === 0).forEach((line, n) => out.push(((n === 0 ? opening : prefix) + line).trimEnd()))
    }
    i = end
  }
  if (write && out.join(eol) !== source) save(file, out.join(eol))
}
console.log(`${taken} links ${write ? "taken out" : "to take out"}.`)
if (look.length > 0) console.log(`\nThese lose a day that only the link named. Put it back where the comment rests on it:\n${look.join("\n")}`)
if (left.length > 0) console.log(`\n${left.length} to edit by hand:\n${left.map((line) => `  ${line}`).join("\n")}`)
