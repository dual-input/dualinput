// Tests filtering a profile's entries by variant: the picker's items, the folds to make, undo, and hold, and the
// filters the extension saves (record/areas/build/plan.md, "22k Filtering a profile by variant").
//
//   node --test src/apps/profile-extension/src/variant-filter.test.ts

import assert from "node:assert/strict"
import { test } from "node:test"

import { foldChanges, holding, pickItems, shifted, shiftedFolds, withPick } from "./variant-filter.ts"

test("the picker lists the variants in the profile's order, those shown ticked, and each the current aircraft carries marked", () => {
  assert.deepEqual(pickItems(["classic", "g1000", "skis"], ["g1000"], ["skis", "g1000"]), [
    { label: "classic", picked: false },
    { label: "g1000", description: "current aircraft", picked: true },
    { label: "skis", description: "current aircraft", picked: false },
  ])
  assert.deepEqual(pickItems(["a", "b"], [], []), [
    { label: "a", picked: false },
    { label: "b", picked: false },
  ])
})

test("folded lines follow an edit: below it they move, inside what it replaced they go, and above it they stay", () => {
  // A line typed above line 20, as Enter at the end of line 10.
  assert.deepEqual(shifted([4, 20], { start: 10, end: 10, breaks: 1 }), [4, 21])
  // Lines 11 to 13 deleted, from the end of line 10.
  assert.deepEqual(shifted([4, 12, 20], { start: 10, end: 13, breaks: 0 }), [4, 17])
  // A change within one line moves nothing.
  assert.deepEqual(shifted([4, 20], { start: 4, end: 4, breaks: 0 }), [4, 20])
})

test("only the folds that changed are made or undone", () => {
  assert.deepEqual(foldChanges([], [4, 12]), { fold: [4, 12], unfold: [] })
  assert.deepEqual(foldChanges([4, 12], [12, 20]), { fold: [20], unfold: [4] })
  assert.deepEqual(foldChanges([4, 12], []), { fold: [], unfold: [4, 12] })
})

/** A cursor on `line`, as `holding` takes the editor's selections. */
const cursor = (line: number) => ({ from: line, to: line })

test("a fold waits while any selection reaches into its entry, from its key line through the blank lines after it", () => {
  // The first entry's own last line is 6, and line 7, blank, counts as its own too.
  const entries = [
    { line: 4, last: 6, through: 7 },
    { line: 12, last: 15, through: 15 },
  ]
  // The cursor on `variants:`, line 6, in the first entry.
  assert.deepEqual(holding(entries, [cursor(6)]), { fold: [entries[1]], hold: [entries[0]] })
  assert.deepEqual(holding(entries, [cursor(7)]), { fold: [entries[1]], hold: [entries[0]] }, "a cursor on the blank line Enter made after it")
  assert.deepEqual(holding(entries, [cursor(4), cursor(15)]), { fold: [], hold: entries }, "a cursor on each entry's first or last line")
  assert.deepEqual(holding(entries, [cursor(8), cursor(11)]), { fold: entries, hold: [] }, "cursors between the entries")
  assert.deepEqual(holding(entries, [{ from: 6, to: 9 }]), { fold: [entries[1]], hold: [entries[0]] }, "a selection running out of the first entry")
  assert.deepEqual(holding(entries, [{ from: 1, to: 13 }]), { fold: [], hold: entries }, "a selection over both")
  assert.deepEqual(holding(entries, []), { fold: entries, hold: [] })
})

test("a held entry follows an edit, grows with a line added at its end, and goes with an edit to its key line's lines", () => {
  const entry = [{ line: 4, last: 7, through: 7 }]
  // Enter at the end of its last line: the cursor's new line is the entry's.
  assert.deepEqual(shiftedFolds(entry, { start: 7, end: 7, breaks: 1 }), [{ line: 4, last: 8, through: 8 }])
  // Typing within a line moves nothing, its key line's included.
  assert.deepEqual(shiftedFolds(entry, { start: 6, end: 6, breaks: 0 }), entry)
  assert.deepEqual(shiftedFolds(entry, { start: 4, end: 4, breaks: 0 }), entry)
  // A line joined to the one above, inside the entry.
  assert.deepEqual(shiftedFolds(entry, { start: 5, end: 6, breaks: 0 }), [{ line: 4, last: 6, through: 6 }])
  // A line typed above it moves it whole, and one typed below it moves nothing.
  assert.deepEqual(shiftedFolds(entry, { start: 2, end: 2, breaks: 1 }), [{ line: 5, last: 8, through: 8 }])
  assert.deepEqual(shiftedFolds(entry, { start: 9, end: 9, breaks: 1 }), entry)
  // An edit that replaced its key line, deleted its lines from the key line on, or typed a line break on the key line,
  // which may have moved the key down, leaves nothing to hold.
  assert.deepEqual(shiftedFolds(entry, { start: 3, end: 5, breaks: 0 }), [])
  assert.deepEqual(shiftedFolds(entry, { start: 4, end: 8, breaks: 0 }), [])
  assert.deepEqual(shiftedFolds(entry, { start: 4, end: 4, breaks: 1 }), [])
})

test("a pick saves the profile's filter, and picking every variant or none removes it", () => {
  const ids = ["classic", "g1000", "skis"]
  const other = { "file:///c%3A/other.yaml": ["a"] }
  const uri = "file:///c%3A/c172.yaml"
  assert.deepEqual(withPick(other, uri, ["g1000"], ids), { ...other, [uri]: ["g1000"] })
  assert.deepEqual(withPick({ ...other, [uri]: ["g1000"] }, uri, ["g1000", "skis"], ids), { ...other, [uri]: ["g1000", "skis"] })
  assert.deepEqual(withPick({ ...other, [uri]: ["g1000"] }, uri, ["skis", "classic", "g1000"], ids), other)
  assert.deepEqual(withPick({ ...other, [uri]: ["g1000"] }, uri, [], ids), other)
})
