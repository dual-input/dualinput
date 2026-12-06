// Go to, which the EFB app labels Join, between bench cores in a session: the pilot flying's
// spot from their position, the ground, and their engines, Join from the world map through a fake
// menu script, Set up only with each ground start and Join now in the air through to Ready to fly,
// a step that fails, and each reason Join is unavailable (record/areas/session/02-units.md, "Go
// to" and "Cases for the bench"; record/areas/interface/decisions.md, "Join takes a joiner from the
// world map into the PF's flight, or only sets it up").

import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"

import type { GoToSlice } from "../../../src/engines/messages/ts/go-to/GoToSlice.ts"
import type { Unavailable } from "../../../src/engines/messages/ts/go-to/Unavailable.ts"
import type { SessionSlice } from "../../../src/engines/messages/ts/session/SessionSlice.ts"
import type { WorldMapRequest } from "../../../src/engines/messages/ts/sim/WorldMapRequest.ts"
import { BenchRun, type Core } from "../cores.ts"
import { BARON, load, PA24, toMenu } from "../flights.ts"
import { app, BenchNetwork, host, join } from "../network.ts"
import { FakeApp, FakeMenuScript } from "../pages.ts"

/** A stand at KSEA, in degrees, where James parks. */
const STAND = { lat: 47.444_871, lon: -122.301_528 }

type Pilot = { core: Core; app: FakeApp; name: string }

async function pilot(run: BenchRun, net: BenchNetwork, name: string): Promise<Pilot> {
  const core = await run.core(name, net.core())
  core.act({ act: "watch", process: run.stub().id })
  await core.hear("stage Starting aircraft none")
  const desktop = await app(core)
  return { core, app: desktop, name }
}

/** Puts the pilot's aircraft at `at`, which the core reads within its 5s. */
function park(p: Pilot, at: { lat: number; lon: number }): void {
  p.core.act({ act: "set", numbers: [["A:PLANE LATITUDE", at.lat], ["A:PLANE LONGITUDE", at.lon]], texts: [] })
}

/** The spot request a Join made, from the menu script's `from`th request on. */
function spotAsked(menu: FakeMenuScript, from: number): WorldMapRequest | undefined {
  return menu.requests.slice(from).find((r) => r.do === "departure-spot")
}

/** The joiner's fake menu script, at the world map, with the Baron 58P in its aircraft list. */
function worldMap(t: TestContext, p: Pilot): FakeMenuScript {
  const menu = new FakeMenuScript(p.core, "world-map", [BARON])
  t.after(() => menu.close())
  menu.client.watch("go-to", () => {})
  return menu
}

function goTo(menu: FakeMenuScript): GoToSlice | undefined {
  return menu.slice("go-to") as GoToSlice | undefined
}

async function joinIs(menu: FakeMenuScript, wanted: "ready" | "hidden" | Unavailable, what: string): Promise<void> {
  await menu.until(() => {
    const join = goTo(menu)?.join
    return join?.as === wanted || (join?.as === "unavailable" && join.why === wanted)
  }, `Join ${wanted}: ${what}, with ${JSON.stringify(goTo(menu))}`)
}

async function until(p: Pilot, ok: (s: SessionSlice) => boolean, what: string): Promise<void> {
  await p.app.until(() => {
    const s = p.app.slice<SessionSlice>("session")
    return s !== undefined && ok(s)
  }, `${p.name}: ${what}`, 15_000)
}

/** The requests a Join made, from the menu script's `from`th on, leaving out the aircraft list's checks, which come as the page or the aircraft changes. */
function steps(menu: FakeMenuScript, from: number): WorldMapRequest["do"][] {
  return menu.requests
    .slice(from)
    .map((r) => r.do)
    .filter((d) => d !== "find-aircraft")
}

/** Sends Join, and waits until it has said something new. */
async function joinAs(p: Pilot, menu: FakeMenuScript, now: boolean): Promise<NonNullable<GoToSlice["said"]>> {
  const before = goTo(menu)?.said?.n ?? 0
  await p.app.ok("go-to.join", { now })
  await menu.until(() => (goTo(menu)?.said?.n ?? 0) > before, "Join saying how it went")
  return goTo(menu)!.said!
}

