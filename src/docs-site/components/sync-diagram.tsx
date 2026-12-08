import { variablesOf } from "@/lib/profile-colors"

/**
 * How syncing works' sequence of one change, the C172's beacon, told as the page's opening tells it: four columns, your
 * cockpit, Dual Input on your PC, Dual Input on your crew member's, and their cockpit, with time running down and each
 * step an arrow from one to another. A cockpit's line is its beacon, gray while it's off and colored once it's on, so the
 * order and the state show together, and the last arrow reads the write back, which is how Dual Input sees the cockpits
 * match. A narrow screen keeps the columns and puts each arrow's words above it. Profile text takes the extension's
 * colors (lib/profile-colors.ts). The page's text after it says the same, which the Markdown copy keeps
 * (lib/markdown.ts).
 */
export function SyncDiagram() {
  return (
    <div className="my-6 rounded-xl border bg-fd-card px-4 py-5 text-fd-card-foreground">
      <Sequence layout={WIDE} className="hidden w-full sm:block" />
      <Sequence layout={NARROW} className="mx-auto block w-full max-w-md sm:hidden" />
    </div>
  )
}

const LABEL =
  "Your cockpit's beacon goes on, and Dual Input on your PC reads 1 from A('LIGHT BEACON:1'). It sends lights_beacon: 1 to Dual Input on your crew member's PC, which reads 0 from their cockpit, so it writes K('BEACON_LIGHTS_SET') with 1. Their beacon goes on, and it reads 1, which matches."

/** A piece of profile text: its words, and the kind of profile text whose color it takes, or none for plain words. */
type Piece = [text: string, kind?: keyof typeof KINDS]

const KINDS = {
  entry: "entity.name.tag.entry.dualinput-profile",
  kind: "entity.name.function.kind.dualinput-profile",
  name: "string.other.name.dualinput-profile",
  number: "constant.numeric.dualinput-profile",
  quote: "punctuation.definition.string.begin.dualinput-profile",
}

const call = (kind: string, name: string): Piece[] => [[kind, "kind"], ["("], ["'", "quote"], [name, "name"], ["'", "quote"], [")"]]

/** The columns, left to right: each cockpit's line is its beacon, and each Dual Input's a dashed line. */
const COLUMNS = [
  { title: "Your cockpit", short: ["Your", "cockpit"], cockpit: true },
  { title: "Dual Input", detail: "your PC", short: ["Dual Input", "yours"], cockpit: false },
  { title: "Dual Input", detail: "their PC", short: ["Dual Input", "theirs"], cockpit: false },
  { title: "Their cockpit", short: ["Their", "cockpit"], cockpit: true },
]

/**
 * The steps, top to bottom: the column each arrow leaves and the one it reaches, its verb, and its profile text or a
 * plain note. The network's crossing is dashed. The two writes to a cockpit's state, yours by you and theirs by Dual
 * Input, turn that cockpit's line on.
 */
const STEPS: { from: number; to: number; verb: string; code?: Piece[]; note?: string; crossing?: boolean }[] = [
  { from: 0, to: 1, verb: "reads 1", code: call("A", "LIGHT BEACON:1") },
  { from: 1, to: 2, verb: "sends", code: [["lights_beacon", "entry"], [": "], ["1", "number"]], crossing: true },
  { from: 3, to: 2, verb: "reads 0", note: "differs from 1" },
  { from: 2, to: 3, verb: "writes 1", code: call("K", "BEACON_LIGHTS_SET") },
  { from: 3, to: 2, verb: "reads 1", note: "matches" },
]

/** The step at which each cockpit's beacon is on, by its column: yours from the first read, theirs from the write. */
const ON: Record<number, number> = { 0: 0, 3: 3 }

type Layout = {
  width: number
  columns: number[]
  header: { y: number; w: number; h: number; size: number; two: boolean }
  first: number
  gap: number
  /** Whether an arrow's words sit both above it, as on a phone, or its verb above and its text below. */
  above: boolean
  verbSize: number
  codeSize: number
}

const WIDE: Layout = {
  width: 760,
  columns: [95, 285, 475, 665],
  header: { y: 4, w: 150, h: 46, size: 13, two: false },
  first: 112,
  gap: 66,
  above: false,
  verbSize: 13,
  codeSize: 11.5,
}

const NARROW: Layout = {
  width: 360,
  columns: [45, 135, 225, 315],
  header: { y: 4, w: 84, h: 42, size: 11, two: true },
  first: 112,
  gap: 76,
  above: true,
  verbSize: 12,
  codeSize: 10.5,
}

const PRIMARY = "var(--color-fd-primary)"
const CARD = "var(--color-fd-card)"
const MONO = { fontFamily: "var(--font-mono)" }
const LINE = 8

