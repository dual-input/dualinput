import type { ReactNode } from "react"

import { variablesOf } from "@/lib/profile-colors"

/**
 * How syncing works' timeline of one change, the C172's beacon, told as the page's opening tells it. Each cockpit is a
 * bar of its beacon over time, gray while it's off and colored once it's on, and the change crosses from your bar to
 * your crew member's as one slanted arrow, since it takes a moment to get there. Each event sits on the bar where it
 * happens: the read where yours turns on, the comparison where the arrow lands, and the write where theirs turns on.
 * A wide screen runs time to the right, and a narrow one runs it down, so the words stay readable on a phone. Profile
 * text takes the extension's colors (lib/profile-colors.ts). The page's text after it says the same, which the
 * Markdown copy keeps (lib/markdown.ts).
 */
export function SyncDiagram() {
  return (
    <div className="my-6 rounded-xl border bg-fd-card p-4 text-fd-card-foreground">
      <Across className="hidden w-full sm:block" />
      <Down className="mx-auto block w-full max-w-sm sm:hidden" />
    </div>
  )
}

const LABEL =
  "Your cockpit's beacon goes on, and A('LIGHT BEACON:1') reads 1. Dual Input sends lights_beacon: 1 to your crew member's PC. There it finds their beacon reads 0, not 1, and writes K('BEACON_LIGHTS_SET') with 1, and their beacon goes on."

/** A piece of profile text: its words, and the kind of profile text whose color it takes, or none for plain words. */
type Piece = [text: string, kind?: keyof typeof KINDS]

const KINDS = {
  entry: "entity.name.tag.entry.dualinput-profile",
  kind: "entity.name.function.kind.dualinput-profile",
  name: "string.other.name.dualinput-profile",
  number: "constant.numeric.dualinput-profile",
  quote: "punctuation.definition.string.begin.dualinput-profile",
}

const call = (kind: string, name: string, after: Piece[]): Piece[] => [[kind, "kind"], ["("], ["'", "quote"], [name, "name"], ["'", "quote"], [")"], ...after]

const READ = call("A", "LIGHT BEACON:1", [[" reads "], ["1", "number"]])
const SENT: Piece[] = [["lights_beacon", "entry"], [": "], ["1", "number"]]
const COMPARED: Piece[] = [["reads "], ["0", "number"], [", not "], ["1", "number"]]
const WRITTEN = call("K", "BEACON_LIGHTS_SET", [[" with "], ["1", "number"]])

const PRIMARY = "var(--color-fd-primary)"
const MONO = { fontFamily: "var(--font-mono)" }
const BAR = 16

/** Time to the right: your cockpit's bar above, your crew member's below, and the change slanting down between them. */
function Across({ className }: { className: string }) {
  const [start, end] = [20, 740]
  const [yours, theirs] = [62, 190]
  const [read, compared, written] = [170, 470, 540]
  return (
    <svg viewBox="0 0 760 262" fill="none" className={className} role="img" aria-label={LABEL}>
      <Heading x={start} y={20}>
        Your cockpit
      </Heading>
      <Bar across from={start} to={end} at={yours} on={read} />
      <Note x={read + 6} y={36} title="You switch it on" code={READ} />
      <Tick x={read} from={40} to={yours} />
      <Dot x={read} y={yours + BAR / 2} />

      <Arrow from={{ x: read + 8, y: yours + BAR + 4 }} to={{ x: compared - 4, y: theirs - 4 }} />
      <Note x={380} y={110} title="Dual Input sends the change" code={SENT} />

      <Heading x={start} y={theirs - 14}>
        Your crew member's cockpit
      </Heading>
      <Bar across from={start} to={end} at={theirs} on={written} />
      <Dot x={compared} y={theirs + BAR / 2} />
      <Dot x={written} y={theirs + BAR / 2} />
      <Tick x={compared} from={theirs + BAR} to={theirs + BAR + 12} />
      <Tick x={written} from={theirs + BAR} to={theirs + BAR + 12} />
      <Note x={compared - 6} y={theirs + BAR + 30} title="Their Dual Input compares" code={COMPARED} anchor="end" />
      <Note x={written + 6} y={theirs + BAR + 30} title="It writes to match" code={WRITTEN} />
    </svg>
  )
}

