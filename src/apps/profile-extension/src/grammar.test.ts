// Tests that the grammar gives each look in the highlighting table its scope, and that the
// manifest's palettes color every token it gives one, whatever the theme, through vscode-textmate
// and vscode-oniguruma, the libraries VS Code highlights with (record/areas/profiles/03-the-extension.md,
// "Highlighting"). The fixture's lines come from tools/test-profiles/aircraft/bksq-baronpro.yaml, copied so a
// change to the profile can't move them, and a few forms the 58P lacks are added below them.
//
// VS Code's own JavaScript grammar ships with VS Code rather than in npm, so a stand-in for
// `source.js` takes its place. Its blocks and brackets nest, as the real one's do, so the test
// shows the grammar's names reaching a script's inner lines, which only its injection can, and its
// scopes are ones the real grammar gives, so the test shows the palette naming them.
//
//   node --test src/apps/profile-extension/src/grammar.test.ts

import assert from "node:assert/strict"
import fs from "node:fs"
import { createRequire } from "node:module"
import { test } from "node:test"

import oniguruma from "vscode-oniguruma"
import textmate, { type IGrammar, type IRawTheme, type Registry } from "vscode-textmate"

import { palettes } from "./palette.ts"

const GRAMMAR = new URL("../syntaxes/dualinput-profile.tmLanguage.json", import.meta.url)
const PALETTES = palettes(JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")))

const JAVASCRIPT = {
  scopeName: "source.js",
  patterns: [
    // A line comment's `//` and its text, scoped as VS Code's JavaScript grammar scopes them, so a rule reaching into the
    // text, as a test note's does, runs as it does in VS Code (read in VS Code 1.117.0,
    // extensions/javascript/syntaxes/JavaScript.tmLanguage.json, `comment`).
    { begin: "(^[ \\t]+)?((//))", beginCaptures: { 2: { name: "comment.line.double-slash.js" }, 3: { name: "punctuation.definition.comment.js" } }, end: "(?=$)", contentName: "comment.line.double-slash.js" },
    { begin: "'", end: "'", name: "string.quoted.single.js" },
    { begin: "\\{", end: "\\}", name: "meta.block.js", patterns: [{ include: "$self" }] },
    { begin: "\\(", end: "\\)", beginCaptures: { 0: { name: "meta.brace.round.js" } }, endCaptures: { 0: { name: "meta.brace.round.js" } }, patterns: [{ include: "$self" }] },
    { match: "\\b(?:const|if|else|return)\\b", name: "keyword.control.js" },
    { match: "[A-Za-z_$][\\w$]*", name: "variable.other.readwrite.js" },
  ],
}

const FIXTURE = String.raw`maker: Black Square
name: Baron 58P Professional
status: experimental

notes: |   # what pilots read
  Set the **failure rate** to 0, and turn it _slowly_.
  - Read fuel_pump_1 *twice*, 5 * 3
  12. Then **all _of_ it**

aircraft:
  variants:
    press: bksq-aircraft-baronpropress
    skis: bksq-aircraft-baronpro/presets/*/baron_*_skis
    floats:
      - bksq-aircraft-baronpro/presets/blacksquare/baron_*_floats
  pace: 2 frames

import:
  - radio
  - garmin/gns-430:
      variants: [press]

displays:
  - AS530:   # the GPS
      variants:
        - press
  - AS1000_MFD   # note: check the knobs
  - 'AS430|Index=1':
      variants: -press

checklist:
  map_page:
    name: GPS
    value: Map page

seats:
  copilot:
    name: Copilot
    hip: [-0.282, 0.212, -0.09]

state:
  # ═══ ELECTRICAL
  battery:
    name: Battery
    read: B('ELECTRICAL_Battery_1')
    write:
      toggle: B('ELECTRICAL_Battery_1_Toggle')
    variants: [press]
  external_power:
    name: External power
    read: A('EXTERNAL POWER ON:1', 'Bool')
    write:
      toggle: K('TOGGLE_EXTERNAL_POWER')
    variants: press

  # ── Breakers
  # Only the seven breakers that export a variable are synced: the others read through
  breaker_gear_relay:
    name: Landing gear relay breaker
    read: L('var_Breaker_LandingGearRelay_readonly')
    write:
      toggle: K('ELECTRICAL_BUS_TO_BUS_CONNECTION_TOGGLE', 2, 6)
    variants:
      - press
  breaker_starter:
    name: Starter relay breaker
    read: L('var_Breaker_Starter_readonly')
    write: |
      (value) => {
        if (value == state.breaker_starter) return
        write(K('ELECTRICAL_BUS_TO_CIRCUIT_CONNECTION_TOGGLE', 1, 1))
      }
  throttle_1:
    name: Left throttle
    read: A('GENERAL ENG THROTTLE LEVER POSITION:1', 'Position 16k')
    owner: pilot_flying
    location:
      press: [0.21, 0.55, 1.92]
  pms50_apga_running:
    name: PMS50 autopilot manager
    read: L('PMS50_APGA_RUNNING')
    write: none
  kas_arm:
    name: Altitude arm
    read: instrument('KAS297B_1|Index=1', 'optionalArmingMode')
  ifd_tab:
    name: IFD tab
    read: instrument('wt-ifd_1', 'tab.value.title', 'string').fallback('')
  ifd_page:
    name: IFD page
    read: instrument('wt-ifd_1', 'page.index').fallback(-1)
  kas_armed_vs:
    write: |
      (value) => {
        if (steps > 0) write(H('kas297b_100_INC')).repeat(steps)
        write(K('COVER_SET', state.hsi_course, steps, -1, value))
      }
  cover:
    name: Cover
    write: K('COVER_SET', 2, value)
  altimeter:
    name: Altimeter
    write: K('KOHLSMAN_SET', Math.round(value * 16), 0)
  cargo_door:
    name: Cargo door
    read: Z('Anim_CARGO_LEFT_Position')
    write: |
      (value) => {
        write(Z('DOOR'), value)
        expect(Math.round(value))
      }
  oat_button:
    name: OAT button
    read: O('CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON:_ButtonAnimVar')
    write: |
      (value) => {
        write(O('CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON:_ButtonAnimVar'), value)
      }
  hsi_course:
    name: HSI course
    write:
      wrap: true
      range: [0, 359]

  ap_test:
    name: Autopilot test
    on: L('var_AutopilotStartupCounter')
    write: |
      () => {
        write(L('var_AutopilotStartupCounter'), 20)
      }
  # @test the cover flips from either seat
  # @testing stays a comment, as does a comment that only holds @test
  # TODO: find the light's own variable
  # TODOS stays a comment
  test_light:
    name: Test light
    read: L('TEST_LIGHT') # @test it lights for both pilots
    write: |
      (value) => {
        // @test it goes out with the battery
        // TODO wire it to the battery
        write(L('TEST_LIGHT'), value)
      }
    owner: shared # TODO check both seats
  fuel_selector:
    name: Fuel selector
    on: K('FUEL_SELECTOR_SET')
    notes: |
      Tip: set it before the run-up
      # @test not a test note here
      # TODO not a TODO here
  # === FSC SECTION ===
  # ═══ FSC PADDED ═════════════════════════════════════════════════════════════
  # --- Fsc subsection ---
  # -- Covers
  # == TRIMS
  # - a list item
  # --flag
  # ═══
  # ──
  # ===
  # ---
  # ════════════════════════════════════════════════════════════════════════════════════════════════
  # ────────────────────────────────────────────────────────────────────────────────────────────────
  ap_master:
    name: Autopilot master
    on: K('AP_MASTER')
    ignore:
      - K('TOGGLE_FLIGHT_DIRECTOR')
    write: |
      (value) => {
        write(K('AP_MASTER'), value).every('2 frames')
        // write(K('IN_A_COMMENT'))
        const note = 'state'
        write(A("DOUBLE QUOTED", 'Bool'), value)
        const all = items.every((item) => item)
        const rule = '-'.repeat(3)
        const some = items.filter((item) => item).every((item) => item)
        const many = items
          .every((item) => item)
        write(K('AP_MASTER'), list.every((item) => item))
        write(K('AP_MASTER')); const after = list.every((item) => item)
        write(K('AP_MASTER'))
          .repeat(2)
          .every('3 frames')
        wait('1500ms')
        wait(hold)
        const done = await.wait
      }
  noted:
    name: Noted
    notes: Hold it _down_ # for a second
  noted_twice:
    name: Noted twice
    notes: 'It''s **stiff**: pull'
  after_script:
    name: After a script # with a trailing comment
    on: K('NESTED', round(value))
    note: 'quoted: value'`

const LINES = FIXTURE.split("\n")

type Token = { startIndex: number; endIndex: number; scopes: string[] }
/** A character's color and font style, as `IRawTheme`'s `fontStyle` flags: 1 italic, 2 bold, 4 underline. */
type Look = { color: string; fontStyle: number }

let loaded: Promise<{ registry: Registry; grammar: IGrammar }> | undefined

async function load(): Promise<{ registry: Registry; grammar: IGrammar }> {
  const require = createRequire(import.meta.url)
  const wasm = fs.readFileSync(require.resolve("vscode-oniguruma/release/onig.wasm"))
  await oniguruma.loadWASM(wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength))
  const registry = new textmate.Registry({
    onigLib: Promise.resolve({ createOnigScanner: (sources) => new oniguruma.OnigScanner(sources), createOnigString: (text) => new oniguruma.OnigString(text) }),
    loadGrammar: async (scope) => {
      if (scope === "source.dualinput-profile") return textmate.parseRawGrammar(fs.readFileSync(GRAMMAR, "utf8"), GRAMMAR.pathname)
      if (scope === "source.js") return textmate.parseRawGrammar(JSON.stringify(JAVASCRIPT), "javascript.json")
      return null
    },
  })
  const grammar = await registry.loadGrammar("source.dualinput-profile")
  assert.ok(grammar)
  return { registry, grammar }
}

