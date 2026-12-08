import { variablesOf } from "@/lib/profile-colors"

/**
 * How syncing works' timeline of one change, the C172's beacon, told as the page's opening tells it: your cockpit on the
 * left, your crew member's on the right, and time running down between them, a row to a step. Each cockpit's beacon
 * shows in every row, so a reader sees it go on in yours first and in theirs at the last step. Profile text takes the
 * extension's colors (lib/profile-colors.ts). A narrow screen keeps the rows and narrows the cockpits to their switches,
 * so the words stay readable on a phone. The page's text after it says the same, which the Markdown copy keeps
 * (lib/markdown.ts).
 */
export function SyncDiagram() {
  return (
    <div className="my-6 rounded-xl border bg-fd-card p-4 text-fd-card-foreground">
      <Timeline layout={WIDE} className="hidden w-full sm:block" />
      <Timeline layout={NARROW} className="mx-auto block w-full max-w-sm sm:hidden" />
    </div>
  )
}

const LABEL =
  "1. You switch the beacon on, and A('LIGHT BEACON:1') reads 1. 2. Dual Input sends lights_beacon: 1 to your crew member's PC. 3. Their Dual Input compares: their beacon reads 0, not 1. 4. It writes K('BEACON_LIGHTS_SET') with 1, and their beacon comes on."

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

/** Each step: what happens, the profile text it turns on, and which cockpit's beacon is on after it. */
const STEPS: { title: string; code: Piece[]; yours: boolean; theirs: boolean; arrow?: "across" | "in" }[] = [
  { title: "You switch the beacon on", code: call("A", "LIGHT BEACON:1", [[" reads "], ["1", "number"]]), yours: true, theirs: false },
  { title: "Dual Input sends the change", code: [["lights_beacon", "entry"], [": "], ["1", "number"]], yours: true, theirs: false, arrow: "across" },
  { title: "Their Dual Input compares", code: [["their beacon reads "], ["0", "number"], [", not "], ["1", "number"]], yours: true, theirs: false },
  { title: "It writes to match", code: call("K", "BEACON_LIGHTS_SET", [[" with "], ["1", "number"]]), yours: true, theirs: true, arrow: "in" },
]

/** A layout's sizes: each cockpit's lane, the steps' column between them, a row's height, and the text's sizes. */
type Layout = { lane: number; middle: number; row: number; heads: [string, string]; headSize: number; titleSize: number; codeSize: number; switchSize: number; arrowIn: boolean }

const WIDE: Layout = { lane: 180, middle: 400, row: 78, heads: ["Your cockpit", "Your crew member's cockpit"], headSize: 12, titleSize: 13.5, codeSize: 12, switchSize: 1, arrowIn: true }
/** The write's arrow into their cockpit is left out, since the narrow middle's text runs up to the lane. */
const NARROW: Layout = { lane: 58, middle: 224, row: 84, heads: ["You", "Crew member"], headSize: 11, titleSize: 12.5, codeSize: 10.5, switchSize: 0.8, arrowIn: false }

const TOP = 40
const PRIMARY = "var(--color-fd-primary)"
const MONO = { fontFamily: "var(--font-mono)" }

