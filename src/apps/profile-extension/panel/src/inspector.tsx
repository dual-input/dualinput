// The instrument inspector, in Run's place, for the `read:` line it opened on: first the cockpit's instruments, with the
// one you're on outlined in the sim, then one instrument's fields as a tree with their live values, and a pick writes the
// field's `instrument()` into that line (record/areas/profiles/log.md, "2026-11-28: An instrument's own fields are those
// its base classes don't assign, and the instrument inspector lists them flat with big groups closed"). Every object of
// 50 rows or fewer starts open, so an author flipping a switch in the sim sees most rows change in place, without
// opening and closing branches to look.

import { Button, Checkbox, cx, fadeMask, NO_SCROLLBAR, Popover, PopoverContent, PopoverTrigger, Spinner, useScroller } from "@dualinput/ui"
import { ChevronLeft, ChevronRight, Gauge, ListFilter } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import type { KeyboardEvent } from "react"

import { CUT, FOOT, PIECE } from "./island.ts"
import { Keys } from "./keys.tsx"
import type { FieldItem, FieldValue, InspectorView, InstrumentRow, PanelHost } from "./view.ts"

export function Inspector({ inspector, host }: { inspector: InspectorView; host: PanelHost }) {
  return inspector.kind === "instruments" ? (
    <Instruments instruments={inspector.instruments} active={inspector.active} host={host} />
  ) : (
    // Another instrument starts the row you're on afresh.
    <Fields key={inspector.instrument} view={inspector} host={host} />
  )
}

const INSTRUMENT_KEYS: [string, string][] = [
  ["↑↓", "move"],
  ["Enter", "open"],
  ["Esc", "close"],
]

function Instruments({ instruments, active, host }: { instruments: InstrumentRow[]; active: string; host: PanelHost }) {
  const scroller = useScroller()
  const list = scroller.ref
  const keys = instruments.map((one) => one.key)

  useEffect(() => list.current?.focus(), [])
  useEffect(() => {
    list.current?.querySelector(`[data-stop="${CSS.escape(active)}"]`)?.scrollIntoView({ block: "nearest" })
  }, [active])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = keys.indexOf(active)
    if (event.key === "ArrowDown") host.move(keys[Math.min(at + 1, keys.length - 1)]!)
    else if (event.key === "ArrowUp") host.move(keys[Math.max(at - 1, 0)]!)
    else if ((event.key === "Enter" || event.key === "ArrowRight") && at >= 0) host.inspect(active)
    else if (event.key === "Escape") host.leave()
    else return
    event.preventDefault()
  }

  return (
    <section className="flex min-h-0 flex-col">
      <div className={cx("flex min-h-0 flex-col", PIECE)}>
        <div
          ref={list}
          role="listbox"
          tabIndex={0}
          aria-label="The cockpit's instruments"
          onKeyDown={onKeyDown}
          onScroll={scroller.onScroll}
          onWheel={scroller.onWheel}
          onMouseDown={scroller.onMouseDown}
          style={fadeMask(scroller.above, scroller.below, 24, 24)}
          className={cx("min-h-0 overflow-y-auto px-2 py-2 outline-none", NO_SCROLLBAR, scroller.cursor)}
        >
          {instruments.length === 0 && <p className="px-2 py-1.5 text-xs text-muted-foreground">No cockpit panel has connected yet.</p>}
          {instruments.map((one) => (
            <div
              key={one.key}
              data-stop={one.key}
              role="option"
              aria-selected={active === one.key}
              // Hovering a row outlines its instrument in the sim, as moving to it with the keys does.
              onMouseEnter={() => active !== one.key && host.move(one.key)}
              onClick={() => host.inspect(one.key)}
              className={cx("flex cursor-default items-center rounded-xl py-1.5 pl-2 pr-2", active === one.key ? "bg-accent ring-1 ring-primary/60" : "hover:bg-muted/50")}
            >
              <span className="min-w-0 flex-1 break-words font-mono text-[13px] leading-5">{one.key}</span>
              {one.panels > 1 && <span className="ml-2 shrink-0 whitespace-nowrap text-xs text-muted-foreground">{one.panels} panels</span>}
              <ChevronRight className="ml-2 size-3.5 shrink-0 text-muted-foreground" />
            </div>
          ))}
        </div>
      </div>
      <div className={cx("shrink-0 px-4 pb-3 pt-1", CUT, FOOT)}>
        <Keys keys={INSTRUMENT_KEYS} />
      </div>
    </section>
  )
}

/** The tree's keys; folding shows only when the tree holds an object to fold. */
const fieldKeys = (folds: boolean): [string, string][] => [["↑↓", "move"], ...(folds ? [["←→", "fold"] as [string, string]] : []), ["Enter", "select"], ["Esc", "close"]]

/** How far each level of the tree sits in from the one above it, in px, and where the first level's chevron starts. */
const STEP = 12
const START = 8

