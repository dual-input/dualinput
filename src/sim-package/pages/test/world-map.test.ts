import assert from "node:assert/strict"
import { test } from "node:test"

import { aircraftFor, folderOf, isSpot, liveryFor, spotHit, spotText } from "../world-map.ts"
import type { ListedAircraft } from "../world-map.ts"

// p43's search for the spot p42 clicked at KSFO, and the departure it selected, cut to the fields the menu script reads.
const KSFO_HIT = { __Type: "SearchResultData_LLA", index: 0, database: "SEARCH", DMS_lat: `37° 37' 12.52" N`, DMS_long: `122° 23' 46.08" W` }
const STARTS = [{ ID: 0 }, { ID: 1 }, { ID: 2 }]
const KSFO_SPOT = { customType: 3, worldLocation: { isCustom: true, dms: `37° 37' 12.52" N, 122° 23' 46.08" W`, airportInfos: { customDepartureTypes: STARTS } } }

test("a spot's search text is its decimal degrees, and its result is the one with coordinates", () => {
  assert.equal(spotText(37.620144, -122.396131), "37.6201440,-122.3961310")
  assert.equal(spotHit([{ __Type: "SearchResultData_Airport", index: 0, database: 1 }, KSFO_HIT]), KSFO_HIT)
  assert.equal(spotHit([]), undefined)
})

test("the departure is the spot once it's a custom one with starts, shown by the result's coordinates", () => {
  assert.equal(isSpot(KSFO_SPOT, KSFO_HIT), true)
  assert.equal(isSpot({ ...KSFO_SPOT, worldLocation: { ...KSFO_SPOT.worldLocation, dms: `37° 37' 22.23" N, 122° 23' 46.08" W` } }, KSFO_HIT), false)
  assert.equal(isSpot({ worldLocation: { isCustom: false } }, KSFO_HIT), false)
  assert.equal(isSpot(null, KSFO_HIT), false)
  assert.equal(isSpot(KSFO_SPOT, { ...KSFO_HIT, DMS_lat: undefined }), false, "a result without its coordinates matches no spot")
})

// p08's entries, cut to the fields the menu script reads.
const A380: ListedAircraft = { aircraftId: 108, variationIndex: 2, variation: "A380-800 RR Basic", thumbnailPath: "coui://html_ui/VFS/SimObjects/Airplanes/inibuilds-a380/liveries/inibuilds/emirates old a6-evn/thumbnail/thumbnail.png", isUsable: true }
const A380_GP: ListedAircraft = { ...A380, variationIndex: 3, variation: "A380-800 GP Basic" }
const A220: ListedAircraft = { aircraftId: 134, variationIndex: 12, variation: "A220-300", thumbnailPath: "coui://html_ui/VFS/SimObjects/Airplanes/Synaptic_A220/liveries/iniBuilds/white/thumbnail/thumbnail.png", isUsable: true }

test("an aircraft's folder is in its thumbnail's path", () => {
  assert.equal(folderOf(A220.thumbnailPath), "Synaptic_A220")
  assert.equal(folderOf(undefined), undefined)
})

test("the pilot flying's aircraft is the entry in their folder whose variation is their title, or else the folder's first", () => {
  const list = [A220, A380_GP, A380]
  assert.equal(aircraftFor(list, "inibuilds-a380", "A380-800 RR Basic"), A380)
  assert.equal(aircraftFor(list, "INIBUILDS-A380", "A title the list lacks"), A380_GP)
  assert.equal(aircraftFor(list, "synaptic_a220", null), A220)
  assert.equal(aircraftFor([{ ...A220, isUsable: false }], "synaptic_a220", null), undefined)
})

// The Baron 58P's liveries as the world map listed them on 2026-11-17, cut to the fields the menu script reads.
const BARON_LIVERIES = [
  { id: "18070071185185781799:0", title: "N513LW" },
  { id: "18070071185185781799:1", title: "N515MR" },
]

test("a livery is the entry titled with the pilot flying's livery name, or with none, the one that ends their title", () => {
  assert.equal(liveryFor(BARON_LIVERIES, "n515mr", "anything")?.id, "18070071185185781799:1")
  assert.equal(liveryFor(BARON_LIVERIES, null, "Black Square Baron 58P Professional N515MR")?.id, "18070071185185781799:1")
  assert.equal(liveryFor(BARON_LIVERIES, null, "Black Square Baron 58P Professional N999XX"), undefined)
  assert.equal(liveryFor(BARON_LIVERIES, "Delta", "Black Square Baron 58P Professional N515MR"), undefined)
})
