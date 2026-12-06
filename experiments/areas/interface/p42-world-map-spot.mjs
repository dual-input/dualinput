/*
 * p42: whether code can start a flight from Free flight's world map at given
 * coordinates, on the ground, as a spot clicked on the map starts one, so Join
 * could start a joiner exactly where the pilot flying is (user, 2026-12-06).
 *
 *   node experiments/areas/interface/p42-world-map-spot.mjs
 *
 * Needs the sim at Free flight's world map, in any aircraft.
 *
 * What the world map's own code shows (read in fs-base-ui, html_ui/Global/pkg/
 * base.bundle.js, FreeflightPlanCombobox and _onDepartureIdChanged): every
 * request that sets the departure takes an ID, a world location's through
 * setFreeflightDeparture, or a stand's, runway's, helipad's, or custom
 * departure type's within it; a world location reads as uID, iCAO, title, dms,
 * isCustom, and airportInfos, with no latitude or longitude; a location with
 * isCustom is shown by its dms; and the departure's dropdown ends with
 * airportInfos.customDepartureTypes. A spot clicked on the map comes from the
 * sim's own map code, and its buttons reach the page as events it triggers
 * (read in fs-base-ui-pages, Pages/WorldMapLocationInfos/WorldMapLocationInfos.js,
 * UpdateButtons). So this probe:
 *   1. logs every Coherent.trigger, engine.trigger, and engine.call in mainUi and
 *      the atlas page while you click a spot and make it your departure, and
 *      every change of the departure, its custom type, and its dropdown's list;
 *   2. reads the spot's world location in full, and KSEA's custom departure types;
 *   3. tries to make a spot 300m north of yours: the spot's ID set again, IDs
 *      near it, guessed store requests with coordinates, and the airport search
 *      with coordinates as its text; then puts your spot back as the departure;
 *   4. once you've pressed Fly and Ready to fly, reads where the aircraft stands,
 *      on the ground or not, its engines, and the camera, against your spot.
 * The wrappers in step 1 only log and pass each call on, and come off at the end,
 * after 5 minutes on their own, or with window.DUALINPUT_P42_RESTORE() in either
 * document.
 *
 * Page Down starts a step, Page Up skips it, and the probe says each step aloud.
 */

import fs from "node:fs"

import { startBeeper, startKeys, startSpeaker } from "../../tools/guide.mjs"
import { Inspector, listPages } from "../../tools/inspector.mjs"
import { repoRelative, resultFile, stamp } from "../../tools/results.mjs"

const DEPARTURE = "game/currentFlight/gameFlight/departure"
const NORTH_DEG = 300 / 111_320
const when = stamp()
const lines = []
const note = (...texts) => { for (const t of texts) { lines.push(t); console.log(t) } }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const json = (v) => JSON.stringify(v)

// ---------------------------------------------------------------- in the documents

