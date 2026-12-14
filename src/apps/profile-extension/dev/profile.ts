// The lines of the Black Square Baron 58P's profile that the bench's editor shows, copied from
// tools/test-profiles/aircraft/bksq-baronpro.yaml with their line numbers there, so an edit to the profile moves no picture, and with
// two `@test` notes after the doors' values, which the Testing panel's scenes in tests-notes.ts list, and a few lines of
// the Cessna 172's, which only the docs' own scenes show. VS Code
// tokenizes a file from its first line, and the grammar reads an entry by the block it sits in, so the regions run in the
// file's order, and each starts at an entry's key or a comment, between two entries. A region that starts below its
// section's heading has the heading before it, as a region of one line, so the breadcrumbs name its section.
//
// What `serve` reads of a profile to place its lenses, boxes, and the variant filter's folds, this reads of these lines
// alone: each entry's key, name, `read:` or `on:` line, whether it writes, whether the pilot flying owns it, its
// `variants`, and its last line, and the lines of `displays:` and `variants:`.

/** A run of the profile's lines, from line `from`, counted from 1 as the editor counts them. */
export type Region = { from: number; text: string }

export const REGIONS: Region[] = [
  { from: 1, text: String.raw`maker: Black Square
name: Baron 58P Professional
status: partial
authors: Dual Input

aircraft:
  variants:
    press: bksq-aircraft-baronpropress

# The tablet, the one display of the package's own that takes presses on its screen; its radios and
# engine monitor take knobs and buttons, and the GTNs are other packages' (read in
# bksq-aircraft-baronpro 0.1.1, panel.*\PANEL.CFG and the gauges' JavaScript).
displays:
  - BlackSquareTablet

state:
  # ═══ ELECTRICAL ═════════════════════════════════════════════════════════════════════════════════
  battery:
    name: Battery
    read: B('ELECTRICAL_Battery_1')
    write:
      toggle: B('ELECTRICAL_Battery_1_Toggle')
  alternator_1:
    name: Left alternator
    read: B('ELECTRICAL_Alternator_1')
    write:
      toggle: B('ELECTRICAL_Alternator_1_Toggle')
  alternator_2:
    name: Right alternator
    read: B('ELECTRICAL_Alternator_2')
    write:
      toggle: B('ELECTRICAL_Alternator_2_Toggle')
  avionics_master:
    name: Avionics master
    read: B('ELECTRICAL_Avionics_Bus_1')
    write:
      toggle: B('ELECTRICAL_Avionics_Bus_1_Toggle')` },
  { from: 224, text: String.raw`  # ═══ ENGINE LEVERS ══════════════════════════════════════════════════════════════════════════════
  throttle_1:
    name: Left throttle
    read: A('GENERAL ENG THROTTLE LEVER POSITION:1', 'Position 16k')
    write: A('GENERAL ENG THROTTLE LEVER POSITION:1', 'Position 16k')
    owner: pilot_flying
  throttle_2:
    name: Right throttle
    read: A('GENERAL ENG THROTTLE LEVER POSITION:2', 'Position 16k')
    write: A('GENERAL ENG THROTTLE LEVER POSITION:2', 'Position 16k')
    owner: pilot_flying
  propeller_1:
    name: Left propeller
    read: A('GENERAL ENG PROPELLER LEVER POSITION:1', 'Position 16k')
    write: K('PROP_PITCH1_SET')
    owner: pilot_flying
  propeller_2:
    name: Right propeller
    read: A('GENERAL ENG PROPELLER LEVER POSITION:2', 'Position 16k')
    write: K('PROP_PITCH2_SET')
    owner: pilot_flying
  mixture_1:
    name: Left mixture
    read: L('BKSQ_MixtureLeverPosition_1')
    write: L('BKSQ_MixtureLeverPosition_1')
    owner: pilot_flying
  mixture_2:
    name: Right mixture
    read: L('BKSQ_MixtureLeverPosition_2')
    write: L('BKSQ_MixtureLeverPosition_2')
    owner: pilot_flying
  friction_lock:
    name: Friction lock
    read: L('var_FrictionLock')
    write: L('var_FrictionLock')

  # ── Cowl flaps ──────────────────────────────────────────────────────────────────────────────────
  cowl_flap_1:
    name: Left cowl flap
    read: A('RECIP ENG COWL FLAP POSITION:1', 'Position 16k')
    write: K('COWLFLAP1_SET')
  cowl_flap_2:
    name: Right cowl flap
    read: A('RECIP ENG COWL FLAP POSITION:2', 'Position 16k')
    write: K('COWLFLAP2_SET')

  # ── Magnetos and starters ───────────────────────────────────────────────────────────────────────
  # The knob's animation code springs position 4 back to 3 once the return time is 0.5s old, and
  # only a click sets that time, so a written 4 would snap straight back; the far-future time holds
  # it at 4 until the other pilot lets go and 3 arrives (read in bksq-aircraft-baronpro 0.1.1,
  # BaronProfessional_Base_INT.xml, ELECTRICAL_Switch_Magneto_1).
  ignition_1:
    name: Left ignition
    read: L('BKSQ_IgnitionPosition_1')
    write: |
      (value) => {
        if (value == 4) {
          write(L('starterKnobReturnTime_L'), 1000000000)
        }
        write(L('BKSQ_IgnitionPosition_1'), value)
      }
  ignition_2:
    name: Right ignition
    read: L('BKSQ_IgnitionPosition_2')
    write: |
      (value) => {
        if (value == 4) {
          write(L('starterKnobReturnTime_R'), 1000000000)
        }
        write(L('BKSQ_IgnitionPosition_2'), value)
      }
  prop_sync:
    name: Prop sync
    read: L('var_PropSyncSwitch')
    write: L('var_PropSyncSwitch')

  # ═══ FLIGHT CONTROLS ════════════════════════════════════════════════════════════════════════════
  flaps:
    name: Flaps
    read: A('FLAPS HANDLE PERCENT', 'Position 16k')
    write: K('FLAPS_SET')
  gear:
    name: Landing gear
    read: A('GEAR HANDLE POSITION', 'Bool')
    write: B('LANDING_GEAR_Gear_Set')
  gear_crank_handle:
    name: Gear crank handle
    read: L('var_manualExtensionHandleDeployed')
    write: L('var_manualExtensionHandleDeployed')
  gear_crank_turns:
    name: Gear crank
    read: L('var_manualExtensionHandleTurns')
    write: L('var_manualExtensionHandleTurns')
  gear_pump:
    name: Gear crank pump
    on: K('GEAR_PUMP')
    write: K('GEAR_PUMP')` },
  { from: 354, text: String.raw`  # ═══ AUTOPILOT ══════════════════════════════════════════════════════════════════════════════════` },
  { from: 424, text: String.raw`  go_around:
    name: Go around
    on: K('AUTO_THROTTLE_TO_GA')
    write: K('AUTO_THROTTLE_TO_GA')
  ap_pitch_up:
    name: Autopilot pitch up
    on: K('AP_PITCH_REF_INC_UP')
    write: K('AP_PITCH_REF_INC_UP')
  ap_pitch_down:
    name: Autopilot pitch down
    on: K('AP_PITCH_REF_INC_DN')
    write: K('AP_PITCH_REF_INC_DN')
  ap_test:
    name: Autopilot test
    on: L('var_AutopilotStartupCounter')
    write: |
      () => {
        write(L('var_AutopilotStartupCounter'), 20)
      }` },
  { from: 444, text: String.raw`  # ── Altitude selector ───────────────────────────────────────────────────────────────────────────
  ap_altitude:
    name: Selected altitude
    read: A('AUTOPILOT ALTITUDE LOCK VAR', 'Feet')
    write: |
      (value) => {
        write(K('AP_ALT_VAR_SET_ENGLISH'), Math.round(value))
      }
  kas_vs_adjust:
    name: Altitude selector knob pulled
    read: L('var_VsAdjustMode')
    write: L('var_VsAdjustMode')
  kas_arm:
    name: Altitude arm
    read: instrument('KAS297B_1|Index=1', 'optionalArmingMode')
    write:
      toggle: H('kas297b_ArmButton')
  kas_armed_vs:
    name: Armed vertical speed
    read: instrument('KAS297B_1|Index=1', 'armedVerticalSpeed')
    write: |
      (value) => {
        const vsHold = state.pms50_apga_running
          ? state.pms50_apga_vertical_mode > 0
          : state.ap_vs_hold == 1
        if (state.kas_vs_adjust != 1 || vsHold) {
          return
        }
        const steps = Math.round((value - state.kas_armed_vs) / 100)
        if (steps > 0) {
          write(H('kas297b_100_INC')).repeat(steps)
        } else if (steps < 0) {
          write(H('kas297b_100_DEC')).repeat(-steps)
        }
      }
` },
  { from: 706, text: String.raw`  # ═══ PRESSURIZATION ═════════════════════════════════════════════════════════════════════════════
  cabin_altitude_goal:
    name: Cabin altitude
    read: L('var_pressurizationGoal')
    write: L('var_pressurizationGoal')
  cabin_climb_rate:
    name: Cabin rate
    read: L('var_pressurizationClimbRate')
    write: L('var_pressurizationClimbRate')
  pressurization_mode:
    name: Pressurization mode
    read: L('var_pressurizationPress')
    write: L('var_pressurizationPress')
  pressurization_test:
    name: Pressurization test
    read: L('var_pressurizationTest')
    write: L('var_pressurizationTest')
  door_seal_primary:
    name: Door seal
    read: L('var_doorSealPrimaryInflate')
    write: L('var_doorSealPrimaryInflate')
  door_seal_pump_power:
    name: Door seal pump
    read: A('CIRCUIT SWITCH ON:34', 'Bool')
    write:
      toggle: K('ELECTRICAL_CIRCUIT_TOGGLE', 34)
  door_seal_standby_air:
    name: Standby door seal air
    read: L('var_doorSealStandbyAirValve')
    write: L('var_doorSealStandbyAirValve')
  door_seal_standby:
    name: Standby door seal
    read: L('var_doorSealStandbyInflate')
    write: L('var_doorSealStandbyInflate')
  co_test:
    name: CO detector test
    read: L('var_CoTest')
    write: L('var_CoTest')

  # ═══ DOORS AND EXTERIOR ═════════════════════════════════════════════════════════════════════════
  pilot_door:
    name: Pilot door
    read: L('bksq_PilotDoor')  # @test the door opens for both pilots
    write: L('bksq_PilotDoor')
  cabin_door:
    name: Cabin door
    read: L('bksq_CabinDoor')
    write: L('bksq_CabinDoor')  # @test closing it seals the cabin on both sides
  nose_door:
    name: Nose door
    read: L('bksq_NoseDoor')
    write: L('bksq_NoseDoor')
  storm_window:
    name: Storm window
    read: L('bksq_stormWindow')
    write: L('bksq_stormWindow')
  pilot_door_bypass:
    name: Pilot door pressure bypass
    read: L('var_PilotDoorPressureBypass')
    write: L('var_PilotDoorPressureBypass')
  cabin_door_bypass:
    name: Cabin door pressure bypass
    read: L('var_CabinDoorPressureBypass')
    write: L('var_CabinDoorPressureBypass')` },
  { from: 791, text: String.raw`  # ═══ RADIOS ═════════════════════════════════════════════════════════════════════════════════════` },
  { from: 872, text: String.raw`  transponder_ident:
    name: Transponder ident
    on: K('XPNDR_IDENT_ON')
    write: K('XPNDR_IDENT_ON')` },
  { from: 925, text: String.raw`  # ── Volume knobs, whose step per event no source gives ──────────────────────────────────────────
  com1_volume_up:
    name: COM 1 volume up
    on: K('COM1_VOLUME_INC')
    write: K('COM1_VOLUME_INC')
  com1_volume_down:
    name: COM 1 volume down
    on: K('COM1_VOLUME_DEC')
    write: K('COM1_VOLUME_DEC')
  com2_volume_up:
    name: COM 2 volume up
    on: K('COM2_VOLUME_INC')
    write: K('COM2_VOLUME_INC')` },
]

