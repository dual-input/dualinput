// The instrument inspector's trees for the panel's scenes, from MSFS 2024's C172SP Classic as
// experiments/areas/profiles/p09-instrument-fields.js and p11-flat-list.js read it on 2026-11-28 (their results in
// experiments/areas/profiles/results/), set in the Baron 58P's cockpit the dev page draws. The AS530 is the C172's, which
// the 58P doesn't hold, and of its objects the scenes carry only those whose fields we read; the KR87A and the KAS 297B
// take the field names Black Square's code gives (record/areas/plugins/01-plugins.md, "The 58P's state in its gauges")
// with made-up values, and the KR87A the common fields the C172's KR87 held.

import type { FieldItem, FieldValue } from "../panel/src/view.ts"

/** A field, or an object over its fields; `big` is one of more than 50 rows, which starts closed. */
export type Node = { name: string; value?: FieldValue; common?: boolean; children?: Node[]; big?: boolean }

const v = (name: string, kind: FieldValue["kind"], text: string, common = false): Node => ({ name, value: { kind, text }, common })
const o = (name: string, children: Node[]): Node => ({ name, children })
/** An object of more than 50 rows, with the fields the scene shows once it's open, or none for one the scenes never open. */
const big = (name: string, children: Node[] = []): Node => ({ name, children, big: true })

/** The tree's rows, in field order: each object open as `open` says by its path, or else as it starts. */
export function rows(nodes: Node[], open: Record<string, boolean> = {}, prefix = "", depth = 0): FieldItem[] {
  return nodes.flatMap((node): FieldItem[] => {
    const path = prefix ? `${prefix}.${node.name}` : node.name
    if (!node.children) return [{ kind: "field", path, name: node.name, depth, value: node.value!, common: node.common ?? false }]
    const isBig = node.big ?? false
    const isOpen = open[path] ?? !isBig
    return [{ kind: "object", path, name: node.name, depth, open: isOpen, big: isBig }, ...(isOpen ? rows(node.children, open, path, depth + 1) : [])]
  })
}

/** The KR87A's own fields, the ADF's antenna, BFO, and right display's modes. */
export const KR87A: Node[] = [v("antMode", "boolean", "false"), v("bfoMode", "boolean", "true"), v("multiMode", "number", "1")]

/**
 * The KR87A with its common fields, after its own so turning them on moves none of its own rows, and in the order the
 * instrument holds them.
 */
export const KR87A_WITH_COMMON: Node[] = [
  ...KR87A,
  v("isSelectableThisFrame", "empty", "undefined", true),
  v("isNonSelectableThisFrame", "empty", "undefined", true),
  v("m_cachedClientRect", "empty", "null", true),
  v("m_cachedTime", "number", "-1", true),
  v("m_DummyUIElement", "boolean", "true", true),
  v("m_canEnterKeysMode", "boolean", "true", true),
  v("m_localGrid", "empty", "null", true),
  v("m_visible", "boolean", "true", true),
  v("m_noXBox", "boolean", "false", true),
  v("m_noPS5", "boolean", "false", true),
  v("m_disabled", "boolean", "false", true),
  v("m_locked", "boolean", "false", true),
  v("m_parentLocked", "boolean", "false", true),
  v("previousButton", "empty", "null", true),
  v("created", "boolean", "true", true),
  v("onCSSApplied", "empty", "null", true),
  o("urlConfig", [v("style", "empty", "null", true), v("index", "empty", "null", true), v("noEvent", "boolean", "false", true), v("wasmModule", "empty", "null", true), v("wasmGauge", "empty", "null", true)]),
  v("_frameCount", "number", "67691", true),
  v("electricalLogic", "empty", "undefined", true),
  v("electricityAvailable", "boolean", "false", true),
  v("initDuration", "number", "0", true),
  v("hasBeenOff", "boolean", "true", true),
  v("isStarted", "boolean", "false", true),
  v("needValidationAfterInit", "boolean", "false", true),
  v("initAcknowledged", "boolean", "false", true),
  v("screenState", "number", "0", true),
  v("reversionaryMode", "boolean", "false", true),
  v("highlightList", "object", "Array", true),
  v("backgroundList", "object", "Array", true),
  v("_lastTime", "number", "1795876104130", true),
  v("_deltaTime", "number", "41", true),
  v("_frameLastTime", "number", "1795876104130", true),
  v("_frameDeltaTime", "number", "41", true),
  v("_isConnected", "boolean", "true", true),
  v("_isInitialized", "boolean", "true", true),
  v("_quality", "number", "0", true),
  v("_gameState", "number", "3", true),
  v("_alwaysUpdate", "boolean", "false", true),
  v("_alwaysUpdateList", "object", "Array", true),
  v("_pendingCalls", "object", "Array", true),
  v("_pendingCallUId", "number", "0", true),
  v("debugFps", "empty", "undefined", true),
  v("displayDebugFpsObserver", "object", "MutationObserver", true),
  v("circuitAvionicsOnRegId", "number", "48", true),
  v("_xmlConfigFile", "text", "<PlaneHTMLConfig>\n\t<EFB>\n\t\t<MassAndBalance>\n\t\t\t<Fuel>\n\t\t\t\t<T…", true),
  v("m_globalGridColumn", "empty", "null", true),
  v("m_globalGridColumnEnd", "empty", "null", true),
  v("m_globalGridRow", "empty", "null", true),
  v("m_globalGridRowEnd", "empty", "null", true),
  v("_instrumentId", "text", "KR87A", true),
  v("startTime", "number", "1795873232133", true),
]