// ES2017, for Coherent GT. The wrappers log and always call the original, so a
// failure in the log never stops the menu.
const INSTALL = `(function () {
  var p = window.DUALINPUT_P42;
  if (p) return "installed already";
  p = window.DUALINPUT_P42 = { log: [], slots: {}, originals: [] };
  p.get = function (path) {
    var l = window._globalDataLoader;
    if (!l) return { state: "no store" };
    var d = l.getData(path);
    try { return { state: d ? "ok" : "no data", value: d ? JSON.parse(JSON.stringify(d.value)) : null }; }
    catch (e) { return { state: "unreadable", error: String(e) }; }
  };
  p.call = function (key, name, args) {
    p.slots[key] = { state: "pending" };
    try {
      engine.call.apply(engine, [name].concat(args)).then(
        function (v) { var c; try { c = JSON.parse(JSON.stringify(v === undefined ? null : v)); } catch (e) { c = String(v); } p.slots[key] = { state: "resolved", value: c }; },
        function (e) { p.slots[key] = { state: "rejected", error: String(e) }; });
    } catch (e) { p.slots[key] = { state: "threw", error: String(e) }; }
    return "started";
  };
  var wrap = function (owner, ownerName, method) {
    if (!owner || typeof owner[method] !== "function") return;
    var original = owner[method];
    p.originals.push([owner, method, original]);
    owner[method] = function () {
      try {
        var args = [];
        for (var i = 0; i < arguments.length; i++) { var a = arguments[i]; args.push(typeof a === "function" ? "fn" : a); }
        var text = JSON.stringify(args);
        if (text.indexOf("EVENT_FROM_VIEW_LISTENER") < 0 && p.log.length < 2000) p.log.push(Date.now() + " " + ownerName + "." + method + " " + text.slice(0, 400));
      } catch (e) {}
      return original.apply(this, arguments);
    };
  };
  if (typeof Coherent !== "undefined") wrap(Coherent, "Coherent", "trigger");
  if (typeof engine !== "undefined") { wrap(engine, "engine", "trigger"); wrap(engine, "engine", "call"); }
  p.restore = function () {
    while (p.originals.length) { var o = p.originals.pop(); try { o[0][o[1]] = o[2]; } catch (e) {} }
    clearTimeout(p.deadman);
    return "restored";
  };
  window.DUALINPUT_P42_RESTORE = p.restore;
  p.deadman = setTimeout(p.restore, 5 * 60 * 1000);
  return { title: document.title, engine: typeof engine, Coherent: typeof Coherent, store: typeof window._globalDataLoader, wrapped: p.originals.length };
})()`

const CLEAN = `(function () {
  var p = window.DUALINPUT_P42;
  if (!p) return "nothing";
  p.restore();
  window.DUALINPUT_P42 = undefined;
  return "cleaned";
})()`

// ---------------------------------------------------------------- reading the departure

async function departure(menu) {
  return (await menu.evaluate(`window.DUALINPUT_P42.get(${json(DEPARTURE)})`)).value
}

function brief(dep) {
  if (!dep) return "unset"
  const wl = dep.worldLocation ?? {}
  const types = (wl.airportInfos?.customDepartureTypes ?? []).map((t) => `${t.ID}:${t.name}`)
  return `id ${dep.id}, ${wl.isCustom ? `custom spot ${wl.dms}` : `${wl.iCAO || wl.title || "?"}`}, customType ${dep.customType}, taxi ${dep.taxiIndex}, runway ${dep.runwayIndex}, custom types [${types.join(", ")}]`
}

/**
 * The dms the world map shows a custom spot by, in decimal degrees, or null when its form isn't one
 * we read: degrees, minutes, and seconds, degrees and minutes, or degrees alone, with each
 * hemisphere's letter before or after its numbers.
 */
function degrees(dms) {
  const tokens = String(dms ?? "").match(/[NSEW]|\d+(?:\.\d+)?/g) ?? []
  const numbers = tokens.filter((t) => !/[NSEW]/.test(t)).map(Number)
  const letters = tokens.filter((t) => /[NSEW]/.test(t))
  if (numbers.length % 2 !== 0 || numbers.length < 2 || numbers.length > 6) return null
  const per = numbers.length / 2
  const value = (ns) => ns.reduce((sum, n, i) => sum + n / 60 ** i, 0)
  const lat = value(numbers.slice(0, per)) * (letters.includes("S") ? -1 : 1)
  const lon = value(numbers.slice(per)) * (letters.includes("W") ? -1 : 1)
  return { lat, lon }
}

/** A dms for `to`, written as degrees, minutes, and seconds with each hemisphere's letter first. */
function dmsOf(to) {
  const one = (v, pos, neg) => {
    const a = Math.abs(v)
    const d = Math.floor(a)
    const m = Math.floor((a - d) * 60)
    const s = ((a - d) * 60 - m) * 60
    return `${v < 0 ? neg : pos}${d}°${m}'${s.toFixed(2)}"`
  }
  return `${one(to.lat, "N", "S")} ${one(to.lon, "E", "W")}`
}