/**
 * The lines of the Cessna 172's profile that the docs' What to expect page shows, copied from
 * profiles/aircraft/asobo-c172sp.yaml with their line numbers there, as the Baron's are: a lever and a brake read and
 * set by the sim's own names, and the clock's mode, read from the clock's gauge code and set by a write function.
 */
const C172_REGIONS: Region[] = [
  { from: 46, text: String.raw`state:
  # ═══ Mixture, Throttle, Trim, Flaps, Parking Brake ══════════════════════════════════════════════
  mixture:
    name: Mixture
    read: A('GENERAL ENG MIXTURE LEVER POSITION:1', 'Position 16k')
    tolerance: 100
    write: K('MIXTURE1_SET')
    owner: pilot_flying
  throttle:
    name: Throttle
    read: A('GENERAL ENG THROTTLE LEVER POSITION:1', 'Position 16k')
    tolerance: 100
    write: K('THROTTLE1_SET')
    owner: pilot_flying
  trim:
    name: Trim
    read: A('ELEVATOR TRIM PCT', 'Position 16k')
    write: K('ELEVATOR_TRIM_SET')
    owner: pilot_flying
  flaps:
    name: Flaps
    read: A('FLAPS HANDLE PERCENT', 'Position 16k')
    write: K('FLAPS_CONTINUOUS_SET')
  parking_brake:
    name: Parking Brake
    read: A('BRAKE PARKING POSITION', 'Percent')
    write: K('PARKING_BRAKE_SET')

  # ═══ Instruments ════════════════════════════════════════════════════════════════════════════════
  clock_top_mode:
    name: Clock OAT/Volts
    read: instrument('M803', 'topSelectorMode')
    write: |
      (value) => {
        const presses = (value - state.clock_top_mode + 3) % 3
        if (presses > 0) {
          write(B('INSTRUMENT_CLOCK_OAT_Push')).repeat(presses)
        }
      }
    variants: base
  clock_bottom_mode:
    name: Clock UT/LT/FT/ET
    read: instrument('M803', 'bottomSelectorMode')
    write: |
      (value) => {
        const presses = (value - state.clock_bottom_mode + 4) % 4
        if (presses > 0) {
          write(B('INSTRUMENT_CLOCK_SELECT_Push')).repeat(presses)
        }
      }
    variants: base
  clock_control:
    name: Clock CONTROL Button
    on: H('oclock_control')
    write: |
      () => {
        write(B('INSTRUMENT_CLOCK_CONTROL_Push'))
        write(B('INSTRUMENT_CLOCK_CONTROL_Release'))
      }
    variants: base
  clock_control_long:
    name: Clock CONTROL Button Held` },
]