function Sequence({ layout, className }: { layout: Layout; className: string }) {
  const { width, columns, header, first, gap } = layout
  const ys = STEPS.map((_, at) => first + at * gap)
  const top = header.y + header.h
  const bottom = ys[ys.length - 1]! + 34
  return (
    <svg viewBox={`0 0 ${width} ${bottom + 4}`} fill="none" className={className} role="img" aria-label={LABEL}>
      {COLUMNS.map((column, at) => {
        const x = columns[at]!
        return column.cockpit ? (
          <Beacon key={at} x={x} top={top + 10} on={ys[ON[at]!]!} bottom={bottom} />
        ) : (
          <line key={at} x1={x} y1={top + 8} x2={x} y2={bottom} stroke="currentColor" strokeOpacity={0.28} strokeDasharray="3 5" strokeLinecap="round" />
        )
      })}
      {COLUMNS.map((column, at) => (
        <Header key={at} x={columns[at]!} layout={layout} title={column.title} detail={column.detail} short={column.short} dualInput={!column.cockpit} />
      ))}
      {STEPS.map((step, at) => (
        <Message key={at} layout={layout} y={ys[at]!} {...step} />
      ))}
      {Object.entries(ON).map(([column, step]) => (
        <circle key={column} cx={columns[Number(column)]!} cy={ys[step]!} r={6} fill={CARD} stroke={PRIMARY} strokeWidth={2.25} />
      ))}
    </svg>
  )
}

/** A column's name in a chip at its top, Dual Input's outlined in the site's primary so the two kinds of column differ. */
function Header({ x, layout, title, detail, short, dualInput }: { x: number; layout: Layout; title: string; detail?: string; short: string[]; dualInput: boolean }) {
  const { y, w, h, size, two } = layout.header
  const lines = two ? short : [title, ...(detail ? [detail] : [])]
  const middle = y + h / 2
  return (
    <g>
      <rect x={x - w / 2} y={y} width={w} height={h} rx={10} fill={dualInput ? PRIMARY : "currentColor"} fillOpacity={dualInput ? 0.1 : 0.05} stroke={dualInput ? PRIMARY : "currentColor"} strokeOpacity={dualInput ? 0.55 : 0.22} />
      {lines.map((line, at) => {
        const second = lines.length === 2
        const lineY = second ? middle + (at === 0 ? -3 : size + 1) : middle + size / 3
        return (
          <text key={at} x={x} y={lineY} textAnchor="middle" fontSize={at === 0 ? size : size - 1.5} fontWeight={at === 0 ? 600 : 400} fill="currentColor" fillOpacity={at === 0 ? 0.9 : 0.6}>
            {line}
          </text>
        )
      })}
    </g>
  )
}

/** A cockpit's line: its beacon, off from the top, then on from `on` down. */
function Beacon({ x, top, on, bottom }: { x: number; top: number; on: number; bottom: number }) {
  return (
    <g>
      <rect x={x - LINE / 2} y={top} width={LINE} height={on - top} rx={LINE / 2} fill="currentColor" fillOpacity={0.16} />
      <rect x={x - LINE / 2} y={on} width={LINE} height={bottom - on} rx={LINE / 2} fill={PRIMARY} />
    </g>
  )
}

/** A step's arrow, with its verb, and its profile text or a plain note, haloed in the card's color over the lines. */
function Message({ layout, y, from, to, verb, code, note, crossing = false }: { layout: Layout; y: number } & (typeof STEPS)[number]) {
  const [a, b] = [layout.columns[from]!, layout.columns[to]!]
  const right = b > a
  const start = a + (right ? 1 : -1) * (LINE / 2 + 4)
  const tip = b - (right ? 1 : -1) * (LINE / 2 + 3)
  const back = tip - (right ? 1 : -1) * 9
  // The words center on the arrow, but stay between the two cockpits' lines, which on a phone a long name would cross.
  const text = code ? code.map(([words]) => words).join("") : (note ?? "")
  const half = Math.max(verb.length * layout.verbSize * 0.55, text.length * layout.codeSize * 0.6) / 2
  const [lo, hi] = [layout.columns[0]! + LINE / 2 + 6, layout.columns[layout.columns.length - 1]! - LINE / 2 - 6]
  const mid = Math.min(Math.max((a + b) / 2, lo + half), hi - half)
  const verbY = layout.above ? y - 25 : y - 9
  const detailY = layout.above ? y - 9 : y + 19
  const halo = { stroke: CARD, strokeWidth: 5, strokeLinejoin: "round" as const, paintOrder: "stroke" as const }
  return (
    <g>
      <line x1={start} y1={y} x2={back} y2={y} stroke={PRIMARY} strokeWidth={1.75} strokeDasharray={crossing ? "5 4" : undefined} />
      <polygon points={`${tip},${y} ${back},${y - 5} ${back},${y + 5}`} fill={PRIMARY} />
      <text x={mid} y={verbY} textAnchor="middle" fontSize={layout.verbSize} fontWeight={500} fill="currentColor" {...halo}>
        {verb}
      </text>
      {code && (
        <text x={mid} y={detailY} textAnchor="middle" fontSize={layout.codeSize} fill="currentColor" fillOpacity={0.85} style={MONO} {...halo}>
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
      )}
      {note && (
        <text x={mid} y={detailY} textAnchor="middle" fontSize={layout.codeSize + 0.5} fill="currentColor" fillOpacity={0.6} {...halo}>
          {note}
        </text>
      )}
    </g>
  )
}