/** The KAS 297B's two fields the 58P's profile reads. */
export const KAS297B: Node[] = [v("optionalArmingMode", "boolean", "false"), v("armedVerticalSpeed", "number", "1200")]

const radio = (name: string, index: number, active: string, standby: string, type: string, selected: boolean, ident: string | null): Node =>
  o(name, [
    v("index", "number", String(index)),
    v("activeFrequency", "number", active),
    ident === null ? v("ident", "empty", "null") : v("ident", "text", ident),
    v("signal", "number", "0"),
    v("standbyFrequency", "number", standby),
    v("radioType", "text", type),
    v("selected", "boolean", String(selected)),
  ])

/** The AS530's 16 first settings by name and value, of the 59 its `settingSaveManager.entries` holds, in its order. */
const SETTINGS: [string, FieldValue["kind"], string][] = [
  ["arcmap_topLeft_field_type", "text", "DTK"],
  ["arcmap_topRight_field_type", "text", "DIS"],
  ["arcmap_bottomLeft_field_type", "text", "GS"],
  ["arcmap_bottomRight_field_type", "text", "ETE"],
  ["nearest_airport_criteria_surface_type", "number", "0"],
  ["nearest_airport_criteria_min_length", "number", "0"],
  ["com_frequency_spacing", "number", "0"],
  ["baroHpa", "boolean", "false"],
  ["sbas_waas_enabled", "boolean", "true"],
  ["sbas_egnos_enabled", "boolean", "true"],
  ["sbas_gagan_enabled", "boolean", "true"],
  ["sbas_msas_enabled", "boolean", "true"],
  ["map_orientation", "text", "NorthUp"],
  ["map_autozoom", "boolean", "true"],
  ["map_arc_declutter_level", "text", "None"],
  ["map_std_declutter_level", "text", "None"],
]

