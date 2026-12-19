// The probe: a whole session with CREW pilots, each a bench core with a stand-in sim, on the bench's relay.

const CREW = Number(process.env.CREW ?? 5)
const FIRST = ["James", "Adam", "Eve", "Rosa", "Sam", "Mira", "Noah", "Lena"]
const NAMES = Array.from({ length: CREW }, (_, i) => FIRST[i] ?? `Pilot${i + 1}`)
const say = (line: string) => console.log(`PROBE ${line}`)

/** Waits until every pilot's report passes `ok`, and returns the reports, or the last ones if they never do. */
async function reports(ps: Pilot[], ok: (r: Report[]) => boolean, ms = 15_000): Promise<{ ok: boolean; all: Report[] }> {
  let all: Report[] = []
  for (const started = Date.now(); Date.now() - started < ms; await sleep(150)) {
    all = []
    for (const p of ps) all.push(await report(p))
    if (ok(all)) return { ok: true, all }
  }
  return { ok: false, all }
}

const same = (rs: Report[], key: string) => rs.every((r) => r.values[key] !== undefined && r.values[key] === rs[0]!.values[key])
const who = (p: Pilot, id: string | null | undefined) => slice(p).members.find((m) => m.pilot === id)?.name ?? String(id)

test(`a session of ${CREW}: join, preflight, every pilot's changes, clashes, control to each, and pilots leaving`, { timeout: 900_000 }, async (t) => {
  const net = await BenchNetwork.start()
  t.after(() => net.stop())
  const run = new BenchRun(`probe-crew-${CREW}`, t)
  const ps: Pilot[] = []
  for (const name of NAMES) ps.push(await pilot(run, net, name))
  for (const p of ps) act(p, { act: "ready", on: true })
  const started = performance.now()
  await flying(ps[0]!, ...ps.slice(1))
  say(`${CREW} pilots joined, loaded, readied, and started in ${((performance.now() - started) / 1000).toFixed(1)}s, the 3s countdown included`)
  for (const p of ps.slice(1)) await logged(p, "this machine's catch-up ended", 30_000)
  say(`all ${CREW - 1} who follow caught up as preflight ended`)

  // Each pilot's own change reaches every other.
  const marks = ps.map((p) => p.core.heard().length)
  const sentAt = performance.now()
  for (const [i, p] of ps.entries()) send(p, "held", `own${i}`, i + 1)
  for (const [i, p] of ps.entries()) for (const j of ps.keys()) if (i !== j) await p.core.hear(new RegExp(`^cockpit applied held own${j} ${j + 1} `), { after: marks[i]!, ms: 10_000 })
  say(`each pilot's change reached the other ${CREW - 1}, all within ${(performance.now() - sentAt).toFixed(0)}ms`)

  // Everyone moves a control of their own 20 times a second for 10s.
  for (const [i, p] of ps.entries()) send(p, "held", `busy${i}`, 1, 200, 50)
  await sleep(10_000)
  const busy = await reports(ps, (rs) => ps.every((_, i) => rs.every((r) => r.values[`busy${i}`] === 200)), 10_000)
  say(`all ${CREW} moving a control 20 times a second for 10s: ${busy.ok ? "every PC ended on every last value" : `DIFFERS ${JSON.stringify(busy.all.map((r) => ps.map((_, i) => r.values[`busy${i}`])))}`}`)
  const drained = await reports(ps, (rs) => rs.every((r) => r.kept === 0 && r.waiting === 0), 10_000)
  say(`changes still kept or waiting afterwards: ${drained.all.map((r) => `${r.kept}/${r.waiting}`).join(", ")}`)

  // Control goes to each pilot in turn.
  const took: number[] = []
  for (const [i, p] of [...ps.entries()].slice(1).concat([[0, ps[0]!]])) {
    const at = performance.now()
    act(p, { act: "take-control" })
    for (const q of ps) await until(q, (s) => s.pf === slice(p).me, `${p.name} flying`, 10_000)
    took.push(performance.now() - at)
    const after = ps.map((q) => q.core.heard().length)
    send(p, "pilot-flying", "throttle", 1000 + i)
    for (const [j, q] of ps.entries()) if (q !== p) await q.core.hear(new RegExp(`^cockpit applied pilot-flying throttle ${1000 + i} `), { after: after[j]!, ms: 10_000 })
  }
  say(`control went to each of the ${CREW} in turn, agreed on every PC within ${Math.max(...took).toFixed(0)}ms at most, and each new pilot flying's throttle reached the rest`)

  // The pilot flying leaves, again and again, until one is left with another.
  let left = ps
  while (left.length > 2) {
    const pf = left.find((p) => slice(p).pf === slice(p).me)!
    const rest = left.filter((p) => p !== pf)
    await pf.app.ok("session.leave")
    for (const p of rest) await until(p, (s) => s.members.length === rest.length && s.pf !== null && s.members.some((m) => m.pilot === s.pf), `${pf.name} gone and someone flying`, 15_000)
    await sleep(500)
    const named = new Set(rest.map((p) => slice(p).pf))
    say(`${pf.name} left while flying: ${rest.length} remain, ${named.size === 1 ? `all agree ${who(rest[0]!, slice(rest[0]!).pf)} flies` : "and they DISAGREE on who flies"}`)
    assert.equal(named.size, 1)
    left = rest
  }
})

test(`a pilot joins ${CREW - 1} who are already flying, and gets the cockpit as it is`, { timeout: 240_000 }, async (t) => {
  const net = await BenchNetwork.start()
  t.after(() => net.stop())
  const run = new BenchRun(`probe-late-${CREW}`, t)
  const ps: Pilot[] = []
  for (const name of NAMES.slice(0, -1)) ps.push(await pilot(run, net, name))
  for (const p of ps) act(p, { act: "ready", on: true })
  await flying(ps[0]!, ...ps.slice(1))
  for (const p of ps.slice(1)) await logged(p, "this machine's catch-up ended", 30_000)
  for (const [i, p] of ps.entries()) send(p, "held", `set${i}`, i + 1)
  await reports(ps, (rs) => ps.every((_, i) => same(rs, `set${i}`)))
  const late = await pilot(run, net, NAMES.at(-1)!)
  act(late, { act: "ready", on: true })
  act(late, { act: "settle", ms: 3_000 })
  await join(late.core, slice(ps[0]!).code!, late.name)
  const from = late.core.heard().length
  await load(late.core, BARON)
  await late.core.hear(/^cockpit took /, { after: from, ms: 20_000 })
  send(ps[1]!, "held", "during", 5)
  await logged(late, "this machine's catch-up ended", 30_000)
  const all = [...ps, late]
  const done = await reports(all, (rs) => [...ps.map((_, i) => `set${i}`), "during"].every((k) => same(rs, k)), 10_000)
  say(`pilot ${CREW} joined ${CREW - 1} in flight: ${done.ok ? "has every value, with a change made during its catch-up" : `MISSING values ${JSON.stringify(done.all.at(-1)!.values)}`}`)
  assert.ok(done.ok)
})
