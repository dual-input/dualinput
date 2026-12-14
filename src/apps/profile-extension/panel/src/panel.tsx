// The Dual Input panel, the extension's view in VS Code's secondary side bar: an island for the status line and the
// profile's build, one for Run on one entry, or the display picker or adding the loaded aircraft in its place, the
// recorder's, and the MCP server's, drawn with the kit in the palette that matches VS Code's theme
// (record/areas/profiles/04-the-extension-in-the-sim.md, "The Dual Input panel"). It draws from a `PanelView` alone, so
// the extension wires it to `serve` by posting views and answering the host's calls.

import { Button, Card, cx, Root } from "@dualinput/ui"
import { Info, Plane, Play, SquareMousePointer, X } from "lucide-react"
import { useEffect, useRef } from "react"
import type { ReactNode } from "react"

import { Add } from "./add.tsx"
import { Build } from "./build.tsx"
import { ChangesPages, ChangesTile, Slide } from "./changes.tsx"
import { Inspector } from "./inspector.tsx"
import { CUT, GAP, HEAD, HEAD_LINE, INSET, ISLAND, PIECE } from "./island.ts"
import { Mcp } from "./mcp.tsx"
import { Picker } from "./picker.tsx"
import { Recorder } from "./recorder.tsx"
import { Run } from "./run.tsx"
import { StatusLine } from "./status-line.tsx"
import type { PanelHost, PanelView } from "./view.ts"

export function Panel({ view, host }: { view: PanelView; host: PanelHost }) {
  const { status, body } = view
  const runs = status.kind === "in-flight" && status.runs
  // A tool's island opens with its name, in the words of the lens that opened it, and closes from its title. Its icon only
  // marks the island, so Add this aircraft takes a plane rather than its lens's add icon, which would read as a button
  // beside the close button.
  const leave = () => host.leave()
  const title =
    body.kind === "run" ? (
      <IslandTitle icon={<Play />} onClose={leave}>
        Run
      </IslandTitle>
    ) : body.kind === "picker" ? (
      <IslandTitle icon={<SquareMousePointer />} onClose={leave}>
        Pick displays
      </IslandTitle>
    ) : body.kind === "inspector" ? (
      <IslandTitle icon={<SquareMousePointer />} onClose={leave}>
        Pick from the cockpit
      </IslandTitle>
    ) : body.kind === "add" ? (
      <IslandTitle icon={<Plane />} onClose={leave}>
        Add this aircraft
      </IslandTitle>
    ) : null
  const tool =
    body.kind === "run" ? (
      // Each entry's value field starts from what `serve` kept of it, so Run mounts again for each entry.
      <Run key={body.run.key} run={body.run} host={host} />
    ) : body.kind === "picker" ? (
      <Picker picker={body.picker} host={host} />
    ) : body.kind === "inspector" ? (
      <Inspector inspector={body.inspector} host={host} />
    ) : body.kind === "add" ? (
      // Another aircraft starts the choices afresh.
      <Add key={body.add.preset ?? body.add.folder} add={body.add} syntax={view.syntax} host={host} />
    ) : runs ? (
      <p className="px-4 py-4 text-xs leading-5 text-muted-foreground">
        Click <Lens icon={<Play />}>Run</Lens> above an entry to test its write, or <Lens icon={<SquareMousePointer />}>Pick displays</Lens> above <span className="font-mono">displays:</span> to select the panels Dual Input should sync.
      </p>
    ) : null
  const notice = runs && status.crew && view.unpinned && <Unpinned />
  // How deep the author is in their changes: the islands, the overview, or a file's page, which says which way a page
  // slides in.
  const page = view.changes?.page ?? null
  const depth = page === null ? 0 : page.kind === "overview" ? 1 : 2
  const was = useRef(depth)
  const from = depth >= was.current ? "right" : "left"
  useEffect(() => {
    was.current = depth
  }, [depth])
  if (view.changes && page) {
    return (
      <Root palette={view.palette} style={{ height: "100%" }}>
        <div className={cx("flex h-full flex-col pb-0", INSET)}>
          <Slide key={page.kind === "file" ? page.path : "overview"} from={from}>
            <ChangesPages changes={view.changes} page={page} host={host} />
          </Slide>
        </div>
      </Root>
    )
  }
  const tile = view.changes !== null && view.changes.files.length > 0
  return (
    // Each island keeps our own background, so our colors read the same in any theme, with rounded corners rather than
    // edge to edge, so the panel reads as windows onto our app instead of a block of another theme's color. Between them
    // shows whatever VS Code paints behind the view, the side bar's color or the bottom panel's, since VS Code's
    // stylesheet leaves a webview's body transparent (read in VS Code 1.147.0,
    // out/vs/workbench/contrib/webview/browser/pre/index.html, `_defaultStyles`) and webview.css paints nothing.
    <Root palette={view.palette} style={{ height: "100%" }}>
      {/* The same inset on every side and between the islands, VS Code's own, so they sit evenly inside its card, but
          none at the bottom: in VS Code 1.148 the side bar's webview stops about 5px above the card's inner edge, which
          makes the bottom's gap (measured in a screenshot of VS Code 1.148.0, 2026-11-26: 4px at the sides, 9px below
          with our inset; the rule behind it is unverified). */}
      <div className={cx("flex h-full flex-col pb-0", INSET)}>
        {/* The islands slide back in from the left when the author comes back from their changes. The bench's blur rule
            in dev/window.tsx counts the levels down to these islands, so change it when you wrap them in another. */}
        <Slide from={was.current > 0 ? "left" : null}>
          {/* The tile of the author's changes, over everything, while there are any; it isn't there otherwise. */}
          {tile && <ChangesTile changes={view.changes!} host={host} />}
          {/* The status island, with the profile's build as its lower part, under a cut, whenever there's a build to show. */}
          <div className={cx("shrink-0", tile && GAP, view.build ? HEAD : ISLAND)}>
            <StatusLine status={status} />
          </div>
          {view.build && <Build build={view.build} host={host} />}
          {/* The room between the status island and the recorder's. A tool's island is as tall as its content, so its
              buttons sit under what they act on, up to the room's height, where the picker's list and adding an
              aircraft's choices scroll, and an empty island fills the rest, so the panel keeps its shape (user,
              2026-11-27). With no tool open, as outside a flight, the empty island fills it all. A tool's title is the
              island's head, and under its cut the tool paints its own pieces, the last taking the island's bottom
              corners. */}
          <div className="flex min-h-0 flex-1 flex-col">
            {title ? (
              <>
                <div className={cx("shrink-0", GAP, HEAD)}>{title}</div>
                <div className={cx("flex min-h-0 flex-col", CUT)}>
                  {notice}
                  {tool}
                </div>
              </>
            ) : (
              (notice || tool) && (
                <div className={cx("flex min-h-0 flex-col overflow-hidden", GAP, ISLAND)}>
                  {notice}
                  {tool}
                </div>
              )
            )}
            {/* The gap above the empty island is inside its box, so a tool that takes the whole room leaves it no
                height and no gap, rather than the gap alone, which would double the one above the recorder. */}
            <div className="relative min-h-0 flex-1">
              <div className={cx("absolute inset-x-0 bottom-0 top-1", ISLAND)} />
            </div>
          </div>
          <Recorder recorder={view.recorder} host={host} />
          <Mcp mcp={view.mcp} host={host} />
        </Slide>
      </div>
    </Root>
  )
}