/**
 * The KR87 ADF's module, which the C172 imports, copied from profiles/modules/asobo_adf_87.yaml from its `state:`: two
 * modes read from the radio's gauge code and set by a toggle, which the docs' What to expect page shows as simple
 * entries. The module is short, so its lines are numbered as if further down a file, and the picture reads as part of
 * one rather than all of it (user, 2026-12-06).
 */
const ADF87_REGIONS: Region[] = [
  { from: 46, text: String.raw`state:
  adf87_ant_mode:
    name: ADF 87 ANT/ADF
    read: instrument('KR87', 'AntMode')
    write:
      toggle: H('adf_AntAdf')
  adf87_bfo:
    name: ADF 87 BFO
    read: instrument('KR87', 'BfoMode')
    write:
      toggle: H('adf_bfo')
  adf87_right_display_mode:
    name: ADF 87 FRQ/FLT/ET Window
    read: instrument('KR87', 'RightDisplayMode')` },
]

/**
 * A profile for the C172 written from nothing, as the docs' Your first entry page shows it: the new profile snippet's
 * text with its maker, name, and status filled in, and its placeholder variant and entry still blank, without the
 * `authors:` the snippet writes, which the format is to drop (user, 2026-12-06); then the same profile once Add has
 * named the aircraft's whole folder, which the page recommends, and the beacon's entry has taken the blank one's place.
 */
