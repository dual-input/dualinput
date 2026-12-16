// The EFB app's scenes on the stand-in core: each state a person looks at, and the commands a pilot presses walking
// from it as the core would.

import { COUNTDOWN } from "@dualinput/crew"

import { StandInBase } from "../../../engines/page-client/dev/stand-in-base.ts"
import type { LostService, Slices } from "../../../engines/page-client/dev/stand-in-base.ts"
import type { CoreSlice } from "../../../engines/messages/ts/clients/CoreSlice.ts"
import type { Setting } from "../../../engines/messages/ts/clients/Setting.ts"
import type { AuthorsNotes } from "../../../engines/messages/ts/profiles/AuthorsNotes.ts"
import type { Contributor } from "../../../engines/messages/ts/profiles/Contributor.ts"
import type { ProfilesSlice } from "../../../engines/messages/ts/profiles/ProfilesSlice.ts"
import type { Runs } from "../../../engines/messages/ts/profiles/Runs.ts"
import type { Difference } from "../../../engines/messages/ts/session/Difference.ts"
import type { RefusedWhy } from "../../../engines/messages/ts/session/RefusedWhy.ts"
import type { NamedAircraft } from "../../../engines/messages/ts/sim/NamedAircraft.ts"
import type { SimSlice } from "../../../engines/messages/ts/sim/SimSlice.ts"
import type { SessionSlice } from "../../../engines/messages/ts/session/SessionSlice.ts"
import type { JsonValue } from "../../../engines/messages/ts/serde_json/JsonValue.ts"
import type { SliceMember } from "../../../engines/messages/ts/session/SliceMember.ts"
import type { Status } from "../../../engines/messages/ts/session/Status.ts"
import type { DesktopState } from "../../../engines/messages/ts/desktop/DesktopState.ts"
import type { Role } from "../../../engines/messages/ts/session/Role.ts"
import type { ToDesktop } from "../../../engines/messages/ts/desktop/ToDesktop.ts"
import { VERSION } from "../../../engines/messages/ts/stamp.ts"
import type { Socket } from "../../../engines/page-client/src/page-client.ts"
import type { DesktopEnv } from "../src/desktop-link.ts"
import { GUIDE_DONE, OUTPUT, REDUCE_MOTION, SETUP_DONE } from "../src/settings/setting.ts"
import { contributors, LONG_NAMES, NOTES } from "./notes-sample.ts"

/** A made-up pilot ID, 32 hex digits, which seeds their head's own pace. */
const pilotId = (seed: number) => Array.from({ length: 32 }, (_, at) => ((seed * 7 + at * at * 13 + seed * at) % 16).toString(16)).join("")
const ME = pilotId(1)
const JAMES = pilotId(2)

const inFlight: Status = { stage: "ready-to-fly", aircraft: { path: "baron58p/presets/blacksquare/baron58p" }, title: "Baron 58P", pause: 0, ended: null, links: [] }
const atMenu: Status = { stage: "menu", aircraft: null, title: null, pause: 0, ended: null, links: [] }

const member = (pilot: string, name: string, status: Status, rest: Partial<SliceMember> = {}): SliceMember => ({ pilot, name, color: 0, status, in_flight: status === inFlight, ready: false, without: [], ...rest })
const me = (status: Status, rest: Partial<SliceMember> = {}) => member(ME, "You", status, { color: 5, ...rest })
const james = (status: Status, rest: Partial<SliceMember> = {}) => member(JAMES, "James", status, { color: 1, ...rest })
const extra = (name: string, seed: number, rest: Partial<SliceMember> = {}) => member(pilotId(seed), name, inFlight, { color: seed % 8, ready: true, ...rest })

const CODE = "K7R4XM"
/**
 * Worded as the core words them, `compare_version` and `compare_livery` in src/platform/session/src/matching.rs, with
 * each member's own name, so change these when those change: the docs' pictures quote them.
 */
const DIFFERENCES: Difference[] = [
  { item: 1, level: "error", words: "Aircraft versions differ: James 2.1.2, Jordan 2.1.3" },
  { item: 2, level: "warning", words: "Liveries differ: James Classic, Jordan Bahama blue" },
  { item: 3, level: "warning", words: "James's sim is 4 hours ahead of yours" },
]

/**
 * Traffic's and ATC audio's role keys, which their parts find by label. A scene says who holds each. `LABEL` in
 * src/features/traffic/efb/part.tsx and in src/features/atc-audio/efb/part.tsx names the same label as each feature's
 * core does, so change all three together.
 */
const SHARE_TRAFFIC = "Share my traffic"
const SHARE_ATC = "Share my ATC"
const roles = (holders: { traffic?: string; atc?: string } = {}): Role[] => [
  { key: 1, label: SHARE_TRAFFIC, holder: holders.traffic ?? null },
  { key: 2, label: SHARE_ATC, holder: holders.atc ?? null },
]

const noSession: SessionSlice = { held: false, code: null, me: ME, pf: null, members: [], preflight: { aircraft: null, phase: "no-aircraft" }, differences: [], ready: null, share: null, roles: [], attempt: null, refused: null }
const held = (rest: Partial<SessionSlice>): SessionSlice => ({ ...noSession, held: true, code: CODE, pf: ME, ready: [], share: [], roles: roles(), ...rest })
const running = { aircraft: inFlight.aircraft, phase: "running" as const }

