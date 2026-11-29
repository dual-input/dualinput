/*
 * p18: what does the loaded aircraft's cockpit hold, for a profile's author?
 *
 * It lists every input event with its parameters and value, every panel with
 * its gauges, and, for each VCockpit panel, the scripts it loaded outside the
 * sim's shared folders, which name the instrument's own code. It changes
 * nothing in the sim.
 *
 *   node experiments/areas/aircraft/p18-cockpit-inventory.mjs
 *
 * It needs the aircraft loaded in a flight.
 */

import { Recorder } from "./lib/out.mjs"
import { Sim } from "./lib/sim.mjs"
import { inputEvents, panelInventory } from "./lib/probes.mjs"
import { listPages, Inspector, loadedScripts } from "../../tools/inspector.mjs"

const rec = new Recorder("p18-cockpit-inventory", { area: "aircraft" })
const sim = await Sim.connect(rec, { name: "DUALINPUT P18 cockpit-inventory" })
rec.open()

const title = (await sim.readStrings(["TITLE"])).get("TITLE")
const ctx = { sim, rec }
const inputs = await inputEvents(ctx)
const { pages } = await panelInventory(ctx)

// The shared folders hold the sim's framework, which every panel loads.
const SHARED = /\/(Shared|Templates|JS|Pages\/VCockpit\/Core|Interface)\//i
const scriptLines = []
for (const page of (await listPages()).filter((p) => /^VCockpit/.test(String(p.title)))) {
  const insp = new Inspector(page.id)
  try {
    await insp.open()
    const own = (await loadedScripts(insp)).map((r) => r.url).filter((u) => !SHARED.test(u))
    scriptLines.push(`${page.title}`, ...own.map((u) => `    ${u}`))
  } catch (e) {
    scriptLines.push(`${page.title}: ${e.message.split("\n")[0]}`)
  } finally {
    insp.close()
  }
}

const panelLines = pages.map((p) => {
  const gauges = (p.gauges ?? []).map((g) => g.ident ?? g.attrs?.url ?? g.tag).join(", ")
  return `${p.title}${gauges ? `: ${gauges}` : ""}`
})
const inputLines = inputs.events
  .slice()
  .sort((a, b) => a.name.localeCompare(b.name))
  .map((e) => `${e.name} = ${e.value}${e.params ? `  (${e.params})` : ""}`)

const report = [
  "p18 · the loaded aircraft's cockpit: input events, panels, and each panel's own scripts, MSFS 2024",
  `${new Date(rec.started).toISOString()}, ${sim.version}`,
  `Aircraft: ${title}`,
  "",
  `## Panels (${pages.length} documents)`,
  ...panelLines,
  "",
  "## Each VCockpit panel's scripts outside the shared folders",
  ...scriptLines,
  "",
  `## Input events (${inputs.count})`,
  ...inputLines,
].join("\n")
console.log(report)
rec.writeReport(report)
sim.close()
await rec.close()
process.exit(0)