const C172_NEW_REGIONS: Region[] = [
  { from: 1, text: String.raw`maker: Asobo
name: Cessna 172 Skyhawk
status: experimental

aircraft:
  variants:
    id: folder

state:
  key:
    name: name
    read: L('')
    write: L('')` },
]
const C172_FIRST_REGIONS: Region[] = [
  { from: 1, text: String.raw`maker: Asobo
name: Cessna 172 Skyhawk
status: experimental

aircraft:
  variants:
    base: asobo_c172sp

state:
  lights_beacon:
    name: Beacon Lights
    read: A('LIGHT BEACON:1', 'Bool')
    write: K('BEACON_LIGHTS_SET')` },
]

/** The same new profile as the docs' Displays page shows it, with a `displays:` just typed, before any display is picked. */
const C172_DISPLAYS_REGIONS: Region[] = [
  { from: 1, text: String.raw`maker: Asobo
name: Cessna 172 Skyhawk
status: experimental

aircraft:
  variants:
    base: asobo_c172sp

displays:

state:
  lights_beacon:
    name: Beacon Lights
    read: A('LIGHT BEACON:1', 'Bool')
    write: K('BEACON_LIGHTS_SET')` },
]

/**
 * A C172 profile in progress, as the docs' Variants page opens with it: its two folders as `base` and `g1000`, and an
 * entry for every variant, one for `base`, and one for `g1000`, each as the C172's profile writes it.
 */