const BARON: NamedAircraft = { path: "bksq-aircraft-baronpropress", maker: "Black Square", model: "Baron 58P Professional", tail: "N58BS" }
const FENIX: NamedAircraft = { path: "fnx320/presets/fenix/a320", maker: "Fenix", model: "A320", tail: "G-FNXA" }
const SUPPORTED: ProfilesSlice["supported"] = [
  { maker: "Black Square", model: "Baron 58P Professional", status: "Partial", installed: true, folders: [BARON.path] },
  { maker: "Synaptic Simulations", model: "A220-300", status: "Complete", installed: true, folders: ["synaptic-a220-300"] },
  { maker: "A2A Simulations", model: "PA24-250 Comanche", status: "Experimental", installed: true, folders: ["pa24-250"] },
  { maker: "FSReborn", model: "Phenom 300E", status: "Partial", installed: true, folders: ["fsr-phenom-300e"] },
  { maker: "PMDG", model: "777-300ER", status: "Complete", installed: true, folders: ["pmdg-777-300er"] },
  { maker: "A2A Simulations", model: "Aerostar 600", status: "Experimental", installed: false, folders: ["a2a-aerostar-600"] },
  { maker: "Black Square", model: "Bonanza", status: "Flawless", installed: false, folders: ["bksq-bonanza"] },
  { maker: "iniBuilds", model: "A350", status: "Partial", installed: false, folders: ["inibuilds-a350"] },
  { maker: "iniBuilds", model: "A380", status: "Partial", installed: false, folders: ["inibuilds-a380"] },
  { maker: "iniBuilds", model: "L-1011 TriStar", status: "Partial", installed: false, folders: ["inibuilds-l1011"] },
]
const NO_PROFILE: ProfilesSlice = { loaded: null, supported: SUPPORTED, pick_failed: 0, test: null }
const atWorldMap: SimSlice = { stage: "menu", page: "world-map", where: "world-map", aircraft: BARON, pause: 0, ended: null, module: "running" }
const fenix: SimSlice = { ...atWorldMap, aircraft: FENIX }
const CORE: CoreSlice = { version: VERSION, hash: "", username: null }
const setting = (key: string, value: boolean): Setting => ({ key, label: key, kind: { type: "bool" }, value, default: false, part_only: false })
const settings = (setupDone: boolean, guideDone: boolean): Setting[] => [setting(SETUP_DONE, setupDone), setting(GUIDE_DONE, guideDone)]
const firstRun = { settings: settings(false, false), core: { ...CORE, username: "jordan" } }
const firstVisit = { settings: settings(true, false) }
const RUNS = [
  { name: "2026-10-27_21-10-00", size: 64_000_000, in_progress: false },
  { name: "2026-10-28_19-30-00", size: 97_000_000, in_progress: false },
  { name: "2026-10-29_20-05-00", size: 129_000_000, in_progress: false },
  { name: "2026-10-31_18-48-00", size: 18_000_000, in_progress: false },
  { name: "2026-10-31_21-15-00", size: 301_000_000, in_progress: false },
  { name: "2026-11-01_09-40-00", size: 212_000_000, in_progress: false },
  { name: "2026-11-01_14-02-00", size: 86_000_000, in_progress: true },
]
const OUTPUTS = {
  outputs: [
    { id: "usb", name: "Headset (USB Audio)" },
    { id: "realtek", name: "Speakers (Realtek(R) Audio)" },
    { id: "lg", name: "LG HDR 4K (NVIDIA High Definition Audio)" },
  ],
  programs: ["Discord", "BeyondATC", "FlightSimulator2024"],
  in_use: { id: "usb", name: "Headset (USB Audio)" },
}

const reach = { internet: true, servers: "reachable" as const }
const healthy = { network: { members: [], ...reach }, sim: atWorldMap, profiles: { loaded: { status: "Partial" as const, notes: null }, supported: SUPPORTED, pick_failed: 0, test: null }, session: noSession, settings: settings(true, true) }

/** The profiles' slice with what the loaded aircraft's authors tell pilots, and who signs it. */
const noted = (notes: Omit<AuthorsNotes, "contributors">, contributors: Contributor[] = []): Slices => ({ profiles: { ...healthy.profiles, loaded: { status: "Partial", notes: { ...notes, contributors } } } })

/** A test session's profiles' slice: James's save, with what each PC runs. */
const testSession = (yours: Runs, james: Runs, from = JAMES): ProfilesSlice => ({
  loaded: { status: "Partial", notes: null },
  supported: SUPPORTED,
  pick_failed: 0,
  test: { hash: "3f9c2a1", from, members: [{ pilot: ME, runs: yours }, { pilot: JAMES, runs: james }] },
})

/**
 * Take control's slice and its stream's, by name alone, since no shell names a feature: live once this pilot is in the
 * flight, with this pilot not flying unless a scene says so.
 */
const TAKE_CONTROL = "take-control"
const STREAM = "cockpit-stream"
const INPUT = "take-control.input"
/** `VOLUME` in src/features/atc-audio/efb/part.tsx names the same setting, so change both together. */
const ATC_VOLUME = "atc-audio.volume"
const control = (rest: Record<string, unknown>) => ({ live: true, mine: false, denied: [], warning: null, waiting: false, next_press: null, ...rest })
const ended = { aircraft: inFlight.aircraft, phase: "ended" as const }
const flying = (pf: string, holders: { traffic?: string; atc?: string } = {}): SessionSlice =>
  held({ pf, members: [me(inFlight), james(inFlight)], preflight: ended, differences: DIFFERENCES, ready: null, roles: roles(holders) })

/** Traffic's, ATC audio's, and Go to's slices, by name alone and untyped, as take control's above. */
const TRAFFIC = "traffic"
const ATC = "atc-audio"
const GO_TO = "go-to"
const STATE_SYNC = "state-sync"
/**
 * A made-up checklist of the two kinds a real one holds: controls the sim can't read, which Dual Input counts from a
 * starting value and adds itself, then a display page a profile's author asks for.
 */
