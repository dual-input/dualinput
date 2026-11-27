// The display picker, in Run's place: a row for each of the cockpit's panels, from their `hello`s, ticked for those
// already in `displays`, with the row you're on outlined in the sim, which is how you tell which panel a key names
// (record/areas/profiles/04-the-extension-in-the-sim.md, "The display picker"). The keys and the mouse reach the same
// rows: Up and Down move, Space ticks, Enter selects the ticked rows, Escape closes the picker as its title's button
// does, and a click moves to a row and ticks it.

import { Button, Checkbox, cx, fadeMask, NO_SCROLLBAR, useScroller } from "@dualinput/ui"
import { useEffect } from "react"
import type { KeyboardEvent } from "react"

import { CUT, FOOT, PIECE } from "./island.ts"
import { Keys } from "./keys.tsx"
import type { DisplayRow, PanelHost, PickerView } from "./view.ts"

const KEYS: [string, string][] = [
  ["↑↓", "move"],
  ["Space", "tick"],
  ["Enter", "select"],
  ["Esc", "close"],
]

export function Picker({ picker, host }: { picker: PickerView; host: PanelHost }) {
  // The list scrolls as our apps' lists do, with no scrollbar and a fade at an end that has more past it.
  const scroller = useScroller()
  const list = scroller.ref
  const rows = picker.groups.flatMap((group) => (group.kind === "single" ? [group.row] : group.rows))
  // The rows and headings in the order Up and Down walk them.
  const stops = picker.groups.flatMap((group) => (group.kind === "single" ? [group.row.key] : [group.identifier, ...group.rows.map((row) => row.key)]))
  const ticked = rows.filter((row) => row.ticked).length

  // The keys move the rows from the moment the picker opens, with no click on the list first.
  useEffect(() => list.current?.focus(), [])
  useEffect(() => {
    list.current?.querySelector(`[data-stop="${CSS.escape(picker.active)}"]`)?.scrollIntoView({ block: "nearest" })
  }, [picker.active])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = stops.indexOf(picker.active)
    if (event.key === "ArrowDown") host.move(stops[Math.min(at + 1, stops.length - 1)]!)
    else if (event.key === "ArrowUp") host.move(stops[Math.max(at - 1, 0)]!)
    else if (event.key === " ") host.tick(picker.active)
    else if (event.key === "Enter") host.write()
    else if (event.key === "Escape") host.leave()
    else return
    event.preventDefault()
  }

  const stop = (id: string) => ({
    active: picker.active === id,
    // Hovering a row outlines its display in the sim, as moving to it with the keys does, so the mouse walks the cockpit too.
    onHover: () => {
      if (picker.active !== id) host.move(id)
    },
    onPress: () => {
      host.move(id)
      host.tick(id)
    },
  })

  return (
    // The line under the island's title and the buttons stay put, and the list scrolls between them. The list's piece
    // paints on a wrapper, since the list's fade would take its background with it.
    <section className="flex min-h-0 flex-1 flex-col">
      <div className={cx("flex min-h-0 flex-1 flex-col", PIECE)}>
        <p className="shrink-0 px-4 pb-2 pt-4 text-sm text-muted-foreground">Select the panels Dual Input should sync.</p>
        <div
          ref={list}
          role="listbox"
          aria-multiselectable
          tabIndex={0}
          aria-label="The cockpit's panels"
          onKeyDown={onKeyDown}
          onScroll={scroller.onScroll}
          onWheel={scroller.onWheel}
          onMouseDown={scroller.onMouseDown}
          style={fadeMask(scroller.above, scroller.below, 24, 24)}
          className={cx("min-h-0 flex-1 overflow-y-auto px-2 pb-2 outline-none", NO_SCROLLBAR, scroller.cursor)}
        >
          {picker.groups.map((group) => {
            if (group.kind === "single") {
              const { row } = group
              return <Row key={row.key} id={row.key} checked={row.ticked} row={row} {...stop(row.key)} />
            }
            const all = group.rows.every((row) => row.ticked)
            const some = group.rows.some((row) => row.ticked)
            return (
              <div key={group.identifier} role="group" aria-label={group.identifier}>
                <Row id={group.identifier} checked={all ? true : some ? "mixed" : false} label={group.identifier} meta={`${group.rows.length} instruments`} {...stop(group.identifier)} />
                {group.rows.map((row) => (
                  <Row key={row.key} id={row.key} indent checked={row.ticked} row={row} {...stop(row.key)} />
                ))}
              </div>
            )
          })}
        </div>
      </div>
      <div className={cx("shrink-0 px-4 pb-3 pt-4", CUT, FOOT)}>
        <Button size="sm" onClick={() => host.write()}>
          {`Select ${ticked} ${ticked === 1 ? "display" : "displays"}`}
        </Button>
        <Keys keys={KEYS} />
      </div>
    </section>
  )
}

type RowProps = {
  id: string
  checked: boolean | "mixed"
  /** The display the row writes, or none for a heading, which `label` and `meta` name instead. */
  row?: DisplayRow
  label?: string
  meta?: string
  indent?: boolean
  active: boolean
  onHover: () => void
  onPress: () => void
}

/** The whole row is the target, so its checkbox takes no press of its own. */
function Row({ id, checked, row, label = row?.key ?? "", meta, indent, active, onHover, onPress }: RowProps) {
  const trailing = meta ?? (row && row.panels > 1 ? `${row.panels} panels` : null)
  return (
    <div
      data-stop={id}
      role="option"
      aria-selected={checked === true}
      onMouseEnter={onHover}
      onClick={onPress}
      className={cx("flex cursor-default items-center rounded-xl py-1.5 pr-2", indent ? "pl-8" : "pl-2", active ? "bg-accent ring-1 ring-primary/60" : "hover:bg-muted/50")}
    >
      <Checkbox checked={checked} tabIndex={-1} aria-hidden className="pointer-events-none mr-2.5" />
      <span className="min-w-0 flex-1 break-words font-mono text-[13px] leading-5">{label}</span>
      {trailing && <span className="ml-2 shrink-0 whitespace-nowrap text-xs text-muted-foreground">{trailing}</span>}
    </div>
  )
}
