// The profile extension's bench: a VS Code window with the Dual Input panel in its secondary side bar, the Sync log or the
// Testing panel in its bottom panel, and the profile's editor with the extension's lenses and boxes, on stand-ins for the
// extension, beside a navigator of every scene and toggles for VS Code's theme and the two views' sizes. A scene named in the address by its
// ID, as `?scene=run-switch`, is the one it starts on, so tools/screenshots.ts can picture each with no jump from another.
// With none named, it starts on the scene, theme, and sizes it last showed, so an edit's reload keeps them.

import { Button, cx, Root } from "@dualinput/ui"
import { useEffect, useRef, useState } from "react"
import { createRoot } from "react-dom/client"

import manifest from "../package.json"
import { Panel } from "../panel/src/panel.tsx"
import type { Palette } from "../src/palette.ts"
import { syntaxes } from "../src/syntax.ts"
import { SyncLog } from "../sync-log/src/sync-log.tsx"
import type { SyncLogHost, SyncLogOptions } from "../sync-log/src/view.ts"
import { counts, withCheck } from "../src/tests-panel.ts"
import { Tests, type TestsHost } from "../tests/src/tests.tsx"
import { Editor, Suggesting, Untitled } from "./editor.tsx"
import { sceneShown, standIn } from "./panel-stand-in.ts"
import type { Scene as PanelScene } from "./panel-stand-in.ts"
import { logOf, messageOf, NAVIGATOR, panelOf, pickOf, SCENE_NAMES, SCENES, testsOf, windowOf } from "./scenes.ts"
import { BARON } from "./profile.ts"
import { QuickPick } from "./quick-pick.tsx"
import { type ExplorerView, type Listing, Window } from "./window.tsx"
import type { VsCodeMessage } from "./window.tsx"

/** The token colors the extension posts the webviews for each palette, read from the same manifest as it reads them. */
const SYNTAX = syntaxes(manifest)

/** The extension as the Extensions view lists it, from its manifest, under its publisher's name on the Marketplace. */
const LISTING: Listing = { name: manifest.displayName, description: manifest.description, publisher: "Dual Input" }

/** The profiles folder as the Explorer shows it in the docs' scenes, with a new profile picked. */
const EXPLORER: ExplorerView = {
  root: "PROFILES",
  folders: [
    { name: "aircraft", files: ["asobo-c172sp.yaml", "bksq-baronpro.yaml"] },
    { name: "modules", files: null },
  ],
  picked: "asobo-c172sp.yaml",
}

/** The new profile snippet as VS Code's suggestion list shows it, its detail without `authors`, which the format is to drop. */
const NEW_PROFILE = { label: "new profile", detail: "A profile: its maker, name, status, one variant, and one state entry" }

/** The secondary side bar's widths: the user's 350px (user, 2026-11-28), and narrower and wider, since an author can drag its edge. */
const SIDE_BARS = [280, 350, 420]
/** The bottom panel's heights: the user's 342px (user, 2026-11-28), and dragged shorter and taller. */
const PANELS = [240, 342, 480]

/** What the page remembers across an edit's reload. Storage can be missing or refuse, as in a private window, and then nothing's remembered. */
function recall(key: string): string | null {
  try {
    return window.localStorage.getItem(`dualinput-extension-bench:${key}`)
  } catch {
    return null
  }
}

function remember(key: string, value: string): void {
  try {
    window.localStorage.setItem(`dualinput-extension-bench:${key}`, value)
  } catch {
    // Nothing's remembered, and the page still works.
  }
}

const query = new URLSearchParams(window.location.search)
const asked = query.get("scene")
// A picture always starts from the page's own defaults, so only a page with no scene named picks up where it left off.
const held = (key: string) => (asked === null ? recall(key) : null)
/** The theme the address asks for, as tools/screenshots.ts asks for a docs picture's light copy with `palette=light`. */
const askedPalette = query.get("palette")
const FIRST = asked ?? held("scene")
const START = FIRST !== null && FIRST in SCENES ? FIRST : "status-in-flight"
const numberOr = (value: string | null, among: number[], fallback: number) => (value !== null && among.includes(Number(value)) ? Number(value) : fallback)