/**
 * An island's name, in the type of the status line's label, on the island's head. Its close button sits at its right,
 * the same on every tool island, as far from the head's right edge as from its top and bottom.
 */
function IslandTitle({ icon, children, onClose }: { icon: ReactNode; children: string; onClose: () => void }) {
  return (
    <div className={cx(HEAD_LINE, "px-4")}>
      <p className="flex min-w-0 flex-1 items-center whitespace-nowrap text-[10px] font-semibold uppercase leading-4 tracking-widest text-muted-foreground [&>svg]:mr-2 [&>svg]:size-3">
        {icon}
        {children}
      </p>
      <Button variant="ghost" size="icon-sm" aria-label="Close" className="-mr-2.5 ml-2 text-muted-foreground" onClick={onClose}>
        <X className="size-3.5" />
      </Button>
    </div>
  )
}

/** A lens's words as the editor shows them over an entry, with its icon. */
function Lens({ icon, children }: { icon: ReactNode; children: string }) {
  return (
    <span className="whitespace-nowrap font-medium text-foreground [&>svg]:mr-1 [&>svg]:inline [&>svg]:size-3.5 [&>svg]:align-[-2px]">
      {icon}
      {children}
    </span>
  )
}

function Unpinned() {
  return (
    <div className={cx("shrink-0 px-4 pt-4", PIECE)}>
      <Card flush tint="bg-info/10 text-info">
        <p className="flex items-start px-3 py-2.5 text-xs">
          <Info className="mr-2.5 size-4 shrink-0" />
          <span>Unsaved edits run on this PC only. Your crew gets them when you save.</span>
        </p>
      </Card>
    </div>
  )
}