/** Time running down: your cockpit's bar on the left, your crew member's on the right, and the change slanting across. */
function Down({ className }: { className: string }) {
  const [start, end] = [40, 548]
  const [yours, theirs] = [22, 302]
  const [read, compared, written] = [110, 330, 410]
  return (
    <svg viewBox="0 0 340 560" fill="none" className={className} role="img" aria-label={LABEL}>
      <Heading x={yours + BAR / 2} y={24} anchor="middle">
        You
      </Heading>
      <Heading x={336} y={24} anchor="end">
        Crew member
      </Heading>
      <Bar from={start} to={end} at={yours} on={read} />
      <Bar from={start} to={end} at={theirs} on={written} />

      <Dot x={yours + BAR / 2} y={read} />
      <Note x={yours + BAR + 12} y={read - 4} title="You switch it on" code={READ} size="small" />

      <Arrow from={{ x: yours + BAR + 4, y: read + 22 }} to={{ x: theirs - 4, y: compared }} />
      <Note x={theirs - 8} y={180} title="Sends the change" code={SENT} anchor="end" size="small" />

      <Dot x={theirs + BAR / 2} y={compared} />
      <Note x={theirs - 8} y={compared + 22} title="Compares" code={COMPARED} anchor="end" size="small" />
      <Dot x={theirs + BAR / 2} y={written} />
      <Note x={theirs - 8} y={written + 22} title="Writes to match" code={WRITTEN} anchor="end" size="small" />
    </svg>
  )
}

function Heading({ x, y, anchor = "start", children }: { x: number; y: number; anchor?: "start" | "middle" | "end"; children: ReactNode }) {
  return (
    <text x={x} y={y} textAnchor={anchor} fontSize={12} fill="currentColor" fillOpacity={0.65}>
      {children}
    </text>
  )
}

/**
 * A cockpit's beacon over time, from `from` to `to` along time, at `at` across it: off, then on from `on`, with each
 * part's word in it.
 */
function Bar({ across = false, from, to, at, on }: { across?: boolean; from: number; to: number; at: number; on: number }) {
  const box = (a: number, b: number) => (across ? { x: a, y: at, width: b - a, height: BAR } : { x: at, y: a, width: BAR, height: b - a })
  // "on" starts past the dot that marks where the bar turns on.
  const word = (a: number, text: string, light: boolean) => {
    const along = a + (light ? 14 : 8)
    const props = { fontSize: 9.5, fontWeight: 600, fill: light ? "var(--color-fd-primary-foreground)" : "currentColor", fillOpacity: light ? 1 : 0.55 }
    return across ? (
      <text x={along} y={at + 11.5} {...props}>
        {text}
      </text>
    ) : (
      <text x={at + 11.5} y={along} transform={`rotate(90 ${at + 11.5} ${along})`} {...props}>
        {text}
      </text>
    )
  }
  return (
    <g>
      <rect {...box(from, on)} rx={BAR / 2} fill="currentColor" fillOpacity={0.14} />
      <rect {...box(on, to)} rx={BAR / 2} fill={PRIMARY} />
      {word(from, "off", false)}
      {word(on, "on", true)}
    </g>
  )
}

/** An event on a bar: a dot with the card's color in it, ringed in the site's primary. */
function Dot({ x, y }: { x: number; y: number }) {
  return <circle cx={x} cy={y} r={5.5} fill="var(--color-fd-card)" stroke={PRIMARY} strokeWidth={2} />
}

function Tick({ x, from, to }: { x: number; from: number; to: number }) {
  return <line x1={x} y1={from} x2={x} y2={to} stroke="currentColor" strokeOpacity={0.35} />
}

/** What happens at an event, and its profile text below, in the profile's colors. */
function Note({ x, y, title, code, anchor = "start", size = "large" }: { x: number; y: number; title: string; code: Piece[]; anchor?: "start" | "end"; size?: "large" | "small" }) {
  const small = size === "small"
  return (
    <g>
      <text x={x} y={y} textAnchor={anchor} fontSize={small ? 12 : 13} fill="currentColor">
        {title}
      </text>
      <text x={x} y={y + (small ? 17 : 19)} textAnchor={anchor} fontSize={small ? 10.5 : 11.5} fill="currentColor" fillOpacity={0.85} style={MONO}>
        {code.map(([words, kind], at) =>
          kind ? (
            <tspan key={at} className="profile-token" style={variablesOf(KINDS[kind])}>
              {words}
            </tspan>
          ) : (
            <tspan key={at}>{words}</tspan>
          ),
        )}
      </text>
    </g>
  )
}

/** The change on its way, from one bar to the other, its head at `to`. */
function Arrow({ from, to }: { from: { x: number; y: number }; to: { x: number; y: number } }) {
  const angle = Math.atan2(to.y - from.y, to.x - from.x)
  const back = { x: to.x - 9 * Math.cos(angle), y: to.y - 9 * Math.sin(angle) }
  const side = (turn: number) => `${to.x - 9 * Math.cos(angle + turn)},${to.y - 9 * Math.sin(angle + turn)}`
  return (
    <g>
      <line x1={from.x} y1={from.y} x2={back.x} y2={back.y} stroke={PRIMARY} strokeWidth={1.75} strokeDasharray="5 4" />
      <polygon points={`${to.x},${to.y} ${side(0.42)} ${side(-0.42)}`} fill={PRIMARY} />
    </g>
  )
}