/** A row of toggles, under its label. */
function Toggles<T extends string | number>({ label, values, shown, set }: { label: string; values: readonly T[]; shown: T; set: (value: T) => void }) {
  return (
    <div className="mb-2 flex items-center">
      <span className="w-16 text-xs text-muted-foreground">{label}</span>
      {values.map((value) => (
        <Button key={value} size="xs" variant={value === shown ? "default" : "ghost"} className="mr-1" onClick={() => set(value)}>
          {value}
        </Button>
      ))}
    </div>
  )
}

function Page() {
  const [scene, setScene] = useState(START)
  const [panel, setPanel] = useState<PanelScene>(() => panelOf(START))
  const [rows, setRows] = useState(() => logOf(START).rows)
  const [palette, setPalette] = useState<Palette>((askedPalette ?? held("palette")) === "light" ? "light" : "dark")
  const [sideBar, setSideBar] = useState(numberOr(held("side-bar"), SIDE_BARS, 350))
  const [panelHeight, setPanelHeight] = useState(numberOr(held("panel"), PANELS, 342))
  const [heard, setHeard] = useState<string[]>([])
  const hear = (call: string) => setHeard((calls) => [call, ...calls].slice(0, 6))
  const shot = useRef<HTMLDivElement>(null)
  // VS Code's dialog or notification over the window, and what its answer does, which closes it first.
  const [message, setMessage] = useState<{ message: VsCodeMessage; answer: (button: string | null) => void } | null>(() => {
    sceneShown()
    const first = messageOf(START)
    return first && { message: first, answer: () => {} }
  })

  // The stand-in's calls land after a render, so it reads the panel's state as it stands, not as it was when it was made.
  const latest = useRef(panel)
  latest.current = panel
  const [host] = useState(() =>
    standIn(
      () => latest.current,
      (next) => {
        latest.current = next
        setPanel(next)
      },
      hear,
      (shown, answer) => setMessage({ message: shown, answer }),
    ),
  )
  // The log's options stand in for the author's settings, so they hold from scene to scene as settings do.
  const [logOptions, setLogOptions] = useState<SyncLogOptions>({ clearOnPlay: true, hidePlaybackCatchUp: true })
  const [logHost] = useState<SyncLogHost>(() => ({
    clear: () => {
      setRows([])
      hear("clear()")
    },
    option: (name, on) => {
      setLogOptions((options) => ({ ...options, [name]: on }))
      hear(`option(${JSON.stringify(name)}, ${on})`)
    },
    reveal: (entry) => hear(`reveal(${JSON.stringify(entry)})`),
    copy: () => hear("copy()"),
    save: () => hear("save()"),
  }))

  // The Testing panel's commands stand in for the server's: a check flips the note, Uncheck all unchecks them, and Delete
  // checked drops the checked ones, as the notes the server sends back would have them, and Hide checked holds from scene
  // to scene, as the webview's state does.
  const [tests, setTests] = useState(() => testsOf(START).file)
  const [hideChecked, setHideChecked] = useState(false)
  const [testsHost] = useState<TestsHost>(() => ({
    check: (_, note, checked) => {
      setTests((file) => ({ ...file, notes: withCheck(file.notes, note, checked) }))
      hear(`check(${JSON.stringify(note.text)}, ${checked})`)
    },
    uncheckAll: () => {
      setTests((file) => ({ ...file, notes: file.notes.map((note) => ({ ...note, checked: false })) }))
      hear("uncheckAll()")
    },
    deleteChecked: () => {
      setTests((file) => ({ ...file, notes: file.notes.filter((note) => !note.checked) }))
      hear("deleteChecked()")
    },
    open: (uri, note) => hear(`open(${JSON.stringify(uri.slice(uri.lastIndexOf("/") + 1))}, line ${note.line + 1})`),
    hideChecked: (hide) => {
      setHideChecked(hide)
      hear(`hideChecked(${hide})`)
    },
  }))

  const show = (next: string) => {
    sceneShown()
    const shown = messageOf(next)
    setMessage(shown && { message: shown, answer: () => {} })
    setScene(next)
    setPanel(panelOf(next))
    setRows(logOf(next).rows)
    setTests(testsOf(next).file)
    setHeard([])
    remember("scene", next)
  }

  // The handle tools/screenshots.ts drives: the scenes by ID in the navigator's order, the name a person reads for each, a
  // jump to one, and the element its picture is of.
  useEffect(() => {
    const names: Record<string, string> = {}
    for (const [id, name] of SCENE_NAMES) names[id] = name
    Object.assign(window, { DUALINPUT_DEV: { scenes: SCENE_NAMES.map(([id]) => id), names, show, shot: shot.current } })
  })

  const log = logOf(scene)
  const docs = SCENES[scene]!.docs
  // A docs scene of adding an aircraft can show a choice other than the island's first picked, by the click an author
  // would make, since the island keeps its pick in a state of its own.
  useEffect(() => {
    if (!docs?.pick) return
    const timer = window.setTimeout(() => shot.current?.querySelector<HTMLElement>(`[data-choice="${docs.pick}"]`)?.click(), 0)
    return () => window.clearTimeout(timer)
  }, [scene])
  const { editor, breadcrumbs, status } = windowOf(panel, docs)
  const pick = pickOf(docs)
  return (
    <div style={{ display: "flex", alignItems: "flex-start", padding: 16, minHeight: "100vh", boxSizing: "border-box", background: "#0a0a0a" }}>
      <Root>
        <div className="mr-6 text-sm text-foreground">
          <Toggles label="Theme" values={["dark", "light"] as const} shown={palette} set={(value) => (setPalette(value), remember("palette", value))} />
          <Toggles label="Side bar" values={SIDE_BARS} shown={sideBar} set={(value) => (setSideBar(value), remember("side-bar", String(value)))} />
          <Toggles label="Panel" values={PANELS} shown={panelHeight} set={(value) => (setPanelHeight(value), remember("panel", String(value)))} />
          <div className="mt-4 flex items-start space-x-5">
            {NAVIGATOR.map((column, at) => (
              <div key={at} className="flex w-48 flex-col">
                {column.map(({ situation, entries }) => (
                  <div key={situation} className="mb-4">
                    <div className="mb-0.5 text-xs font-semibold text-foreground">{situation}</div>
                    {entries.map((entry) => (
                      <Button key={entry.scene} size="xs" variant={entry.scene === scene ? "default" : "ghost"} className={cx("w-full", entry.scene !== scene && "text-muted-foreground")} onClick={() => show(entry.scene)}>
                        {/* The kit's button centers its content, so the label pushes itself to the left. */}
                        <span className="mr-auto truncate">{entry.label}</span>
                      </Button>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className="w-96 font-mono text-xs text-muted-foreground">
            {heard.length ? heard.map((call, at) => <p key={at}>{call}</p>) : <p>The views' calls on the extension show here.</p>}
          </div>
        </div>
      </Root>
      <Window
        palette={palette}
        width={docs?.width}
        file={docs?.untitled ? "Untitled-1" : (docs?.profile ?? BARON).file}
        untitled={docs?.untitled}
        noSideBar={docs?.noSideBar}
        extensions={docs?.extensions ? LISTING : null}
        explorer={docs?.noFolder ? "no folder" : docs?.explorer ? EXPLORER : null}
        blur={docs?.blur}
        noBottomPanel={docs?.noBottomPanel}
        sideBar={docs?.sideBar ?? sideBar}
        panel={docs?.panel ?? panelHeight}
        shot={shot}
        breadcrumbs={breadcrumbs}
        status={status}
        editor={
          docs?.untitled ? (
            <Untitled palette={palette} />
          ) : docs?.suggest !== undefined ? (
            <Suggesting palette={palette} typed={docs.suggest} {...NEW_PROFILE} />
          ) : (
            <Editor palette={palette} view={editor} profile={docs?.profile ?? BARON} />
          )
        }
        // A new key per scene, so a scene's value field, filter, and open rows start from its own.
        view={<Panel key={scene} view={{ ...panel, palette, syntax: SYNTAX[palette] }} host={host} />}
        log={<SyncLog key={scene} rows={rows} palette={palette} syntax={SYNTAX[palette]} options={logOptions} host={logHost} filter={log.filter} open={log.open} />}
        tests={<Tests uri={tests.uri} notes={tests.notes} palette={palette} syntax={SYNTAX[palette]} hideChecked={hideChecked} host={testsHost} />}
        bottom={testsOf(scene).open ? "tests" : "sync-log"}
        testsLeft={counts(tests.notes).all - counts(tests.notes).checked}
        message={message?.message ?? null}
        answer={(button) => {
          const then = message?.answer
          setMessage(null)
          if (button !== null) hear(`pressed ${JSON.stringify(button)}`)
          then?.(button)
        }}
        overlay={pick && <QuickPick palette={palette} pick={pick} />}
      />
    </div>
  )
}

createRoot(document.getElementById("page") as HTMLElement).render(<Page />)
