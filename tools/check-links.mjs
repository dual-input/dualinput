#!/usr/bin/env node
// Finds links in Markdown that lead nowhere: a file that isn't there, or a heading a file doesn't have.
//
//   node tools/check-links.mjs <file>...   Checks the files. Exits 1 if a link is broken.
//   node tools/check-links.mjs --hook      Checks the file a Write or Edit just wrote, from the PostToolUse payload on
//                                          stdin, and tells the agent. It never blocks the edit.
import { existsSync, readFileSync, statSync } from "node:fs"
import { dirname, resolve } from "node:path"

/** The lines outside code blocks, with inline code emptied. */
function prose(text) {
  let fence = ""
  return text.split(/\r?\n/).map((line) => {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1]
    if (mark && (!fence || line.trim().startsWith(fence))) fence = fence ? "" : mark
    return fence || mark ? "" : line
  })
}

/** GitHub's anchors for a file's headings, with -1, -2 after a repeat. */
function anchors(file) {
  const seen = new Map()
  return new Set(
    prose(readFileSync(file, "utf8"))
      .filter((line) => /^#{1,6} /.test(line))
      .map((line) => {
        const words = line.replace(/^#+ /, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
        const slug = words.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s/g, "-")
        const times = seen.get(slug) ?? 0
        seen.set(slug, times + 1)
        return times ? `${slug}-${times}` : slug
      }),
  )
}

function broken(file) {
  return prose(readFileSync(file, "utf8")).flatMap((line, i) =>
    [...line.replace(/`[^`]*`/g, "").matchAll(/\]\(([^)\s]+)\)/g)].flatMap(([, link]) => {
      if (/^([a-z]+:|\/)/i.test(link)) return []
      const [path, anchor] = link.split("#")
      const to = path ? resolve(dirname(file), decodeURIComponent(path)) : file
      if (!existsSync(to)) return [`${i + 1}: ${link} leads to no file`]
      if (anchor && statSync(to).isFile() && /\.md$/.test(to) && !anchors(to).has(anchor)) return [`${i + 1}: ${link} leads to no heading`]
      return []
    }),
  )
}

const hook = process.argv[2] === "--hook"
const files = hook ? [JSON.parse(readFileSync(0, "utf8")).tool_input?.file_path ?? ""] : process.argv.slice(2)
const found = files.filter((file) => /\.md$/i.test(file) && existsSync(file)).flatMap((file) => broken(file).map((one) => `${file}:${one}`))
if (hook && found.length) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: `Broken links:\n${found.join("\n")}` } }))
else if (found.length) console.log(found.join("\n"))
if (!hook && found.length) process.exitCode = 1
