/*
 * A candidate check that an `O:` path names a real component, for p26 and p27.
 * p24 found that SimConnect takes any path: one that names no component, with no
 * alias or inside a valid one, reads and writes one variable per name, shared by
 * every such path, and one with an alias that names no model or attachment reads
 * 0 and drops a write. So this writes a marker at a made-up path with the
 * author's alias and variable name, and reads both paths:
 *
 *   - the made-up path doesn't read the marker back: the alias is refused
 *   - the author's path reads the marker: it's the shared variable
 *   - otherwise the author's path holds a variable of its own
 *
 * It writes only the shared variable, and puts back what that held.
 *
 *   await pathCheck(sim, "CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON", "_ButtonAnimVar")
 */

import { sleep } from "../../aircraft/lib/out.mjs"

// A value no control's variable holds by chance.
export const MARKER = -31415.9265

export async function pathCheck(sim, path, name, { madeUp = "DUALINPUT_PCHECK_NO_SUCH" } = {}) {
  const alias = /@([^:]*)$/.exec(path)?.[1]
  const made = `O:${madeUp}${alias === undefined ? "" : `@${alias}`}:${name}`
  const author = `O:${path}:${name}`
  const vars = [[made, "number"], [author, "number"]]
  const before = await sim.read(vars)
  sim.set([made], [MARKER], { quiet: true })
  await sleep(150)
  const after = await sim.read(vars)
  sim.set([made], [before.get(made) ?? 0], { quiet: true })
  const verdict = after.get(made) !== MARKER ? "alias refused" : after.get(author) === MARKER ? "shared variable" : "own variable"
  return { path, name, verdict, value: before.get(author), madeUp: made }
}
