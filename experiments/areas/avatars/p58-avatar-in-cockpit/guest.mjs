/*
 * p58's question about a crew: can somebody's avatar arrive in the middle of a flight, and sit down?
 *
 *   node guest.mjs <guest> [--who COPILOTNONE] [--into <folder>]
 *
 * With the sim in a flight, this takes an avatar as the sim saved it, the list a crew would be sent, and writes it over one of
 * the empty people build.mjs's --guests left in the package. Then `node ../p59-live-avatar.mjs --demo --look --who <guest>`
 * brings them in. The sim reads a file of a package the first time it needs it, so a guest can be filled in once, and before
 * anybody has brought them in. Each file keeps the size the package lists it with.
 *
 *   PATHS_1, PATHS_2      every part is a copy that gives its textures' full paths, with no texture folder listed
 *   LISTED_1, LISTED_2    the sim's own parts, with every texture folder in the sim listed since the start
 *
 * --who takes the copilot's avatar from the save in place of the pilot's, and --into writes to a copy of the package, to check
 * it with nobody's sim changed.
 */

import fs from "node:fs"
import path from "node:path"

import { communityDir } from "../../aircraft/lib/flights.mjs"
import { openSim, person, saved } from "./avatar.mjs"
import { fitted, GUESTS, HOME, model, modelXml, NAME, PACKAGE, partFile, PART_SLOTS, PLAYS } from "./build.mjs"

const guest = process.argv[2], arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined }
if (!GUESTS.includes(guest)) throw new Error(`say which guest: ${GUESTS.join(", ")}`)
const into = arg("into") ?? path.join(communityDir(), PACKAGE), since = ((t) => () => `${(performance.now() - t).toFixed(0)}ms`)(performance.now())

const sent = JSON.stringify(saved(arg("who")))
console.log(`the avatar arrives as ${Buffer.byteLength(sent)} bytes (${since()})`)
const sim = await openSim(), one = await person(JSON.parse(sent), sim, { home: `${HOME}/guests`, name: guest, full: guest.startsWith("PATHS"), say: (text) => text.startsWith("  ") && console.log(text) })
await sim.close()
console.log(`its ${Object.keys(one.models).length} parts are found, ${Object.keys(one.files).length} of them as copies of ours (${since()})`)

const copies = Object.entries(one.files)
if (copies.length > PART_SLOTS) throw new Error(`${copies.length} copies, and room for ${PART_SLOTS}`)
const write = (file, text) => { const to = path.join(into, file), size = fs.statSync(to).size; fs.writeFileSync(to, fitted(text, size, file)) }
copies.forEach(([own, text], k) => {
  const part = Object.keys(one.models).find((p) => one.models[p][0] === own), slot = partFile(guest, k)
  one.models[part] = [slot]
  write(slot, text)
})
const { plays, animations } = JSON.parse(fs.readFileSync(PLAYS, "utf8"))
write(model(guest), modelXml(guest, one, plays, animations))
console.log(`${NAME}_${guest} is ready to be brought in (${since()})`)
