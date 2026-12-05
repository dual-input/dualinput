// The profile's build, the status island's lower part, under a cut, and the one place an author sees it: the short hash
// of the profile's bundle in the local folder, and whether the sim runs it, so an author sees a save reach the sim,
// which a hash alone doesn't say (user, 2026-11-27). Each line says "Profile" itself rather than under a title, and it's smaller than the status
// above it, which is what the island is for.

import { cx, Link, Spinner } from "@dualinput/ui"
import { Check } from "lucide-react"
import { useEffect, useState } from "react"
import type { ReactNode } from "react"

import { buildState, builtTime } from "../../src/build-state.ts"
import { CUT, FOOT } from "./island.ts"
import type { BuildView, NotLoaded, PanelHost } from "./view.ts"

export function Build({ build, host }: { build: BuildView; host: PanelHost }) {
  const now = useNow(build)
  const state = buildState(build, now)
  const time = builtTime(build)
  return (
    <div className={cx("shrink-0 px-4 py-2.5", CUT, FOOT)}>
      <p className="flex items-baseline text-[13px] leading-5">
        {"hash" in state ? (
          <>
            <span className="text-muted-foreground">Profile</span>
            <span className="ml-1 mr-2 font-mono">{state.hash}</span>
          </>
        ) : null}
        {/* A save's spinner stays in one place from Building through Loading, with the hash only once the save settles,
            so the line doesn't shift for the second or two it's on its way (user, 2026-12-05). */}
        {(state.kind === "building" || state.kind === "loading") && (
          <>
            <span className="mr-2 text-muted-foreground">Profile</span>
            <span className="flex items-center self-center text-muted-foreground">
              <Spinner className="mr-1.5 size-3.5" />
              {state.kind === "building" ? "Building" : "Loading"}
            </span>
          </>
        )}
        {/* A check rather than the status line's dot, which already marks the line above. */}
        {state.kind === "in-sim" && (
          <span className="flex items-center self-center text-success">
            <Check className="mr-1 size-3.5" />
            In the sim
          </span>
        )}
        {/* Amber once Dual Input knows why, since the line under it then gives the author something to do. */}
        {state.kind === "not-in-sim" && <span className={state.why ? "text-warning" : "text-muted-foreground"}>Not in the sim</span>}
        {state.kind === "failed" && <span className="text-warning">Profile build failed · {state.errors === 1 ? "1 error" : `${state.errors} errors`}</span>}
        {state.kind === "not-built" && <span className="text-muted-foreground">Profile not built yet</span>}
        {time && <span className="ml-auto pl-3 text-[11px] tabular-nums text-muted-foreground">{time}</span>}
      </p>
      {state.kind === "failed" && (
        <p className="mt-0.5 text-xs text-muted-foreground">
          {state.older && "An older build is in the sim. "}
          <Link className="font-medium" onClick={host.problems}>
            Show problems
          </Link>
        </p>
      )}
      {state.kind === "not-built" && <p className="mt-0.5 text-xs text-muted-foreground">Save with Ctrl+S to build it</p>}
      {state.kind === "not-in-sim" && <p className="mt-0.5 break-words text-xs text-muted-foreground">{whyNot(state.why)}</p>}
    </div>
  )
}

/**
 * Why the sim doesn't run the bundle, in the author's terms, with what to do only where the author can act on it, since
 * advice about our builds means nothing to an author who can't see what went wrong (user, 2026-12-04). With no reason,
 * Dual Input's log is the place to look, and the line's way to it is the one docs/send-a-bug-report.mdx gives, so change
 * both together.
 */
function whyNot(why: NotLoaded | null): ReactNode {
  switch (why?.kind) {
    case undefined:
      return "Dual Input gave no reason. Check its log: EFB app › Settings › Recordings."
    case "uncovered":
      return (
        <>
          This profile doesn't cover the aircraft you're flying. Add it to <span className="font-mono">variants</span>.
        </>
      )
    // Dual Input's words as it gives them, backticks and all, as Run shows them, since a name it quotes, as `O`, set in
    // the editor's font would read as a zero.
    case "unreadable":
      return `Dual Input can't read this profile: ${why.error}${/[.!?]$/.test(why.error) ? "" : "."}`
    case "other-build":
      return `The running Dual Input and this extension come from different code, though both say ${why.version}.`
  }
}

/**
 * The time, which moves on by itself only while a save reads as loading, so "Loading" turns to "Not in the sim" when the
 * sim still doesn't run the bundle after `LOADING_MS`, with no view from `serve` to prompt it.
 */
function useNow(build: BuildView): number {
  const [now, setNow] = useState(() => Date.now())
  const state = buildState(build, now)
  const until = state.kind === "loading" ? state.until : null
  useEffect(() => {
    if (until === null) return
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, until - Date.now()) + 50)
    return () => window.clearTimeout(timer)
  }, [until])
  // A new view, as after a save, reads against the time it came at.
  useEffect(() => setNow(Date.now()), [build])
  return now
}
