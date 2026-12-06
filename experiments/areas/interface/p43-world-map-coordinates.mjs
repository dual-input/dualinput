/*
 * p43: whether a flight started from Free flight's world map at coordinates typed
 * into its search lands the aircraft on them, on the ground, in the start the
 * custom spot's list names, so Join could start a joiner exactly where the pilot
 * flying is (user, 2026-12-06).
 *
 *   node experiments/areas/interface/p43-world-map-coordinates.mjs [lat] [lon]
 *
 * Needs the sim at Free flight's world map, in any aircraft. The coordinates
 * default to the spot p42's run clicked at KSFO.
 *
 * p42 found (experiments/areas/interface/results/p42-world-map-spot-2026-12-06-
 * 08-40-28.txt): the airport search answers decimal coordinates, "lat,lon", with
 * one result of type SearchResultData_LLA; a custom spot lists three starts as
 * its customDepartureTypes, 0 "Airborne - 1500 Feet", 1 "On ground - Shut down",
 * and 2 "On ground - Ready for takeoff", which the world map sets with
 * Game/CurrentFlight/SetCustomDepartureTypeIndex; and setting the departure again
 * put its custom type back to 3, which started the flight airborne. So this
 * probe, twice, once with each ground start:
 *   1. searches the coordinates, selects the result as the departure, then sets
 *      the start, and reads the departure back;
 *   2. once you've pressed Fly and Ready to fly, reads where the aircraft stands
 *      every second for 20s: how far from the coordinates, on the ground or not,
 *      its heading, its engine, and the camera.
 * Page Down starts a step, Page Up skips it, and the probe says each step aloud.
 */

import fs from "node:fs"

import { startBeeper, startKeys, startSpeaker } from "../../tools/guide.mjs"
import { Inspector, listPages } from "../../tools/inspector.mjs"
import { repoRelative, resultFile, stamp } from "../../tools/results.mjs"

const TARGET = { lat: Number(process.argv[2] ?? 37.620144), lon: Number(process.argv[3] ?? -122.396131) }
const DEPARTURE = "game/currentFlight/gameFlight/departure"
const UID = "DUALINPUT_P43"
const when = stamp()
const lines = []
// Each line goes to the file as it's written, so a run stopped with Ctrl+C keeps what it found.
const out = resultFile("interface", "p43-world-map-coordinates", "txt", when)
const note = (...texts) => { for (const t of texts) { lines.push(t); console.log(t); fs.appendFileSync(out, `${t}\n`) } }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const json = (v) => JSON.stringify(v)

// ES2017, for Coherent GT.
const INSTALL = `(function () {
  var p = window.${UID};
  if (!p) {
    p = window.${UID} = { results: [], slots: {} };
    p.handle = engine.on("EVENT_FROM_VIEW_LISTENER", function (name, ev, uid, list) {
      if (ev === "ResultsUpdated" && uid === "${UID}") p.results.push(list);
    });
  }
  p.get = function (path) {
    var d = window._globalDataLoader && window._globalDataLoader.getData(path);
    return d ? JSON.parse(JSON.stringify(d.value)) : null;
  };
  p.call = function (key, name, args) {
    p.slots[key] = { state: "pending" };
    engine.call.apply(engine, [name].concat(args)).then(
      function () { p.slots[key] = { state: "resolved" }; },
      function (e) { p.slots[key] = { state: "rejected", error: String(e) }; });
    return "started";
  };
  return "ready";
})()`
const CLEAN = `(function () { var p = window.${UID}; if (!p) return "nothing"; try { p.handle.clear(); } catch (e) {} window.${UID} = undefined; return "cleaned"; })()`

function brief(dep) {
  if (!dep) return "unset"
  const wl = dep.worldLocation ?? {}
  const types = (wl.airportInfos?.customDepartureTypes ?? []).map((t) => `${t.ID}:${t.name}`)
  return `id ${dep.id}, ${wl.isCustom ? `custom spot ${wl.dms}` : wl.iCAO || wl.title || "?"}, customType ${dep.customType}, custom types [${types.join(", ")}]`
}

const metersFrom = (r) => Math.hypot((r.lat - TARGET.lat) * 111_320, (r.lon - TARGET.lon) * 111_320 * Math.cos(TARGET.lat * Math.PI / 180))

