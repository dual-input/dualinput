// p22's tap: runs a stdio MCP server as its child, passes every line both ways unchanged, and
// writes each line, with its time and its direction, to the file its first argument names, so
// a log shows the revision an AI tool and a real server settle on, and what each sends.
//
//   node experiments/areas/profiles/p22-tap.mjs <log file> <server> [server's arguments]

import { spawn } from "node:child_process"
import fs from "node:fs"
import readline from "node:readline"

const [log, command, ...args] = process.argv.slice(2)
if (!log || !command) {
  process.stderr.write("usage: node p22-tap.mjs <log file> <server> [server's arguments]\n")
  process.exit(2)
}

const note = (line) => fs.appendFileSync(log, `${new Date().toISOString()} ${line}\n`)
fs.writeFileSync(log, `started ${new Date().toISOString()} ${command}\n`)
const server = spawn(command, args, { stdio: ["pipe", "pipe", "inherit"] })
readline.createInterface({ input: process.stdin }).on("line", (line) => {
  note(`in  ${line}`)
  server.stdin.write(`${line}\n`)
})
process.stdin.on("end", () => server.stdin.end())
readline.createInterface({ input: server.stdout }).on("line", (line) => {
  note(`out ${line}`)
  process.stdout.write(`${line}\n`)
})
server.on("exit", (code) => {
  note(`server ended ${code}`)
  process.exit(0)
})
