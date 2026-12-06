// The world map's requests, which the menu script makes in the sim's menu document, mainUi, as the
// world map's own code makes them: the departure search's view listener events, and the store's
// requests through `engine.call("requestData", path, arg)`, with its lists read through
// `requestArrayElements` (record/areas/interface/log.md, 2026-10-05, 2026-10-06, and 2026-12-06,
// which p07, p08, p10, p42, and p43 measured; record/areas/session/02-units.md, "The menu script").
// Each request answers once the store reads back what it set, or says why not, and decides nothing
// beyond which list entry matches.
//
// Each awaited value goes into a const before anything else reads it. Coherent GT rejects
// `if (!await x)` as a syntax error, which takes out the whole menu script, and esbuild drops the
// parentheses that `!(await x)` is written with (measured on MSFS 2024, 2026-11-17, in mainUi's
// console: "SyntaxError: Unexpected identifier 'request'. Expected ')' to end an 'if' condition.").

import type { DepartureStart } from "../../engines/messages/ts/sim/DepartureStart.ts"
import type { WorldMapOutcome } from "../../engines/messages/ts/sim/WorldMapOutcome.ts"
import type { WorldMapRequest } from "../../engines/messages/ts/sim/WorldMapRequest.ts"

/** The menu document's bridge to the sim and its store, which the world map's own code uses. */
declare const engine: {
  call(name: string, ...args: unknown[]): Promise<unknown>
  trigger(name: string, ...args: unknown[]): void
  on(name: string, f: (...args: never[]) => void): unknown
}

declare global {
  interface Window {
    _globalDataLoader?: { getData(path: string): { value: unknown } | undefined }
  }
}

declare function RegisterViewListener(name: string): unknown

/** An entry of `game/aircraft/aircraftList`, by the fields the menu script reads (p08's keys). */
export type ListedAircraft = { aircraftId: number; variationIndex: number; variation?: string; thumbnailPath?: string; isUsable?: boolean }

const DONE: WorldMapOutcome = { as: "done" }
const NO_MATCH: WorldMapOutcome = { as: "no-match" }
const failed = (why: string): WorldMapOutcome => ({ as: "failed", why })

/** Under this identifier the departure search's results come back to us, rather than to the world map's own search box. */
const SEARCH_UID = "DUALINPUT_MENU_SEARCH"

/** How long the departure search waits for its results, in milliseconds, past p43's 129ms for a spot and p07's 553ms for an airport. */
const SEARCH_MS = 4000
/** How long each step waits for the store to read back what it set, in milliseconds, past p43's 248ms for a spot and p08's 1s for an aircraft. */
const READ_BACK_MS = 5000
/** How long Ready to fly waits for its button, which came 0.6s before p10 pressed it, after a load whose end the core already waited for. */
const READY_MS = 20_000
/** The most aircraft or liveries read from a list: p08's list held 138 aircraft, and its A220 12 liveries. */
const MOST = 1000

/** A result of the departure search, by the fields the menu script reads: a spot's comes with its coordinates in degrees and minutes. */
export type Hit = { __Type?: string; index: number; database: number | string; DMS_lat?: string; DMS_long?: string }

/**
 * The search's text for a spot. The search answers decimal degrees written `lat,lon` with one result of type
 * `SearchResultData_LLA`, and coordinates in degrees, minutes, and seconds with none (measured on MSFS 2024,
 * 2026-12-06, record/areas/interface/log.md, "The world map's search takes coordinates"). Seven decimals is about a
 * centimeter, finer than the 32-bit float the world map keeps a spot in.
 */
export function spotText(lat: number, lon: number): string {
  return `${lat.toFixed(7)},${lon.toFixed(7)}`
}

/** The search's result for a spot, among `results`. */
export function spotHit(results: Hit[]): Hit | undefined {
  return results.find((hit) => hit.__Type === "SearchResultData_LLA")
}