const C172_ADD_REGIONS: Region[] = [
  { from: 1, text: String.raw`maker: Asobo
name: Cessna 172 Skyhawk
status: experimental

aircraft:
  variants:
    base: asobo_c172sp
    g1000: asobo_c172sp_g1000

state:
  lights_beacon:
    name: Beacon Lights
    read: A('LIGHT BEACON:1', 'Bool')
    write: K('BEACON_LIGHTS_SET')
  lights_radio:
    name: Radio Lights
    read: L('LIGHTING_POTENTIOMETER_7')
    write: B('LIGHTING_POTENTIOMETER_7_Set')
    variants: base
  lights_avionics:
    name: Avionics Lights
    read: L('LIGHTING_POTENTIOMETER_5')
    write: B('LIGHTING_POTENTIOMETER_5_Set')
    variants: g1000
` },
]

/**
 * The top of the C172's profile, as the docs' Variants page shows the filter's lens and list over it: its variants as
 * the profile gives them, where the lens sits, and a few entries for every variant, for `base`, and for `g1000`, each as
 * the profile writes it. The lines run from 1 without `authors:`, which the format is to drop (user, 2026-12-06).
 */
const C172_FILTERING_REGIONS: Region[] = [
  { from: 1, text: String.raw`maker: Asobo
name: Cessna 172 Skyhawk
status: partial

aircraft:
  variants:
    base: asobo_c172sp
    g1000: asobo_c172sp_g1000
    ifd: asobo_c172sp/presets/workingtitle/c172sp_ifd_*
    aerial_advertising: asobo_c172sp/presets/*/c172sp_*_aerialad
    floats:
      - asobo_c172sp/presets/*/c172sp_*_floats
      - asobo_c172sp_g1000/presets/asobo/c172sp_*_floats
    skis:
      - asobo_c172sp/presets/*/c172sp_*_skis
      - asobo_c172sp_g1000/presets/asobo/c172sp_*_skis
    tow: asobo_c172sp_g1000/presets/asobo/c172sp_avionics_tow

state:
  lights_beacon:
    name: Beacon Lights
    read: A('LIGHT BEACON:1', 'Bool')
    write: K('BEACON_LIGHTS_SET')
  lights_radio:
    name: Radio Lights
    read: L('LIGHTING_POTENTIOMETER_7')
    write: B('LIGHTING_POTENTIOMETER_7_Set')
    variants: base
  lights_avionics:
    name: Avionics Lights
    read: L('LIGHTING_POTENTIOMETER_5')
    write: B('LIGHTING_POTENTIOMETER_5_Set')
    variants: g1000
  lights_grareshield:
    name: Glareshield Lights
    read: L('LIGHTING_GLARESHIELD_1')
    write: B('LIGHTING_GLARESHIELD_1_Set')
    variants: base
  air_flow:
    name: Air Flow
    read: A('PNEUMATICS VALVE TARGET STATUS:2', 'Percent')
    write: B('PNEUMATICS_IE_PNEUMATICS_LEVER_VALVE_2_Set')
    variants: base
  cabin_heat_g1000:
    name: Cabin Heat
    read: A("PNEUMATICS VALVE TARGET STATUS:'HotAirValve'_n", 'Percent')
    write: B('PNEUMATICS_IE_PNEUMATICS_LEVER_VALVE_HOTAIRVALVE_Set')
    variants: g1000
` },
]

