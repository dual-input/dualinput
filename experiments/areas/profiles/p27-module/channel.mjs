/*
 * The probes' side of p27's module: each call writes one command to the client
 * data area DUALINPUT_P27_CMD and resolves with the module's answer from
 * DUALINPUT_P27_ANSWER, laid out as src/lib.rs says.
 *
 *   const mod = moduleChannel(sim)
 *   await mod.call("set", "AVIONICS:WeatherRadar:RadarRangeDown", "_ButtonAnimVar", 1)
 */

const OPS = { getId: 1, register: 2, get: 3, set: 4, getById: 5, setById: 6 }

export function moduleChannel(sim) {
  const answers = new Map()
  const answerArea = sim.watchClientData("DUALINPUT_P27_ANSWER", 32, (b) => {
    const seq = b.readUInt32LE(0)
    answers.get(seq)?.({ id: b.readInt32LE(4), error: b.readInt32LE(8), frame: b.readUInt32LE(12), value: b.readDoubleLE(16), unit: b.readInt32LE(24) })
    answers.delete(seq)
  })
  const cmdArea = sim.watchClientData("DUALINPUT_P27_CMD", 256, () => {})
  let seq = 0
  return {
    // { id, error, frame, value, unit }, or { timedOut } after 2s.
    call(op, path, name, value = 0) {
      const b = Buffer.alloc(256)
      const s = ++seq
      b.writeUInt32LE(s, 0)
      b.writeUInt32LE(OPS[op], 4)
      b.writeDoubleLE(value, 8)
      b.write(name, 16, 63, "latin1")
      b.write(path, 80, 175, "latin1")
      return new Promise((resolve) => {
        const timer = setTimeout(() => { answers.delete(s); resolve({ timedOut: true }) }, 2000)
        answers.set(s, (a) => { clearTimeout(timer); resolve(a) })
        cmdArea.write(b)
      })
    },
    // Whether the module answers. Its L: variables say how far it got, but a
    // flight's load resets them, so its stage reads 0 in a flight while its
    // frame count, which it writes again every 30 frames, climbs.
    async status() {
      const answers = !(await this.call("getId", "DUALINPUT_P27_PING", "DUALINPUT_P27_PING")).timedOut
      const got = await sim.read([["L:DUALINPUT_P27_STAGE", "number"], ["L:DUALINPUT_P27_FRAMES", "number"], ["L:DUALINPUT_P27_EXC", "number"]])
      return { answers, stage: got.get("L:DUALINPUT_P27_STAGE"), frames: got.get("L:DUALINPUT_P27_FRAMES"), exceptions: got.get("L:DUALINPUT_P27_EXC") }
    },
    stop() {
      answerArea.stop()
    },
  }
}

export const showAnswer = (a, fmt = String) => (a.timedOut ? "no answer" : `id ${a.id}, error ${a.error}${Number.isNaN(a.value) ? "" : `, value ${fmt(a.value)}`}`)
