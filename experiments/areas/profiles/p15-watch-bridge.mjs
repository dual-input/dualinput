/*
 * Watches a cockpit panel's bridge while someone opens the instrument inspector on it, and
 * writes everything to a file as it happens: every console message, the bridge's status when it
 * changes, and a heartbeat each second. MSFS 2024 crashed when the inspector opened the PMS50
 * GTN 750, while p12 to p14 ran each of the module's steps there without a crash, so the file's
 * last lines say what the module was doing as the sim went down. Reads only.
 *
 *   node experiments/areas/profiles/p15-watch-bridge.mjs <page id or title> [seconds]
 */

import { appendFileSync } from "node:fs"

import { Inspector, listPages, selectPage } from "../../tools/inspector.mjs"
import { repoRelative, resultFile, slug } from "../../tools/results.mjs"

const target = process.argv[2]
const SECONDS = Number(process.argv[3] ?? 300)
if (!target) {
  console.error("give the panel's page id or a part of its title")
  process.exit(1)
}

const page = selectPage(await listPages(), target)
const file = resultFile("profiles", `p15-watch-bridge-${slug(page.title)}`)
const note = (line) => appendFileSync(file, `${new Date().toISOString().slice(11, 23)} ${line}\n`)
note(`page ${page.id} ${page.title}, watching for ${SECONDS}s`)
console.log(`writing to ${repoRelative(file)}`)

const insp = new Inspector(page.id)
insp.on("Console.messageAdded", ({ message }) => {
  const where = message.url ? ` (${String(message.url).split("/").pop()}:${message.line})` : ""
  note(`console ${message.level}: ${String(message.text).slice(0, 500)}${where}`)
})
await insp.open()
await insp.send("Console.enable", {})

const STATUS = `(function () {
  var api = window.DUALINPUT_BRIDGE_API
  return JSON.stringify(api ? api.status() : null)
})()`

let last = ""
let beats = 0
const until = Date.now() + SECONDS * 1000
let alive = true
while (alive && Date.now() < until) {
  try {
    const status = await insp.evaluate(STATUS)
    if (status !== last) {
      note(`bridge: ${status}`)
      last = status
    }
    if (++beats % 10 === 0) note(`heartbeat ${beats / 10}s`)
  } catch (e) {
    note(`the panel stopped answering: ${e.message}`)
    alive = false
  }
  await new Promise((r) => setTimeout(r, 100))
}
note(alive ? "ended: time up, the panel still answering" : "ended: the panel stopped answering")
console.log(alive ? "ended: time up" : "ended: the panel stopped answering")
insp.close()
