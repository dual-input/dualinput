// The EFB app on the stand-in core, with a navigator of the states a person looks at: in the debugger's window beside
// the app, every state at once, and in the sim's EFB over its corner, since the app is all that shows there.

import { Button, cx, Root } from "@dualinput/ui"
import { useState } from "react"
import { createPortal } from "react-dom"
import { createRoot } from "react-dom/client"

import { CoreLink } from "../../../engines/page-client/src/core-link.ts"
import { DesktopLink } from "../src/desktop-link.ts"
import { FigureStill } from "../src/figure/standing-figure.tsx"
import { Frame } from "../src/frame.tsx"
import type { Part } from "../src/part.ts"
import { REDUCE_MOTION, useSetting, writeSetting } from "../src/settings/setting.ts"
import type { SimWindow } from "../src/sim-window.ts"
import { NAVIGATOR, SCENE_PRESSES, SCENE_TABS, SCENES, StandInCore } from "./stand-in.ts"
import type { NavigatorEntry } from "./stand-in.ts"

/** How often, and how many times, showing a scene looks for a button it presses, which the frame draws only once the core is heard. */
const TAB_LOOK = { every: 50, times: 40 }

/** The view's sizes the navigator offers, the one shown, and how to change it, where the page has them. */
export type Sizes = { names: readonly string[]; shown: string; set: (name: string) => void }

/** The frame rates the navigator offers, by name, the one shown, and how to change it, where the page can slow its frames. */
export type FrameRates = { names: readonly string[]; shown: string; set: (name: string) => void }

/** Reduce motion, as the Settings tab's switch sets it, and how many frames a second the page draws, to judge a motion as the sim would show it. */
function Motion({ link, rates }: { link: CoreLink; rates: FrameRates }) {
  const reduced = useSetting(link, REDUCE_MOTION) === true
  const [rate, setRate] = useState(rates.shown)
  return (
    <div className="mb-4 flex items-center space-x-1">
      <span className="mr-2 text-xs text-muted-foreground">Motion</span>
      <Button size="xs" variant={reduced ? "ghost" : "default"} onClick={() => writeSetting(link, REDUCE_MOTION, false)}>
        Full
      </Button>
      <Button size="xs" variant={reduced ? "default" : "ghost"} onClick={() => writeSetting(link, REDUCE_MOTION, true)}>
        Reduced
      </Button>
      <span className="pl-5 pr-2 text-xs text-muted-foreground">Frames a second</span>
      {rates.names.map((name) => (
        <Button
          key={name}
          size="xs"
          variant={name === rate ? "default" : "ghost"}
          onClick={() => {
            rates.set(name)
            setRate(name)
          }}
        >
          {name}
        </Button>
      ))}
    </div>
  )
}

/** What the navigator last picked: a state by its ID, or a connection's line by its label, which stays lit until another pick. */
const picked = (entry: NavigatorEntry) => ("scene" in entry ? entry.scene : entry.label)

