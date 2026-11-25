/**
 * Two seats from above as their bubbles, so a page shows how a figure takes a seat the way the Figures tab's "How seats
 * work" guide does. It copies `SeatsDrawing` and `SeatFromAbove` in src/features/avatars/efb/part.tsx, so change both
 * together. It differs in three ways: the words are SVG text, so they scale with the drawing; the free bubble's edge
 * uses `stroke-dasharray`, which a browser draws and Coherent GT doesn't; and "your" bubble is the app's first figure
 * color, orange, which a pilot who hasn't picked one wears.
 */
export function SeatBubbles() {
  const orange = "#f0862e"
  const r = 0.4 * 120
  const half = (0.62 / 2) * 120
  const mid = 120
  const seatY = 52
  const dy = Math.sqrt(r * r - half * half)
  const [left, right] = [mid - half, mid + half]
  const bubble = (side: 0 | 1) => `M ${mid} ${seatY - dy} A ${r} ${r} 0 1 ${side} ${mid} ${seatY + dy} Z`
  return (
    <div className="my-6 rounded-xl border bg-fd-card p-6 text-fd-card-foreground">
      <svg
        viewBox="0 0 240 124"
        fill="none"
        className="mx-auto block w-full max-w-sm"
        role="img"
        aria-label="Two seats from above, each inside a bubble: yours, tinted orange with your head in it, and a free one with a dashed edge."
      >
        <path d={bubble(1)} fill="currentColor" fillOpacity={0.05} stroke="currentColor" strokeOpacity={0.4} strokeDasharray="3 4" />
        <path d={bubble(0)} fill={orange} fillOpacity={0.14} stroke={orange} strokeOpacity={0.85} strokeWidth={1.5} />
        <SeatFromAbove x={left} y={seatY} />
        <SeatFromAbove x={right} y={seatY} />
        <circle cx={left} cy={seatY + 5} r={9} fill={orange} />
        <text x={left} y={116} textAnchor="middle" fontSize={11} fill="currentColor">
          You
        </text>
        <text x={right} y={116} textAnchor="middle" fontSize={11} fill="currentColor">
          Free
        </text>
      </svg>
    </div>
  )
}

/** A seat from above, nose up: the cushion, a backrest across its back a little wider than it, and an armrest down each side. */
function SeatFromAbove({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <rect x={x - 21} y={y - 26} width={42} height={40} rx={8} fill="none" stroke="currentColor" strokeOpacity={0.55} strokeWidth={1.5} />
      <rect x={x - 29} y={y - 16} width={6} height={32} rx={3} fill="currentColor" fillOpacity={0.3} />
      <rect x={x + 23} y={y - 16} width={6} height={32} rx={3} fill="currentColor" fillOpacity={0.3} />
      <rect x={x - 25} y={y + 14} width={50} height={14} rx={7} fill="currentColor" fillOpacity={0.4} />
    </g>
  )
}