/**
 * The C172's panel lights and cabin air, as the docs' Variants page shows the filter folding them: entries for every
 * variant, for `base`, and for `g1000`, mixed, copied from profiles/aircraft/asobo-c172sp.yaml with their line numbers
 * there, after its `state:`, which the grammar reads them under.
 */
const C172_FILTER_REGIONS: Region[] = [
  { from: 46, text: "state:" },
  { from: 291, text: String.raw`  # ═══ Panel Lights ═══════════════════════════════════════════════════════════════════════════════
  lights_panel:
    name: Panel Lights
    read: L('LIGHTING_PANEL_1', 'Number')
    write: B('LIGHTING_PANEL_1_Set')
  lights_panel_2:
    name: Panel Lights 2
    read: L('LIGHTING_PANEL_2', 'Number')
    write: B('LIGHTING_PANEL_2_Set')
    variants: g1000
  lights_radio:
    name: Radio Lights
    read: L('LIGHTING_POTENTIOMETER_7')
    write: B('LIGHTING_POTENTIOMETER_7_Set')
    variants: base
  lights_pedestal:
    name: Pedestal Lights
    read: L('LIGHTING_PEDESTRAL_1')
    write: B('LIGHTING_PEDESTRAL_1_Set')
  lights_grareshield:
    name: Glareshield Lights
    read: L('LIGHTING_GLARESHIELD_1')
    write: B('LIGHTING_GLARESHIELD_1_Set')
    variants: base
  lights_avionics:
    name: Avionics Lights
    read: L('LIGHTING_POTENTIOMETER_5')
    write: B('LIGHTING_POTENTIOMETER_5_Set')
    variants: g1000

  # ═══ Cabin Air & Heat ═══════════════════════════════════════════════════════════════════════════
  air_flow:
    name: Air Flow
    read: A('PNEUMATICS VALVE TARGET STATUS:2', 'Percent')
    write: B('PNEUMATICS_IE_PNEUMATICS_LEVER_VALVE_2_Set')
    variants: base
  hot_air_entry:
    name: Hot Air Entry
    read: A('PNEUMATICS VALVE TARGET STATUS:1', 'Percent')
    write: B('PNEUMATICS_IE_PNEUMATICS_LEVER_VALVE_1_Set')
    variants: base
  cabin_heat_g1000:
    name: Cabin Heat
    read: A("PNEUMATICS VALVE TARGET STATUS:'HotAirValve'_n", 'Percent')
    write: B('PNEUMATICS_IE_PNEUMATICS_LEVER_VALVE_HOTAIRVALVE_Set')
    variants: g1000
  cabin_air_g1000:
    name: Cabin Air
    read: A("PNEUMATICS VALVE TARGET STATUS:'CockpitValve'_n", 'Percent')
    write: B('PNEUMATICS_IE_PNEUMATICS_LEVER_VALVE_COCKPITVALVE_Set')
    variants: g1000
` },
]

/** The profile's file, as the editor's tab and the breadcrumbs name it, and the folder VS Code has open. */
export const FILE = "bksq-baronpro.yaml"
export const FOLDER = "aircraft"
export const WORKSPACE = "profiles"

/** One line of the profile, by its number in the file. */
export type Line = { number: number; text: string }