const CHECKLIST = [
  { id: "rate-knob", name: "Pressurization rate knob", value: "Center", description: null },
  { id: "panel-dimmer", name: "Panel lights dimmer", value: "Full bright", description: null },
  { id: "gps", name: "GPS", value: "Map page", description: null },
]
/**
 * The items the profile authors' Preflight checklist page writes, docs/profile-authors/preflight-checklist.mdx, and
 * above them the row Dual Input adds for that page's shadow value, so change a row and the page's profile text together.
 */
const AUTHORS_ITEMS = [
  { id: "checklist.failures", name: "Random failures", value: "Off", description: "Failures don't sync" },
  { id: "checklist.fcp_speed", name: "FCP speed", value: "80", description: null },
]
const SHADOW_VALUE = { id: "state.map_range", name: "Map range", value: "5", description: null }
const noTraffic = { missing: 0, others: 0, packs: null }
const PACKS = [{ name: "fsltl-traffic-base", version: "1.0.0" }]
const noJoin = { spot: null, join: { as: "hidden" }, said: null }
/** James parked at a stand at KSEA, cold and dark, then with his engines running, then in the air. */
const PARKED = { lat: 47.444_871, lon: -122.301_528, on_ground: true, engines: false, livery: "N515MR" }
const ENGINES_RUNNING = { ...PARKED, engines: true }
const IN_THE_AIR = { ...PARKED, on_ground: false, engines: true }
/** What the stand-in reads of Go to's slice when Join is pressed, with the step a scene has Join fail at, which no part reads. */
type Joining = { spot: unknown; join: { as: string }; said: { n: number } | null; fails?: string }
/** James flying from a stand, with this pilot at the menu, out of the flight, where Join shows on James's row. */
const jamesAway = held({ pf: JAMES, members: [me(atMenu), james(inFlight)], preflight: ended, ready: null })
/** This pilot in a flight of their own, in the A320, where Join can't run until they end it, as Go to's core says. */
const inA320: Status = { ...inFlight, aircraft: { path: FENIX.path }, title: "A320" }
const jamesElsewhere = held({ pf: JAMES, members: [me(inA320), james(inFlight)], preflight: ended, ready: null })
/** A key the stand-in binds at the next press, as the helper names it. */
const F9 = { input: { key: { scan: 67, extended: false } }, name: "F9" }
const boundTo = (name: string) => ({ settings: [...settings(true, true), { ...setting(INPUT, false), kind: { type: "input" as const }, value: { ...F9, name }, default: null }] })

/** The up link to James the session's scenes share, over a relay at 120ms. */
const netUp = { network: { members: [{ pilot: JAMES, up: true, path: { Relay: { url: "https://relay.example" } }, round_trip_ms: 120 }], ...reach } }
/** A crew of three, so a crew row shows each path: James over a relay at 120ms, and Adam direct at 32ms. */
const ADAM = 3
const netUpThree = { network: { members: [...netUp.network.members, { pilot: pilotId(ADAM), up: true, path: "Direct", round_trip_ms: 32 }], ...reach } }
const DESKTOP = "desktop"
const LOCAL: DesktopState = { update: { state: "current", checked: "4 minutes ago" }, firewall: "allows", start_with_windows: "on" }

/** What a scene has the answer to Host or Join be, which is no slice of the core's. */
const REFUSING = "refusing"
/** What a scene puts on the clipboard, which is no slice of the core's either. */
const CLIPBOARD = "clipboard"
/**
 * What a scene has the stand-in try as it starts, as the core does with a code on the clipboard, so the scene shows the
 * answer its `REFUSING` gives without a press of Host or Join. It's no slice of the core's either.
 */
const ATTEMPTING = "attempting"
type Trying = { on: "host" | "join"; code?: string }

/**
 * Each state a person looks at, by its ID, with what it sets on top of the sim's healthy slices. tools/screenshots.ts names
 * a state's picture by its ID, as docs/screenshots/efb/james-link-lost.png, which the docs link, so an ID never changes,
 * and `NAVIGATOR` gives each state the name a person reads (user, 2026-11-25). A new state takes an ID of lowercase words
 * with dashes between them, and a place in `NAVIGATOR`.
 */