let tokens: Promise<Token[][]> | undefined

async function tokenize(): Promise<Token[][]> {
  const { grammar } = await (loaded ??= load())
  let stack = textmate.INITIAL
  return LINES.map((line) => {
    const result = grammar.tokenizeLine(line, stack)
    stack = result.ruleStack
    return result.tokens
  })
}

/**
 * Each character's look on each of the fixture's lines, under a theme of these rules. VS Code
 * packs a token's look into its metadata, with the font style at bits 11 to 14 and the color's
 * index at bits 15 to 23, by vscode-textmate's `EncodedTokenAttributes`, which it doesn't export.
 */
async function paint(settings: IRawTheme["settings"]): Promise<Look[][]> {
  const { registry, grammar } = await (loaded ??= load())
  registry.setTheme({ settings })
  const colors = registry.getColorMap()
  let stack = textmate.INITIAL
  return LINES.map((line) => {
    const result = grammar.tokenizeLine2(line, stack)
    stack = result.ruleStack
    const looks: Look[] = []
    for (let at = 0; at < result.tokens.length; at += 2) {
      const metadata = result.tokens[at + 1]!
      const end = at + 2 < result.tokens.length ? result.tokens[at + 2]! : line.length
      for (let char = result.tokens[at]!; char < end; char++) looks[char] = { color: colors[(metadata >>> 15) & 0x1ff]!.toLowerCase(), fontStyle: (metadata >>> 11) & 0xf }
    }
    return looks
  })
}

