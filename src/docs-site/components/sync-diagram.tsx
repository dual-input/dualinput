import type { ReactNode } from "react"

/**
 * One change crossing from one cockpit to another, as How syncing works follows the C172's beacon: your cockpit's switch
 * read by Dual Input on your PC, sent to Dual Input on your crew member's PC, compared there with their cockpit, and
 * written into it. A wide screen draws the four stops across the page, and a narrow one draws your PC's two above your
 * crew member's, since four stops in a row would shrink the words past reading on a phone. The page's text after it
 * says the same, which is what the Markdown copy keeps (lib/markdown.ts).
 */
export function SyncDiagram() {
  return (
    <div className="my-6 rounded-xl border bg-fd-card p-4 text-fd-card-foreground">
      <Drawing layout={WIDE} className="hidden w-full sm:block" />
      <Drawing layout={NARROW} className="mx-auto block w-full max-w-sm sm:hidden" />
    </div>
  )
}

const LABEL =
  "Your beacon switch goes on. Dual Input on your PC reads it and sends 1 to your crew member's PC, where Dual Input finds their cockpit reads 0, and writes K:BEACON_LIGHTS_SET with 1, so their beacon goes on."

/** A card's size: a cockpit, or Dual Input on one PC. */
const W = 130
const H = 150

type Point = { x: number; y: number }
type Arrow = { from: Point; to: Point; label: string; dashed?: boolean }
type Layout = {
  width: number
  height: number
  frames: { x: number; y: number; w: number; h: number; label: string }[]
  yourCockpit: Point
  yourDualInput: Point
  theirDualInput: Point
  theirCockpit: Point
  arrows: Arrow[]
}

/** Your PC's frame, then your crew member's, side by side, each with its cockpit and Dual Input. */
const WIDE: Layout = {
  width: 760,
  height: 236,
  frames: [
    { x: 6, y: 22, w: 350, h: 206, label: "Your PC" },
    { x: 404, y: 22, w: 350, h: 206, label: "Your crew member's PC" },
  ],
  yourCockpit: { x: 22, y: 48 },
  yourDualInput: { x: 206, y: 48 },
  theirDualInput: { x: 424, y: 48 },
  theirCockpit: { x: 604, y: 48 },
  arrows: [
    { from: { x: 152, y: 123 }, to: { x: 206, y: 123 }, label: "read" },
    { from: { x: 336, y: 123 }, to: { x: 424, y: 123 }, label: "sends 1", dashed: true },
    { from: { x: 554, y: 123 }, to: { x: 604, y: 123 }, label: "write" },
  ],
}

/** Your PC's frame above your crew member's, so the change runs right along the top, down, and back left. */
const NARROW: Layout = {
  width: 340,
  height: 470,
  frames: [
    { x: 6, y: 22, w: 328, h: 196, label: "Your PC" },
    { x: 6, y: 266, w: 328, h: 196, label: "Your crew member's PC" },
  ],
  yourCockpit: { x: 20, y: 44 },
  yourDualInput: { x: 190, y: 44 },
  theirDualInput: { x: 190, y: 288 },
  theirCockpit: { x: 20, y: 288 },
  arrows: [
    { from: { x: 150, y: 119 }, to: { x: 190, y: 119 }, label: "read" },
    { from: { x: 255, y: 194 }, to: { x: 255, y: 288 }, label: "sends 1", dashed: true },
    { from: { x: 190, y: 363 }, to: { x: 150, y: 363 }, label: "write" },
  ],
}

const PRIMARY = { fill: "var(--color-fd-primary)" }
const MONO = { fontFamily: "var(--font-mono)" }