export const SCENES: Record<string, Slices> = {
  "first-time-setup": firstRun,
  "first-visit": firstVisit,
  "first-visit-no-profile": { ...firstVisit, sim: fenix, profiles: NO_PROFILE },
  "before-a-session": {},
  "authors-notes": noted(NOTES.full),
  "authors-notes-short": noted(NOTES.short),
  "authors-notes-short-with-controls": noted(NOTES.shortWithControls),
  "authors-notes-only-controls": noted(NOTES.controls),
  "authors-notes-long": noted(NOTES.long, contributors(5)),
  "authors-notes-signed-by-one": noted(NOTES.short, contributors(1)),
  "authors-notes-signed-by-three": noted(NOTES.shortWithControls, contributors(3)),
  "authors-notes-signed-by-20": noted(NOTES.short, contributors(20)),
  "authors-notes-signed-by-more": noted(NOTES.short, contributors(27)),
  "authors-notes-signed-long-names": noted(NOTES.short, LONG_NAMES),
  "no-profile-for-the-aircraft": { sim: fenix, profiles: NO_PROFILE },
  "no-profile-in-a-flight": { sim: { ...fenix, where: "flight" }, profiles: NO_PROFILE },
  "servers-refuse": { [REFUSING]: "servers", [ATTEMPTING]: { on: "host" } },
  "no-session-has-the-code": { [REFUSING]: "no-code", [ATTEMPTING]: { on: "join", code: CODE } },
  "connection-wont-open": { [REFUSING]: "no-connection", [ATTEMPTING]: { on: "join", code: CODE } },
  "too-slow-to-answer": { [REFUSING]: "slow", [ATTEMPTING]: { on: "join", code: CODE } },
  "a-code-on-the-clipboard": { [CLIPBOARD]: CODE },
  "alone-in-a-session": { session: held({ members: [me(atMenu)] }) },
  "james-joins": { session: held({ members: [me(atMenu), james({ ...atMenu, stage: "loading" })] }) },
  "preflight": { ...netUp, session: held({ members: [me(inFlight), james(inFlight, { ready: true })], preflight: running, differences: DIFFERENCES }) },
  "preflight-a-checklist": { ...netUp, session: held({ members: [me(inFlight), james(inFlight, { ready: true })], preflight: running, differences: DIFFERENCES }), [STATE_SYNC]: { checklist: CHECKLIST } },
  "preflight-authors-items": { ...netUp, session: held({ members: [me(inFlight), james(inFlight, { ready: true })], preflight: running, differences: DIFFERENCES }), [STATE_SYNC]: { checklist: AUTHORS_ITEMS } },
  "preflight-a-shadow-value": { ...netUp, session: held({ members: [me(inFlight), james(inFlight, { ready: true })], preflight: running, differences: DIFFERENCES }), [STATE_SYNC]: { checklist: [SHADOW_VALUE, ...AUTHORS_ITEMS] } },
  "preflight-aircraft-settling": { ...netUp, session: held({ members: [me(inFlight), james(inFlight)], preflight: running, differences: DIFFERENCES, ready: ["Ready opens once your aircraft has settled, about 30s after Ready to fly"] }) },
  "preflight-james-dropped": {
    network: { members: [{ pilot: JAMES, up: false, path: null, round_trip_ms: null }], ...reach },
    session: held({ members: [me(inFlight, { ready: true }), james(inFlight)], preflight: running, differences: DIFFERENCES }),
  },
  "preflight-james-at-the-menu": {
    ...netUp,
    session: held({ members: [me(inFlight, { ready: true }), james(atMenu)], preflight: running, differences: DIFFERENCES }),
  },
  "preflight-big-crew": {
    ...netUp,
    session: held({
      members: [me(inFlight), james(inFlight, { ready: true }), extra("Adam", 3), extra("Mia", 4, { ready: false }), extra("Lena", 5), extra("Omar", 6, { ready: false }), extra("Priya", 7), extra("Theo", 8), extra("Sven", 9, { ready: false }), extra("Rosa", 10)],
      preflight: running,
      differences: DIFFERENCES,
    }),
  },
  "flying": { ...netUp, ...boundTo("F9"), session: flying(ME), [TAKE_CONTROL]: control({ mine: true }) },
  "flying-a-crew-of-three": {
    ...netUpThree,
    ...boundTo("F9"),
    session: { ...flying(ME), members: [me(inFlight), james(inFlight), extra("Adam", ADAM)] },
    [TAKE_CONTROL]: control({ mine: true }),
  },
  "james-flying": { ...netUp, session: flying(JAMES), [TAKE_CONTROL]: control({}) },
  "flying-together": {
    ...netUp,
    ...boundTo("F9"),
    session: { ...flying(JAMES, { traffic: JAMES, atc: ME }), differences: [] },
    [TAKE_CONTROL]: control({}),
    [ATC]: { capturing: "BeyondATC" },
  },
  "james-flying-a-key-bound": { ...netUp, ...boundTo("F9"), session: flying(JAMES), [TAKE_CONTROL]: control({}) },
  "james-flying-a-long-key-name": { ...netUp, ...boundTo("Thrustmaster TCA Sidestick button 12"), session: flying(JAMES), [TAKE_CONTROL]: control({}) },
  "james-flying-catching-up": { ...netUp, ...boundTo("F9"), session: flying(JAMES), [TAKE_CONTROL]: control({ denied: ["You're catching up with James."] }), [STREAM]: { catching_up: true, from_preflight_end: false, replaying: false } },
  "james-flying-another-guard-refuses": { ...netUp, session: flying(JAMES), [TAKE_CONTROL]: control({ denied: ["Only the instructor can take control"] }) },
  "test-session": {
    ...netUp,
    session: flying(JAMES),
    [TAKE_CONTROL]: control({}),
    profiles: testSession({ t: "loaded", hash: "3f9c2a1" }, { t: "loaded", hash: "3f9c2a1" }),
    notifications: [{ id: "profile-loader.edit", level: "information", text: "James's profile edit is loaded on both PCs", detail: "Profile 3f9c2a1", pilot: JAMES, once: true, landing: "session" }],
  },
  "test-session-a-save-loading": { ...netUp, session: flying(JAMES), [TAKE_CONTROL]: control({}), profiles: testSession({ t: "loading" }, { t: "loaded", hash: "3f9c2a1" }) },
  // A save of your own reaching James, with nothing different between the crew's setups, which the docs' Building a
  // profile page pictures.
  "test-session-your-save-loading": {
    ...netUp,
    session: { ...flying(JAMES), differences: [] },
    [TAKE_CONTROL]: control({}),
    profiles: testSession({ t: "loaded", hash: "3f9c2a1" }, { t: "loading" }, ME),
  },
  "james-link-lost": { network: { members: [{ pilot: JAMES, up: false, path: null, round_trip_ms: null }], ...reach }, ...boundTo("F9"), session: flying(JAMES), [TAKE_CONTROL]: control({ warning: "If you take control, your session might desync." }) },
  "traffic-james-shares-some-missing": { ...netUp, session: flying(JAMES, { traffic: JAMES }), [TRAFFIC]: { ...noTraffic, missing: 3, others: 12 } },
  "traffic-you-share": { ...netUp, session: flying(ME, { traffic: ME }) },
  "atc-you-share": { ...netUp, session: flying(ME, { atc: ME }), [ATC]: { capturing: "BeyondATC" } },
  "atc-james-shares": { ...netUp, session: flying(JAMES, { atc: JAMES }) },
  "atc-james-shares-muted": {
    ...netUp,
    session: flying(JAMES, { atc: JAMES }),
    settings: [...settings(true, true), { ...setting(ATC_VOLUME, false), kind: { type: "number", min: 0, max: 100 }, value: 0, default: 100 }],
  },
  "join-james-at-a-stand":{ ...netUp, session: jamesAway, [GO_TO]: { ...noJoin, spot: PARKED, join: { as: "ready" } } },
  "join-james-at-a-stand-asked": { ...netUp, session: jamesAway, [GO_TO]: { ...noJoin, spot: PARKED, join: { as: "ready" } } },
  "join-james-engines-running": { ...netUp, session: jamesAway, [GO_TO]: { ...noJoin, spot: ENGINES_RUNNING, join: { as: "ready" } } },
  "join-james-in-the-air": { ...netUp, session: jamesAway, [GO_TO]: { ...noJoin, spot: IN_THE_AIR, join: { as: "ready" } } },
  "join-fails-at-the-spot": { ...netUp, session: jamesAway, [GO_TO]: { ...noJoin, spot: PARKED, join: { as: "ready" }, fails: "spot" } },
  "join-another-aircraft": { ...netUp, sim: { ...fenix, stage: "ready-to-fly", where: "flight" }, session: jamesElsewhere, [GO_TO]: { ...noJoin, spot: PARKED, join: { as: "unavailable", why: "other-aircraft" } } },
  "header-offline": { network: { members: [], internet: false, servers: null } },
  "header-firewall": { ...netUp, session: flying(ME), [DESKTOP]: { ...LOCAL, firewall: "blocks" } },
  "header-several-things":{ network: { members: [], internet: true, servers: "unreachable" }, [DESKTOP]: { ...LOCAL, firewall: "blocks", update: { state: "ready", next: "1.0.3" } } },
  "header-our-own-parts": {
    session: held({ members: [me(inFlight), james(inFlight)], preflight: { aircraft: inFlight.aircraft, phase: "ended" }, ready: null }),
    network: { members: [], internet: true, servers: "unreachable" },
    notifications: [
      { id: "sim-service.module-stopped", level: "trouble", text: "Dual Input's WASM module stopped", detail: "Restart the sim to fly together again.", landing: "header" },
      { id: "clients.no-panel", level: "trouble", text: "Cockpit screens aren't syncing", detail: "Dual Input couldn't load into the cockpit's panels. Another add-on that replaces VCockpit.js is the likeliest cause.", landing: "header" },
      { id: "core-helper.down", level: "trouble", text: "Dual Input's Windows helper is down", detail: "Keybinds, audio, and your figure's pointing won't work until it's back.", landing: "header" },
      { id: "core-helper.failed.binding-1", level: "warning", text: "Your take-control key isn't working", detail: "Windows didn't let Dual Input listen for F9.", landing: "header" },
    ],
    [DESKTOP]: { ...LOCAL, firewall: "blocks" },
  },
  "recording-stopped": { recording: { runs: RUNS, stopped: "no-space" } },
  "output-device-missing": { settings: [...settings(true, true), { ...setting(OUTPUT, false), kind: { type: "device" }, value: { id: "old", name: "Studio Headphones" } }] },
  "update-available": { [DESKTOP]: { ...LOCAL, update: { state: "available", next: "1.0.3" } } },
  "update-ready": { [DESKTOP]: { ...LOCAL, update: { state: "ready", next: "1.0.3" } } },
  "no-tray-app": { [DESKTOP]: null },
  "turned-off-in-windows": { [DESKTOP]: { ...LOCAL, start_with_windows: "off-in-windows" } },
  "another-version": { core: { ...CORE, version: "0.0.9" } },
  "figures-model-cant-be-read": { avatars: { note: "model" } },
  "figures-no-seats": { avatars: { note: "seats" } },
  "traffic-nobody-shares": { ...netUp, session: flying(JAMES) },
  "atc-nobody-shares": { ...netUp, session: flying(JAMES) },
  "figures": { ...netUp, session: flying(JAMES) },
  "settings": { ...netUp, ...boundTo("F9"), session: flying(JAMES) },
  "settings-no-key-bound": { ...netUp, session: flying(JAMES) },
}

