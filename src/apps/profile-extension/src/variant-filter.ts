// Filtering a profile's entries by variant: the picker's items, which entries to fold and unfold as `serve`'s
// `dualInput/folds` changes, which folds wait for the cursor to leave, and the filters the extension saves
// (record/areas/build/plan.md, "22k Filtering a profile by variant"). It imports nothing of VS Code's, so Node's test
// runner tests it alone.

/** One entry a filter folds: its key's line and its last, each from 0, as LSP counts lines. */
export type Fold = { line: number; last: number }

/** The server's `dualInput/folds`: every entry one profile's filter folds, which replace the profile's last. */
export type Folds = { uri: string; folds: Fold[] }

/** One variant in the picker, ticked while the filter shows it. */
export type Item = { label: string; description?: string; picked: boolean }

/**
 * The picker's variants, in the profile's order, those the filter shows ticked, and the one that covers the aircraft
 * loaded in the sim marked as the current aircraft, since it's usually the one an author tests.
 */
export function pickItems(ids: string[], shown: string[], loaded: string | null): Item[] {
  return ids.map((id) => ({ label: id, ...(id === loaded ? { description: "current aircraft" } : {}), picked: shown.includes(id) }))
}

/**
 * The key lines to fold and to unfold, from those folded before and those to fold now, both lines of the same text. A
 * line folded before and still to fold is left as it is, so an entry an author opened to read stays open until the
 * filter changes.
 */
export function foldChanges(before: number[], after: number[]): { fold: number[]; unfold: number[] } {
  return { fold: after.filter((line) => !before.includes(line)), unfold: before.filter((line) => !after.includes(line)) }
}

/** One edit, as VS Code reports it: the lines it replaced, from `start` to `end`, and how many line breaks it wrote. */
export type Edit = { start: number; end: number; breaks: number }

/**
 * Folded key lines after an edit, so they stay lines of the text the next folds come for: a line below the edit moves
 * by the lines it added less those it took, and a line inside what it replaced is gone. Without this, an edit above a
 * folded entry would leave its old line, and unfolding that line opens whatever region holds it now, as an author's own
 * fold.
 */
export function shifted(lines: number[], { start, end, breaks }: Edit): number[] {
  const by = breaks - (end - start)
  return lines.flatMap((line) => (line <= start ? [line] : line <= end ? [] : [line + by]))
}

/**
 * The new folds to make now, and those to hold, by the lines of the editor's cursors. VS Code moves a cursor out of a
 * region it folds, so an entry whose `only` is edited to a variant the filter hides would fold under the cursor and
 * take the cursor and the view with it. An entry that holds a cursor waits until every cursor has left it, and dims
 * meanwhile.
 */
export function holding(folds: Fold[], cursors: number[]): { fold: Fold[]; hold: Fold[] } {
  const holds = ({ line, last }: Fold): boolean => cursors.some((cursor) => cursor >= line && cursor <= last)
  return { fold: folds.filter((fold) => !holds(fold)), hold: folds.filter(holds) }
}

/**
 * Held entries after an edit, so a cursor's move is tested against the entry's lines as they stand. The key line moves
 * as `shifted` moves a folded line, and an edit that starts inside the entry grows or shrinks it, so a line added below
 * its last one, as Enter at the end of that line makes, counts as the entry's until the server's next folds.
 */
export function shiftedFolds(folds: Fold[], { start, end, breaks }: Edit): Fold[] {
  const by = breaks - (end - start)
  return folds.flatMap(({ line, last }) => {
    if (line > start && line <= end) return []
    return [{ line: line > end ? line + by : line, last: last < start ? last : last > end ? last + by : start + breaks }]
  })
}

/** The filters the extension keeps in VS Code's workspace state: each profile's shown variants, by its URI as the server writes it. */
export type Filters = Record<string, string[]>

/** The saved filters after a pick in a profile of the variants `ids`, where picking every variant, or none, keeps no filter. */
export function withPick(saved: Filters, uri: string, picked: string[], ids: string[]): Filters {
  const filters = { ...saved }
  delete filters[uri]
  if (picked.length > 0 && !ids.every((id) => picked.includes(id))) filters[uri] = picked
  return filters
}