/** The scopes of each token that covers part of `text` on the fixture's line `line`. */
async function scopesOf(line: string, text: string): Promise<string[][]> {
  const at = LINES.indexOf(line)
  assert.notEqual(at, -1, `the fixture has no line ${JSON.stringify(line)}`)
  const start = line.indexOf(text)
  assert.notEqual(start, -1, `${JSON.stringify(line)} holds no ${JSON.stringify(text)}`)
  const end = start + text.length
  tokens ??= tokenize()
  return (await tokens)[at]!.filter((token) => token.startIndex < end && token.endIndex > start).map((token) => token.scopes)
}

/** Fails unless every part of `text` on `line` carries `scope`. */
async function looks(line: string, text: string, scope: string): Promise<void> {
  for (const scopes of await scopesOf(line, text)) assert.ok(scopes.includes(scope), `${JSON.stringify(text)} in ${JSON.stringify(line)} has ${scopes.join(" ")}, not ${scope}`)
}

/** Fails if any part of `text` on `line` carries a scope that starts with `prefix`. */
async function lacks(line: string, text: string, prefix: string): Promise<void> {
  for (const scopes of await scopesOf(line, text)) assert.ok(!scopes.some((scope) => scope.startsWith(prefix)), `${JSON.stringify(text)} in ${JSON.stringify(line)} has ${scopes.join(" ")}`)
}

/** The look of the first character of `text` on `line`, under a palette alone. */
function lookOf(painted: Look[][], line: string, text: string): Look {
  const at = LINES.indexOf(line)
  assert.notEqual(at, -1, `the fixture has no line ${JSON.stringify(line)}`)
  return painted[at]![line.indexOf(text)]!
}

const KIND = "entity.name.function.kind.dualinput-profile"
const NAME = "string.other.name.dualinput-profile"
const ARGUMENT = "variable.parameter.argument.dualinput-profile"
const PUNCTUATION = "punctuation.name-call.dualinput-profile"
const GIVEN = "variable.language.given.dualinput-profile"
const STATE_KEY = "variable.other.property.entry.dualinput-profile"
const BUILTIN = "support.function.builtin.dualinput-profile"
const SCRIPT = "meta.embedded.block.javascript.dualinput-profile"
const BLOCK = "entity.name.tag.block.dualinput-profile"
const FIELD = "entity.name.tag.field.dualinput-profile"
const ENTRY = "entity.name.tag.entry.dualinput-profile"
const PLAIN = "string.unquoted.plain.dualinput-profile"
const NUMBER = "constant.numeric.dualinput-profile"
const WORD = "keyword.other.word.dualinput-profile"
const VARIANT = "constant.other.variant.dualinput-profile"
const PACE = "constant.numeric.pace.dualinput-profile"
const SECTION = "markup.heading.section.dualinput-profile"
const SUBSECTION = "markup.heading.subsection.dualinput-profile"
const COMMENT = "comment.line.number-sign.dualinput-profile"

