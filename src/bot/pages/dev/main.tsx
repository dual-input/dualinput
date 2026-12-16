// The bot's pages' bench: each page in a browser's window, with a picker for each of its states and for the palette, which
// the page remembers across the reloads each edit brings. A scene named in the address, as `?scene=Name, taken`, is the
// one it starts on.
//
//   node tools/dev.ts bot

import { useEffect, useRef, useState } from "react"
import type { ReactNode, Ref } from "react"
import { createRoot } from "react-dom/client"

import { type Hand, handOf, roll, Signed } from "@dualinput/signature"
import { Button, Root } from "@dualinput/ui"

import type { NameStep, OpenStep, SignStep, Submission } from "../../src/page-data.ts"
import { Frame, type Palette } from "../src/frame.tsx"
import { NamePage, type NameActions } from "../src/name.tsx"
import { OpenPage, type OpenActions } from "../src/open.tsx"
import { type SignActions, SignPage } from "../src/signature.tsx"

const REMEMBERED = "dualinput-bot-pages-bench"

const NOTHING: NameActions & OpenActions & SignActions = {
  pick: () => undefined,
  sign: () => undefined,
  join: () => undefined,
  recheck: () => undefined,
  open: () => undefined,
  post: () => undefined,
  save: () => undefined,
  again: () => undefined,
}

const C172: Submission = {
  name: "Cessna 172 Skyhawk",
  maker: "Asobo",
  submitter: "mia",
  description: "Syncs the fuel selector's three positions, and the primer, which the profile left out.",
}

/** The name page's whole flow: each Continue saves for 1s, the name goes on to the signature, and that hands back to VS Code, except for "mia", which someone holds. */
function LiveName() {
  const [step, setStep] = useState<NameStep>({ at: "pick", discord: "mia_flies", name: "mia_flies" })
  const pick = (name: string) => {
    if (name.toLowerCase() === "mia") return setStep({ at: "pick", discord: "mia_flies", name, taken: name })
    setStep({ at: "pick", discord: "mia_flies", name, saving: true })
    window.setTimeout(() => setStep({ at: "sign", name, hand: handOf("mia", name) }), 1000)
  }
  const sign = (hand: Hand) => {
    if (step.at === "sign") setStep({ ...step, hand, saving: true })
    window.setTimeout(() => setStep({ at: "done" }), 1000)
  }
  return <NamePage step={step} actions={{ ...NOTHING, pick, sign }} />
}

/** The signature page's whole flow: Save takes 1s, and fails the first time when it `fails`. */
function LiveSign({ name, fails }: { name: string; fails?: boolean }) {
  const [step, setStep] = useState<SignStep>({ at: "pick", name, hand: handOf("mia", name) })
  const left = useRef(step)
  const failed = useRef(!fails)
  const save = (hand: Hand) => {
    left.current = { at: "pick", name, hand }
    setStep({ at: "pick", name, hand, saving: true })
    window.setTimeout(() => {
      setStep({ at: failed.current ? "saved" : "error" })
      failed.current = true
    }, 1000)
  }
  return <SignPage step={step} actions={{ save, again: () => setStep(left.current) }} />
}

/** Names as people on Discord and in flight sims go by: easy ones, and short, long, capital, dotted, and accented ones, which show a handwriting's faults. */
const NAMES = [
  "Marlowe", "Kai", "skyhopper", "xX_Viper_Xx", "Tomasz", "JetJockey88", "Delta Dawn", "Anneliese", "nightowl", "MD-11 Mike", "Captain Crumb", "flyby.wire",
  "Yuki", "Ümit", "r.winslow", "TOGA", "Juniper", "Old Baldy", "flaps40", "sarah.k", "Saoirse", "N737BW", "Quill", "Guillaume",
]

/** One name on the notes' paper, as a slip signs it. */
function OnPaper({ name, hand }: { name: string; hand: Hand }) {
  const written = useRef<HTMLSpanElement>(null)
  const [long, setLong] = useState(0)
  useEffect(() => {
    // The handwriting's font can come after the name is drawn, and changes how long it is.
    const timer = window.setInterval(() => setLong(written.current?.offsetWidth ?? 0), 250)
    return () => window.clearInterval(timer)
  }, [])
  return (
    <div style={{ position: "relative", width: 172, height: 66, marginRight: 4, marginBottom: 4, background: "#cdc2a6", overflow: "hidden" }}>
      <Signed measured={written} name={name} hand={hand} size={25} long={long} left={86} top={33} />
    </div>
  )
}

