// Counts, for each state entry, its readings and the put-backs state sync made in the same
// input while this machine followed, which shows what the following aircraft's own systems
// move. See around.mjs for how to get the replay's log.
//
//   node put-backs.mjs <replay log> <from-s> <to-s>
import fs from "node:fs"
import readline from "node:readline"

const [file, fromS, toS] = process.argv.slice(2)
if (!file || !fromS || !toS) {
  console.error("usage: node put-backs.mjs <replay log> <from-s> <to-s>")
  process.exit(1)
}
const from = Number(fromS)
const to = Number(toS)
const readings = new Map()
const putBacks = new Map()
const arrivals = new Map()
let lastReading = null
let following = false
const add = (map, key) => map.set(key, (map.get(key) ?? 0) + 1)
const rl = readline.createInterface({ input: fs.createReadStream(file) })
for await (const line of rl) {
  const m = /^(\d+)\S*\s+#(\d+)/.exec(line)
  if (!m) continue
  const t = Number(m[1]) / 1e6
  if (t > to) break
  if (line.includes("flight_model:")) following = line.includes("starts Follow")
  if (t < from || !following) continue
  const input = m[2]
  const entry = /entry="([^"]+)"/.exec(line)?.[1]
  if (line.includes("probe reading")) {
    add(readings, entry)
    lastReading = { input, entry }
  } else if (line.includes("probe arrived")) {
    add(arrivals, entry)
    lastReading = null
  } else if (line.includes("probe act") && lastReading?.input === input) {
    // An action in the same input as a reading answers that reading: a put-back.
    add(putBacks, lastReading.entry)
  }
}
const rows = [...readings.entries()].map(([entry, n]) => [entry, n, putBacks.get(entry) ?? 0, arrivals.get(entry) ?? 0]).filter(([, n, p]) => p > 0 || n > 50)
rows.sort((a, b) => b[2] - a[2] || b[1] - a[1])
console.log("entry".padEnd(40), "readings", "put-backs", "arrivals")
for (const [entry, n, p, a] of rows) console.log(entry.padEnd(40), String(n).padStart(8), String(p).padStart(9), String(a).padStart(8))
