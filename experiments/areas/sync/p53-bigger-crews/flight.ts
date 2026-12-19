// The probe: CREW aircraft in formation with the pilot flying's, control passing among them, and the
// network's busiest mix from one pilot to all the others through the relay.

import { CAP, cpuMs, report as netReport, session as netSession } from "../network.ts"

const CREW = Number(process.env.CREW ?? 5)
const FIRST = ["James", "Adam", "Eve", "Rosa", "Sam", "Mira", "Noah", "Lena"]
const NAMES = Array.from({ length: CREW }, (_, i) => FIRST[i] ?? `Pilot${i + 1}`)
const say = (line: string) => console.log(`PROBE ${line}`)

test(`${CREW} aircraft: every one follows the pilot flying's, through each change of control`, { timeout: 900_000 }, async (t) => {
  const net = await BenchNetwork.start()
  t.after(() => net.stop())
  const run = new BenchRun(`probe-flight-${CREW}`, t)
  const ps: Pilot[] = []
  for (const name of NAMES) ps.push(await pilot(run, net, name))
  const [a, ...others] = ps as [Pilot, ...Pilot[]]
  await together(a, ...others)
  await airborne(a)
  await until(a, (s) => s.preflight.phase === "ended", "preflight's end")
  for (const [i, p] of others.entries()) await airborne(p, { east: 30_000 + 1_000 * i, still: true })
  for (const p of others) await settled(a, p)
  mark(...ps)
  await sleep(5_000)
  const lead = path(a)
  say(`following ${a.name}: ${others.map((p) => `${p.name} ${Math.max(...behind(lead, path(p), lead[0]!.t + 1)).toFixed(2)}m`).join(", ")} off at most over 4s, where each should be 400ms behind`)

  // What each pilot sends through the relay in level flight, with nobody sharing traffic or ATC.
  const sentBy = async () => new Map(Object.entries(await net.relays[0]!.rates()).map(([pid, [bytes]]) => [Number(pid), bytes]))
  const first = await sentBy()
  await sleep(10_000)
  const then = await sentBy()
  const rate = (p: Pilot) => ((then.get(p.core.process.pid!) ?? 0) - (first.get(p.core.process.pid!) ?? 0)) / 10
  const rest = others.map(rate)
  say(`${CREW} pilots in level flight: ${a.name}, who flies, sends ${(rate(a) / 1024).toFixed(0)} KiB a second, and each of the others ${(Math.min(...rest) / 1024).toFixed(0)} to ${(Math.max(...rest) / 1024).toFixed(0)}`)

  for (const next of others) {
    takeControl(next)
    for (const p of ps) await until(p, (s) => s.pf === slice(next).me, `control passing to ${next.name}`)
    await sleep(5_000)
    mark(...ps)
    await sleep(2_500)
    const flown = path(next)
    const offs = ps.filter((p) => p !== next).map((p) => ({ name: p.name, off: Math.max(...behind(flown, path(p), flown[0]!.t + 0.5)), frozen: path(p).every((q) => q.frozen) }))
    say(`${next.name} took control: the rest are ${offs.map((o) => `${o.name} ${o.off.toFixed(2)}m${o.frozen ? "" : " NOT FROZEN"}`).join(", ")} off 5s later`)
    assert.ok(offs.every((o) => o.off < 4 && o.frozen))
  }
})

test(`the busiest traffic from one pilot to ${CREW - 1} others, all through the relay`, { timeout: 240_000 }, async (t) => {
  const net = await BenchNetwork.start()
  t.after(() => net.stop())
  const run = new BenchRun(`probe-load-${CREW}`, t)
  const cores: Core[] = []
  for (const name of NAMES) cores.push(await run.core(name, net.core()))
  const [a, ...others] = cores as [Core, ...Core[]]
  await netSession(a, others)
  await sleep(2_000)
  for (const c of others) await netReport(c)
  const before = cores.map((c) => cpuMs(c.process.pid!))
  const started = performance.now()
  const seconds = 30
  a.net({ act: "send", delivery: "newest", count: 71 * seconds, every_ms: 14, bytes: 200 })
  a.net({ act: "send", delivery: "deadline", count: 50 * seconds, every_ms: 20, bytes: 110 })
  a.net({ act: "send", delivery: "stream", count: 20 * seconds, every_ms: 50, bytes: 150 })
  await sleep((seconds + 1) * 1_000)
  const wall = performance.now() - started
  const after = cores.map((c) => cpuMs(c.process.pid!))
  const rates = await net.relays[0]!.rates()
  const [total, peak] = rates[String(a.process.pid)] ?? [0, 0]
  const got = await Promise.all(others.map(async (c) => (await netReport(c)).probes))
  say(`${CREW} pilots: the busiest sender put ${peak} bytes through the relay in its busiest second, ${((100 * peak) / CAP).toFixed(0)}% of the cap, ${((total * 8) / seconds / 1e6).toFixed(2)} Mbit/s on average`)
  say(`its core used ${(((after[0]! - before[0]!) / wall) * 100).toFixed(1)}% of one CPU core, a receiver ${(((after[1]! - before[1]!) / wall) * 100).toFixed(1)}%`)
  say(`lateness, p99, to each: ${got.map((g) => `${((g["1002"]?.p99_us ?? 0) / 1000).toFixed(1)}/${((g["1003"]?.p99_us ?? 0) / 1000).toFixed(1)}/${((g["1001"]?.p99_us ?? 0) / 1000).toFixed(1)}ms`).join(", ")}; arrived of ${71 * seconds}/${50 * seconds}/${20 * seconds}: ${got.map((g) => `${g["1002"]?.count ?? 0}/${g["1003"]?.count ?? 0}/${g["1001"]?.count ?? 0}`).join(", ")}`)
})
