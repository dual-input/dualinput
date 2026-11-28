/*
 * Sends messages of growing size from a cockpit panel's WebSocket to a local server, one at a
 * time, and writes each size to a file before asking for it. MSFS 2024 crashed in WebKit's
 * WTF.dll twice when the instrument inspector opened the Baron 58P's GTN750_INT, whose list fills
 * the module's 32 KiB cap, while p12 and p13 read and walked that instrument without a crash; no
 * panel of ours had sent more than a few KiB before. So when the sim goes down, the file's last
 * line names the size, and whether the message held text past ASCII, as the list's "…" is.
 *
 *   node experiments/areas/profiles/p14-socket-sizes.mjs <page id or title>
 */

import { appendFileSync } from "node:fs"
import { createRequire } from "node:module"

import { Inspector, listPages, selectPage } from "../../tools/inspector.mjs"
import { repoRelative, resultFile, slug } from "../../tools/results.mjs"

const require = createRequire(import.meta.url)
const { WebSocketServer } = require("ws")

const target = process.argv[2]
if (!target) {
  console.error("give the panel's page id or a part of its title")
  process.exit(1)
}
/** Each message: its size in characters, and whether it holds a character past ASCII. */
const STEPS = [
  [1024, false],
  [8192, false],
  [16384, false],
  [24576, false],
  [32768, false],
  [65536, false],
  [1024, true],
  [8192, true],
  [16384, true],
  [32768, true],
  [65536, true],
]

const page = selectPage(await listPages(), target)
const file = resultFile("profiles", `p14-socket-sizes-${slug(page.title)}`)
const crumb = (line) => appendFileSync(file, `${new Date().toISOString().slice(11, 23)} ${line}\n`)
crumb(`page ${page.id} ${page.title}`)
console.log(`writing each step to ${repoRelative(file)} before it runs`)

// Port 0 lets the system pick a free one, which the page is then told.
const server = new WebSocketServer({ host: "127.0.0.1", port: 0 })
await new Promise((resolve) => server.on("listening", resolve))
const PORT = server.address().port
let step = 0
const done = new Promise((resolve) => {
  server.on("connection", (socket) => {
    crumb("the panel's socket opened")
    const ask = () => {
      if (step >= STEPS.length) {
        crumb("done: every size arrived")
        socket.close()
        resolve("done")
        return
      }
      const [size, wide] = STEPS[step]
      crumb(`asking for ${size} characters${wide ? ", with a … in them" : ""}`)
      socket.send(JSON.stringify({ size, wide }))
    }
    socket.on("message", (data, binary) => {
      const text = binary ? "" : data.toString("utf8")
      const [size, wide] = STEPS[step]
      crumb(`  arrived: ${text.length} characters, ${data.length} bytes${text.length === size ? "" : `, where ${size} were asked`}${wide && !text.includes("…") ? ", without its …" : ""}`)
      step++
      setTimeout(ask, 300)
    })
    socket.on("close", () => resolve("closed"))
    ask()
  })
})

// Written for Coherent GT, so ES5.
const PAGE = `(function () {
  var s = new WebSocket("ws://127.0.0.1:${PORT}")
  s.onmessage = function (e) {
    var ask = JSON.parse(e.data), unit = ask.wide ? '"text":"cut short…",' : '"text":"cut shorter",'
    var out = ""
    while (out.length < ask.size) out += unit
    s.send(out.slice(0, ask.size))
  }
  window.DUALINPUT_P14 = s
  return "opening"
})()`

const insp = new Inspector(page.id)
await insp.open()
crumb("opens a socket in the panel")
await insp.evaluate(PAGE)
const timeout = new Promise((resolve) => setTimeout(() => resolve("timed out"), 30000))
const how = await Promise.race([done, timeout])
crumb(`ended: ${how}`)
console.log(`ended: ${how}, after ${step} of ${STEPS.length} sizes`)
try {
  await insp.evaluate("window.DUALINPUT_P14 && window.DUALINPUT_P14.close(); delete window.DUALINPUT_P14; 'closed'")
} catch (e) {
  // A sim that went down has no page to close.
}
insp.close()
server.close()
