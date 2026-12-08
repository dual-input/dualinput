import { roleFill } from "@/lib/profile-code"

/**
 * How syncing works' picture of the C172's beacon going from one cockpit to another, as a reader would see it: three
 * small switch panels, your cockpit, then your crew member's before and after the write, with the value, 1, carried
 * along the arrows between them. The numbers match the page's steps below it, so the eye goes from a step to its place
 * in the picture. A wide screen runs the panels across, and a narrow one stacks them. The steps say the same in words,
 * which is what the Markdown copy keeps (lib/markdown.ts).
 */
export function Cockpits() {
  return (
    <div className="my-6 rounded-xl border bg-fd-card px-4 py-5 text-fd-card-foreground">
      <Picture layout={WIDE} className="hidden w-full sm:block" />
      <Picture layout={NARROW} className="mx-auto block w-full max-w-xs sm:hidden" />
    </div>
  )
}

const LABEL =
  "Your cockpit's beacon switch goes on. The value 1 goes to your crew member's cockpit, whose beacon reads 0, not 1, so Dual Input writes 1 there, and their beacon goes on too."

const PRIMARY = "var(--color-fd-primary)"
const CARD = "var(--color-fd-card)"
const MONO = { fontFamily: "var(--font-mono)" }

type Point = { x: number; y: number }
type Panel = { x: number; y: number; w: number; h: number; on: boolean; tag?: string; caption: string; step?: number }
type Layout = {
  width: number
  height: number
  titles: { x: number; y: number; text: string }[]
  panels: [Panel, Panel, Panel]
  arrows: { from: Point; to: Point; step: number; word: string }[]
}

const H = 86

/** The panels across: your cockpit on the left, and your crew member's before and after, under one heading, on the right. */
const WIDE: Layout = {
  width: 760,
  height: 176,
  titles: [
    { x: 105, y: 22, text: "Your cockpit" },
    { x: 517, y: 22, text: "Your crew member's cockpit" },
  ],
  panels: [
    { x: 20, y: 40, w: 170, h: H, on: true, caption: "You switch it on", step: 1 },
    { x: 295, y: 40, w: 170, h: H, on: false, tag: "before", caption: "Reads 0, not 1", step: 3 },
    { x: 570, y: 40, w: 170, h: H, on: true, tag: "after", caption: "Reads 1, a match" },
  ],
  arrows: [
    { from: { x: 194, y: 83 }, to: { x: 291, y: 83 }, step: 2, word: "sends" },
    { from: { x: 469, y: 83 }, to: { x: 566, y: 83 }, step: 4, word: "writes" },
  ],
}

/** The panels stacked, with the value carried down between them. */
const NARROW: Layout = {
  width: 300,
  height: 512,
  titles: [
    { x: 150, y: 16, text: "Your cockpit" },
    { x: 150, y: 222, text: "Your crew member's cockpit" },
  ],
  panels: [
    { x: 40, y: 26, w: 220, h: H, on: true, caption: "You switch it on", step: 1 },
    { x: 40, y: 232, w: 220, h: H, on: false, tag: "before", caption: "Reads 0, not 1", step: 3 },
    { x: 40, y: 398, w: 220, h: H, on: true, tag: "after", caption: "Reads 1, a match" },
  ],
  arrows: [
    { from: { x: 150, y: 148 }, to: { x: 150, y: 196 }, step: 2, word: "sends" },
    { from: { x: 150, y: 352 }, to: { x: 150, y: 392 }, step: 4, word: "writes" },
  ],
}

function Picture({ layout, className }: { layout: Layout; className: string }) {
  return (
    <svg viewBox={`0 0 ${layout.width} ${layout.height}`} fill="none" className={className} role="img" aria-label={LABEL}>
      {layout.titles.map(({ x, y, text }) => (
        <text key={text} x={x} y={y} textAnchor="middle" fontSize={12.5} fontWeight={600} fill="currentColor" fillOpacity={0.75}>
          {text}
        </text>
      ))}
      {layout.panels.map((panel, at) => (
        <SwitchPanel key={at} {...panel} />
      ))}
      {layout.arrows.map((arrow) => (
        <Carry key={arrow.step} {...arrow} />
      ))}
    </svg>
  )
}