function Drawing({ layout, className }: { layout: Layout; className: string }) {
  const { width, height, frames, arrows } = layout
  return (
    <svg viewBox={`0 0 ${width} ${height}`} fill="none" className={className} role="img" aria-label={LABEL}>
      {frames.map(({ x, y, w, h, label }) => (
        <g key={label}>
          <rect x={x} y={y} width={w} height={h} rx={14} stroke="currentColor" strokeOpacity={0.18} />
          <text x={x + 4} y={y - 8} fontSize={12} fill="currentColor" fillOpacity={0.6}>
            {label}
          </text>
        </g>
      ))}
      <Cockpit at={layout.yourCockpit} name="A:LIGHT BEACON:1" />
      <Card at={layout.yourDualInput} title="Dual Input">
        <Row at={layout.yourDualInput} y={74} name="lights_beacon" value="1" />
        <Note at={layout.yourDualInput} y={104}>
          was 0
        </Note>
      </Card>
      <Card at={layout.theirDualInput} title="Dual Input">
        <Row at={layout.theirDualInput} y={66} name="lights_beacon" value="1" />
        <Row at={layout.theirDualInput} y={92} name="cockpit" value="0" muted />
        <Note at={layout.theirDualInput} y={124}>
          differs, so it writes
        </Note>
      </Card>
      <Cockpit at={layout.theirCockpit} name="K:BEACON_LIGHTS_SET" />
      {arrows.map((arrow) => (
        <ArrowLine key={arrow.label} {...arrow} />
      ))}
    </svg>
  )
}

function Card({ at, title, children }: { at: Point; title: string; children: ReactNode }) {
  return (
    <g>
      <rect x={at.x} y={at.y} width={W} height={H} rx={10} fill="currentColor" fillOpacity={0.04} stroke="currentColor" strokeOpacity={0.22} />
      <text x={at.x + W / 2} y={at.y + 24} textAnchor="middle" fontSize={12} fontWeight={600} fill="currentColor" fillOpacity={0.75}>
        {title}
      </text>
      {children}
    </g>
  )
}

/** A cockpit with its beacon switch on, and the name its entry reads or writes there. */
function Cockpit({ at, name }: { at: Point; name: string }) {
  const cx = at.x + W / 2
  const cy = at.y + 64
  return (
    <Card at={at} title="Cockpit">
      <rect x={cx - 22} y={cy - 12} width={44} height={24} rx={12} style={PRIMARY} />
      <circle cx={cx + 10} cy={cy} r={8.5} style={{ fill: "var(--color-fd-background)" }} />
      <text x={cx} y={at.y + 108} textAnchor="middle" fontSize={13} fill="currentColor">
        Beacon on
      </text>
      <text x={cx} y={at.y + 130} textAnchor="middle" fontSize={9.5} fill="currentColor" fillOpacity={0.6} style={MONO}>
        {name}
      </text>
    </Card>
  )
}

/** A row of Dual Input's state: an entry or the cockpit, and its value, the shared one in the site's primary color. */
function Row({ at, y, name, value, muted = false }: { at: Point; y: number; name: string; value: string; muted?: boolean }) {
  return (
    <g>
      <text x={at.x + 14} y={at.y + y} fontSize={11} fill="currentColor" fillOpacity={muted ? 0.6 : 0.9} style={MONO}>
        {name}
      </text>
      <text x={at.x + W - 14} y={at.y + y} textAnchor="end" fontSize={14} fontWeight={700} fill="currentColor" fillOpacity={muted ? 0.6 : 1} style={muted ? MONO : { ...MONO, ...PRIMARY }}>
        {value}
      </text>
    </g>
  )
}

function Note({ at, y, children }: { at: Point; y: number; children: ReactNode }) {
  return (
    <text x={at.x + W / 2} y={at.y + y} textAnchor="middle" fontSize={10} fill="currentColor" fillOpacity={0.55}>
      {children}
    </text>
  )
}

/** An arrow with its head at `to`, and its label above it, or beside it when it runs down. */
function ArrowLine({ from, to, label, dashed = false }: Arrow) {
  const down = from.x === to.x
  const angle = Math.atan2(to.y - from.y, to.x - from.x)
  const head = (turn: number) => `${to.x - 8 * Math.cos(angle + turn)},${to.y - 8 * Math.sin(angle + turn)}`
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
  return (
    <g>
      <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="var(--color-fd-primary)" strokeWidth={1.5} strokeDasharray={dashed ? "4 4" : undefined} />
      <polygon points={`${to.x},${to.y} ${head(0.45)} ${head(-0.45)}`} style={PRIMARY} />
      <text
        x={down ? mid.x - 10 : mid.x}
        y={down ? mid.y + 4 : mid.y - 8}
        textAnchor={down ? "end" : "middle"}
        fontSize={11}
        fill="currentColor"
        fillOpacity={0.75}
      >
        {label}
      </text>
    </g>
  )
}