function Fields({ view, host }: { view: Extract<InspectorView, { kind: "fields" }>; host: PanelHost }) {
  const { instrument, showBase, baseCount, items, at: start, cut } = view
  const scroller = useScroller()
  const list = scroller.ref
  // The row you're on lives here, since moving among fields outlines nothing in the sim and needs no round trip.
  const [active, setActive] = useState<string | null>(start)
  // Every row is a stop but an object with nothing a path reaches, such as a Map, which there's nothing to do with.
  const rows = items ?? []
  const stops = rows.filter((item) => item.kind === "object" || item.value.kind !== "object")
  const at = stops.find((item) => item.path === active) ?? stops[0] ?? null
  // A tree with no object to fold, as most Asobo gauges' are, is a plain list, with no room kept for chevrons.
  const folds = rows.some((item) => item.kind === "object")
  // The first base field, under which the filter's label goes, since base fields follow the instrument's own.
  const firstBase = rows.find((item) => item.kind === "field" && item.base)?.path

  useEffect(() => list.current?.focus(), [])
  // The row the list opens on shows in the middle, clear of the fade at either end; after that the view follows the
  // keys only as far as it must.
  const placed = useRef(false)
  useEffect(() => {
    if (!at) return
    list.current?.querySelector(`[data-stop="${CSS.escape(at.path)}"]`)?.scrollIntoView({ block: placed.current ? "nearest" : "center" })
    placed.current = true
  }, [at?.path])

  const select = (item: FieldItem) => (item.kind === "field" ? host.pick(item.path) : host.expand(item.path, !item.open))

  // The tree's keys, as VS Code's own trees take them: Right opens an object or steps into it, Left closes it or steps
  // out to the object holding the row.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = at ? stops.indexOf(at) : -1
    if (event.key === "ArrowDown" && stops.length) setActive(stops[Math.min(index + 1, stops.length - 1)]!.path)
    else if (event.key === "ArrowUp" && stops.length) setActive(stops[Math.max(index - 1, 0)]!.path)
    else if (event.key === "Home" && stops.length) setActive(stops[0]!.path)
    else if (event.key === "End" && stops.length) setActive(stops[stops.length - 1]!.path)
    else if (event.key === "ArrowRight" && at?.kind === "object") {
      if (!at.open) host.expand(at.path, true)
      else if (stops[index + 1]?.depth === at.depth + 1) setActive(stops[index + 1]!.path)
    } else if (event.key === "ArrowLeft" && at) {
      if (at.kind === "object" && at.open) host.expand(at.path, false)
      else {
        const parent = stops
          .slice(0, index)
          .reverse()
          .find((item) => item.kind === "object" && item.depth === at.depth - 1)
        if (parent) setActive(parent.path)
      }
    } else if (event.key === "Enter" && at) select(at)
    else if (event.key === "Backspace") host.instruments()
    else if (event.key === "Escape") host.leave()
    else return
    event.preventDefault()
  }

  return (
    <section className="flex min-h-0 flex-col">
      <div className={cx("flex min-h-0 flex-col", PIECE)}>
        {/* The instrument's name heads the tree, in the island's own type rather than a row's, beside the way back. */}
        <div className="flex shrink-0 items-center py-1.5 pl-1.5 pr-2">
          <Button variant="ghost" size="icon-sm" aria-label="Instruments" title="Instruments" className="mr-1 text-muted-foreground" onClick={() => host.instruments()}>
            <ChevronLeft className="size-4" />
          </Button>
          <Gauge className="mr-2 size-3.5 shrink-0 text-muted-foreground" />
          <p className="min-w-0 flex-1 break-all text-sm font-semibold leading-5">{instrument}</p>
          {/* Until the first reading there's nothing hidden yet to count. */}
          <Filter showBase={showBase} baseCount={items === null ? 0 : baseCount} host={host} />
        </div>
        <div
          ref={list}
          role="tree"
          tabIndex={0}
          aria-label={`${instrument}'s values`}
          onKeyDown={onKeyDown}
          onScroll={scroller.onScroll}
          onWheel={scroller.onWheel}
          onMouseDown={scroller.onMouseDown}
          style={fadeMask(scroller.above, scroller.below, 24, 24)}
          className={cx("min-h-0 overflow-y-auto px-2 pb-2 pt-0.5 outline-none", NO_SCROLLBAR, scroller.cursor)}
        >
          {items === null ? (
            // Where the first row will be, so the list fills in where the eye already is.
            <p className="flex items-center px-2 py-[3px] text-xs leading-5 text-muted-foreground">
              <Spinner className="mr-2 size-3.5" />
              Reading {instrument}…
            </p>
          ) : rows.length === 0 ? (
            <p className="px-2 py-[3px] text-xs leading-5 text-muted-foreground">This instrument holds no values of its own.</p>
          ) : (
            rows.map((item) => (
              <Row key={item.path} item={item} folds={folds} label={item.path === firstBase ? "Base fields" : null} active={at?.path === item.path} onSelect={() => setActive(item.path)} onChoose={() => select(item)} />
            ))
          )}
          {/* A walk that hit its ceiling ends the list short, which would otherwise pass for the whole instrument. */}
          {items !== null && cut && <p className="px-2 pt-2 text-xs leading-5 text-muted-foreground">The list stops here, at as many rows as Dual Input reads at once. Close an object to see more.</p>}
        </div>
      </div>
      <div className={cx("shrink-0 px-4 pb-3 pt-4", CUT, FOOT)}>
        <Button size="sm" disabled={at?.kind !== "field"} onClick={() => at && select(at)}>
          Select value
        </Button>
        <Keys keys={fieldKeys(folds)} />
      </div>
    </section>
  )
}

