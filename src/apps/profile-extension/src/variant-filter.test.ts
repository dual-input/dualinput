// Tests filtering a profile's entries by variant: the picker's items, the folds to make, undo, and hold, and the
// filters the extension saves (record/areas/build/plan.md, "22k Filtering a profile by variant").
//
//   node --test src/apps/profile-extension/src/variant-filter.test.ts

import assert from "node:assert/strict"
import { test } from "node:test"

import { foldChanges, holding, pickItems, shifted, shiftedFolds, withPick } from "./variant-filter.ts"

test("the picker lists the variants in the profile's order, those shown ticked, and the current aircraft's marked", () => {
  assert.deepEqual(pickItems(["classic", "g1000", "skis"], ["g1000"], "skis"), [
    { label: "classic", picked: false },
    { label: "g1000", picked: true },
    { label: "skis", description: "current aircraft", picked: false },
  ])
  assert.deepEqual(pickItems(["a", "b"], [], null), [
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

test("a fold waits while any cursor is in its entry, from its key line to its last", () => {
  const entries = [
    { line: 4, last: 7 },
    { line: 12, last: 15 },
  ]
  // The cursor on `only:`, line 6, in the first entry.
  assert.deepEqual(holding(entries, [6]), { fold: [entries[1]], hold: [entries[0]] })
  assert.deepEqual(holding(entries, [4, 15]), { fold: [], hold: entries }, "a cursor on each entry's first or last line")
  assert.deepEqual(holding(entries, [8, 11]), { fold: entries, hold: [] }, "cursors between the entries")
  assert.deepEqual(holding(entries, []), { fold: entries, hold: [] })
})

test("a held entry follows an edit, and grows with a line added at its end", () => {
  const entry = [{ line: 4, last: 7 }]
  // Enter at the end of its last line: the cursor's new line is the entry's.
  assert.deepEqual(shiftedFolds(entry, { start: 7, end: 7, breaks: 1 }), [{ line: 4, last: 8 }])
  // Typing within a line moves nothing.
  assert.deepEqual(shiftedFolds(entry, { start: 6, end: 6, breaks: 0 }), entry)
  // A line joined to the one above, inside the entry.
  assert.deepEqual(shiftedFolds(entry, { start: 5, end: 6, breaks: 0 }), [{ line: 4, last: 6 }])
  // A line typed above it moves it whole, and one typed below it moves nothing.
  assert.deepEqual(shiftedFolds(entry, { start: 2, end: 2, breaks: 1 }), [{ line: 5, last: 8 }])
  assert.deepEqual(shiftedFolds(entry, { start: 9, end: 9, breaks: 1 }), entry)
  // An edit that replaced its key line leaves nothing to hold.
  assert.deepEqual(shiftedFolds(entry, { start: 3, end: 5, breaks: 0 }), [])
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