/**
 * How long a scene runs before tools/screenshots.ts takes its picture, in ms of its own time, where the tool's 5s would
 * catch it too early: a join says it's still trying only 6s in (`SLOW_AFTER` in
 * src/platform/efb-shell/src/session/session-tab.tsx).
 */
export const SCENE_TIMES: Partial<Record<string, number>> = {
  "too-slow-to-answer": 8_000,
}

/** The tab a scene is about, by the tab's label, where it isn't the Session tab. */
export const SCENE_TABS: Partial<Record<string, string>> = {
  "traffic-james-shares-some-missing": "Traffic",
  "traffic-you-share": "Traffic",
  "traffic-nobody-shares": "Traffic",
  "atc-you-share": "ATC audio",
  "atc-james-shares": "ATC audio",
  "atc-james-shares-muted": "ATC audio",
  "atc-nobody-shares": "ATC audio",
  "figures-model-cant-be-read": "Figures",
  "figures-no-seats": "Figures",
  "figures": "Figures",
  "recording-stopped": "Settings",
  "output-device-missing": "Settings",
  "update-available": "Settings",
  "update-ready": "Settings",
  "no-tray-app": "Settings",
  "turned-off-in-windows": "Settings",
  "settings": "Settings",
  "settings-no-key-bound": "Settings",
}

/** The button a scene presses once its tab is open, by its words or its label, where the scene is of what it opens or folds. */
export const SCENE_PRESSES: Partial<Record<string, string>> = {
  "join-james-at-a-stand-asked": "Join",
  "preflight-a-checklist": "Fold the session card",
  "preflight-authors-items": "Fold the session card",
  "preflight-a-shadow-value": "Fold the session card",
}

