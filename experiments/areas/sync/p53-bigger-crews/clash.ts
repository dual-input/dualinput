// The probe: five pilots on the real state sync, changing one control at the same moment.

const NAMES = ["James", "Adam", "Eve", "Rosa", "Sam"]
const say = (line: string) => console.log(`PROBE ${line}`)

test("five pilots on the real state sync: one change reaches all, and a clash ends the same everywhere", { timeout: 420_000 }, async (t) => {
  const net = await BenchNetwork.start()
  t.after(() => net.stop())
  const run = new BenchRun("probe-crew-clash", t)
  const local = localBundle(run)
  const ps: Pilot[] = []
  for (const name of NAMES) ps.push(await pilot(run, net, name, local))
  t.after(() => ps.forEach((p) => p.panel.close()))
  await flying(ps[0]!, ...ps.slice(1))

  for (const [i, p] of ps.entries()) {
    setVariable(p, "L:BEACON", i + 1)
    for (const q of ps) await settles(`${q.name}'s beacon, from ${p.name}`, () => variable(q, "L:BEACON"), i + 1)
    await sleep(600)
  }
  say("real state sync: a switch moved by each of the 5 in turn moved on all the others")

  /** Rounds in which `who` all set one variable at once, and how many ended the same on every PC. */
  async function clash(who: Pilot[], rounds: number, base: number, label: string): Promise<void> {
    let agreed = 0
    let winners = 0
    const pf = ps.find((p) => slice(p)!.pf === slice(p)!.me)!
    for (let round = 0; round < rounds; round++) {
      const name = ["L:BATTERY", "L:APU", "L:BEACON"][round % 3]!
      for (const p of who) setVariable(p, name, base + 10 * round + ps.indexOf(p))
      let values: number[] = []
      let same = 0
      for (const started = Date.now(); Date.now() - started < 8_000 && same < 3; await sleep(250)) {
        values = await Promise.all(ps.map((p) => variable(p, name)))
        same = values.every((v) => v === values[0] && v >= base + 10 * round) ? same + 1 : 0
      }
      if (same >= 3) agreed++
      else say(`${label}, round ${round}, ${name}: DIFFERS, ${values.join(", ")}`)
      if (values[0] === base + 10 * round + ps.indexOf(pf)) winners++
      // A control that changes in every 3s for 30s counts as one the aircraft drives, and stops syncing.
      await sleep(1_500)
    }
    say(`${label}: ${agreed} of ${rounds} rounds ended the same on all 5 PCs${who.includes(pf) ? `, the pilot flying's change winning ${winners}` : ""}`)
  }
  await clash(ps, 15, 1_000, "all 5 at once")
  await clash(ps.slice(1), 15, 5_000, "the 4 who follow at once")
})