const linesOf = (regions: Region[]): Line[] => regions.flatMap(({ from, text }) => text.split("\n").map((one, at) => ({ number: from + at, text: one })))

/** Every line the regions hold, in the file's order. */
export const LINES: Line[] = linesOf(REGIONS)

/**
 * An entry, as `serve` reads one: its key's line, its `name:`, the line of its `read:` or `on:`, whether it's an event
 * entry, which has `on:`, the section it's under, its `variants` as written, as `-ifd`, and its last line, where a fold
 * of it ends.
 */
export type Entry = {
  key: string
  line: number
  name: string | null
  watch: number | null
  event: boolean
  writes: boolean
  pilotFlying: boolean
  section: string | null
  block: string
  variants: string[]
  last: number
}

/** What the editor's lenses, boxes, and breadcrumbs need of the profile, with the IDs `aircraft:`'s `variants` gives. */
export type Facts = { entries: Entry[]; displays: number | null; variants: number | null; ids: string[] }

const indentOf = (text: string) => text.length - text.trimStart().length

/** Reads the facts from the lines, as the profile's own layout gives them: a block's entries two spaces in, their fields four. */
export function factsOf(lines: Line[]): Facts {
  const facts: Facts = { entries: [], displays: null, variants: null, ids: [] }
  let block = ""
  let section: string | null = null
  let entry: Entry | null = null
  for (const { number, text } of lines) {
    const top = /^([a-z_]+):/.exec(text)
    if (top) {
      block = top[1]!
      section = null
      entry = null
      if (block === "displays") facts.displays = number
      continue
    }
    if (block === "aircraft" && /^ {2}variants:/.test(text)) facts.variants = number
    const id = block === "aircraft" && facts.variants !== null ? /^ {4}([A-Za-z_][\w-]*):/.exec(text) : null
    if (id) facts.ids.push(id[1]!)
    if (block !== "state") continue
    const heading = /^ {2}# ═══ (.+?) ═*$/.exec(text)
    if (heading) section = heading[1]!
    // An entry's key can carry a comment after it, such as a test note about the entry.
    const key = /^ {2}([a-z0-9_]+):\s*(?:#.*)?$/.exec(text)
    if (key) {
      entry = { key: key[1]!, line: number, name: null, watch: null, event: false, writes: false, pilotFlying: false, section, block, variants: [], last: number }
      facts.entries.push(entry)
      continue
    }
    if (!entry) continue
    // A line further in than the entry's key is the entry's, and a blank line or a comment between entries isn't.
    if (text.trim() && indentOf(text) > 2) entry.last = number
    const field = /^ {4}([a-z_]+):\s*(.*)$/.exec(text)
    if (!field) continue
    const [, name, value] = field
    if (name === "name") entry.name = value!
    if (name === "variants") entry.variants = value!.replace(/^\[|\]$/g, "").split(",").map((one) => one.trim()).filter(Boolean)
    if (name === "read" || name === "on") entry.watch = number
    if (name === "on") entry.event = true
    if (name === "write") entry.writes = value !== "none"
    if (name === "owner") entry.pilotFlying = value === "pilot_flying"
  }
  return facts
}

export const FACTS = factsOf(LINES)

/**
 * A profile the editor can hold: its file's name and folder, its lines, what `serve` reads of them, and the aircraft
 * whose flight runs it, as the panel's status names it. Every scene holds the Baron's but the docs' own, which hold the C172's.
 */
export type Profile = { file: string; folder: string; lines: Line[]; facts: Facts; aircraft: string }

export const BARON: Profile = { file: FILE, folder: FOLDER, lines: LINES, facts: FACTS, aircraft: "Black Square Baron 58P Professional" }
const C172_LINES = linesOf(C172_REGIONS)
export const C172: Profile = { file: "asobo-c172sp.yaml", folder: FOLDER, lines: C172_LINES, facts: factsOf(C172_LINES), aircraft: "Asobo Cessna 172 Skyhawk" }
/**
 * The docs' Testing page's C172, its switches copied from profiles/aircraft/asobo-c172sp.yaml from the line they start
 * at there, less the magnetos' comment, which reads surer than our tests found the key (user, 2026-12-14), and their
 * `@test` notes, which tests-notes.ts lists: the profile's own after the magnetos' owner, and a made-up one after the
 * standby battery's key, which makes it about the entry.
 */
const C172_TESTS_LINES = linesOf([
  { from: 46, text: "state:" },
  { from: 183, text: String.raw`  apr_mode:
    name: APR Mode
    read: L('XMLVAR_GPS_Approach')
    write: |
      (value) => {
        if (value !== state.apr_mode) {
          write(B('NAVCOM_GPS_APPROACH_Set', value))
        }
      }
    variants: base

  # ═══ Switches ═══════════════════════════════════════════════════════════════════════════════════
  magnetos:
    name: Magnetos
    read: B('ENGINE_MAGNETO_1')
    write: B('ENGINE_MAGNETO_1_Set')
    owner: pilot_flying # @test Does the starter hold more than 2.7s
  standby_battery: # @test the switch springs back from TEST for both pilots
    name: Standby Battery
    read: B('ELECTRICAL_BATTERY_STBY_2')
    write: |
      (value) => {
        write(L('XMLVAR_STBYBattery_IsHeld'), value == 1 ? 0 : 1)
        write(B('ELECTRICAL_BATTERY_STBY_2_Set', value))
      }
    variants: g1000
  alternator:
    name: Alternator
    read: A('GENERAL ENG MASTER ALTERNATOR:1', 'Bool')
    write: K('ALTERNATOR_SET')` },
])
export const C172_TESTS: Profile = { ...C172, lines: C172_TESTS_LINES, facts: factsOf(C172_TESTS_LINES) }
const ADF87_LINES = linesOf(ADF87_REGIONS)
/** The C172 imports the module, so its flight runs the module's entries, and the editor draws their lenses and boxes. */
export const ADF87: Profile = { ...C172, file: "asobo_adf_87.yaml", folder: "modules", lines: ADF87_LINES, facts: factsOf(ADF87_LINES) }

/** The C172 Classic Passengers, which the docs' Your first entry page loads, as its `A:TITLE` names it. */
const CLASSIC = "C172SP Classic Passengers"
const C172_NEW_LINES = linesOf(C172_NEW_REGIONS)
export const C172_NEW: Profile = { file: "asobo-c172sp.yaml", folder: FOLDER, lines: C172_NEW_LINES, facts: factsOf(C172_NEW_LINES), aircraft: CLASSIC }
const C172_FIRST_LINES = linesOf(C172_FIRST_REGIONS)
export const C172_FIRST: Profile = { ...C172_NEW, lines: C172_FIRST_LINES, facts: factsOf(C172_FIRST_LINES) }
const C172_DISPLAYS_LINES = linesOf(C172_DISPLAYS_REGIONS)
/** Its flight is the C172 IFD Passengers, whose two IFDs are the displays to pick, and which its `base` folder covers. */
export const C172_DISPLAYS: Profile = { ...C172_NEW, lines: C172_DISPLAYS_LINES, facts: factsOf(C172_DISPLAYS_LINES), aircraft: "C172SP IFD Passengers" }
const C172_ADD_LINES = linesOf(C172_ADD_REGIONS)
/**
 * The Variants page's profile isn't the one the flight runs, so the editor draws no Run lens or value beside its entries,
 * which the picture isn't about.
 */
export const C172_ADD: Profile = { ...C172, lines: C172_ADD_LINES, facts: factsOf(C172_ADD_LINES), aircraft: "C172SP G1000 Passengers Skis" }
const C172_FILTERING_LINES = linesOf(C172_FILTERING_REGIONS)
export const C172_FILTERING: Profile = { ...C172, lines: C172_FILTERING_LINES, facts: factsOf(C172_FILTERING_LINES) }
const C172_FILTER_LINES = linesOf(C172_FILTER_REGIONS)
export const C172_FILTER: Profile = { ...C172, lines: C172_FILTER_LINES, facts: factsOf(C172_FILTER_LINES) }