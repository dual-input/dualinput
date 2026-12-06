// While this machine follows, each trim reading is where its own autopilot moved the trim
// since state sync last put it back, and the put-back in the same input is the pilot flying's
// value. Prints their difference for each bucket of time: a steady difference whatever the
// value put back means the autopilot moves the trim at a steady rate, one way. See around.mjs
// for how to get the replay's log.
//
//   node trim-push.mjs <replay log> <from-s> <to-s> [bucket-s]
import fs from "node:fs"
import readline from "node:readline"

import { fields, numberIn } from "./log.mjs"

const [file, fromS, toS, bucketS = "60"] = process.argv.slice(2)
if (!file || !fromS || !toS) {
  console.error("usage: node trim-push.mjs <replay log> <from-s> <to-s> [bucket-s]")
  process.exit(1)
}
const from = Number(fromS)
const to = Number(toS)
const bucket = Number(bucketS)
const buckets = new Map()
let reading = null
let following = false
const rl = readline.createInterface({ input: fs.createReadStream(file) })
for await (const line of rl) {
  const m = /^(\d+)\S*\s+#(\d+)/.exec(line)
  if (!m) continue
  const t = Number(m[1]) / 1e6
  if (t > to) break
  if (line.includes("flight_model:")) following = line.includes("starts Follow")
  if (t < from || !following) continue
  if (line.includes('probe reading entry="trim"')) {
    reading = { input: m[2], value: numberIn(fields(line).value) }
  } else if (line.includes("ELEVATOR_TRIM_SET") && reading?.input === m[2]) {
    const put = Number(/values: \[Number\(([-\d.e]+)\)/.exec(line)[1])
    const k = Math.floor((t - from) / bucket)
    const b = buckets.get(k) ?? { n: 0, sum: 0, min: Infinity, max: -Infinity, put: 0 }
    const d = reading.value - put
    b.n++
    b.sum += d
    b.min = Math.min(b.min, d)
    b.max = Math.max(b.max, d)
    b.put = put
    buckets.set(k, b)
    reading = null
  }
}
console.log("from (s), put-backs, mean reading less put-back, smallest, largest, last value put back (Position 16k)")
for (const [k, b] of [...buckets.entries()].sort((a, b) => a[0] - b[0])) {
  console.log(`${(from + k * bucket).toFixed(0)}, ${b.n}, ${(b.sum / b.n).toFixed(0)}, ${b.min.toFixed(0)}, ${b.max.toFixed(0)}, ${b.put.toFixed(0)}`)
}
