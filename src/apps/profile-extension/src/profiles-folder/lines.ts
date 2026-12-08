// The lines a changed file adds and takes out against the version it started from, which the Dual Input panel shows
// beside each file, as a diff counts them: a line changed in place is one taken out and one added. It imports nothing of
// VS Code's, so Node's test runner tests it alone.

/** The lines `after` adds and takes out against `before`. */
export function lineChanges(before: string, after: string): { added: number; removed: number } {
  const a = linesOf(before)
  const b = linesOf(after)
  // The lines both share at either end take no part, which leaves a small edit a small search.
  let from = 0
  while (from < a.length && from < b.length && a[from] === b[from]) from++
  let toA = a.length
  let toB = b.length
  while (toA > from && toB > from && a[toA - 1] === b[toB - 1]) {
    toA--
    toB--
  }
  const n = toA - from
  const m = toB - from
  const edits = fewestEdits(a.slice(from, toA), b.slice(from, toB))
  // Each edit takes a line out or adds one, and the two counts differ by how much longer one side is.
  return { added: (edits - n + m) / 2, removed: (edits + n - m) / 2 }
}

/** A text's lines, a line break of either kind ending each, with nothing after a last line break. */
function linesOf(text: string): string[] {
  if (text === "") return []
  const lines = text.split(/\r?\n/)
  if (lines.at(-1) === "") lines.pop()
  return lines
}

/**
 * The fewest lines to take out of `a` and add to make `b`, by Myers' search, which follows each diagonal of matching lines
 * as far as it runs before spending another edit (E. Myers, "An O(ND) Difference Algorithm and Its Variations", 1986).
 * It takes time in proportion to the files' length times the edits, so a small edit to a long profile stays quick.
 */
function fewestEdits(a: string[], b: string[]): number {
  const n = a.length
  const m = b.length
  if (n === 0 || m === 0) return n + m
  const most = n + m
  // How far along `a` each diagonal k, `x - y`, has reached, at index k + most.
  const reach = new Int32Array(2 * most + 2)
  for (let edits = 0; edits <= most; edits++) {
    for (let k = -edits; k <= edits; k += 2) {
      let x = k === -edits || (k !== edits && reach[k - 1 + most]! < reach[k + 1 + most]!) ? reach[k + 1 + most]! : reach[k - 1 + most]! + 1
      let y = x - k
      while (x < n && y < m && a[x] === b[y]) {
        x++
        y++
      }
      reach[k + most] = x
      if (x >= n && y >= m) return edits
    }
  }
  return most
}