/** One line of a situation's block: a state by its ID, or the connection to the core lost or back, on top of the state shown. */
export type NavigatorEntry = { label: string; scene: string } | { label: string; connection: LostService }
/** A situation and its states, each named for what sets it apart from the rest of the block. */
export type NavigatorBlock = { situation: string; entries: NavigatorEntry[] }
/** A run of blocks in a column, under a heading where a new part of the app starts. */
export type NavigatorSection = { heading?: string; blocks: NavigatorBlock[] }

const state = (label: string, scene: string): NavigatorEntry => ({ label, scene })
const lost = (label: string, connection: LostService): NavigatorEntry => ({ label, connection })

/**
 * The dev page's navigator: every state at once, in four columns in the pilot's order, each situation a block of its
 * states, since a state hidden in a folded group took too long to find (user, 2026-11-25). Every ID in `SCENES` shows here
 * once, and the screenshots' README lists them in this order.
 */
export const NAVIGATOR: NavigatorSection[][] = [
  [
    {
      heading: "Session",
      blocks: [
        { situation: "Setup", entries: [state("Name and color", "first-time-setup")] },
        { situation: "First visit", entries: [state("Profile ready", "first-visit"), state("No profile", "first-visit-no-profile")] },
        { situation: "Before a session", entries: [state("Ready", "before-a-session"), state("No profile", "no-profile-for-the-aircraft"), state("No profile, in a flight", "no-profile-in-a-flight"), state("Code on the clipboard", "a-code-on-the-clipboard")] },
        { situation: "The authors' notes", entries: [state("Text and controls", "authors-notes"), state("Only text", "authors-notes-short"), state("A line of text and controls", "authors-notes-short-with-controls"), state("Only controls", "authors-notes-only-controls"), state("Long", "authors-notes-long")] },
        { situation: "Signed by", entries: [state("One", "authors-notes-signed-by-one"), state("Three", "authors-notes-signed-by-three"), state("20", "authors-notes-signed-by-20"), state("More than sign", "authors-notes-signed-by-more"), state("Long and Cyrillic names", "authors-notes-signed-long-names")] },
        { situation: "Host or join", entries: [state("Servers refuse", "servers-refuse"), state("No session has the code", "no-session-has-the-code"), state("Connection won't open", "connection-wont-open"), state("Too slow", "too-slow-to-answer")] },
      ],
    },
  ],
  [
    {
      blocks: [
        { situation: "In the session", entries: [state("Alone", "alone-in-a-session"), state("James joins", "james-joins"), state("Join James at a stand", "join-james-at-a-stand"), state("Join James at a stand, asked", "join-james-at-a-stand-asked"), state("Join James, engines running", "join-james-engines-running"), state("Join James in the air", "join-james-in-the-air"), state("Join fails at the spot", "join-fails-at-the-spot"), state("Join in another aircraft", "join-another-aircraft")] },
        { situation: "Preflight", entries: [state("Ready", "preflight"), state("A checklist", "preflight-a-checklist"), state("An author's items", "preflight-authors-items"), state("A shadow value", "preflight-a-shadow-value"), state("Aircraft settling", "preflight-aircraft-settling"), state("James dropped", "preflight-james-dropped"), state("James at the menu", "preflight-james-at-the-menu"), state("Big crew", "preflight-big-crew")] },
        { situation: "You fly", entries: [state("Alone at the controls", "flying"), state("A crew of three", "flying-a-crew-of-three"),state("Together", "flying-together")] },
        { situation: "Test session", entries: [state("Loaded", "test-session"), state("Save loading", "test-session-a-save-loading"), state("Your save loading", "test-session-your-save-loading")] },
      ],
    },
  ],
  [
    {
      blocks: [
        { situation: "James flies", entries: [state("Plain", "james-flying"), state("Key bound", "james-flying-a-key-bound"), state("Long key name", "james-flying-a-long-key-name"), state("Catching up", "james-flying-catching-up"), state("Guard refuses", "james-flying-another-guard-refuses"), state("Link lost", "james-link-lost")] },
        { situation: "Header", entries: [state("Offline", "header-offline"), state("Firewall", "header-firewall"),state("Several things", "header-several-things"), state("Our own parts", "header-our-own-parts")] },
      ],
    },
    {
      heading: "Whole app",
      blocks: [{ situation: "Service", entries: [state("Another version", "another-version"), lost("Reconnecting", "reconnecting"), lost("Not running", "not-running"), lost("Closed", "closed"), lost("Back", "back")] }],
    },
  ],
  [
    {
      heading: "Other tabs",
      blocks: [
        { situation: "Traffic", entries: [state("Nobody shares", "traffic-nobody-shares"), state("James shares, some missing", "traffic-james-shares-some-missing"), state("You share", "traffic-you-share")] },
        { situation: "ATC audio", entries: [state("Nobody shares", "atc-nobody-shares"), state("You share", "atc-you-share"), state("James shares", "atc-james-shares"), state("James shares, muted", "atc-james-shares-muted")] },
        { situation: "Figures", entries: [state("Plain", "figures"), state("Model can't be read", "figures-model-cant-be-read"), state("No seats", "figures-no-seats")] },
        { situation: "Settings", entries: [state("Plain", "settings"), state("No key bound", "settings-no-key-bound"), state("Recording stopped", "recording-stopped"), state("Output device missing", "output-device-missing"), state("Update available", "update-available"), state("Update ready", "update-ready"), state("No tray app", "no-tray-app"), state("Off in Windows", "turned-off-in-windows")] },
      ],
    },
  ],
]

/**
 * Each state's ID in the navigator's order, with the name a person reads, its situation's and its own, as "James flies:
 * Link lost". Loops, since Coherent GT has no `flat` or `flatMap` (record/areas/architecture/coherent-gt.md).
 */