async function callAndRead(menu, key, path, arg) {
  await menu.evaluate(`window.DUALINPUT_P42.call(${json(key)}, "requestData", ${json([path, arg])})`)
  let slot = { state: "pending" }
  for (let i = 0; i < 15 && slot.state === "pending"; i++) {
    await sleep(100)
    slot = await menu.evaluate(`window.DUALINPUT_P42.slots[${json(key)}]`)
  }
  await sleep(300)
  const atPath = await menu.evaluate(`window.DUALINPUT_P42.get(${json(path)})`)
  const atArg = await menu.evaluate(`window.DUALINPUT_P42.get(${json(`${path}/${arg}`)})`)
  return { slot, atPath, atArg }
}

const shortJson = (v, n = 300) => { const s = json(v); return s && s.length > n ? `${s.slice(0, n)}…` : s }

// ---------------------------------------------------------------- the steps

async function main() {
  const pages = await listPages()
  const menuPage = pages.find((p) => /mainUi/i.test(String(p.title)))
  const atlasPage = pages.find((p) => String(p.title) === "atlas")
  if (!menuPage) throw new Error(`need mainUi; have: ${pages.map((p) => p.title || p.url).join(" | ")}`)
  const keys = await startKeys()
  const beep = startBeeper()
  const say = startSpeaker()
  const ask = async (text) => {
    note("", `>>> ${text} (Page Down when done, Page Up to skip)`)
    say(text)
    beep(880, 120)
    const k = await keys.next()
    return k.key === "START"
  }

  const menu = new Inspector(menuPage.id)
  await menu.open()
  const atlas = atlasPage ? new Inspector(atlasPage.id) : null
  if (atlas) await atlas.open()
  try {
    note(`p42-world-map-spot, ${new Date().toISOString()}`, "")
    note(`mainUi: ${json(await menu.evaluate(INSTALL))}`)
    if (atlas) note(`atlas: ${json(await atlas.evaluate(INSTALL))}`)
    const before = await departure(menu)
    note(`The departure before: ${brief(before)}`)

    // 1. You click a spot and make it the departure, while the probe logs.
    let watching = true
    let last = brief(before)
    const changes = (async () => {
      while (watching) {
        const now = brief(await departure(menu).catch(() => null))
        if (now !== last) { note(`  departure: ${now}`); last = now }
        await sleep(200)
      }
    })()
    const clicked = await ask("Click an empty spot on the ground near an airport, and make it your departure. If a list offers how to start there, pick the ground one.")
    watching = false
    await changes
    for (const [label, insp] of [["mainUi", menu], ["atlas", atlas]]) {
      if (!insp) continue
      const log = await insp.evaluate("window.DUALINPUT_P42.log")
      // The wrappers come off now, since only this step needs them.
      await insp.evaluate("window.DUALINPUT_P42.restore()")
      note("", `${label}'s calls while you set the spot (${log.length}):`, ...log.map((l) => `  ${l}`))
    }
    const spot = await departure(menu)
    const wl = spot?.worldLocation
    if (!clicked || !wl?.isCustom) {
      note("", `The departure isn't a custom spot (${brief(spot)}), so the probe stops here.`)
      return
    }

    // 2. The spot in full, as the store holds it, and KSEA's custom types.
    note("", "The spot:", `  departure: ${json({ ...spot, worldLocation: undefined })}`, `  world location: ${json(wl)}`)
    const byId = await callAndRead(menu, "byId", "game/worldmap/worldLocations/fromUnicID", String(wl.uID))
    note(`  fromUnicID(${wl.uID}): ${byId.slot.state}; at the path ${shortJson(byId.atPath, 800)}; at path/ID ${shortJson(byId.atArg, 800)}`)
    note(`  selectedWorldLocation: ${shortJson(await menu.evaluate(`window.DUALINPUT_P42.get("game/worldmap/worldLocations/selectedWorldLocation")`), 400)}`)
    const at = degrees(wl.dms)
    note(`  its dms ${json(wl.dms)} reads as ${at ? `${at.lat.toFixed(6)}, ${at.lon.toFixed(6)}` : "a form this probe can't read"}`)

    const ksea = await callAndRead(menu, "ksea", "game/worldmap/worldLocations/fromICAO", "KSEA")
    const kseaLoc = ksea.atArg.value ?? ksea.slot.value
    if (kseaLoc?.uID !== undefined) {
      const set = await callAndRead(menu, "ksea-set", "game/currentFlight/setFreeflightDeparture", String(kseaLoc.uID))
      await sleep(1500)
      const dep = await departure(menu)
      note("", `KSEA as the departure (${set.slot.state}): ${brief(dep)}`)
      note(`  KSEA's custom departure types: ${json(dep?.worldLocation?.airportInfos?.customDepartureTypes)}`)
    } else note("", `KSEA's world location didn't come back: ${shortJson(ksea, 400)}`)

    // 3. Making a spot 300m north of yours.
    note("", "Making a spot 300m north:")
    const target = at && { lat: at.lat + NORTH_DEG, lon: at.lon }
    const again = await callAndRead(menu, "again", "game/currentFlight/setFreeflightDeparture", String(wl.uID))
    await sleep(1000)
    note(`  your spot's ID set again (${again.slot.state}): ${brief(await departure(menu))}`)
    for (const delta of [1, -1]) {
      const id = String(Number(wl.uID) + delta)
      const near = await callAndRead(menu, `near${delta}`, "game/worldmap/worldLocations/fromUnicID", id)
      note(`  fromUnicID(${id}): ${near.slot.state}; ${shortJson(near.atArg.value)}`)
    }
    if (target) {
      const decimal = `${target.lat.toFixed(7)},${target.lon.toFixed(7)}`
      const spaced = `${target.lat.toFixed(7)} ${target.lon.toFixed(7)}`
      note(`  the target: ${decimal}, ${dmsOf(target)}`)
      const args = [decimal, dmsOf(target), json({ lat: target.lat, lon: target.lon })]
      const paths = [
        "game/worldmap/worldLocations/fromLatLon",
        "game/worldmap/worldLocations/fromLatLong",
        "game/worldmap/worldLocations/fromLLA",
        "game/worldmap/worldLocations/fromDMS",
        "game/worldmap/worldLocations/fromCoordinates",
        "game/worldmap/worldLocations/fromPosition",
        "game/worldmap/worldLocations/createCustom",
        "game/currentFlight/setFreeflightDepartureFromLLA",
        "game/currentFlight/setFreeflightDepartureLLA",
        "game/currentFlight/setCustomDeparture",
        "game/currentFlight/setDeparturePosition",
        "game/currentFlight/setFreeflightDeparture",
      ]
      const startDms = (await departure(menu))?.worldLocation?.dms
      for (const path of paths) {
        for (const [i, arg] of args.entries()) {
          const r = await callAndRead(menu, `${path}-${i}`, path, arg)
          const dep = await departure(menu)
          const moved = dep?.worldLocation?.dms !== startDms
          const got = r.atArg.value ?? r.atPath.value
          const answer = r.slot.state === "rejected" || r.slot.state === "threw" ? `${r.slot.state}: ${r.slot.error}` : r.slot.state
          if (moved || got || r.slot.state === "resolved") note(`  ${path} ${json(arg)}: ${answer}${got ? `; ${shortJson(got)}` : ""}${moved ? `; the departure is now ${brief(dep)}` : ""}`)
          else note(`  ${path} ${json(arg)}: ${answer}`)
          if (moved) await callAndRead(menu, `back-${path}-${i}`, "game/currentFlight/setFreeflightDeparture", String(wl.uID))
        }
      }
      // The airport search, with coordinates as its text.
      await menu.evaluate(`(function () {
        var p = window.DUALINPUT_P42; p.results = [];
        p.searchHandle = engine.on("EVENT_FROM_VIEW_LISTENER", function (name, ev, uid, list) { if (ev === "ResultsUpdated" && uid === "DUALINPUT_P42") p.results.push(list); });
        return "listening";
      })()`)
      for (const text of [decimal, spaced, String(wl.dms)]) {
        await menu.evaluate("window.DUALINPUT_P42.results.length = 0")
        await menu.evaluate(`engine.trigger("EVENT_TO_VIEW_LISTENER", "JS_LISTENER_AIRPORT_SEARCH", "AIRPORT_INPUT_TEXT", "DUALINPUT_P42", ${json(text)}, "ON_DEPARTURE_AIRPORT_SELECTED")`)
        await sleep(2500)
        const r = await menu.evaluate("window.DUALINPUT_P42.results")
        const list = r?.[r.length - 1]
        note(`  the airport search for ${json(text)}: ${list ? `${list.length} results, the first ${shortJson(list.slice(0, 3), 500)}` : "no answer in 2.5s"}`)
      }
      await menu.evaluate("(function () { var p = window.DUALINPUT_P42; try { p.searchHandle.clear(); } catch (e) {} return 'off'; })()")
    }
    const back = await callAndRead(menu, "back", "game/currentFlight/setFreeflightDeparture", String(wl.uID))
    await sleep(1000)
    const ready = await departure(menu)
    const restored = ready?.worldLocation?.isCustom && ready.worldLocation.dms === wl.dms
    note("", `Your spot back as the departure (${back.slot.state}): ${brief(ready)}`)

    // 4. The flight from the spot.
    const flew = await ask(restored
      ? "Your spot is the departure again. Press Page Down, then Fly, then Ready to fly. Watch where you appear, whether you're walking outside, and whether the engine runs."
      : "The probe couldn't put your spot back. Make it your departure again, press Page Down, then Fly, then Ready to fly. Watch where you appear, whether you're walking outside, and whether the engine runs.")
    if (!flew) return
    const read = async () => {
      for (const page of (await listPages()).filter((p) => /^VCockpit/i.test(p.title))) {
        const insp = new Inspector(page.id)
        try {
          await insp.open()
          return await insp.evaluate(`(function () {
            var v = function (n, u) { return SimVar.GetSimVarValue(n, u); };
            return { lat: v("PLANE LATITUDE", "degrees"), lon: v("PLANE LONGITUDE", "degrees"), altFt: v("PLANE ALTITUDE", "feet"), aglFt: v("PLANE ALT ABOVE GROUND", "feet"),
              onGround: v("SIM ON GROUND", "bool"), headingTrue: v("PLANE HEADING DEGREES TRUE", "degrees"), combustion1: v("GENERAL ENG COMBUSTION:1", "bool"), rpm1: v("GENERAL ENG RPM:1", "rpm"), camera: v("CAMERA STATE", "number") };
          })()`)
        } catch { /* a panel without SimVar */ } finally { insp.close() }
      }
      return null
    }
    let first = null
    for (let i = 0; i < 600 && !first; i++) { first = await read().catch(() => null); if (!first) await sleep(1000) }
    if (!first) { note("", "No cockpit panel answered in 10 minutes."); return }
    const off = (r) => at ? `${(Math.hypot((r.lat - at.lat) * 111_320, (r.lon - at.lon) * 111_320 * Math.cos(at.lat * Math.PI / 180))).toFixed(1)}m from the spot` : "the spot unread"
    note("", `The first read in the flight: ${json(first)}, ${off(first)}`)
    beep(660, 120)
    await sleep(15_000)
    const later = await read()
    if (later) note(`15s later: ${json(later)}, ${off(later)}`)
    beep(990, 200)
    say("Done.")
  } finally {
    for (const insp of [menu, atlas]) { if (!insp) continue; try { await insp.evaluate(CLEAN) } catch { /* gone */ } insp.close() }
    const file = resultFile("interface", "p42-world-map-spot", "txt", when)
    fs.writeFileSync(file, lines.join("\n") + "\n")
    console.log(`saved ${repoRelative(file)}`)
    process.exit(0)
  }
}

main().catch((e) => { console.error(e.stack ?? String(e)); process.exit(1) })
