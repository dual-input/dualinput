// What the Dual Input panel's status island says of a profile's build, from its `BuildView` and the time, apart from its
// drawing so Node's test runner tests it alone. The panel's webview bundles it, as it does syntax.ts.

import type { BuildView, NotLoaded } from "../panel/src/view.ts"

/**
 * How long a save the sim doesn't run yet reads as loading, in milliseconds. From a save to a synced cockpit takes up
 * to 2s for the build and about 3s more for the reload (record/areas/profiles/03-the-extension.md, "Building on save"),
 * so a bundle the sim still doesn't run after this is one it isn't going to, such as one the session pinned before your
 * save, from another member's. `LOADING` in tools/profile-builder/src/serve/sim.rs is the same 10s, which the MCP
 * server's tools read the build's state by, so change both together.
 */
export const LOADING_MS = 10_000

/** The build's state, with the bundle's short hash where it shows one. */
export type BuildState =
  /** You saved, and the profile is building, whatever the build before it left. */
  | { kind: "building" }
  /** The sim runs the bundle in the local folder. */
  | { kind: "in-sim"; hash: string }
  /**
   * You saved, and the sim hasn't switched to the bundle yet; `until` is when it stops reading as loading, in ms since the
   * epoch. It shows no hash, as Building doesn't, so the line holds still from the save until the hash comes with the
   * result, a second or two later (user, 2026-12-05).
   */
  | { kind: "loading"; until: number }
  /** The sim runs another bundle than the one in the local folder, and why, where Dual Input knows. */
  | { kind: "not-in-sim"; hash: string; why: NotLoaded | null }
  /** A bundle in the local folder, outside the session's flight, where no sim runs it. */
  | { kind: "built"; hash: string }
  /** The last build failed. `older` is whether the sim runs the bundle the failure left in the local folder. */
  | { kind: "failed"; errors: number; older: boolean }
  | { kind: "not-built" }

/** The build's state at `now`, in ms since the epoch. */
export function buildState(build: BuildView, now: number): BuildState {
  if (build.building) return { kind: "building" }
  if (build.errors > 0) return { kind: "failed", errors: build.errors, older: build.hash !== null && build.sim === build.hash }
  if (build.hash === null) return { kind: "not-built" }
  const hash = build.hash.slice(0, 7)
  if (build.sim === null) return { kind: "built", hash }
  if (build.sim === build.hash) return { kind: "in-sim", hash }
  const until = (build.builtAt ? Date.parse(build.builtAt) : 0) + LOADING_MS
  // A reason waits out the load too: a Dual Input of another build may yet load the bundle, and what Dual Input said of
  // the text before the save can trail the save by a moment.
  return now < until ? { kind: "loading", until } : { kind: "not-in-sim", hash, why: build.why }
}

/** When the bundle was built, as the author's local hours and minutes, such as `14:32`, or null with no time, as while the next one builds. */
export function builtTime(build: BuildView): string | null {
  if (!build.builtAt || build.errors > 0 || build.building) return null
  const time = new Date(build.builtAt)
  return `${String(time.getHours()).padStart(2, "0")}:${String(time.getMinutes()).padStart(2, "0")}`
}