export const SCENE_NAMES: [scene: string, name: string][] = []
for (const column of NAVIGATOR) {
  for (const section of column) {
    for (const { situation, entries } of section.blocks) {
      for (const entry of entries) if ("scene" in entry) SCENE_NAMES.push([entry.scene, `${situation}: ${entry.label}`])
    }
  }
}

const AFTER = { answer: 1000, slowAnswer: 10_000 }


/** The stand-in. `scene` jumps to a state, and the commands a pilot presses walk from it as the core would. */
export class StandInCore extends StandInBase {
  private countdown = 0
  private answer = 0
  private nextPress = 0
  private refusing: string | null = null
  private clipboard: string | null = null
  private desktopSocket: Socket | null = null
  private local: DesktopState | null = LOCAL
  sceneName = "before-a-session"
  /** The pilot's Reduce motion, which a jump to another scene keeps, so a person can go through the scenes with it on. */
  reduceMotion = false

  protected greeted(): void {
    if (!this.slices.session) this.scene(this.sceneName)
  }

  private session(): SessionSlice {
    return this.slices.session as SessionSlice
  }

  private setSession(changes: Partial<SessionSlice>): void {
    this.set({ session: { ...this.session(), ...changes } })
  }

  private withMotion(settings: unknown): Setting[] {
    return [...(settings as Setting[]), setting(REDUCE_MOTION, this.reduceMotion)]
  }

  /** Jumps to a scene: the sim's healthy slices with what it sets on top. Setup ends first, so its scene shown again starts it over. */
  scene(name: string): void {
    window.clearTimeout(this.countdown)
    window.clearTimeout(this.answer)
    this.sceneName = name
    const scene = SCENES[name]!
    this.refusing = (scene[REFUSING] as string | undefined) ?? null
    this.clipboard = (scene[CLIPBOARD] as string | undefined) ?? null
    this.desktopSocket?.onclose?.()
    this.local = DESKTOP in scene ? (scene[DESKTOP] as DesktopState | null) : LOCAL
    this.tellDesktop()
    this.set({ settings: this.withMotion(settings(true, true)) })
    const trying = scene[ATTEMPTING] as Trying | undefined
    window.setTimeout(() => {
      this.set({ ...healthy, [TAKE_CONTROL]: control({ live: false }), [STREAM]: { catching_up: false, from_preflight_end: false, replaying: false }, recording: { runs: RUNS, stopped: null }, "core-helper": { ...OUTPUTS, outputs: [] }, notifications: [], core: CORE, avatars: { note: null }, [TRAFFIC]: noTraffic, [ATC]: { capturing: null }, [GO_TO]: noJoin, ...scene, settings: this.withMotion(scene.settings ?? healthy.settings) })
      if (trying) this.attempt(trying.on, trying.code ?? null)
    }, 0)
  }

  private setControl(changes: Record<string, unknown>): void {
    this.set({ [TAKE_CONTROL]: { ...(this.slices[TAKE_CONTROL] as Record<string, unknown>), ...changes } })
  }

  /** The button's request, which takes control unless a guard refuses, as the core's does. */
  private takeControl(): void {
    if ((this.slices[TAKE_CONTROL] as { denied: string[] }).denied.length > 0) return
    this.setSession({ pf: ME })
    this.setControl({ mine: true, warning: null })
  }

  /** Bind, whose next press comes 1.5s later, and Cancel, which forgets it. */
  private bind(on: boolean): void {
    window.clearTimeout(this.nextPress)
    this.setControl({ waiting: on, next_press: null })
    if (on) this.nextPress = window.setTimeout(() => this.setControl({ waiting: false, next_press: F9 }), 1500)
  }

  protected command(name: string, args: JsonValue): void {
    const fields = (args ?? {}) as Record<string, unknown>
    if (name === "session.host") this.attempt("host", null)
    else if (name === "session.join") this.attempt("join", String(fields.code))
    else if (name === "session.join-from-clipboard") {
      if (this.clipboard) this.attempt("join", this.clipboard)
    } else if (name === "core-helper.list") this.set({ "core-helper": OUTPUTS })
    else if (name === "session.cancel") this.cancelAttempt()
    else if (name === "session.leave") this.set({ session: noSession })
    else if (name === "session.ready") this.setReady(!!fields.on)
    else if (name === "session.go-without") this.goWithout(String(fields.member))
    else if (name === "clients.set-setting") this.setSetting(String(fields.key), fields.value as JsonValue)
    else if (name === "take-control.request") this.takeControl()
    else if (name === "take-control.bind") this.bind(!!fields.on)
    else if (name === "session.share") this.share(Number(fields.key), !!fields.on)
    else if (name === "traffic.list-packs") this.set({ [TRAFFIC]: { ...(this.slices[TRAFFIC] as Record<string, unknown>), packs: PACKS } })
    else if (name === "go-to.join") this.join(!!fields.now)
    else if (name === "profiles.pick") this.pick(String(fields.maker), String(fields.model))
  }

  /** A pick loads its tile's first folder a moment later, and the loaded aircraft's status changes with it, as the core's slices do. */
  private pick(maker: string, model: string): void {
    const tile = SUPPORTED.find((one) => one.maker === maker && one.model === model)
    if (!tile) return
    window.clearTimeout(this.answer)
    this.answer = window.setTimeout(() => {
      const aircraft = tile.folders.includes(BARON.path) ? BARON : { path: tile.folders[0]!, maker, model, tail: null }
      this.set({ sim: { ...(this.slices.sim as SimSlice), aircraft }, profiles: { ...(this.slices.profiles as ProfilesSlice), loaded: { status: tile.status, notes: null } } })
    }, AFTER.answer)
  }

