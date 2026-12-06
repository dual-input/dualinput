// Reads the fields of one line of a replay's log, as tracing writes them: `name=value`, or
// `name="value"` for a string.
export function fields(line) {
  const out = {}
  const re = /(\w+)=("(?:[^"\\]|\\.)*"|\S+)/g
  let m
  while ((m = re.exec(line))) out[m[1]] = m[2].startsWith('"') ? m[2].slice(1, -1) : m[2]
  return out
}

/** The number in a value as the probe logs it, `Number(2928.47)`, or `undefined`. */
export function numberIn(value) {
  const m = /Number\(([-\d.e]+)\)/.exec(value ?? "")
  return m ? Number(m[1]) : undefined
}