test("a name call's kind, name, texts, and punctuation each take their own scope, and its numbers and `value` theirs from outside a call", async () => {
  const line = "    read: A('EXTERNAL POWER ON:1', 'Bool')"
  await looks(line, "A", KIND)
  await looks(line, "EXTERNAL POWER ON:1", NAME)
  await looks(line, "Bool", ARGUMENT)
  for (const at of ["(", "'", ",", ")"]) await looks(line, at, PUNCTUATION)
  await looks("    read: instrument('KAS297B_1|Index=1', 'optionalArmingMode')", "optionalArmingMode", ARGUMENT)
  const numbers = "      toggle: K('ELECTRICAL_BUS_TO_BUS_CONNECTION_TOGGLE', 2, 6)"
  await looks(numbers, "2", NUMBER)
  await looks(numbers, "6", NUMBER)
  const marked = "    write: K('COVER_SET', 2, value)"
  await looks(marked, "2", NUMBER)
  await looks(marked, "value", GIVEN)
  await looks("    read: instrument('KAS297B_1|Index=1', 'optionalArmingMode')", "instrument", KIND)
  await looks("    read: instrument('KAS297B_1|Index=1', 'optionalArmingMode')", "KAS297B_1|Index=1", NAME)
  await looks("    read: Z('Anim_CARGO_LEFT_Position')", "Z", KIND)
  await looks("    read: Z('Anim_CARGO_LEFT_Position')", "Anim_CARGO_LEFT_Position", NAME)
  await looks("        write(Z('DOOR'), value)", "Z", KIND)
  await looks("    read: O('CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON:_ButtonAnimVar')", "O", KIND)
  await looks("    read: O('CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON:_ButtonAnimVar')", "CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON:_ButtonAnimVar", NAME)
  await looks("        write(O('CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON:_ButtonAnimVar'), value)", "O", KIND)
  await looks("      - K('TOGGLE_FLIGHT_DIRECTOR')", "K", KIND)
  await looks("      - K('TOGGLE_FLIGHT_DIRECTOR')", "TOGGLE_FLIGHT_DIRECTOR", NAME)
  const nested = "    on: K('NESTED', round(value))"
  await lacks(nested, "round", ARGUMENT)
  await looks(nested, "value", GIVEN)
  await looks(nested, "))", PUNCTUATION)
})

test("an instrument()'s `.fallback()` takes the call's own color, and its value looks as a call's argument", async () => {
  const text = "    read: instrument('wt-ifd_1', 'tab.value.title', 'string').fallback('')"
  await looks(text, "fallback", KIND)
  await looks(text, "('')", PUNCTUATION)
  const number = "    read: instrument('wt-ifd_1', 'page.index').fallback(-1)"
  await looks(number, "fallback", KIND)
  await looks(number, "-1", NUMBER)
  await lacks(number, "fallback", PLAIN)
})

test("a script is JavaScript, with Dual Input's names painted at every depth", async () => {
  await looks("        if (value == state.breaker_starter) return", "if", SCRIPT)
  await looks("        if (value == state.breaker_starter) return", "if", "keyword.control.js")
  await looks("      (value) => {", "value", GIVEN)
  await looks("        if (value == state.breaker_starter) return", "value", GIVEN)
  await looks("        if (value == state.breaker_starter) return", "state", GIVEN)
  await looks("        if (value == state.breaker_starter) return", "breaker_starter", STATE_KEY)
  const call = "        write(K('ELECTRICAL_BUS_TO_CIRCUIT_CONNECTION_TOGGLE', 1, 1))"
  await looks(call, "write", BUILTIN)
  await looks(call, "K", KIND)
  await looks(call, "ELECTRICAL_BUS_TO_CIRCUIT_CONNECTION_TOGGLE", NAME)
  await looks(call, "1", NUMBER)
  // In a call's arguments, `state`, its keys, and `value` look as they do in the rest of the script, and a script's own
  // variable takes the text color.
  const given = "        write(K('COVER_SET', state.hsi_course, steps, -1, value))"
  await looks(given, "state", GIVEN)
  await looks(given, "hsi_course", STATE_KEY)
  await looks(given, "-1", NUMBER)
  await looks(given, "value", GIVEN)
  await lacks(given, "steps", "variable")
  const chain = "        if (steps > 0) write(H('kas297b_100_INC')).repeat(steps)"
  await looks(chain, "repeat", BUILTIN)
  await looks(chain, "kas297b_100_INC", NAME)
  await looks(chain, "steps", "variable.other.readwrite.js")
  const every = "        write(K('AP_MASTER'), value).every('2 frames')"
  await looks(every, "every", BUILTIN)
  await looks(every, "value", GIVEN)
  await looks("        write(A(\"DOUBLE QUOTED\", 'Bool'), value)", "DOUBLE QUOTED", NAME)
  await looks("        expect(Math.round(value))", "expect", BUILTIN)
  await looks("        expect(Math.round(value))", "value", GIVEN)
  // `wait()` looks as `write()` does, with a pace written out as `.every()`'s looks, and its own name elsewhere keeps
  // JavaScript's look.
  await looks("        wait('1500ms')", "wait", BUILTIN)
  await looks("        wait('1500ms')", "1500ms", PACE)
  await looks("        wait(hold)", "wait", BUILTIN)
  await lacks("        const done = await.wait", "wait", BUILTIN)
})

test("an expression in a write line's call looks as it does in a script's call", async () => {
  const line = "    write: K('KOHLSMAN_SET', Math.round(value * 16), 0)"
  await looks(line, "K", KIND)
  await looks(line, "KOHLSMAN_SET", NAME)
  await looks(line, "value", GIVEN)
  await looks(line, "16", NUMBER)
  // JavaScript's own names take the text color, as a script's own variables do in a script's call.
  await lacks(line, "Math", ARGUMENT)
  await lacks(line, "round", ARGUMENT)
  // The call holds the whole expression, its brackets included, up to the call's own `)`.
  await looks(line, "Math.round(value * 16), 0)", "meta.name-call.dualinput-profile")
})