function Timeline({ layout, className }: { layout: Layout; className: string }) {
  const { lane, middle, row, heads, headSize } = layout
  const width = lane * 2 + middle
  const height = TOP + STEPS.length * row + 8
  const yourX = lane / 2
  const theirX = lane + middle + lane / 2
  return (
    <svg viewBox={`0 0 ${width} ${height}`} fill="none" className={className} role="img" aria-label={LABEL}>
      {[0, lane + middle].map((x) => (
        <rect key={x} x={x + 2} y={TOP - 6} width={lane - 4} height={STEPS.length * row + 8} rx={12} fill="currentColor" fillOpacity={0.035} stroke="currentColor" strokeOpacity={0.15} />
      ))}
      <text x={yourX} y={TOP - 16} textAnchor="middle" fontSize={headSize} fill="currentColor" fillOpacity={0.65}>
        {heads[0]}
      </text>
      {/* A heading wider than its lane ends at the drawing's edge, as "Crew member" does on a phone. */}
      <text x={heads[1].length * headSize * 0.55 > lane ? width - 4 : theirX} y={TOP - 16} textAnchor={heads[1].length * headSize * 0.55 > lane ? "end" : "middle"} fontSize={headSize} fill="currentColor" fillOpacity={0.65}>
        {heads[1]}
      </text>
      {STEPS.map((step, at) => {
        const top = TOP + at * row
        const before = STEPS[at - 1]
        return (
          <g key={step.title}>
            <Switch x={yourX} y={top + row / 2} on={step.yours} changed={step.yours !== (before?.yours ?? false)} scale={layout.switchSize} />
            <Switch x={theirX} y={top + row / 2} on={step.theirs} changed={step.theirs !== (before?.theirs ?? false)} scale={layout.switchSize} />
            <Step layout={layout} top={top} number={at + 1} title={step.title} code={step.code} />
            {step.arrow === "across" && <Arrow from={lane + 6} to={lane + middle - 6} y={top + row - 10} dashed />}
            {step.arrow === "in" && layout.arrowIn && <Arrow from={lane + middle - 34} to={lane + middle + lane / 2 - 26 * layout.switchSize} y={top + row / 2} />}
          </g>
        )
      })}
    </svg>
  )
}

/** A step in the middle column: its number in a badge, what happens, and its profile text below. */
function Step({ layout, top, number, title, code }: { layout: Layout; top: number; number: number; title: string; code: Piece[] }) {
  const badge = layout.lane + 16
  const text = badge + 18
  return (
    <g>
      <circle cx={badge} cy={top + 22} r={10} fill={PRIMARY} />
      <text x={badge} y={top + 26} textAnchor="middle" fontSize={11.5} fontWeight={700} style={{ fill: "var(--color-fd-primary-foreground)" }}>
        {number}
      </text>
      <text x={text} y={top + 27} fontSize={layout.titleSize} fill="currentColor">
        {title}
      </text>
      <text x={text} y={top + 50} fontSize={layout.codeSize} fill="currentColor" fillOpacity={0.85} style={MONO}>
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

/** A beacon switch, on or off, with a soft ring around it in the step where it changes. */
function Switch({ x, y, on, changed, scale }: { x: number; y: number; on: boolean; changed: boolean; scale: number }) {
  const w = 44 * scale
  const h = 24 * scale
  return (
    <g>
      {changed && <rect x={x - w / 2 - 6} y={y - h / 2 - 6} width={w + 12} height={h + 12} rx={(h + 12) / 2} fill={PRIMARY} fillOpacity={0.18} />}
      {on ? (
        <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={h / 2} fill={PRIMARY} />
      ) : (
        <rect x={x - w / 2 + 0.75} y={y - h / 2 + 0.75} width={w - 1.5} height={h - 1.5} rx={h / 2} stroke="currentColor" strokeOpacity={0.45} strokeWidth={1.5} />
      )}
      <circle cx={x + (on ? 1 : -1) * (w / 2 - h / 2)} cy={y} r={h / 2 - 3.5} fill={on ? "var(--color-fd-background)" : "currentColor"} fillOpacity={on ? 1 : 0.45} />
    </g>
  )
}

function Arrow({ from, to, y, dashed = false }: { from: number; to: number; y: number; dashed?: boolean }) {
  const tip = to
  const back = to - 8
  return (
    <g>
      <line x1={from} y1={y} x2={back} y2={y} stroke={PRIMARY} strokeWidth={1.5} strokeDasharray={dashed ? "4 4" : undefined} />
      <polygon points={`${tip},${y} ${back},${y - 4.5} ${back},${y + 4.5}`} fill={PRIMARY} />
    </g>
  )
}
