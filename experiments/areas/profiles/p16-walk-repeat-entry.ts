// The instrument inspector module's own walk, bundled for p16-walk-repeat.mjs to put in a panel
// under globals of its own, so the probe runs the product's code without the bridge.

import { baseNames, list } from "../../../src/features/authoring/panel/src/inspector.ts"

const w = window as unknown as Record<string, unknown>
w.DUALINPUT_P16_WALK = { baseNames, list }