test("Join from the world map: Set up only at the pilot flying's spot with each ground start, and Join now in the air through Ready to fly", { timeout: 300_000 }, async (t) => {
  const net = await BenchNetwork.start()
  t.after(() => net.stop())
  const run = new BenchRun("go-to", t)
  const a = await pilot(run, net, "James")
  const b = await pilot(run, net, "Adam")
  const menu = worldMap(t, b)
  await b.core.hear(/^stage Menu /)
  const code = await host(a.core, a.name)
  await join(b.core, code, b.name)
  for (const p of [a, b]) await until(p, (s) => s.members.length === 2, "both members")

  park(a, STAND)
  await load(a.core, BARON)
  await menu.until(() => goTo(menu)?.spot?.lat === STAND.lat, "Adam seeing James's spot")
  assert.deepEqual(goTo(menu)!.spot, { ...STAND, on_ground: true, engines: false, livery: "N515MR" })
  await joinIs(menu, "ready", "James parked")
  assert.ok(menu.requests.some((r) => r.do === "find-aircraft" && r.folder === BARON.path), "the aircraft list asked for James's aircraft")

  // Set up only: the aircraft, the livery, then the spot shut down, and no flight.
  let from = menu.requests.length
  const started = performance.now()
  let said = await joinAs(b, menu, false)
  console.log(`budget: Set up only took ${(performance.now() - started).toFixed(0)}ms from the command to its last answer, on a fake menu script that answers at once; Go to's 5s is measured in the sim`)
  assert.deepEqual(said.outcome, { as: "set-up" })
  assert.deepEqual(steps(menu, from), ["aircraft", "livery", "departure-spot"])
  assert.deepEqual(spotAsked(menu, from), { do: "departure-spot", ...STAND, start: "shut-down" })
  assert.deepEqual(menu.requests.find((r) => r.do === "livery"), { do: "livery", name: "N515MR", title: "Baron 58P" })
  await joinIs(menu, "ready", "after Set up only")

  // James starts his engines: the spot starts ready for takeoff.
  a.core.act({ act: "set", numbers: [["A:NUMBER OF ENGINES", 2], ["A:GENERAL ENG COMBUSTION:2", 1]], texts: [] })
  await menu.until(() => goTo(menu)?.spot?.engines === true, "Adam seeing James's engines running")
  from = menu.requests.length
  said = await joinAs(b, menu, false)
  assert.deepEqual(spotAsked(menu, from), { do: "departure-spot", ...STAND, start: "ready-for-takeoff" })

  // James takes off and flies on: the spot follows within the core's 5s, and Join now starts
  // Adam airborne there, then presses Ready to fly. The launch's answer comes after the load has
  // reached Ready to fly, as SimConnect's signals and the menu script's socket can bring them in
  // either order.
  const climbing = { lat: STAND.lat + 0.01, lon: STAND.lon }
  park(a, climbing)
  a.core.act({ act: "set", numbers: [["A:SIM ON GROUND", 0]], texts: [] })
  await menu.until(() => goTo(menu)?.spot?.on_ground === false, "Adam seeing James in the air", 10_000)
  assert.equal(goTo(menu)!.spot!.lat, climbing.lat)
  menu.late = { "launch-flight": 300 }
  from = menu.requests.length
  said = await joinAs(b, menu, true)
  assert.deepEqual(said.outcome, { as: "set-up" })
  assert.equal(said.now, true)
  await until(b, (s) => s.members.find((m) => m.pilot === s.me)?.in_flight === true, "Adam in the flight")
  assert.deepEqual(steps(menu, from), ["aircraft", "livery", "departure-spot", "launch-flight", "ready-to-fly"])
  assert.deepEqual(spotAsked(menu, from), { do: "departure-spot", ...climbing, start: "airborne" })
  await joinIs(menu, "hidden", "once Adam is in the flight")
})

test("Join says why it's unavailable, and which step failed", { timeout: 300_000 }, async (t) => {
  const net = await BenchNetwork.start()
  t.after(() => net.stop())
  const run = new BenchRun("go-to-unavailable", t)
  const a = await pilot(run, net, "James")
  const b = await pilot(run, net, "Adam")
  let menu = worldMap(t, b)
  await b.core.hear(/^stage Menu /)
  const code = await host(a.core, a.name)
  await join(b.core, code, b.name)
  for (const p of [a, b]) await until(p, (s) => s.members.length === 2, "both members")

  // Adam's aircraft list lacks the Baron from the start, which Join says once James is in a flight.
  menu.aircraft = []
  await joinIs(menu, "no-flight", "before James loads a flight")
  park(a, STAND)
  await load(a.core, BARON)
  await joinIs(menu, "no-aircraft", "Adam lacks the Baron")
  // Adam installs it, and the world map asks again on his next visit.
  menu.aircraft = [BARON]
  menu.show("main")
  menu.show("world-map")
  await joinIs(menu, "ready", "Adam has the Baron")

  // The spot fails: Join stops there and says so.
  menu.answer = (r) => (r.do === "departure-spot" ? { as: "failed", why: "the bench's search found nothing" } : undefined)
  const from = menu.requests.length
  const said = await joinAs(b, menu, true)
  assert.deepEqual(said.outcome, { as: "failed", step: "spot" })
  assert.deepEqual(steps(menu, from), ["aircraft", "livery", "departure-spot"])
  await joinIs(menu, "ready", "after the failure")

  // Adam in a flight in another aircraft, then back at the world map with no menu script.
  menu.answer = () => undefined
  await load(b.core, PA24, { title: "PA-24" })
  await joinIs(menu, "other-aircraft", "Adam in the PA-24")
  await toMenu(b.core)
  await joinIs(menu, "ready", "Adam back at the world map")
  menu.close()
  const watcher = await FakeApp.open(b.core, ["go-to"])
  t.after(() => watcher.close())
  await watcher.until(() => {
    const join = watcher.slice<GoToSlice>("go-to")?.join
    return join?.as === "unavailable" && join.why === "no-script"
  }, "Join without the menu script")
  menu = worldMap(t, b)
  await joinIs(menu, "ready", "the menu script back")
})