/**
 * The tree's filter, in a menu under an icon, as the Sync log's Filters is: base fields, hidden from the start, which
 * every instrument holds and an author rarely wants. The button says how many rows it hides, so an author knows they're
 * there.
 */
function Filter({ showBase, baseCount, host }: { showBase: boolean; baseCount: number; host: PanelHost }) {
  const hidden = showBase ? 0 : baseCount
  const toggle = () => host.showBase(!showBase)
  return (
    <Popover>
      <PopoverTrigger>
        <Button size="xs" variant="ghost" aria-label="Filters" title={hidden > 0 ? `${hidden} base fields hidden` : "Filters"} className="text-muted-foreground">
          <ListFilter />
          {hidden > 0 && <span className="tabular-nums">{hidden} hidden</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56 p-1.5">
        <div
          role="menuitemcheckbox"
          aria-checked={!showBase}
          tabIndex={0}
          onClick={toggle}
          onKeyDown={(event) => {
            if (event.key !== " " && event.key !== "Enter") return
            event.preventDefault()
            toggle()
          }}
          className="flex cursor-default items-center rounded-xl px-2 py-1.5 text-xs outline-none hover:bg-muted/50 focus-visible:bg-muted/50"
        >
          <Checkbox checked={!showBase} tabIndex={-1} aria-hidden className="pointer-events-none mr-2.5" />
          <span className="flex-1">Hide base fields</span>
          <span className="ml-2 tabular-nums text-muted-foreground">{baseCount}</span>
        </div>
      </PopoverContent>
    </Popover>
  )
}

type RowProps = {
  item: FieldItem
  /** Whether the tree keeps a chevron's room at each row, which it does only when it holds an object to fold. */
  folds: boolean
  /** A label over the row, as "Base fields" over the first of them. */
  label: string | null
  active: boolean
  onSelect: () => void
  onChoose: () => void
}

/**
 * One row of the tree, a level's step in from the one above, with a faint guide down each level it sits in, as VS Code's
 * trees draw them. A click puts you on a field and opens or closes an object; a double-click, Enter, or Select value
 * picks a field.
 */
function Row({ item, folds, label, active, onSelect, onChoose }: RowProps) {
  const isObject = item.kind === "object"
  const stop = isObject || item.value.kind !== "object"
  const guides = Array.from({ length: item.depth }, (_, level) => START + level * STEP + 6)
  return (
    <>
      {label && <p className="px-2 pb-1 pt-3 text-[10px] font-semibold uppercase leading-4 tracking-widest text-muted-foreground">{label}</p>}
      <div
        data-stop={stop ? item.path : undefined}
        role="treeitem"
        aria-selected={stop ? active : undefined}
        aria-expanded={isObject ? item.open : undefined}
        aria-level={item.depth + 1}
        title={item.path}
        onClick={stop ? (isObject ? onChoose : onSelect) : undefined}
        onDoubleClick={stop && !isObject ? onChoose : undefined}
        style={{ paddingLeft: START + item.depth * STEP }}
        className={cx("relative flex cursor-default items-baseline rounded-xl py-[3px] pr-2", active ? "bg-accent ring-1 ring-primary/60" : stop && "hover:bg-muted/50")}
      >
        {guides.map((left) => (
          // The border's own color, white or black at 10%: an opacity suffix such as `/50` would replace that 10% rather
          // than scale it, and drew the guides five times brighter than the panel's dividers.
          <span key={left} aria-hidden className="absolute inset-y-0 w-px bg-border" style={{ left }} />
        ))}
        {isObject ? <ChevronRight className={cx("mr-1 size-3.5 shrink-0 self-center text-muted-foreground transition-transform", item.open && "rotate-90")} /> : folds && <span className="mr-1 w-3.5 shrink-0" />}
        <span className={cx("min-w-0 flex-1 font-mono text-[13px] leading-5 [overflow-wrap:anywhere]", item.kind === "field" && item.base && "text-muted-foreground")}>{item.name}</span>
        {isObject ? item.big && !item.open && <span className="ml-2 shrink-0 whitespace-nowrap text-xs text-muted-foreground">50+ values</span> : <Value value={item.value} />}
      </div>
    </>
  )
}

/**
 * A value in the live lime the editor's boxes and Run's reading use, so the three read as one thing, on one line, cut
 * with an ellipsis past half the row, with the whole of it on hover; nothing to read is muted.
 */
function Value({ value }: { value: FieldValue }) {
  const live = value.kind === "number" || value.kind === "boolean" || value.kind === "text"
  const text = value.kind === "text" ? JSON.stringify(value.text) : value.text
  return (
    <span title={text} className={cx("ml-3 max-w-[50%] shrink-0 truncate text-right font-mono text-xs leading-5", live ? "text-live" : "text-muted-foreground")}>
      {text}
    </span>
  )
}