test("a script's .every() and .repeat() are Dual Input's only in a chain that write() starts, on one line or across several", async () => {
  await lacks("        const all = items.every((item) => item)", "every", BUILTIN)
  await lacks("        const rule = '-'.repeat(3)", "repeat", BUILTIN)
  await lacks("        const some = items.filter((item) => item).every((item) => item)", "every", BUILTIN)
  await lacks("          .every((item) => item)", "every", BUILTIN)
  await lacks("        write(K('AP_MASTER'), list.every((item) => item))", "every", BUILTIN)
  await looks("        write(K('AP_MASTER'), list.every((item) => item))", "AP_MASTER", NAME)
  await lacks("        write(K('AP_MASTER')); const after = list.every((item) => item)", "every", BUILTIN)
  await looks("          .repeat(2)", "repeat", BUILTIN)
  await looks("          .every('3 frames')", "every", BUILTIN)
  await looks("          .every('3 frames')", "3 frames", PACE)
})

test("a script's comments and strings hold no names", async () => {
  await lacks("        // write(K('IN_A_COMMENT'))", "write", BUILTIN)
  await lacks("        // write(K('IN_A_COMMENT'))", "K", KIND)
  await looks("        // write(K('IN_A_COMMENT'))", "IN_A_COMMENT", "comment.line.double-slash.js")
  await lacks("        const note = 'state'", "state", GIVEN)
})

const NOTE = "meta.test-note.dualinput-profile"
const NOTE_WORD = "keyword.other.test.dualinput-profile"

test("a test note's @test and text take the note's scopes, on its own line, after a value, and in a script, and its `#` stays a comment", async () => {
  const own = "  # @test the cover flips from either seat"
  await looks(own, "@test", NOTE_WORD)
  await looks(own, "the cover flips from either seat", NOTE)
  await looks(own, "#", COMMENT)
  await lacks(own, "#", NOTE)
  const after = "    read: L('TEST_LIGHT') # @test it lights for both pilots"
  await looks(after, "@test", NOTE_WORD)
  await looks(after, "it lights for both pilots", NOTE)
  await lacks(after, "TEST_LIGHT", NOTE)
  const script = "        // @test it goes out with the battery"
  await looks(script, "@test", NOTE_WORD)
  await looks(script, "it goes out with the battery", NOTE)
  await lacks(script, "//", NOTE)
  await lacks("  # @testing stays a comment, as does a comment that only holds @test", "@test", NOTE)
})

const TODO = "keyword.other.todo.dualinput-profile"

test("a TODO's word takes its scope, on its own line, after a value, and in a script, and the rest of its line stays a comment", async () => {
  const own = "  # TODO: find the light's own variable"
  await looks(own, "TODO", TODO)
  await looks(own, "# TODO: find the light's own variable", COMMENT)
  await lacks(own, ": find the light's own variable", TODO)
  const after = "    owner: shared # TODO check both seats"
  await looks(after, "TODO", TODO)
  await lacks(after, "shared", TODO)
  await lacks(after, " check both seats", TODO)
  const script = "        // TODO wire it to the battery"
  await looks(script, "TODO", TODO)
  await lacks(script, " wire it to the battery", TODO)
  await lacks("  # TODOS stays a comment", "TODOS", TODO)
})

test("any block but a write function's is text, so a `#` line in one is neither a comment, a test note, nor a TODO, and it ends at the first line not indented below its key", async () => {
  await looks("    notes: |", "notes", FIELD)
  await looks("    notes: |", "|", "punctuation.definition.block.scalar.dualinput-profile")
  for (const line of ["      Tip: set it before the run-up", "      # @test not a test note here", "      # TODO not a TODO here"]) {
    await looks(line, line.trim(), "string.unquoted.block.dualinput-profile")
    for (const scope of ["comment", NOTE, TODO, FIELD]) await lacks(line, line.trim(), scope)
  }
  await looks("  # === FSC SECTION ===", "# === FSC SECTION ===", SECTION)
})

test("notes for pilots show their bold, their underlines, and their lists' markers, in a block and on their key's line", async () => {
  const BOLD = "markup.bold.dualinput-profile"
  const UNDERLINE = "markup.underline.dualinput-profile"
  const ITEM = "punctuation.definition.block.sequence.item.dualinput-profile"
  await looks("notes: |   # what pilots read", "notes", "entity.name.tag.block.dualinput-profile")
  await looks("notes: |   # what pilots read", "# what pilots read", "comment.line.number-sign.dualinput-profile")
  const first = "  Set the **failure rate** to 0, and turn it _slowly_."
  await looks(first, "**failure rate**", BOLD)
  await looks(first, "_slowly_", UNDERLINE)
  for (const scope of [BOLD, UNDERLINE]) await lacks(first, " to 0, and turn it ", scope)
  const item = "  - Read fuel_pump_1 *twice*, 5 * 3"
  await looks(item, "-", ITEM)
  await looks(item, "*twice*", UNDERLINE)
  for (const text of ["fuel_pump_1", "5 * 3"]) await lacks(item, text, UNDERLINE)
  await looks("  12. Then **all _of_ it**", "12.", ITEM)
  await looks("  12. Then **all _of_ it**", "_of_", UNDERLINE)
  await looks("  12. Then **all _of_ it**", "**all _of_ it**", BOLD)
  await looks("    notes: Hold it _down_ # for a second", "_down_", UNDERLINE)
  await looks("    notes: Hold it _down_ # for a second", "# for a second", "comment.line.number-sign.dualinput-profile")
  await looks("    notes: 'It''s **stiff**: pull'", "**stiff**", BOLD)
})

