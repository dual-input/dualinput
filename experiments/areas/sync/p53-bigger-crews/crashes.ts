// The probe: crashes one at a time and together, in crews of two, three, and five, to see whose next
// change a restarted core takes; and control passing to a pilot whose aircraft can't take the crew's state yet.

import { fakeMenuScript } from "../pages.ts"

const NAMES = ["James", "Adam", "Eve", "Rosa", "Sam"]
const say = (line: string) => console.log(`PROBE ${line}`)
const nameOf = (p: Pilot, id: string | null | undefined) => slice(p).members.find((m) => m.pilot === id)?.name ?? String(id)

async function crewOf(n: number, run: BenchRun, net: BenchNetwork): Promise<Pilot[]> {
  const ps: Pilot[] = []
  for (const name of NAMES.slice(0, n)) ps.push(await pilot(run, net, name))
  for (const p of ps) act(p, { act: "ready", on: true })
  const [a, ...others] = ps as [Pilot, ...Pilot[]]
  const code = await host(a.core, a.name)
  for (const [i, p] of others.entries()) {
    await join(p.core, code, p.name)
    for (const q of ps.slice(0, i + 2)) await until(q, (s) => s.members.length === i + 2, `${p.name} in`)
  }
  for (const p of ps) await load(p.core, BARON)
  for (const p of ps) await ready(p)
  for (const p of ps) await until(p, (s) => s.preflight.phase === "ended", "preflight's end")
  for (const p of others) await logged(p, "this machine's catch-up ended", 30_000)
  return ps
}

/** Crashes the pilots at `down` at once in a crew of `n`, brings them back, and has each pilot change a control in turn. */
async function crash(t: TestContext, n: number, down: number[]): Promise<void> {
  const net = await BenchNetwork.start()
  t.after(() => net.stop())
  const run = new BenchRun(`probe-crash-${n}-${down.join("")}`, t)
  const ps = await crewOf(n, run, net)
  // Every pilot has changed something before the crash, as in any flight.
  for (const [i, p] of ps.entries()) send(p, "held", `before${i}`, i + 1)
  await sleep(1_500)
  await Promise.all(down.map((i) => ps[i]!.core.kill()))
  const label = `${n} pilots, ${down.map((i) => NAMES[i]).join(" and ")} crashed`
  await Promise.all(
    down.map(async (i) => {
      const core = await run.core(NAMES[i]!, net.core())
      core.act({ act: "set", numbers: [["A:SIM ON GROUND", 0]], texts: [["A:TITLE", "Baron 58P"]] })
      core.act({ act: "play", signals: [{ after_ms: 0, signal: { signal: "aircraft-loaded", path: BARON.cfg } }] })
      await sleep(100)
      const menu = fakeMenuScript(core, "in-game")
      t.after(() => menu.close())
      core.act({ act: "watch", process: run.stub().id })
      ps[i] = { core, app: await app(core), name: NAMES[i]! }
      act(ps[i]!, { act: "ready", on: true })
    }),
  )
  for (const p of ps) await until(p, (s) => s.members.length === n && s.members.every((m) => m.in_flight) && s.pf !== null, "everyone back", 60_000)
  for (const i of down) await logged(ps[i]!, /this machine's catch-up ended|holds control|makes control itself/, 30_000).catch(() => say(`${label}: ${NAMES[i]} never said its catch-up ended`))
  await sleep(1_000)
  const flies = new Set(ps.map((p) => nameOf(p, slice(p).pf)))
  for (const [i, p] of ps.entries()) {
    send(p, "held", `after${i}`, 10 + i)
    await sleep(300)
  }
  await sleep(6_000)
  const all = await Promise.all(ps.map(report))
  const missing = all.flatMap((r, j) => ps.flatMap((_, i) => (r.values[`after${i}`] === 10 + i ? [] : [`${NAMES[j]} lacks ${NAMES[i]}'s`])))
  say(`${label}: ${[...flies].join(" or ")} flies; afterwards ${missing.length === 0 ? "every change reaches everyone" : missing.join(", ")}; waiting ${all.map((r) => r.waiting).join(", ")}; catching up ${all.map((r) => r.catching_up).join(", ")}`)
}

test("2 pilots, the pilot flying crashes", { timeout: 180_000 }, (t) => crash(t, 2, [0]))
test("2 pilots, the one following crashes", { timeout: 180_000 }, (t) => crash(t, 2, [1]))
test("3 pilots, the pilot flying crashes", { timeout: 180_000 }, (t) => crash(t, 3, [0]))
test("3 pilots, two crash", { timeout: 180_000 }, (t) => crash(t, 3, [0, 1]))
test("5 pilots, the pilot flying crashes", { timeout: 180_000 }, (t) => crash(t, 5, [0]))
test("5 pilots, one following crashes", { timeout: 180_000 }, (t) => crash(t, 5, [2]))
test("5 pilots, two crash, the pilot flying among them", { timeout: 180_000 }, (t) => crash(t, 5, [0, 1]))
test("5 pilots, two following crash", { timeout: 180_000 }, (t) => crash(t, 5, [1, 2]))

test("gap 2, with the first in line not able to take the crew's state yet", { timeout: 240_000 }, async (t) => {
  const net = await BenchNetwork.start()
  t.after(() => net.stop())
  const run = new BenchRun("probe-gap-not-ready", t)
  const [a, b, c, d, e] = (await crewOf(5, run, net)) as [Pilot, Pilot, Pilot, Pilot, Pilot]
  send(a, "held", "gear", 1)
  await b.core.hear(/^cockpit applied held gear 1 /, { ms: 10_000 })
  await toMenu(b.core)
  act(b, { act: "ready", on: false })
  await sleep(500)
  send(a, "held", "gear", 2)
  await c.core.hear(/^cockpit applied held gear 2 /, { ms: 10_000 })
  await load(b.core, BARON)
  await until(a, (s) => s.members.every((m) => m.in_flight), "Adam back in the flight", 15_000)
  await sleep(1_000)
  const then = await report(b)
  await a.app.ok("session.leave")
  for (const p of [b, c, d, e]) await until(p, (s) => s.members.length === 4 && s.pf !== null && s.members.some((m) => m.pilot === s.pf), "someone flying", 20_000)
  say(`gap 2, not ready: when James left, Adam had gear ${then.values.gear}, waiting ${then.waiting}, take-control "${then.take_control}"; ${nameOf(c, slice(c).pf)} got control`)
  act(b, { act: "ready", on: true })
  await sleep(10_000)
  const all = await Promise.all([b, c, d, e].map(report))
  say(`gap 2, not ready: 10s later the gear reads ${all.map((r) => r.values.gear).join(", ")} for Adam, Eve, Rosa, and Sam, where James had set 2; waiting ${all.map((r) => r.waiting).join(", ")}; catching up ${all.map((r) => r.catching_up).join(", ")}`)
})