/** The AS530, its two big objects with only the fields we read in them. */
export const AS530: Node[] = [
  big("mainScreen._instance", [
    v("context", "empty", "undefined"),
    v("contextType", "empty", "undefined"),
    v("isFmsPrimary", "boolean", "true"),
    v("lnavIndex", "number", "0"),
    v("vnavIndex", "number", "0"),
    v("cdiId", "text", "gns1"),
    v("isFlightPlanInit", "boolean", "true"),
    big("settingsProvider"),
    o("cdiNavSource", [
      v("gnsType", "text", "wt530"),
      v("instrumentIndex", "number", "1"),
      v("navIndex", "number", "1"),
      v("cdiId", "text", "gns1"),
      v("cdiSelectTopic", "text", "cdi_select_gns1"),
      v("cdiSimVar", "text", "L:AS530_CDI_Source_1"),
      o("gnsCdiMode", [v("isSubscribable", "boolean", "true"), v("notifyDepth", "number", "0"), v("value", "number", "1"), v("isMutableSubscribable", "boolean", "true"), v("subs", "object", "Array")]),
    ]),
    big("pageContainer"),
    big("selfTest"),
    v("isComSelected", "boolean", "true"),
    v("gamePlanSynced", "boolean", "false"),
    v("currentPowerState", "text", "Off"),
    v("lastCalculate", "number", "1795876174502"),
    big("gpsSatComputer"),
    big("trafficSystem"),
    big("calculator"),
    big("planner"),
    big("fms"),
    big("lnavComputer"),
    big("navdataComputer"),
    big("glidepathComputer"),
    big("flightPlanRouteSyncManager"),
    big("navToNavComputer"),
    big("obsSuspDataProvider"),
    big("apRadioNavInstrument"),
    big("gpsSynchronizer"),
    big("apCdiSourceManager"),
    big("autopilot"),
    big("vnavController"),
  ]),
  o("bus", [
    v("_topicSubsMap", "object", "Map"),
    v("_wildcardSubs", "object", "Array"),
    v("_wildcardNotifyDepth", "number", "0"),
    v("_eventCache", "object", "Map"),
    v("_busId", "number", "6032154120648652"),
    o("_busSync", [
      v("busId", "number", "6032154120648652"),
      v("isPaused", "boolean", "false"),
      v("dataPackageQueue", "object", "Array"),
      v("lastEventSynced", "number", "155598113"),
      o("listener", [
        v("connected", "boolean", "true"),
        v("eventHandlers", "object", "Map"),
        v("m_name", "text", "JS_LISTENER_GENERICDATA"),
        v("eventFromViewListenerHandle", "object", "Object"),
        v("m_onConnected", "empty", "null"),
        v("urlCaller", "text", "/Pages/VCockpit/Core/VCockpit.html"),
      ]),
    ]),
  ]),
  o("hEventPublisher", [v("publishActive", "boolean", "true"), v("pacer", "empty", "undefined")]),
  o("navComSimVarPublisher", [v("publishActive", "boolean", "true"), v("pacer", "empty", "undefined"), v("resolvedSimVars", "object", "Map"), v("indexedSimVars", "object", "Map"), v("subscribed", "object", "Map")]),
  o("navComInstrument", [
    o("navRadios", [radio("0", 1, "110.5", "113.89999999999999", "NAV", true, ""), radio("1", 2, "110.5", "113.89999999999999", "NAV", false, "")]),
    o("comRadios", [radio("0", 1, "124.85", "124.85", "COM", true, null), radio("1", 2, "124.85", "124.85", "COM", false, null)]),
    v("config", "empty", "undefined"),
    v("hevents", "object", "EventSubscriber"),
    o("publisher", [v("publishActive", "boolean", "true"), v("pacer", "empty", "undefined"), v("sync", "boolean", "false")]),
    v("simVarSubscriber", "object", "EventSubscriber"),
    v("controlSubscriber", "object", "EventSubscriber"),
  ]),
  o("options", [
    v("instrumentIndex", "number", "1"),
    v("eventPrefix", "text", "AS530"),
    v("templateId", "text", "AS530"),
    v("navIndex", "number", "1"),
    v("comIndex", "number", "1"),
    v("isUsingNewCdiBehaviour", "boolean", "true"),
    v("disableAutopilot", "boolean", "false"),
    v("disableApNavArm", "boolean", "false"),
    v("apSupportsFlightDirector", "boolean", "false"),
    v("disableApBackCourse", "boolean", "false"),
    v("flightPlannerId", "text", ""),
    v("g3xExternalSourceIndex", "empty", "undefined"),
    v("lnavIndex", "empty", "undefined"),
    v("vnavIndex", "empty", "undefined"),
    v("maxApBankAngle", "empty", "undefined"),
    v("isFmsPrimary", "empty", "undefined"),
  ]),
  v("isNavigating", "boolean", "false"),
  o("baseInstrumentPublisher", [
    v("publishActive", "boolean", "true"),
    v("pacer", "empty", "undefined"),
    v("lastGameState", "number", "3"),
    v("lastIsPowered", "boolean", "false"),
    v("lastScreenState", "number", "0"),
    v("hasFlightStarted", "boolean", "false"),
  ]),
  o("backplane", [v("publishers", "object", "Map"), v("instruments", "object", "Map")]),
  big("settingSaveManager", [
    v("autoSaveKeys", "object", "Set"),
    v("isAlive", "boolean", "true"),
    big(
      "entries",
      SETTINGS.map(([name, kind, value], index) =>
        o(String(index), [
          o("setting", [v("isSubscribable", "boolean", "true"), v("notifyDepth", "number", "0"), o("definition", [v("name", "text", name)]), v("isMutableSubscribable", "boolean", "true"), v("_value", kind, value)]),
          v("autoSaveDataStoreKeys", "object", "Array"),
          v("loadValidator", "empty", "undefined"),
        ]),
      ),
    ),
  ]),
  v("gpsDisabledVar", "text", "L:XMLVAR_GPS_DISABLED_AS530_1"),
]
