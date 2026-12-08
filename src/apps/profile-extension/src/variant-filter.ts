// Filtering a profile's entries by variant: the picker's items, which entries to fold and unfold as `serve`'s
// `dualInput/folds` changes, which folds wait for the cursor to leave, and the filters the extension saves
// (record/areas/build/plan.md, "22k Filtering a profile by variant"). It imports nothing of VS Code's, so Node's test
// runner tests it alone.

/**
 * One entry a filter folds, or an import or a display written as a key, `- gns-430:`, which folds as an entry does, by
 * lines from 0, as LSP counts them: its key's, its own last, where its fold and its dimming end, and `through`, the last
 * of its lines with the blank and comment lines after it, where a cursor still counts as in the entry.
 */
export type Fold = { line: number; last: number; through: number }

/**
 * The server's `dualInput/folds`: every entry one profile's filter folds, and every entry it shows marked as left out of
 * a variant it shows, which replace the profile's last.
 */
export type Folds = { uri: string; folds: Fold[]; out: Fold[] }

/** One variant in the picker, ticked while the filter shows it. */
export type Item = { label: string; description?: string; picked: boolean }

/** The picker's title, and the placeholder in its empty input, which the extension's dev page draws as well. */
export const PICK_TITLE = "Filter entries by variant"
export const PICK_PLACEHOLDER = "Selecting none or all shows every entry"

/**
 * The picker's variants, in the profile's order, those the filter shows ticked, and each that the aircraft loaded in
 * the sim carries marked as the current aircraft's, since it's usually the one an author tests.
 */
export function pickItems(ids: string[], shown: string[], loaded: string[]): Item[] {
  return ids.map((id) => ({ label: id, ...(loaded.includes(id) ? { description: "current aircraft" } : {}), picked: shown.includes(id) }))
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

/** The lines one selection runs over, from its start to its end, each from 0; a cursor's selection is one line. */
export type Selected = { from: number; to: number }

/**
 * The new folds to make now, and those to hold, by the editor's selections. VS Code moves a selection's start or end
 * that a fold hides to the end of the key line, so an entry whose `variants` is edited to a variant the filter hides would
 * fold under the cursor and take the cursor and the view with it, and a selection running out of the entry would come
 * to cover every line the fold hides (read in VS Code 1.148.0, workbench.desktop.main.js, `adjustSelections`). An
 * entry any selection reaches into waits until every selection has left it, and dims meanwhile.
 */
export function holding(folds: Fold[], selections: Selected[]): { fold: Fold[]; hold: Fold[] } {
  const holds = ({ line, through }: Fold): boolean => selections.some(({ from, to }) => from <= through && to >= line)
  return { fold: folds.filter((fold) => !holds(fold)), hold: folds.filter(holds) }
}

/**
 * Held entries after an edit, so a selection's move is tested against each entry's lines as they stand. An edit that
 * starts inside an entry grows or shrinks it, so a line added below its last one, as Enter at the end of that line
 * makes, counts as the entry's until the server's next folds. An edit that adds or takes away lines from the key line
 * on, or replaces it, may have moved or deleted the key, which an edit's lines can't tell apart, so the entry is no
 * longer held, and stays open until the server's next folds hold or fold it again; held at its old line, it would fold
 * whatever region holds that line once the cursor moved.
 */
export function shiftedFolds(folds: Fold[], { start, end, breaks }: Edit): Fold[] {
  const by = breaks - (end - start)
  const moved = (at: number): number => (at < start ? at : at > end ? at + by : start + breaks)
  return folds.flatMap(({ line, last, through }) => {
    if ((line > start && line <= end) || (line === start && (end > start || breaks > 0))) return []
    return [{ line: line > end ? line + by : line, last: moved(last), through: moved(through) }]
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