/**
 * Each start's ID in a spot's list of starts, `customDepartureTypes`: 0 "Airborne - 1500 Feet", 1 "On ground - Shut
 * down", and 2 "On ground - Ready for takeoff" (measured on MSFS 2024, 2026-12-06, record/areas/interface/log.md, "The
 * world map's search takes coordinates"). By ID, since the names are the sim's words in the pilot's language.
 */
export const STARTS: Record<DepartureStart, number> = { airborne: 0, "shut-down": 1, "ready-for-takeoff": 2 }

/** An entry of a spot's list of starts, by the field the menu script reads. */
export type ListedStart = { ID: number }

/** The `SimObjects\Airplanes\` folder in an aircraft's thumbnail's path, such as `inibuilds-a380` (p08's entries), or undefined. */
export function folderOf(thumbnailPath: string | undefined): string | undefined {
  const found = /\/SimObjects\/Airplanes\/([^/]+)\//i.exec(thumbnailPath ?? "")
  return found ? found[1] : undefined
}

/**
 * The aircraft list's entry for the aircraft in `folder`: the one whose variation is `title`,
 * `A:TITLE`, or else the folder's first. p08's A380 had an entry for each preset, whose variation was
 * its `A:TITLE`, while the Baron 58P's folder held one entry, whose variation was its selected
 * livery's (measured on MSFS 2024, 2026-11-17, record/areas/session/log.md). That `isUsable`
 * marks an aircraft a pilot owns is unverified.
 */
export function aircraftFor(list: ListedAircraft[], folder: string, title: string | null): ListedAircraft | undefined {
  const inFolder = list.filter((entry) => entry.isUsable !== false && folderOf(entry.thumbnailPath)?.toLowerCase() === folder.toLowerCase())
  const wanted = title?.toLowerCase()
  return inFolder.find((entry) => wanted !== undefined && entry.variation?.toLowerCase() === wanted) ?? inFolder[0]
}

/** An entry of `game/aircraft/configurator/liveries`, by the fields the menu script reads. */
export type ListedLivery = { id: string; title?: string }

/**
 * The livery list's entry for the pilot flying's livery: the one whose title is their `A:LIVERY NAME`, or, for an
 * aircraft that leaves it empty, the one whose title ends their `A:TITLE`. The Baron 58P read no `A:LIVERY NAME`,
 * and its liveries' titles, such as `N515MR`, end its `A:TITLE`, `Black Square Baron 58P Professional N515MR`
 * (measured on MSFS 2024, 2026-11-17, record/areas/session/log.md).
 */
export function liveryFor(list: ListedLivery[], livery: string | null, title: string): ListedLivery | undefined {
  const named = (entry: ListedLivery) => (entry.title ?? "").toLowerCase()
  if (livery) return list.find((entry) => named(entry) === livery.toLowerCase())
  const full = title.toLowerCase()
  return list.find((entry) => named(entry) !== "" && full.endsWith(` ${named(entry)}`))
}

function get<T>(path: string): T | null {
  const data = window._globalDataLoader?.getData(path)
  // A plain copy, since the store's value is the engine's own object.
  return data ? (JSON.parse(JSON.stringify(data.value)) as T) : null
}

function until<T>(test: () => T | null | undefined, ms: number, every = 150): Promise<T | null> {
  const started = Date.now()
  return new Promise((resolve) => {
    const look = () => {
      const found = test()
      if (found) resolve(found)
      else if (Date.now() - started > ms) resolve(null)
      else setTimeout(look, every)
    }
    look()
  })
}

/**
 * How long a call into the store may take before its step fails, in milliseconds, so every request answers and Join
 * never waits for good: every call p07, p08, and p10 made settled, and whether one can hang is unverified.
 */
const CALL_MS = 10_000

function call(name: string, ...args: unknown[]): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`the store's ${name} didn't answer in ${CALL_MS / 1000}s`)), CALL_MS)
    engine.call(name, ...args).then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

/** A store request, which answers whether the engine took it. */
async function request(path: string, arg: string): Promise<boolean> {
  try {
    await call("requestData", path, arg)
    return true
  } catch (error) {
    console.error(`Dual Input: the menu script's ${path} was refused: ${error}`)
    return false
  }
}