test("a script ends at the first line not indented below its key", async () => {
  await looks("  after_script:", "after_script", ENTRY)
  await lacks("  after_script:", "after_script", SCRIPT)
  await looks("  throttle_1:", "throttle_1", ENTRY)
})

test("blocks, fields, and entries' keys take their own scopes", async () => {
  await looks("state:", "state", BLOCK)
  await looks("maker: Black Square", "maker", BLOCK)
  await looks("  battery:", "battery", ENTRY)
  await looks("  copilot:", "copilot", ENTRY)
  await looks("checklist:", "checklist", BLOCK)
  await looks("  map_page:", "map_page", ENTRY)
  await looks("    value: Map page", "value", FIELD)
  await looks("    name: Battery", "name", FIELD)
  await looks("    read: B('ELECTRICAL_Battery_1')", "read", FIELD)
  await looks("    on: K('AP_MASTER')", "on", FIELD)
  await looks("      toggle: B('ELECTRICAL_Battery_1_Toggle')", "toggle", FIELD)
  await looks("  variants:", "variants", FIELD)
  await looks("    location:", "location", FIELD)
})

test("a variant ID takes the variant scope where `aircraft:` declares it and where a `variants` list and a `location` map use it", async () => {
  await looks("    press: bksq-aircraft-baronpropress", "press", VARIANT)
  await looks("    press: bksq-aircraft-baronpropress", "bksq-aircraft-baronpropress", PLAIN)
  await looks("    variants: [press]", "variants", FIELD)
  await looks("    variants: [press]", "press", VARIANT)
  await looks("    variants: [press]", "[", "punctuation.definition.sequence.begin.dualinput-profile")
  await looks("    variants: press", "press", VARIANT)
  await looks("      - press", "press", VARIANT)
  await looks("      - press", "-", "punctuation.definition.block.sequence.item.dualinput-profile")
  await looks("      press: [0.21, 0.55, 1.92]", "press", VARIANT)
  await looks("      press: [0.21, 0.55, 1.92]", "0.21", NUMBER)
  await looks("    owner: pilot_flying", "owner", FIELD)
})

test("a `*` in a variant's path stands apart from the path around it, on the variant's line and below it", async () => {
  const wildcard = "keyword.operator.wildcard.dualinput-profile"
  await looks("    skis: bksq-aircraft-baronpro/presets/*/baron_*_skis", "skis", VARIANT)
  await looks("    skis: bksq-aircraft-baronpro/presets/*/baron_*_skis", "bksq-aircraft-baronpro/presets/", PLAIN)
  await looks("    skis: bksq-aircraft-baronpro/presets/*/baron_*_skis", "*", wildcard)
  await looks("    skis: bksq-aircraft-baronpro/presets/*/baron_*_skis", "_skis", PLAIN)
  await looks("      - bksq-aircraft-baronpro/presets/blacksquare/baron_*_floats", "-", "punctuation.definition.block.sequence.item.dualinput-profile")
  await looks("      - bksq-aircraft-baronpro/presets/blacksquare/baron_*_floats", "*", wildcard)
  await looks("      - bksq-aircraft-baronpro/presets/blacksquare/baron_*_floats", "baron_", PLAIN)
})

test("an import or a display written as a key looks as a bare one does, with a key's colon, and its `variants` names variants", async () => {
  await looks("  - radio", "radio", PLAIN)
  await looks("  - garmin/gns-430:", "-", "punctuation.definition.block.sequence.item.dualinput-profile")
  await looks("  - garmin/gns-430:", "garmin/gns-430", PLAIN)
  await looks("  - garmin/gns-430:", ":", "punctuation.separator.key-value.mapping.dualinput-profile")
  await looks("      variants: [press]", "variants", FIELD)
  await looks("      variants: [press]", "press", VARIANT)
  await looks("  - AS530:   # the GPS", "AS530", PLAIN)
  await looks("  - AS530:   # the GPS", "# the GPS", COMMENT)
  await looks("        - press", "press", VARIANT)
  await looks("      - K('TOGGLE_FLIGHT_DIRECTOR')", "TOGGLE_FLIGHT_DIRECTOR", NAME)
  // A colon in an item's comment makes no key of the item.
  await looks("  - AS1000_MFD   # note: check the knobs", "AS1000_MFD", PLAIN)
  await looks("  - AS1000_MFD   # note: check the knobs", "# note: check the knobs", COMMENT)
  await lacks("  - AS1000_MFD   # note: check the knobs", ":", "punctuation.separator.key-value")
  await looks("  - 'AS430|Index=1':", "AS430|Index=1", "string.quoted.single.dualinput-profile")
  await looks("  - 'AS430|Index=1':", ":", "punctuation.separator.key-value.mapping.dualinput-profile")
  // A variant left out takes the variant scope, its `-` with it.
  await looks("      variants: -press", "-press", VARIANT)
})

