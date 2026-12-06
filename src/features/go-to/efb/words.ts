// Join's words, from the frames' `WAYS` in experiments/areas/interface/bench/src/frames/home.tsx: where the
// pilot flying is, why Join is disabled, and what each Join said. They name pilots, never he or she, since Dual
// Input doesn't know anyone's pronouns, and a tooltip or toast of one sentence has no period (user, 2026-10-29).

import type { ToastLevel } from "@dualinput/ui"

import type { Said } from "../../../engines/messages/ts/go-to/Said.ts"
import type { Spot } from "../../../engines/messages/ts/go-to/Spot.ts"
import type { Unavailable } from "../../../engines/messages/ts/go-to/Unavailable.ts"

/** Where the pilot flying is, under their name, while this pilot is out of the flight. */
export function whereWords(spot: Spot | null): string {
  if (!spot) return "Hasn't loaded a flight yet"
  if (!spot.on_ground) return "In the air"
  return spot.engines ? "On the ground, engines running" : "On the ground, engines off"
}

/** Why Join is disabled, in its tooltip. */
export function whyWords(why: Unavailable, pf: string, title: string): string {
  switch (why) {
    case "no-flight":
      return `You can join once ${pf} is in a flight`
    case "no-aircraft":
      return `Install the ${title} to fly with ${pf}`
    case "other-aircraft":
      return `End this flight to join ${pf} from the world map`
    case "no-script":
      return "Looks like something broke Join (perhaps a sim update, or corrupted Dual Input installation)."
  }
}

/** What a Join said, as a toast. */
export function saidWords(said: Said, pf: string): { text: string; level?: ToastLevel } {
  const { now, outcome, aircraft } = said
  // The toasts say no more than the pilot needs, since the world map shows the rest (user, 2026-12-06).
  const retry = "Try again, or start the flight yourself."
  if (outcome.as === "failed") {
    switch (outcome.step) {
      case "aircraft":
        return { text: `Join couldn't select the ${aircraft}. ${retry}`, level: "error" }
      case "livery":
        return { text: `Join couldn't select ${pf}'s livery. ${retry}`, level: "error" }
      case "spot":
        return { text: `Join couldn't set your departure. ${retry}`, level: "error" }
      case "launch":
        return { text: `Join couldn't start the flight. ${retry}`, level: "error" }
      case "ready":
        return { text: "Join couldn't press Ready to fly. Press it to start the flight.", level: "error" }
    }
  }
  return { text: now ? `Starting your flight where ${pf} is` : "Departure set. Start the flight when you're ready." }
}