async function readList<T>(path: string): Promise<T[]> {
  const length = await call("requestArrayElements", path, 0, MOST)
  const n = typeof length === "number" ? Math.min(length, MOST) : 0
  const list: T[] = []
  for (let i = 0; i < n; i++) {
    const entry = get<T>(`${path}/${i}`)
    if (entry) list.push(entry)
  }
  return list
}

type Departure = {
  customType?: number
  worldLocation?: { isCustom?: boolean; dms?: string; airportInfos?: { customDepartureTypes?: ListedStart[] } }
}

function departure(): Departure | null {
  return get<Departure>("game/currentFlight/gameFlight/departure")
}

/**
 * Whether the departure `at` is the spot the search result `hit` names, with its list of starts. The world map shows a
 * spot by its coordinates, the result's `DMS_lat` and `DMS_long` joined by a comma (measured on MSFS 2024, 2026-12-06,
 * record/areas/interface/log.md, "The world map's search takes coordinates").
 */
export function isSpot(at: Departure | null, hit: Hit): boolean {
  const place = at?.worldLocation
  if (!place?.isCustom || (place.airportInfos?.customDepartureTypes ?? []).length === 0) return false
  return !!hit.DMS_lat && !!hit.DMS_long && place.dms === `${hit.DMS_lat}, ${hit.DMS_long}`
}

/** The departure search's results, which come back on either of two events (p07). */
const results: Hit[][] = []
let listening = false
function listen(): void {
  if (listening) return
  listening = true
  const heard = (uid: string, list: Hit[]) => {
    if (uid === SEARCH_UID) results.push(list)
  }
  engine.on("ResultsUpdated", heard)
  engine.on("EVENT_FROM_VIEW_LISTENER", (_name: string, event: string, uid: string, list: Hit[]) => {
    if (event === "ResultsUpdated") heard(uid, list)
  })
}

function search(text: string): Promise<Hit | null> {
  results.length = 0
  engine.trigger("EVENT_TO_VIEW_LISTENER", "JS_LISTENER_AIRPORT_SEARCH", "AIRPORT_INPUT_TEXT", SEARCH_UID, text, "ON_DEPARTURE_AIRPORT_SELECTED")
  return until(() => spotHit(results[results.length - 1] ?? []), SEARCH_MS)
}

/**
 * Selects the spot at `lat` and `lon` as the departure, through the search the world map's own search box makes, then
 * its start. The start goes second, since selecting a departure puts its start back to the world map's own, which
 * started the flight airborne (measured on MSFS 2024, 2026-12-06, record/areas/interface/log.md, "The world map's
 * search takes coordinates").
 */
async function spot(lat: number, lon: number, start: DepartureStart): Promise<WorldMapOutcome> {
  listen()
  const text = spotText(lat, lon)
  let hit = await search(text)
  // Once in p10 the search answered nothing, for a reason we didn't find, so it tries again with
  // the search's listener registered in this document, as the world map's own is.
  if (!hit && typeof RegisterViewListener === "function") {
    RegisterViewListener("JS_LISTENER_AIRPORT_SEARCH")
    hit = await until(() => null, 1000).then(() => search(text))
  }
  if (!hit) return failed(`the departure search found no spot at ${text}`)
  const found = hit
  // A departure that's the spot already, as after Set up only, isn't selected again: the read-back
  // would hold before the sim took the selection, which would then put back the start set below.
  let at = departure()
  if (!isSpot(at, found)) {
    engine.trigger("EVENT_TO_VIEW_LISTENER", "JS_LISTENER_AIRPORT_SEARCH", "ON_DEPARTURE_AIRPORT_SELECTED", found.index, found.database)
    const selected = await until(() => {
      const now = departure()
      return isSpot(now, found) ? now : null
    }, READ_BACK_MS)
    at = selected
  }
  if (!at) return failed(`the departure didn't become the spot at ${text}`)
  const id = STARTS[start]
  if (!(at.worldLocation?.airportInfos?.customDepartureTypes ?? []).some((entry) => entry.ID === id)) return NO_MATCH
  const took = await request("game/currentFlight/setCustomDepartureTypeIndex", String(id))
  if (!took) return failed("the store refused the start")
  const started = await until(() => (departure()?.customType === id ? true : null), READ_BACK_MS)
  return started ? DONE : failed(`the spot didn't take the start ${start}`)
}