/**
 * 84 rolls of the dice, new ones at each Replay, over the whole window but the navigator. `ROLLS` in
 * src/packages/signature/src/hand.ts was tuned on sheets like this one, and one seed or easy names alone hid its faults.
 */
function Rolls() {
  const [hands] = useState(() => Array.from({ length: 84 }, (_, at) => ({ name: NAMES[at % NAMES.length]!, hand: roll(NAMES[at % NAMES.length]!) })))
  return (
    <div style={{ position: "fixed", top: 0, bottom: 0, left: 0, right: 216, zIndex: 10, overflow: "auto", padding: "18px 0 0 20px", background: "#0a0a0a", display: "flex", flexWrap: "wrap", alignContent: "flex-start" }}>
      {hands.map((one, at) => (
        <OnPaper key={at} {...one} />
      ))}
    </div>
  )
}

const sign = (step: SignStep) => <SignPage step={step} actions={NOTHING} />
const name = (step: NameStep) => <NamePage step={step} actions={NOTHING} />
const open = (step: OpenStep) => <OpenPage step={step} actions={NOTHING} />

/** Each scene, by the name its address takes, under the page it's of. */
const SCENES: { scene: string; page: string; label: string; draw: () => ReactNode }[] = [
  { scene: "Name", page: "Pick a name", label: "Live (mia is taken)", draw: () => <LiveName /> },
  { scene: "Name, pick", page: "Pick a name", label: "Pick", draw: () => name({ at: "pick", discord: "mia_flies", name: "mia_flies" }) },
  { scene: "Name, taken", page: "Pick a name", label: "Taken", draw: () => name({ at: "pick", discord: "mia", name: "mia", taken: "mia" }) },
  { scene: "Name, breaks the rules", page: "Pick a name", label: "Breaks the rules", draw: () => name({ at: "pick", discord: "mia_flies", name: "mia 💀", broken: "mia 💀" }) },
  { scene: "Name, saving", page: "Pick a name", label: "Saving", draw: () => name({ at: "pick", discord: "mia_flies", name: "mia_flies", saving: true }) },
  { scene: "Name, sign", page: "Pick a name", label: "Signature", draw: () => name({ at: "sign", name: "mia_flies", hand: handOf("mia", "mia_flies") }) },
  { scene: "Name, join", page: "Pick a name", label: "Not in the server", draw: () => name({ at: "join" }) },
  { scene: "Name, done", page: "Pick a name", label: "Back to VS Code", draw: () => name({ at: "done" }) },
  { scene: "Name, canceled", page: "Pick a name", label: "Canceled", draw: () => name({ at: "canceled" }) },
  { scene: "Name, error", page: "Pick a name", label: "Error", draw: () => name({ at: "error" }) },
  { scene: "Sign", page: "Pick a signature", label: "Live", draw: () => <LiveSign name="mia_flies" /> },
  { scene: "Sign, fails once", page: "Pick a signature", label: "Live, fails once", draw: () => <LiveSign name="mia_flies" fails /> },
  { scene: "Sign, long name", page: "Pick a signature", label: "Longest name", draw: () => <LiveSign name="Wilhelmina van der Straten-Jones" /> },
  { scene: "Sign, saved", page: "Pick a signature", label: "Saved", draw: () => sign({ at: "saved" }) },
  { scene: "Sign, over", page: "Pick a signature", label: "Link expired", draw: () => sign({ at: "over" }) },
  { scene: "Sign, error", page: "Pick a signature", label: "Error", draw: () => sign({ at: "error" }) },
  { scene: "Rolls", page: "Pick a signature", label: "84 rolls", draw: () => <Rolls /> },
  { scene: "Open", page: "Open in VS Code", label: "Opening", draw: () => open({ at: "opening", submission: C172 }) },
  {
    scene: "Open, new profile",
    page: "Open in VS Code",
    label: "Opening a new profile",
    draw: () => open({ at: "opening", submission: { name: "King Air 350i", maker: "Asobo", submitter: "mia", adds: true, description: "A first profile: the engines, lights, pressurization, and the autopilot's panel." } }),
  },
  {
    scene: "Open, module",
    page: "Open in VS Code",
    label: "Opening a module",
    draw: () => open({ at: "opening", submission: { name: "GNS 530", submitter: "mia", description: "The OBS key and the CDI's source now sync, for every profile that imports the module." } }),
  },
  { scene: "Open, live", page: "Open in VS Code", label: "Already live", draw: () => open({ at: "live" }) },
  { scene: "Open, withdrawn", page: "Open in VS Code", label: "Withdrawn", draw: () => open({ at: "withdrawn" }) },
  { scene: "Open, closed", page: "Open in VS Code", label: "Closed", draw: () => open({ at: "closed" }) },
  { scene: "Open, error", page: "Open in VS Code", label: "Error", draw: () => open({ at: "error" }) },
]