test("a pace takes the pace scope, in the YAML and in a chain's .every()", async () => {
  await looks("  pace: 2 frames", "2 frames", PACE)
  await looks("        write(K('AP_MASTER'), value).every('2 frames')", "2 frames", PACE)
  await lacks("name: Baron 58P Professional", "58P", PACE)
})

test("values, numbers, and YAML's punctuation take their own scopes", async () => {
  await looks("name: Baron 58P Professional", "Baron 58P Professional", PLAIN)
  await looks("    press: bksq-aircraft-baronpropress", "bksq-aircraft-baronpropress", PLAIN)
  await looks("    name: After a script # with a trailing comment", "After a script", PLAIN)
  await lacks("    name: After a script # with a trailing comment", "# with", PLAIN)
  await looks("    name: After a script # with a trailing comment", "# with a trailing comment", COMMENT)
  await looks("    note: 'quoted: value'", "quoted: value", "string.quoted.single.dualinput-profile")
  await looks("    note: 'quoted: value'", "'", "punctuation.definition.string.begin.dualinput-profile")
  await lacks("    read: B('ELECTRICAL_Battery_1')", "B('", PLAIN)
  await lacks("      wrap: true", "true", PLAIN)
  await looks("    hip: [-0.282, 0.212, -0.09]", "-0.282", NUMBER)
  await looks("      range: [0, 359]", "359", NUMBER)
  await looks("      range: [0, 359]", "[", "punctuation.definition.sequence.begin.dualinput-profile")
  await looks("      range: [0, 359]", ",", "punctuation.separator.sequence.dualinput-profile")
  await looks("maker: Black Square", ":", "punctuation.separator.key-value.mapping.dualinput-profile")
  await looks("      - K('TOGGLE_FLIGHT_DIRECTOR')", "-", "punctuation.definition.block.sequence.item.dualinput-profile")
  await looks("    write: |", "|", "punctuation.definition.block.scalar.dualinput-profile")
  await looks("        if (value == state.breaker_starter) return", ".", "punctuation.accessor.dualinput-profile")
})

test("the format's words take the keyword scope", async () => {
  await looks("status: experimental", "experimental", WORD)
  await looks("    owner: pilot_flying", "pilot_flying", WORD)
  await looks("    write: none", "none", WORD)
  await looks("      wrap: true", "true", WORD)
  await lacks("name: Baron 58P Professional", "Professional", "keyword")
})

test("headings take a section's or a subsection's scope, in each of their forms, and other comments stay comments", async () => {
  for (const line of ["  # ═══ ELECTRICAL", "  # === FSC SECTION ===", "  # ═══ FSC PADDED ═════════════════════════════════════════════════════════════"]) {
    await looks(line, line.trim(), SECTION)
    await looks(line, line.trim(), COMMENT)
  }
  for (const line of ["  # ── Breakers", "  # --- Fsc subsection ---", "  # -- Covers"]) await looks(line, line.trim(), SUBSECTION)
  await looks("  # == TRIMS", "# == TRIMS", SECTION)
  const prose = "  # Only the seven breakers that export a variable are synced: the others read through"
  await looks(prose, prose.trim(), COMMENT)
  await lacks(prose, prose.trim(), "markup.heading")
  await lacks(prose, "export", FIELD)
  for (const line of ["  # - a list item", "  # --flag"]) await lacks(line, line.trim(), "markup.heading")
})

test("a divider, a heading with no title, takes a section's look whichever its character", async () => {
  for (const line of ["  # ═══", "  # ──", "  # ===", "  # ---", `  # ${"═".repeat(96)}`, `  # ${"─".repeat(96)}`]) {
    await looks(line, line.trim(), SECTION)
    await looks(line, line.trim(), COMMENT)
  }
})