async function findAircraft(folder: string, title: string | null): Promise<ListedAircraft | undefined> {
  await request("game/aircraft/updateAircraftList", "")
  const list = await readList<ListedAircraft>("game/aircraft/aircraftList")
  return aircraftFor(list, folder, title)
}

async function aircraft(folder: string, title: string | null): Promise<WorldMapOutcome> {
  const found = await findAircraft(folder, title)
  if (!found) return NO_MATCH
  const took = await request("game/aircraft/configurator/setAircraftForConfigurator", `${found.aircraftId}||${found.variationIndex}`)
  if (!took) return failed("the store refused the aircraft")
  const now = await until(() => {
    const current = get<ListedAircraft>("game/aircraft/currentAircraft")
    return current && current.aircraftId === found.aircraftId ? current : null
  }, READ_BACK_MS)
  return now ? DONE : failed("the world map didn't take the aircraft")
}

async function livery(name: string | null, title: string): Promise<WorldMapOutcome> {
  const list = await readList<ListedLivery>("game/aircraft/configurator/liveries")
  const found = liveryFor(list, name, title)
  if (!found) return NO_MATCH
  const took = await request("game/aircraft/configurator/saveVariationId", String(found.id))
  return took ? DONE : failed("the store refused the livery")
}

/** A visible element by the `name` the menu's components give it, as the menu's own code finds its buttons. */
function named(name: string): HTMLElement | null {
  const elements = document.querySelectorAll<HTMLElement>(`[name="${name}"]`)
  for (let i = 0; i < elements.length; i++) {
    const r = elements[i]!.getBoundingClientRect()
    if (r.width > 2 && r.height > 2 && r.bottom > 0 && r.right > 0) return elements[i]!
  }
  return null
}

type Exposing = HTMLElement & { getExposedChild?(name: string): HTMLElement | null }

/**
 * Ready to fly, by the names `Career_ConfirmationPage` exposes, the career page free flight
 * reuses, pressed with mouse events at its center on whatever is on top there, as p10 pressed it.
 */
async function ready(): Promise<WorldMapOutcome> {
  const button = await until(() => {
    const page = named("Career_ConfirmationPage") as Exposing | null
    return page && typeof page.getExposedChild === "function" ? page.getExposedChild("ReadyButton") : null
  }, READY_MS)
  if (!button) return failed("Ready to fly's button didn't come up")
  const r = button.getBoundingClientRect()
  const x = r.left + r.width / 2
  const y = r.top + r.height / 2
  const target = document.elementFromPoint(x, y) ?? button
  // The events as p10 made them, through `createEvent`, which the menu's document took.
  for (const type of ["mouseover", "mousedown", "mouseup", "click"]) {
    const event = document.createEvent("MouseEvents")
    event.initMouseEvent(type, true, true, window, 1, x, y, x, y, false, false, false, false, 0, null)
    target.dispatchEvent(event)
  }
  return DONE
}

/** Runs one request, answering a throw as its failure. */
export async function run(asked: WorldMapRequest): Promise<WorldMapOutcome> {
  try {
    switch (asked.do) {
      case "departure-spot":
        return await spot(asked.lat, asked.lon, asked.start)
      case "find-aircraft": {
        const found = await findAircraft(asked.folder, asked.title)
        return found ? DONE : NO_MATCH
      }
      case "aircraft":
        return await aircraft(asked.folder, asked.title)
      case "livery":
        return await livery(asked.name, asked.title)
      case "launch-flight": {
        const took = await request("game/currentFlight/launchFlight", "")
        return took ? DONE : failed("the store refused the flight's start")
      }
      case "ready-to-fly":
        return await ready()
    }
  } catch (error) {
    return failed(String(error))
  }
}