async function setSpot(menu, start) {
  const t0 = Date.now()
  await menu.evaluate(`window.${UID}.results.length = 0`)
  const text = `${TARGET.lat.toFixed(7)},${TARGET.lon.toFixed(7)}`
  await menu.evaluate(`engine.trigger("EVENT_TO_VIEW_LISTENER", "JS_LISTENER_AIRPORT_SEARCH", "AIRPORT_INPUT_TEXT", "${UID}", ${json(text)}, "ON_DEPARTURE_AIRPORT_SELECTED")`)
  let hit = null
  for (let i = 0; i < 40 && !hit; i++) {
    await sleep(100)
    const r = await menu.evaluate(`window.${UID}.results`)
    hit = (r?.[r.length - 1] ?? []).find((x) => x.__Type === "SearchResultData_LLA") ?? null
  }
  if (!hit) { note(`  the search for ${text} found no coordinates in 4s`); return false }
  note(`  the search for ${text} answered ${json(hit)} in ${Date.now() - t0}ms`)
  await menu.evaluate(`engine.trigger("EVENT_TO_VIEW_LISTENER", "JS_LISTENER_AIRPORT_SEARCH", "ON_DEPARTURE_AIRPORT_SELECTED", ${json(hit.index)}, ${json(hit.database)})`)
  let dep = null
  for (let i = 0; i < 50; i++) {
    await sleep(100)
    dep = await menu.evaluate(`window.${UID}.get(${json(DEPARTURE)})`)
    if (dep?.worldLocation?.isCustom && (dep.worldLocation.airportInfos?.customDepartureTypes ?? []).length) break
  }
  note(`  selected as the departure: ${brief(dep)} (${Date.now() - t0}ms from the search)`)
  if (!dep?.worldLocation?.isCustom) return false
  await menu.evaluate(`window.${UID}.call("type", "requestData", ${json(["game/currentFlight/setCustomDepartureTypeIndex", String(start)])})`)
  for (let i = 0; i < 30; i++) {
    await sleep(100)
    dep = await menu.evaluate(`window.${UID}.get(${json(DEPARTURE)})`)
    if (dep?.customType === start) break
  }
  note(`  after the start ${start}: ${brief(dep)} (${Date.now() - t0}ms from the search)`)
  return dep?.customType === start
}

async function readAircraft() {
  for (const page of (await listPages()).filter((p) => /^VCockpit/i.test(p.title))) {
    const insp = new Inspector(page.id)
    try {
      await insp.open()
      return await insp.evaluate(`(function () {
        var v = function (n, u) { return SimVar.GetSimVarValue(n, u); };
        return { lat: v("PLANE LATITUDE", "degrees"), lon: v("PLANE LONGITUDE", "degrees"), aglFt: v("PLANE ALT ABOVE GROUND", "feet"),
          onGround: v("SIM ON GROUND", "bool"), headingTrue: v("PLANE HEADING DEGREES TRUE", "degrees"), groundSpeedKt: v("GROUND VELOCITY", "knots"),
          combustion1: v("GENERAL ENG COMBUSTION:1", "bool"), rpm1: v("GENERAL ENG RPM:1", "rpm"), camera: v("CAMERA STATE", "number") };
      })()`)
    } catch { /* a panel without SimVar */ } finally { insp.close() }
  }
  return null
}

async function main() {
  const keys = await startKeys()
  const beep = startBeeper()
  const say = startSpeaker()
  const ask = async (text) => {
    note("", `>>> ${text} (Page Down, or Page Up to skip)`)
    say(text)
    beep(880, 120)
    return (await keys.next()).key === "START"
  }
  note(`p43-world-map-coordinates, ${new Date().toISOString()}, the coordinates ${TARGET.lat}, ${TARGET.lon}`)
  try {
    for (const [start, name] of [[1, "On ground - Shut down"], [2, "On ground - Ready for takeoff"]]) {
      if (!(await ask(`Open Free flight's world map, then press Page Down, and the probe sets the start: ${name}.`))) continue
      const menuPage = (await listPages()).find((p) => /mainUi/i.test(String(p.title)))
      const menu = new Inspector(menuPage.id)
      await menu.open()
      let set = false
      try {
        await menu.evaluate(INSTALL)
        note("", `${name}:`)
        set = await setSpot(menu, start)
      } finally {
        try { await menu.evaluate(CLEAN) } catch { /* gone */ }
        menu.close()
      }
      if (!set) { note("  the probe couldn't set the spot, so this start is skipped"); say("The probe couldn't set the spot."); continue }
      if (!(await ask("The spot is set. Press Page Down, then Fly, then Ready to fly. Watch where you appear, whether you're walking outside, and whether the engine runs."))) continue
      let first = null
      for (let i = 0; i < 600 && !first; i++) { first = await readAircraft().catch(() => null); if (!first) await sleep(1000) }
      if (!first) { note("  no cockpit panel answered in 10 minutes"); continue }
      beep(660, 120)
      for (let s = 0; s <= 20; s++) {
        const r = s === 0 ? first : await readAircraft().catch(() => null)
        if (r) note(`  ${String(s).padStart(2)}s: ${metersFrom(r).toFixed(2)}m from the coordinates, ${json(r)}`)
        await sleep(1000)
      }
      beep(990, 200)
    }
    say("Done.")
  } finally {
    console.log(`saved ${repoRelative(out)}`)
    process.exit(0)
  }
}

main().catch((e) => { console.error(e.stack ?? String(e)); process.exit(1) })