type Held = { scene: string; palette: Palette }

/** What the address names, or what the page remembered. Storage can be missing or refuse, as in a private window, and then nothing's remembered. */
function first(): Held {
  const fallback: Held = { scene: SCENES[0]!.scene, palette: "dark" }
  let held = fallback
  try {
    held = { ...fallback, ...(JSON.parse(window.localStorage.getItem(REMEMBERED) ?? "{}") as Partial<Held>) }
  } catch {
    // Nothing's remembered, and the page still works.
  }
  const asked = new URLSearchParams(window.location.search).get("scene")
  const scene = SCENES.find((one) => one.scene === (asked ?? held.scene))?.scene ?? fallback.scene
  return { scene, palette: held.palette === "light" ? "light" : "dark" }
}

function remember(held: Held): void {
  try {
    window.localStorage.setItem(REMEMBERED, JSON.stringify(held))
  } catch {
    // Nothing's remembered, and the page still works.
  }
}

/** A browser's window around a page, with its address bar, styled inline, since the kit's classes reach only inside a root. */
function BrowserWindow({ palette, shot, children }: { palette: Palette; shot: Ref<HTMLDivElement>; children: ReactNode }) {
  const light = palette === "light"
  return (
    <div ref={shot} style={{ flex: 1, minWidth: 0, maxWidth: 960, height: 720, display: "flex", flexDirection: "column", borderRadius: 10, overflow: "hidden", boxShadow: "0 0 0 1px rgba(255,255,255,0.12), 0 16px 48px rgba(0,0,0,0.5)" }}>
      <div style={{ height: 40, flexShrink: 0, display: "flex", alignItems: "center", padding: "0 12px", background: light ? "#e9e9ec" : "#202124" }}>
        <div style={{ flex: 1, height: 26, borderRadius: 13, display: "flex", alignItems: "center", padding: "0 12px", font: "12px system-ui, sans-serif", color: light ? "#3c3c43" : "#bdc1c6", background: light ? "#ffffff" : "#35363a" }}>bot.dualinput.app</div>
      </div>
      <div style={{ flex: 1, minHeight: 0 }}>{children}</div>
    </div>
  )
}

function Page() {
  const [held, setHeld] = useState<Held>(first)
  const [replays, setReplays] = useState(0)
  const shot = useRef<HTMLDivElement>(null)
  const choose = (next: Partial<Held>) => {
    const now = { ...held, ...next }
    remember(now)
    setHeld(now)
    setReplays(replays + 1)
  }
  // The handle tools/screenshots.ts drives: the scenes by name, a jump to one, and the element its picture is of.
  useEffect(() => {
    Object.assign(window, { DUALINPUT_DEV: { scenes: SCENES.map((one) => one.scene), show: (scene: string) => choose({ scene }), shot: shot.current } })
  })
  const scene = SCENES.find((one) => one.scene === held.scene)!
  const pages = [...new Set(SCENES.map((one) => one.page))]
  return (
    <div style={{ display: "flex", alignItems: "flex-start", minHeight: "100vh", boxSizing: "border-box", background: "#2a2a2e", padding: 24 }}>
      <BrowserWindow palette={held.palette} shot={shot}>
        <Frame key={`${scene.scene}-${replays}`} palette={held.palette}>
          {scene.draw()}
        </Frame>
      </BrowserWindow>
      <Root>
        <div className="ml-6 flex w-44 shrink-0 flex-col items-start">
          {pages.map((page) => (
            <div key={page} className="mb-5 flex flex-col items-start space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">{page}</p>
              {SCENES.filter((one) => one.page === page).map((one) => (
                <Button key={one.scene} size="xs" variant={held.scene === one.scene ? "default" : "outline"} onClick={() => choose({ scene: one.scene })}>
                  {one.label}
                </Button>
              ))}
            </div>
          ))}
          <div className="flex">
            {(["dark", "light"] as const).map((palette) => (
              <Button key={palette} size="xs" className="mr-1.5" variant={held.palette === palette ? "default" : "outline"} onClick={() => choose({ palette })}>
                {palette === "dark" ? "Dark" : "Light"}
              </Button>
            ))}
            <Button size="xs" variant="secondary" onClick={() => setReplays(replays + 1)}>
              Replay
            </Button>
          </div>
        </div>
      </Root>
    </div>
  )
}

createRoot(document.getElementById("page") as HTMLElement).render(<Page />)