/** A switch panel: three rocker switches, the beacon in the middle and its neighbors dimmed, and a caption below. */
function SwitchPanel({ x, y, w, h, on, tag, caption, step }: Panel) {
  const cx = x + w / 2
  const cy = y + 38
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={14} fill="currentColor" fillOpacity={0.05} stroke="currentColor" strokeOpacity={0.2} />
      {tag && (
        <text x={x + 12} y={y + 18} fontSize={10} fill="currentColor" fillOpacity={0.5}>
          {tag}
        </text>
      )}
      <Rocker x={cx - 40} y={cy} on={false} dim />
      <Rocker x={cx} y={cy} on={on} ring={on} />
      <Rocker x={cx + 40} y={cy} on={false} dim />
      <text x={cx} y={y + h - 12} textAnchor="middle" fontSize={9} fontWeight={600} letterSpacing={1.2} fill="currentColor" fillOpacity={0.55}>
        BEACON
      </text>
      <Caption x={cx} y={y + h + 22} step={step}>
        {caption}
      </Caption>
    </g>
  )
}

/** A rocker switch, its lit half up when it's on and its dark half down when it's off. */
function Rocker({ x, y, on, dim = false, ring = false }: { x: number; y: number; on: boolean; dim?: boolean; ring?: boolean }) {
  const [w, h] = [22, 38]
  return (
    <g opacity={dim ? 0.4 : 1}>
      {ring && <rect x={x - w / 2 - 5} y={y - h / 2 - 5} width={w + 10} height={h + 10} rx={9} fill={PRIMARY} fillOpacity={0.18} />}
      <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={5} fill="currentColor" fillOpacity={0.08} stroke="currentColor" strokeOpacity={0.4} />
      {on ? (
        <rect x={x - w / 2 + 3} y={y - h / 2 + 3} width={w - 6} height={h / 2 - 3} rx={3} fill={PRIMARY} />
      ) : (
        <rect x={x - w / 2 + 3} y={y} width={w - 6} height={h / 2 - 3} rx={3} fill="currentColor" fillOpacity={0.35} />
      )}
    </g>
  )
}

/** A step's number in a badge, matching the steps below the picture. */
function Badge({ x, y, step }: { x: number; y: number; step: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={9} fill={PRIMARY} />
      <text x={x} y={y + 4} textAnchor="middle" fontSize={11} fontWeight={700} style={{ fill: "var(--color-fd-primary-foreground)" }}>
        {step}
      </text>
    </g>
  )
}

/**
 * A caption centered under a panel, after its step's badge when it has one, the badge and the words centered together
 * by an estimate of the words' width, about 5.3 units a letter at this size.
 */
function Caption({ x, y, step, children }: { x: number; y: number; step?: number; children: string }) {
  const words = children.length * 5.3
  const start = x - (words + (step ? 24 : 0)) / 2
  return (
    <g>
      {step && <Badge x={start + 9} y={y - 4} step={step} />}
      <text x={start + (step ? 24 : 0)} y={y} fontSize={12} fill="currentColor" fillOpacity={0.85}>
        {children}
      </text>
    </g>
  )
}

/** The value, 1, on its way between two panels: an arrow, the value in a pill on it, its step's badge, and its verb. */
function Carry({ from, to, step, word }: { from: Point; to: Point; step: number; word: string }) {
  const across = from.y === to.y
  const angle = Math.atan2(to.y - from.y, to.x - from.x)
  const back = { x: to.x - 9 * Math.cos(angle), y: to.y - 9 * Math.sin(angle) }
  const side = (turn: number) => `${to.x - 9 * Math.cos(angle + turn)},${to.y - 9 * Math.sin(angle + turn)}`
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
  return (
    <g>
      <line x1={from.x} y1={from.y} x2={back.x} y2={back.y} stroke={PRIMARY} strokeWidth={1.75} />
      <polygon points={`${to.x},${to.y} ${side(0.45)} ${side(-0.45)}`} fill={PRIMARY} />
      <rect x={mid.x - 14} y={mid.y - 11} width={28} height={22} rx={11} fill={CARD} stroke="currentColor" strokeOpacity={0.3} />
      <text x={mid.x} y={mid.y + 4.5} textAnchor="middle" fontSize={13} fontWeight={700} className="profile-fill" style={{ ...MONO, ...roleFill("number") }}>
        1
      </text>
      <Badge x={across ? mid.x : mid.x - 32} y={across ? mid.y - 24 : mid.y} step={step} />
      <text x={across ? mid.x : mid.x + 26} y={across ? mid.y + 28 : mid.y + 4} textAnchor={across ? "middle" : "start"} fontSize={11} fill="currentColor" fillOpacity={0.6}>
        {word}
      </text>
    </g>
  )
}
