// The Session tab: the start card, which turns into the session card once Host or Join succeeds. In a session
// the page ends at the card, with what parts show for preflight under it, and the two can run past the page, so
// they scroll as one. The card stays pinned at the top while the rest scrolls under it, so Ready and the countdown
// never scroll away, and folds to its row as the rest scrolls (use-card-fold.ts).

import { inPreflight } from "@dualinput/crew"
import { Card, cx, fadeMask, NO_SCROLLBAR, showPress, useRoot } from "@dualinput/ui"
import { ChevronDown, Hand } from "lucide-react"
import { createElement, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import type { CSSProperties } from "react"

import type { ProfilesSlice } from "../../../../engines/messages/ts/profiles/ProfilesSlice.ts"
import type { SessionSlice } from "../../../../engines/messages/ts/session/SessionSlice.ts"
import type { SimSlice } from "../../../../engines/messages/ts/sim/SimSlice.ts"
import { FigureSignals } from "../figure/standing-figure.tsx"
import { useCoreSlice, useShell } from "../part.ts"
import type { Part } from "../part.ts"
import { HomeRest } from "./home-rest.tsx"
import { SessionSide } from "./session-side.tsx"
import type { RoleChip } from "./session-side.tsx"
import { StartSide } from "./start-side.tsx"
import type { Action, Status } from "./start-side.tsx"
import { useCardFold } from "./use-card-fold.ts"

/** How long "Session started" holds before the card turns, shorter with motion reduced, since the figure's cheer is one held pose where the eased one leaps off the page; how long a turn takes to fade out what it leaves and to ease to its height; and how long an attempt runs before it says so; in milliseconds. A normal attempt is done well under 2s, and by 6s a joiner has redialed twice (record/areas/network/01-between-machines.md). */
const TURN = { hold: 900, reducedHold: 400, out: 110, ease: 300 }
const SLOW_AFTER = 6000

/** How much the rooms easing inside a box have still to grow, so the box can set the height it will have rather than the one it has mid-ease. */
function stillEasing(box: HTMLElement): number {
  return Array.from(box.querySelectorAll<HTMLElement>("[data-ease-to]")).reduce((sum, room) => sum + Number(room.dataset.easeTo) - room.offsetHeight, 0)
}

/** Each part's role, with its tab's icon, for its holder's chip in the crew list. */
function roleChips(parts: Part[]): RoleChip[] {
  const chips: RoleChip[] = []
  for (const part of parts) if (part.role && part.tab) chips.push({ ...part.role, icon: part.tab.icon })
  return chips
}

export function SessionTab({ parts }: { parts: Part[] }) {
  const { link, tab } = useShell()
  const crewRows = useMemo(() => parts.map((part) => part.useCrewRow).filter((useRow): useRow is NonNullable<Part["useCrewRow"]> => !!useRow), [parts])
  const session = useCoreSlice<SessionSlice>("session")
  const sim = useCoreSlice<SimSlice>("sim")
  const profiles = useCoreSlice<ProfilesSlice>("profiles")
  const aircraft = sim?.aircraft ? { ...sim.aircraft, status: profiles?.loaded?.status ?? null } : null
  const held = !!session?.held
  const started = session?.preflight.phase === "ended"
  const preflight = inPreflight(session)

  const signals = useRef(new FigureSignals())
  const pageRef = useRef<HTMLDivElement>(null)
  // The figure stays through the turn to the session, since it's leaping off the page, and goes once it's gone.
  const [figureGone, setFigureGone] = useState(false)
  // An attempt: pressed here, or started by the core, as a code on the clipboard is, and answered in the session slice.
  const [status, setStatus] = useState<Status>({ kind: "idle" })
  const [code, setCode] = useState("")
  const slowTimer = useRef(0)
  const stopSlow = () => window.clearTimeout(slowTimer.current)
  useEffect(() => stopSlow, [])
  // A refusal stays in the slice until the next attempt starts, so the one showing when a pilot presses again isn't this attempt's answer.
  const answered = useRef<string | null>(null)
  const refused = session?.refused ?? null
  const refusedNow = refused && JSON.stringify(refused)
  if (!refusedNow) answered.current = null
  const begin = (on: Action) => {
    answered.current = refusedNow
    setStatus({ kind: "busy", on, dialing: false, slow: false })
    signals.current.onAttempt()
    stopSlow()
    slowTimer.current = window.setTimeout(() => setStatus((now) => (now.kind === "busy" ? { ...now, slow: true } : now)), SLOW_AFTER)
  }
  const attempt = (on: Action) => {
    begin(on)
    void link.client.command(on === "host" ? "session.host" : "session.join", on === "host" ? null : { code }).catch((error: Error) => {
      stopSlow()
      signals.current.onAnswer(false)
      setStatus({ kind: "rejected", on, why: error.message })
    })
  }
  const running = session?.attempt ?? null
  const dialing = !!running?.dialing
  // The core is what knows an attempt runs: it can start one on its own, and a core that restarts has forgotten one.
  const sawRunning = useRef(false)
  const canceling = useRef(false)
  useEffect(() => {
    if (!running) canceling.current = false
    if (running?.code && running.code !== code) setCode(running.code)
    if (status.kind === "busy") {
      if (refused && refused.on === status.on && refusedNow !== answered.current) {
        stopSlow()
        signals.current.onAnswer(false)
        setStatus({ kind: "refused", on: status.on, refusal: refused })
      } else if (held) {
        stopSlow()
        signals.current.onAnswer(true)
        setStatus({ kind: "done", on: status.on })
      } else if (!running && sawRunning.current) {
        stopSlow()
        signals.current.onCancel()
        setStatus({ kind: "idle" })
      } else if (status.dialing !== dialing) {
        setStatus({ ...status, dialing })
      }
    } else if (running && status.kind !== "done" && !canceling.current) {
      begin(running.on)
    }
    sawRunning.current = !!running
    // A refusal counts by its words, since each of the slice's changes makes a new object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, refusedNow, held, dialing, running?.on, running?.code])

  // The card turns between its sides as the guide's pages turn: the side it leaves fades out, then the next fades in, rising 6px, as the card eases to its height. With motion reduced, the next side replaces it in one step.
  const { reduceMotion } = useRoot()
  const [side, setSide] = useState<"start" | "session">(held ? "session" : "start")
  const [turning, setTurning] = useState<"out" | "in" | null>(null)
  const turnedIn = useRef(side === "session")
  // A turn's timers outlive the render that changes the side halfway through it, so they're kept apart from the effect, and only a turn the other way stops them.
  const turn = useRef<{ to: "start" | "session"; timers: number[] } | null>(null)
  const stopTurn = () => {
    turn.current?.timers.forEach((timer) => window.clearTimeout(timer))
    turn.current = null
  }
  useEffect(() => stopTurn, [])
  useEffect(() => {
    const to = held ? "session" : "start"
    if (turn.current?.to === to) return
    if (turn.current) {
      stopTurn()
      setTurning(null)
    }
    // "Session started" shows first, so a turn to the session waits for the attempt's answer, then holds it a moment.
    if (to === side || (to === "session" && status.kind === "busy")) return
    const hold = to === "session" && status.kind === "done" ? (reduceMotion ? TURN.reducedHold : TURN.hold) : 0
    const show = () => {
      setSide(to)
      if (to === "start") {
        setStatus({ kind: "idle" })
        setCode("")
        setFigureGone(false)
      }
    }
    const end = () => {
      setTurning(null)
      turn.current = null
    }
    turn.current = {
      to,
      timers: reduceMotion
        ? [
            window.setTimeout(() => {
              show()
              end()
            }, hold),
          ]
        : [
            window.setTimeout(() => setTurning("out"), hold),
            window.setTimeout(() => {
              show()
              setTurning("in")
            }, hold + TURN.out),
            window.setTimeout(end, hold + TURN.out + TURN.ease),
          ],
    }
    // A turn runs as the switch stood when it started.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [held, side, status.kind])
  useEffect(() => {
    if (side === "session" && !turning) turnedIn.current = true
  }, [side, turning])

  const under = side === "session" && preflight ? parts.filter((part) => part.preflight) : []
  const foldable = under.length > 0

  const sideBox = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const shown = tab === "session"
  const fold = useCardFold({ foldable, inner, shown })
  const [sideHeight, setSideHeight] = useState<number>()
  // A room in the session that starts to ease re-renders only itself, so it says so, and the card measures again to the height it's easing to. At rest on Host and Join, the card sets its own, since a refusal's room eases open there and a measured height would clip it.
  const [, remeasure] = useState(0)
  useLayoutEffect(() => {
    // A hidden tab measures nothing, and the card would grow back from it each time the tab opens.
    if (!shown) return
    const content = inner.current
    // The side a turn leaves is measured once, since the sim's engine reads a height set on a zoomed page back a pixel
    // short. With Reduce motion on, which takes off the transition that holds the height, setting each reading went down a
    // pixel a render until React took the whole app off the screen (measured on MSFS 2024, 2026-12-17,
    // record/areas/interface/log.md, "The EFB app went black").
    const height = turning === "out" ? (sideHeight ?? sideBox.current?.offsetHeight) : (turning === "in" || side === "session") && content ? content.offsetHeight + stillEasing(content) : undefined
    if (height !== sideHeight) setSideHeight(height)
  })

  const scrolls = side === "session"
  const canFold = foldable && (fold.scroller.above || fold.scroller.below)
  return (
    <div ref={pageRef} className="flex min-h-0 flex-1 flex-col px-5 pb-5">
      <div className={cx("relative flex flex-col", scrolls ? "-mx-5 -mb-5 -mt-px min-h-0" : "shrink-0")}>
        <div
          ref={fold.scroller.ref}
          onScroll={fold.onScroll}
          onWheel={scrolls ? fold.scroller.onWheel : undefined}
          onMouseDown={scrolls ? fold.scroller.onMouseDown : undefined}
          className={cx("flex flex-col", scrolls && "min-h-0 select-none overflow-y-auto px-5 pt-px", scrolls && NO_SCROLLBAR, scrolls && fold.scroller.cursor)}
          // The room under a list that runs past the page by less than the fold, on top of the page's 20px. Its foot fades as every scroll box's does, and its top fades under the folded card instead, which pins there.
          style={scrolls ? { paddingBottom: 20 + fold.pad, ...fadeMask(false, fold.scroller.below, 0, 32) } : undefined}
        >
          {/* Pinned by a class, since the stylesheet gives it both spellings, and each engine takes one: Coherent GT `-webkit-sticky`, and a browser, which draws the dev page and the docs' pictures, `sticky`. An inline style holds one, and with Coherent GT's the folded card scrolled away in a browser. */}
          <div className={cx("flex shrink-0 flex-col", scrolls ? "sticky top-0 z-20 -mx-5 bg-background px-5" : "relative")}>
            {/* Reaches past the pinned card's top, since Coherent GT pins it a pixel or two below the box's edge, where what scrolls under would show above it (record/areas/architecture/coherent-gt.md). The box's clip cuts this off at its edge. */}
            {scrolls && <div className="absolute inset-x-0 bottom-full h-2 bg-background" />}
            {/* A layer under the pinned card, where the box's mask can't reach, once something has gone under the folded card; only then, or hanging below it would make a short page scroll by its overhang. */}
            {scrolls && fold.goneUnder && <div className="pointer-events-none absolute inset-x-0 top-full -mt-px h-[25px]" style={{ background: "linear-gradient(to bottom, rgba(var(--background), 1), rgba(var(--background), 0))" }} />}
            <Card flush className="z-10 shrink-0">
              <div ref={fold.foldBox} data-fold-clip className="relative overflow-hidden">
                <div ref={sideBox} className="overflow-hidden" style={{ height: sideHeight, transition: `height ${TURN.ease}ms ease-out` }}>
                  <div
                    ref={inner}
                    key={side}
                    className={cx("relative space-y-5 py-5", turning === "in" && "animate-turn-in")}
                    style={{ opacity: turning === "out" ? 0 : 1, transition: `opacity ${TURN.out}ms ease-out` }}
                  >
                    {side === "session" && session ? (
                      <SessionSide session={session} started={started} turnedIn={turnedIn.current} folded={fold.folded} onEase={() => remeasure((n) => n + 1)} roles={roleChips(parts)} crewRows={crewRows} />
                    ) : (
                      <StartSide
                        aircraft={aircraft}
                        status={status}
                        code={code}
                        onCode={(next) => {
                          setCode(next)
                          if ((status.kind === "refused" || status.kind === "rejected") && status.on === "join") setStatus({ kind: "idle" })
                        }}
                        onCodeSelected={() => {
                          if (!code && status.kind !== "busy" && status.kind !== "done") void link.client.command("session.join-from-clipboard", null).catch(() => {})
                        }}
                        onHost={() => attempt("host")}
                        onJoin={() => attempt("join")}
                        onCancel={() => {
                          stopSlow()
                          signals.current.onCancel()
                          canceling.current = true
                          setStatus({ kind: "idle" })
                          void link.client.command("session.cancel", null).catch(() => {})
                        }}
                        slowText={status.kind === "busy" && status.dialing ? "Still trying to reach the host…" : "This is taking longer than usual."}
                      />
                    )}
                  </div>
                </div>
              </div>
            </Card>
            {/* A pill reads as a handle to grab, as a phone's sheet grabber does, and is wider to hit with a mouse in the sim. It's centered on the card's bottom edge by its offsets, since Coherent GT drops the translate property (record/areas/architecture/coherent-gt.md), and sky, the app's color for what can be pressed. */}
            {canFold && (
              <button
                type="button"
                aria-label={fold.folded ? "Show the whole session card" : "Fold the session card"}
                onMouseDown={showPress}
                onClick={fold.toggle}
                className="absolute -bottom-3 left-1/2 z-30 -ml-6 flex h-6 w-12 items-center justify-center rounded-full bg-card text-primary ring-1 ring-inset ring-foreground/5 data-[pressed]:translate-y-[var(--hair)]"
              >
                <span ref={fold.chevron} className="block" style={{ transition: "transform 200ms ease-out" }}>
                  <ChevronDown className="size-4" />
                </span>
              </button>
            )}
          </div>
          {/* The room the folding card leaves, so the page below keeps its place. It's apart from the pinned card, which a page pins only while there's at least its height left below it. */}
          {scrolls && <div ref={fold.spacer} aria-hidden className="shrink-0" />}
          {/* For every pilot, what preflight's rule asks for, so it shows whether or not their profile gives them a checklist. */}
          {side === "session" && preflight && (
            <p className="mt-5 flex shrink-0 items-start text-sm text-info">
              <Hand className="mr-2 mt-0.5 size-4 shrink-0" />
              Avoid unnecessary cockpit interactions until the flight starts, as some may not sync.
            </p>
          )}
          {/* It stays dim while the whole card shows, so a pilot new to the page takes in the crew and Ready first, and comes up to full as the card folds. A pointer on it brings it up at once, so it never reads as disabled. */}
          {under.length > 0 && (
            <div ref={fold.list} className="mt-5 flex shrink-0 flex-col opacity-[var(--list-shown)] hover:opacity-100" style={{ "--list-shown": fold.LIST_DIM } as CSSProperties}>
              {under.map((part) => createElement(part.preflight!, { key: part.name }))}
            </div>
          )}
        </div>
      </div>
      {!figureGone && (side === "start" || turning) && <HomeRest page={pageRef} signals={signals.current} aircraft={aircraft} turning={!!turning} onFigureGone={() => setFigureGone(true)} />}
    </div>
  )
}
