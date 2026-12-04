// Sim variables' panel module that reads the values a gauge keeps only in its JavaScript, which a
// profile's `instrument()` names (record/areas/plugins/01-plugins.md, "Reading it in the panel").
// It only reads, each read in a try, and installs no listener or wrapper, so nothing of it sits
// in the pilot's input path, and a gauge whose read throws keeps running. It runs in Coherent GT,
// so it keeps to ES2017, and esbuild compiles it to es2017.

import type { Fallback } from "../../../../engines/messages/ts/sim-variables/Fallback.ts"
import type { FromInstrumentReads } from "../../../../engines/messages/ts/sim-variables/FromInstrumentReads.ts"
import type { InstrumentPaths } from "../../../../engines/messages/ts/sim-variables/InstrumentPaths.ts"
import type { PathReading } from "../../../../engines/messages/ts/sim-variables/PathReading.ts"
import type { Reading } from "../../../../engines/messages/ts/sim-variables/Reading.ts"
import { keyFor, type PanelCtx, type PanelModuleDef } from "../../../../platform/panel-bridge/src/bridge.ts"

/**
 * The module's name, and the name its messages go under. `INSTRUMENT_READS` in
 * src/engines/messages/src/sim_variables.rs names it too, and so does this module's file,
 * src/platform/sim-variables/panel/instrument-reads.ts, so change all three together.
 */
export const NAME = "instrument-reads"

/**
 * How often the module reads every path, a starting value: well inside the 1.5s the sync engine waits for a write to
 * show (record/areas/plugins/01-plugins.md, "Reading it in the panel"). `EVERY_MS` in
 * src/features/authoring/panel/src/inspector.ts walks the instrument inspector's lists at the same pace, so change both
 * together.
 */
const EVERY_MS = 250

/**
 * The most a value can hold, as sent (decision 046). `READ_TEXT` in src/features/authoring/panel/src/inspector.ts is
 * the same cap, past which the instrument inspector shows a text by its length, so change both together.
 */
const MOST_TEXT = 4 * 1024

/** A path the module reads, with its last reading as sent, and whether that reading was an error. */
type Path = { number: number; element: Element; steps: string[]; text: boolean; fallback: Fallback | null; last: string | null; failing: boolean }

/**
 * Walks a dotted path from `start`. Each step must be an own data property of the object before
 * it, so a path stays in the gauge's own data, the fields its constructor set, and calls no
 * accessor (record/areas/plugins/01-plugins.md, "What a path reaches"). `instrument_path` in
 * src/engines/profile-engine/src/names.rs takes a path of names separated by dots, and `read` and
 * `names` in src/features/authoring/panel/src/inspector.ts make the same test and leave out a
 * field whose name holds a dot, so change all three together.
 *
 * Where a path meets `null` or `undefined`, at any step or at its end, as a path to a page's tab
 * does on a page with no tabs, it reads its `instrument()`'s `.fallback()` value if it has one,
 * since an error there would leave the entry with no reading, and the sync engine holds every
 * write to such an entry. A field that doesn't exist throws with or without one, so a typo stays
 * an error.
 */
function walk(start: unknown, steps: string[], fallback: Fallback | null): unknown {
  let at: unknown = start
  for (const step of steps) {
    if ((at === null || at === undefined) && fallback !== null) return fallback
    if (at === null || (typeof at !== "object" && typeof at !== "function")) throw new Error(`nothing at ${step}`)
    const found = Object.getOwnPropertyDescriptor(at, step)
    if (!found || !("value" in found)) throw new Error(`no data property ${step}`)
    at = found.value
  }
  return (at === null || at === undefined) && fallback !== null ? fallback : at
}

/**
 * What a path read, as its entry holds it: a number entry takes a finite number, or 1 or 0 for a
 * boolean, and a text entry a string, since a write function compares the value as the type its
 * entry declares, and a reading of the other kind is an error (record/areas/plugins/01-plugins.md,
 * "Its values").
 */
function reading(value: unknown, text: boolean): Reading {
  const found = value === null ? "null" : typeof value
  if (text) {
    if (typeof value !== "string") return { as: "error", value: `it reads ${found}, and its entry reads text` }
    return value.length <= MOST_TEXT ? { as: "text", value } : { as: "error", value: "its text is too long" }
  }
  if (typeof value === "number" && isFinite(value)) return { as: "number", value }
  if (typeof value === "boolean") return { as: "number", value: value ? 1 : 0 }
  if (typeof value === "string") return { as: "error", value: "it reads text, and its entry reads a number, unless its instrument() ends in 'string'" }
  return { as: "error", value: `it reads ${found}` }
}

export function instrumentReads(): PanelModuleDef {
  let timer: ReturnType<typeof setInterval> | null = null
  return {
    start(ctx: PanelCtx) {
      let paths: Path[] = []
      const read = () => {
        const readings: PathReading[] = []
        for (const path of paths) {
          let now: Reading
          try {
            now = reading(walk(path.element, path.steps, path.fallback), path.text)
          } catch (e) {
            now = { as: "error", value: String(e) }
          }
          const text = JSON.stringify(now)
          if (text === path.last) continue
          // A failing path says so once, until it reads a value again.
          if (now.as === "error" && path.failing) continue
          path.last = text
          path.failing = now.as === "error"
          readings.push({ number: path.number, reading: now })
        }
        if (readings.length > 0) ctx.send({ t: "read", readings } satisfies FromInstrumentReads)
      }
      ctx.on((body) => {
        const message = body as unknown as InstrumentPaths
        paths = []
        for (const p of message.paths) {
          const element = ctx.instruments.filter((e) => keyFor(e) === p.instrument)[0]
          if (element) paths.push({ number: p.number, element, steps: p.path.split("."), text: p.text, fallback: p.fallback, last: null, failing: false })
        }
        if (timer === null) timer = setInterval(read, EVERY_MS)
        read()
      })
      ctx.send({ t: "started", instruments: ctx.instruments.map(keyFor) } satisfies FromInstrumentReads)
    },
    stop() {
      if (timer !== null) clearInterval(timer)
      timer = null
    },
  }
}