for (const palette of ["dark", "light"] as const) {
  test(`the ${palette} palette colors every character, over a theme with a rule for each of its scopes`, async () => {
    // A theme's rule for the very scope a token carries is the most a theme can do, so the palette
    // outranking these outranks any theme. VS Code puts an author's and an extension's rules after
    // the theme's, as this does.
    const scopes = new Set((await (tokens ??= tokenize())).flat().flatMap((token) => token.scopes))
    const theme = [...scopes].map((scope) => ({ scope, settings: { foreground: "#ff00ff", fontStyle: "italic bold underline" } }))
    const rules = PALETTES[palette] as IRawTheme["settings"]
    const base = { settings: { foreground: "#ff00ff", background: "#000000" } }
    const ours = await paint([base, ...rules])
    const theirs = await paint([base, ...theme, ...rules])
    ours.forEach((line, at) =>
      line.forEach((look, char) => {
        const where = `${JSON.stringify(LINES[at]!.slice(char, char + 12))} in ${JSON.stringify(LINES[at])}`
        assert.notEqual(look.color, "#ff00ff", `${where} has no color of the palette's`)
        assert.deepEqual(theirs[at]![char], look, `the theme colors ${where}`)
      }),
    )
  })

  test(`the ${palette} palette gives each name one look wherever it's declared and used, and tells the looks apart`, async () => {
    const painted = await paint([{ settings: { foreground: "#ff00ff" } }, ...(PALETTES[palette] as IRawTheme["settings"])])
    // A block's key and an entry's key are what an author navigates by, and a field's key sits under them.
    const block = lookOf(painted, "state:", "state")
    const field = lookOf(painted, "    name: Battery", "name")
    const entry = lookOf(painted, "  battery:", "battery")
    assert.deepEqual(entry, block)
    assert.notDeepEqual(field, entry)
    assert.deepEqual(lookOf(painted, "        if (value == state.breaker_starter) return", "breaker_starter"), entry)
    assert.deepEqual(lookOf(painted, "        write(K('COVER_SET', state.hsi_course, steps, -1, value))", "hsi_course"), entry)
    // `value` looks the same in a script and in a name call, on a YAML line or in a script.
    const given = lookOf(painted, "        if (value == state.breaker_starter) return", "value")
    assert.deepEqual(lookOf(painted, "    write: K('COVER_SET', 2, value)", "value"), given)
    assert.deepEqual(lookOf(painted, "        write(K('COVER_SET', state.hsi_course, steps, -1, value))", "value"), given)
    assert.deepEqual(lookOf(painted, "        write(K('COVER_SET', state.hsi_course, steps, -1, value))", "steps"), lookOf(painted, "        if (steps > 0) write(H('kas297b_100_INC')).repeat(steps)", "steps"))
    // A variant ID looks the same where it's declared and where it's used, as a value the format reads does.
    const variant = lookOf(painted, "    press: bksq-aircraft-baronpropress", "press")
    for (const line of ["    variants: [press]", "    variants: press", "      - press", "      press: [0.21, 0.55, 1.92]"]) assert.deepEqual(lookOf(painted, line, "press"), variant)
    // A test note looks the same wherever it's written, its @test in its text's color and bold, and apart from a comment.
    const note = lookOf(painted, "  # @test the cover flips from either seat", "the cover")
    const noteWord = lookOf(painted, "  # @test the cover flips from either seat", "@test")
    assert.deepEqual(noteWord, { ...note, fontStyle: 2 })
    for (const line of ["    read: L('TEST_LIGHT') # @test it lights for both pilots", "        // @test it goes out with the battery"]) {
      assert.deepEqual(lookOf(painted, line, "@test"), noteWord, line)
      assert.deepEqual(lookOf(painted, line, "it "), note, line)
    }
    assert.notDeepEqual(note, lookOf(painted, "  # @testing stays a comment, as does a comment that only holds @test", "@testing"))
    // A TODO's word looks the same wherever it's written, bold in a color no other look takes, and the rest of its line a comment's.
    const todoLine = "  # TODO: find the light's own variable"
    const todo = lookOf(painted, todoLine, "TODO")
    const comment = lookOf(painted, "  # Only the seven breakers that export a variable are synced: the others read through", "Only")
    assert.equal(todo.fontStyle, 2)
    assert.deepEqual(lookOf(painted, todoLine, "find"), comment)
    for (const [line, rest] of [["    owner: shared # TODO check both seats", "check"], ["        // TODO wire it to the battery", "wire"]]) {
      assert.deepEqual(lookOf(painted, line!, "TODO"), todo, line)
      assert.deepEqual(lookOf(painted, line!, rest!), comment, line)
    }
    const colored = painted.flat().filter((look) => look.color === todo.color).length
    assert.equal(colored, 3 * "TODO".length, "only the three TODOs' words take a TODO's color")
    const number = lookOf(painted, "      range: [0, 359]", "359")
    for (const [line, text] of [["  pace: 2 frames", "2 frames"], ["        write(K('AP_MASTER'), value).every('2 frames')", "2 frames"], ["    write: none", "none"], ["    owner: pilot_flying", "pilot_flying"], ["    write: K('COVER_SET', 2, value)", "2"], ["        write(K('ELECTRICAL_BUS_TO_CIRCUIT_CONNECTION_TOGGLE', 1, 1))", "1"]]) {
      assert.deepEqual(lookOf(painted, line!, text!), number, `${text} looks like a number`)
    }
    assert.deepEqual(variant, number)
    // Text an author writes looks the same as a value in the YAML and as a string in a script.
    const plain = lookOf(painted, "    name: Battery", "Battery")
    assert.deepEqual(lookOf(painted, "        const note = 'state'", "state"), plain)
    assert.notDeepEqual(plain, number)
    const call = "    read: A('EXTERNAL POWER ON:1', 'Bool')"
    const parts = ["A", "EXTERNAL", "Bool", "("].map((text) => lookOf(painted, call, text))
    assert.equal(new Set(parts.map((look) => JSON.stringify(look))).size, parts.length, "a name call's kind, name, arguments, and punctuation share a look")
  })
}
