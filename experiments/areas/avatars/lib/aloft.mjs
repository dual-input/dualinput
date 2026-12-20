/*
 * Puts the user's aircraft somewhere else at once, in the air or on the ground, through SimConnect's "Initial Position", so a
 * probe can fly for half a minute with nobody at the controls:
 *
 *   const back = { ...where it stands, onGround: true }
 *   jump(sim, { ...back, alt: back.alt + 3000, bank: -25, airspeed: 165, onGround: false })
 *   ...
 *   jump(sim, back)
 *
 * Latitude, longitude, heading (true), pitch, and bank are in degrees, altitude in feet, and airspeed in knots. Pitch and bank
 * have the sim's own signs: nose up and right wing down are negative.
 */

import { InitPosition, SimConnectDataType } from "node-simconnect"

const POSITION = 59_000, ready = new WeakSet()

export function jump(sim, { lat, lon, alt, hdg, pitch = 0, bank = 0, onGround = false, airspeed = 0 }) {
  if (!ready.has(sim)) { sim.send("define the aircraft's initial position", () => sim.handle.addToDataDefinition(POSITION, "Initial Position", null, SimConnectDataType.INITPOSITION)); ready.add(sim) }
  sim.rec.log("jump", onGround ? "back on the ground" : `to ${alt.toFixed(0)}ft at ${airspeed}kt, banked ${(-bank).toFixed(0)}° to the right`)
  return sim.send("move the aircraft", () => sim.handle.setDataOnSimObject(POSITION, 0, [Object.assign(new InitPosition(), { latitude: lat, longitude: lon, altitude: alt, pitch, bank, heading: hdg, onGround, airspeed })]))
}