function Navigator({ core, link, show, compact, sizes, rates }: { core: StandInCore; link: CoreLink; show: (scene: string) => void; compact: boolean; sizes?: Sizes; rates?: FrameRates }) {
  const [open, setOpen] = useState(!compact)
  const [lit, setLit] = useState(core.sceneName)
  const [size, setSize] = useState(sizes?.shown)
  const pick = (entry: NavigatorEntry) => {
    if ("scene" in entry) show(entry.scene)
    else core.connection(entry.connection)
    setLit(picked(entry))
  }
  return (
    <div className={cx("flex flex-col", compact && "pointer-events-auto items-end")}>
      {compact && (
        <Button size="xs" variant="secondary" onClick={() => setOpen(!open)}>
          States
        </Button>
      )}
      {open && (
        <div className={cx(compact && "mt-1 max-h-96 w-56 overflow-y-auto rounded-3xl bg-popover p-3 shadow-xl")}>
          {sizes && (
            <div className="mb-4 flex items-center space-x-1">
              <span className="mr-2 text-xs text-muted-foreground">Size</span>
              {sizes.names.map((name) => (
                <Button
                  key={name}
                  size="xs"
                  variant={name === size ? "default" : "ghost"}
                  onClick={() => {
                    sizes.set(name)
                    setSize(name)
                  }}
                >
                  {name}
                </Button>
              ))}
            </div>
          )}
          {rates && <Motion link={link} rates={rates} />}
          {/* In the sim's corner the columns stack into one list, since the EFB is too narrow for four. */}
          <div className={cx("flex items-start", compact ? "flex-col" : "space-x-5")}>
            {NAVIGATOR.map((column, at) => (
              <div key={at} className={cx("flex flex-col", !compact && "w-48")}>
                {column.map((section, sectionAt) => (
                  <div key={sectionAt} className={cx(sectionAt > 0 && "mt-2")}>
                    {/* A section with no heading keeps its line, so the first blocks of every column start level. */}
                    <div className="mb-1 h-4 text-xs text-muted-foreground">{section.heading}</div>
                    {section.blocks.map(({ situation, entries }) => (
                      <div key={situation} className="mb-4">
                        <div className="mb-0.5 text-xs font-semibold text-foreground">{situation}</div>
                        {entries.map((entry) => (
                          <Button
                            key={entry.label}
                            size="xs"
                            variant={picked(entry) === lit ? "default" : "ghost"}
                            className={cx("w-full", picked(entry) !== lit && "text-muted-foreground")}
                            onClick={() => pick(entry)}
                          >
                            {/* The kit's button centers its content, so the label pushes itself to the left. */}
                            <span className="mr-auto truncate">{entry.label}</span>
                          </Button>
                        ))}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/** The sim's window, where there's none: what the app asks of it goes to the console. */
const NO_SIM: SimWindow = {
  openEfb: () => console.log("the EFB opens onto our app"),
  toggleBanner: (open) => console.log(`the banner's panel ${open ? "opens" : "closes"}`),
  bannerAsked: () => 0,
  bannerResized: () => 0,
  tellBannerOnScreen: () => {},
  efbClosed: () => false,
}

type Sample = { host: HTMLElement; aside?: HTMLElement; version: string; parts: Part[]; scene?: string; still?: boolean; sizes?: Sizes; rates?: FrameRates; reduceMotion?: boolean; shown?: (scene: string) => void }

/**
 * Mounts the app into `host`, on a stand-in core that starts on `scene`, with the navigator beside it in `aside`, or over
 * its corner with none, and with the standing figure held `still` for pictures. Each state shown is told to `shown`. It
 * returns the core, and `show`, which jumps to a state by its ID and opens the tab it's about.
 */
export function mountSample({ host, aside, version, parts, scene, still, sizes, rates, reduceMotion, shown }: Sample): { core: StandInCore; show: (scene: string) => void } {
  const core = new StandInCore()
  if (scene !== undefined && scene in SCENES) core.sceneName = scene
  core.reduceMotion = !!reduceMotion
  /** Presses the button `find` finds, as a pilot would, looking again until the frame draws it, then runs `then`. */
  const press = (find: () => HTMLButtonElement | null | undefined, then?: () => void) => {
    let looks = 0
    const look = () => {
      const button = find()
      if (button) {
        button.click()
        then?.()
      } else if (++looks < TAB_LOOK.times) window.setTimeout(look, TAB_LOOK.every)
    }
    look()
  }
  /**
   * Opens a scene's tab by pressing its button, since the open tab is the app's own and no slice of the core's, and then
   * presses the button the scene names in SCENE_PRESSES, so a picture can show what it opens or folds, such as Join's
   * question. A button with only an icon goes by its `aria-label`, as the session card's fold does. One with words goes
   * by them, among the buttons that open a popup, since only those carry `aria-expanded`, which tells the crew row's Join
   * from the start card's, drawn before the scene's slices arrive.
   */
  const arrange = (name: string, tab: string | undefined) => {
    const words = SCENE_PRESSES[name]
    const ask = () => {
      if (!words) return
      press(
        () =>
          host.querySelector<HTMLButtonElement>(`button[aria-label="${words}"]`) ??
          Array.from(host.querySelectorAll<HTMLButtonElement>("button[aria-expanded]")).find((button) => button.textContent?.trim() === words),
      )
    }
    if (tab) press(() => host.querySelector<HTMLButtonElement>(`nav button[aria-label="${tab}"]`), ask)
    else ask()
  }
  const show = (name: string) => {
    core.scene(name)
    arrange(name, SCENE_TABS[name] ?? "Session")
    shown?.(name)
  }
  const link = new CoreLink("efb-app", core.env())
  link.start()
  const desktop = new DesktopLink(core.desktopEnv())
  desktop.start()
  const corner = document.createElement("div")
  corner.style.cssText = "position:absolute;right:8px;bottom:64px;z-index:997;pointer-events:none"
  host.appendChild(corner)
  const place = aside ?? corner
  const tree = (
    <>
      <FigureStill.Provider value={!!still}>
        <Frame host={host} link={link} desktop={desktop} sim={NO_SIM} version={version} parts={parts} />
      </FigureStill.Provider>
      {createPortal(
        <Root>
          <Navigator core={core} link={link} show={show} compact={!aside} sizes={sizes} rates={rates} />
        </Root>,
        place,
      )}
    </>
  )
  const mount = document.createElement("div")
  host.appendChild(mount)
  createRoot(mount).render(tree)
  arrange(core.sceneName, SCENE_TABS[core.sceneName])
  return { core, show }
}