  /** A switch claims its role or lets it go, at once, as the core's does with no other member to ask. */
  private share(key: number, on: boolean): void {
    this.setSession({ roles: this.session().roles.map((role) => (role.key === key ? { ...role, holder: on ? ME : null } : role)) })
  }

  /**
   * Join runs for a moment, then says it set the flight up, or that the scene's step failed; the "Join now" answer that
   * sets it up also puts this pilot in the flight, which hides Join.
   */
  private join(now: boolean): void {
    const goTo = this.slices[GO_TO] as Joining
    if (goTo.join.as !== "ready" || !goTo.spot) return
    this.set({ [GO_TO]: { ...goTo, join: { as: "running" } } })
    window.clearTimeout(this.answer)
    this.answer = window.setTimeout(() => {
      const outcome = goTo.fails ? { as: "failed", step: goTo.fails } : { as: "set-up" }
      const said = { n: (goTo.said?.n ?? 0) + 1, now, aircraft: inFlight.title ?? "", outcome }
      const inFlightNow = now && !goTo.fails
      this.set({ [GO_TO]: { ...goTo, join: inFlightNow ? { as: "hidden" } : { as: "ready" }, said } })
      if (inFlightNow) this.setSession({ members: this.session().members.map((one) => (one.pilot === ME ? { ...one, status: inFlight, in_flight: true } : one)) })
    }, AFTER.answer)
  }

  private setSetting(key: string, value: JsonValue): void {
    if (key === REDUCE_MOTION) this.reduceMotion = value === true
    const now = this.slices.settings as Setting[]
    const known = now.some((one) => one.key === key)
    this.set({ settings: known ? now.map((one) => (one.key === key ? { ...one, value } : one)) : [...now, { ...setting(key, false), value }] })
  }

  private cancelAttempt(): void {
    window.clearTimeout(this.answer)
    this.setSession({ attempt: null })
  }

  private attempt(on: "host" | "join", code: string | null): void {
    const refusing = this.refusing
    this.setSession({ refused: null, attempt: { on, dialing: false, code } })
    window.clearTimeout(this.answer)
    if (refusing === "slow") {
      if (on === "join") this.answer = window.setTimeout(() => this.setSession({ attempt: { on, dialing: true, code } }), AFTER.answer)
      return
    }
    this.answer = window.setTimeout(() => {
      if (refusing) {
        const why = on === "host" && refusing === "no-code" ? "servers" : refusing
        this.setSession({ attempt: null, refused: { on, why: why as RefusedWhy } })
        return
      }
      const members = on === "host" ? [me(atMenu)] : [me(atMenu), james(inFlight)]
      this.set({ session: held({ members, pf: on === "host" ? ME : JAMES }) })
    }, AFTER.answer)
  }
  private setReady(on: boolean): void {
    const session = this.session()
    const members = session.members.map((one) => (one.pilot === ME ? { ...one, ready: on } : one))
    this.set({ session: { ...session, members, preflight: { ...session.preflight, phase: "running" } } })
    this.checkCountdown()
  }

  private goWithout(pilot: string): void {
    const session = this.session()
    this.set({ session: { ...session, members: session.members.map((one) => (one.pilot === ME ? { ...one, without: [...one.without, pilot] } : one)) } })
    this.checkCountdown()
  }

  /** Once every counted pilot is ready, the countdown runs, and un-readying stops it. */
  private checkCountdown(): void {
    window.clearTimeout(this.countdown)
    const session = this.session()
    const mine = session.members.find((one) => one.pilot === ME)
    const everyone = session.members.every((one) => one.ready || mine?.without.includes(one.pilot))
    if (!everyone) return
    this.set({ session: { ...session, preflight: { ...session.preflight, phase: "countdown" } } })
    this.countdown = window.setTimeout(() => {
      const now = this.session()
      this.set({ session: { ...now, ready: null, preflight: { ...now.preflight, phase: "ended" } } })
    }, COUNTDOWN * 1000)
  }

  /** The desktop app's side of the stand-in: the fixed local port, which holds what a scene says, and answers what the EFB app asks. */
  desktopEnv(): DesktopEnv {
    return {
      every: (ms, then) => void window.setInterval(then, ms),
      connect: () => {
        const socket: Socket = {
          onopen: null,
          onmessage: null,
          onclose: null,
          send: (text) => this.askDesktop(JSON.parse(text) as ToDesktop),
          close: () => {},
        }
        this.desktopSocket = socket
        window.setTimeout(() => {
          if (this.local) socket.onopen?.()
          this.tellDesktop()
        }, 0)
        return socket
      },
    }
  }

  private tellDesktop(): void {
    if (this.local) this.desktopSocket?.onmessage?.(JSON.stringify(this.local))
  }

  private setLocal(changes: Partial<DesktopState>): void {
    if (!this.local) return
    this.local = { ...this.local, ...changes }
    this.tellDesktop()
  }

  private askDesktop(what: ToDesktop): void {
    if (what.t === "set-start-with-windows") this.setLocal({ start_with_windows: what.on ? "on" : "off" })
    else if (what.t === "fix-firewall") window.setTimeout(() => this.setLocal({ firewall: "allows" }), 1400)
    else if (what.t === "check-for-updates") this.checkForUpdate()
  }

  /** Check now: checking, then downloading the update, then ready. */
  private checkForUpdate(): void {
    this.setLocal({ update: { state: "checking" } })
    window.setTimeout(() => {
      for (let step = 0; step <= 20; step++) window.setTimeout(() => this.setLocal({ update: { state: "downloading", next: "1.0.3", done: step * 5 } }), step * 120)
      window.setTimeout(() => this.setLocal({ update: { state: "ready", next: "1.0.3" } }), 21 * 120 + 300)
    }, 1500)
  }
}
