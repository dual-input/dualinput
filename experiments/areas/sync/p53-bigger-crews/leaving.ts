// p53's leaving part: a pilot leaves while another is cut off, and the pilot flying leaves while the
// first in line is still catching up. The crew joins one at a time, so who's next in line is known.

const NAMES = ["James", "Adam", "Eve", "Rosa", "Sam"]
const say = (line: string) => console.log(`PROBE ${line}`)
const nameOf = (p: Pilot, id: string | null | undefined) => slice(p).members.find((m) => m.pilot === id)?.name ?? String(id)

async function five(run: BenchRun, net: BenchNetwork): Promise<[Pilot, Pilot, Pilot, Pilot, Pilot]> {
  const ps: Pilot[] = []
  for (const name of NAMES) ps.push(await pilot(run, net, name))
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
  return ps as [Pilot, Pilot, Pilot, Pilot, Pilot]
}

async function hears(p: Pilot, what: RegExp, after: number, ms: number): Promise<boolean> {
  return p.core.hear(what, { after, ms }).then(
    () => true,
    () => false,
  )
}

for (const ms of [0, 2_000]) {
  test(`gap 2: the pilot flying leaves ${ms}ms after the first in line came back into the flight`, { timeout: 240_000 }, async (t) => {
    const net = await BenchNetwork.start()
    t.after(() => net.stop())
    const run = new BenchRun(`probe-gap-behind-${ms}`, t)
    const [a, b, c, d, e] = await five(run, net)
    send(a, "held", "gear", 1)
    await b.core.hear(/^cockpit applied held gear 1 /, { ms: 10_000 })
    await toMenu(b.core)
    // A catch-up lasts until the aircraft settles, 30s or so in a real flight.
    act(b, { act: "settle", ms: 12_000 })
    await sleep(500)
    send(a, "held", "gear", 2)
    await c.core.hear(/^cockpit applied held gear 2 /, { ms: 10_000 })
    await load(b.core, BARON)
    await until(a, (s) => s.members.every((m) => m.in_flight), "Adam back in the flight", 15_000)
    await sleep(ms)
    const then = await report(b)
    await a.app.ok("session.leave")
    for (const p of [b, c, d, e]) await until(p, (s) => s.members.length === 4 && s.pf !== null && s.members.some((m) => m.pilot === s.pf), "someone flying", 20_000)
    const at = await report(b)
    const read = async () => (await Promise.all([b, c, d, e].map(report))).map((r) => r.values.gear)
    say(`gap 2, ${ms}ms: Adam was ${then.catching_up ? "still catching up" : "not marked as catching up"} with gear ${then.values.gear} when James left; ${nameOf(c, slice(c).pf)} got control, with gear ${at.values.gear} and take-control ${at.take_control}`)
    await sleep(15_000)
    const all = await Promise.all([b, c, d, e].map(report))
    say(`gap 2, ${ms}ms: 15s later the gear reads ${(await read()).join(", ")} where James had set 2; catching up ${all.map((r) => r.catching_up).join(", ")}; waiting ${all.map((r) => r.waiting).join(", ")}`)
    const after = c.core.heard().length
    send(b, "held", "flaps", 4)
    say(`gap 2, ${ms}ms: Adam's next change ${(await hears(c, /^cockpit applied held flaps 4 /, after, 10_000)) ? "reaches Eve" : "does NOT reach Eve"}`)
  })
}

test("gap 1: one pilot's internet drops, another changes a control and leaves before it's back", { timeout: 240_000 }, async (t) => {
  const net = await BenchNetwork.start()
  t.after(() => net.stop())
  const run = new BenchRun("probe-gap-sender-left", t)
  const [a, b, c, d, e] = await five(run, net)
  const from = [a, b, c, d, e].map((p) => p.core.heard().length)
  await net.relays[0]!.cut(c.core.process.pid!, 20_000)
  await c.core.hear(/^net lost /, { after: from[2]!, ms: 15_000 })
  send(b, "held", "gear", 7)
  for (const [i, p] of [[0, a], [3, d], [4, e]] as const) await p.core.hear(/^cockpit applied held gear 7 /, { after: from[i]!, ms: 10_000 })
  await b.app.ok("session.leave")
  await until(a, (s) => s.members.length === 4, "Adam gone", 20_000)
  const got = await hears(c, /^cockpit applied held gear 7 /, from[2]!, 60_000)
  say(`gap 1: Eve's internet was down while Adam moved the gear and left. Once back, Eve ${got ? "GOT the change from the others" : "NEVER got the change"}`)
  const after = c.core.heard().length
  send(a, "held", "flaps", 3)
  const next = await hears(c, /^cockpit applied held flaps 3 /, after, 20_000)
  say(`gap 1: a later change by James ${next ? "reaches Eve" : "is STUCK and never reaches Eve"}; her waiting count is ${(await report(c)).waiting}`)
})
