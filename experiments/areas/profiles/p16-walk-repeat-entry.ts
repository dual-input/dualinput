// The instrument inspector module's own walk, bundled for p16-walk-repeat.mjs to put in a panel
// under globals of its own, so the probe runs the product's code without the bridge. Its base
// names are the module's fixed list of common fields, as the module walks with them.

import { COMMON_FIELDS, list } from "../../../src/features/authoring/panel/src/inspector.ts"

const w = window as unknown as Record<string, unknown>
w.DUALINPUT_P16_WALK = { baseNames: () => COMMON_FIELDS.slice(), list }
