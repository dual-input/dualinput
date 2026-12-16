// The bot's pages as a browser runs them: the Worker writes the page's data into its HTML, and this
// draws the page from it and sends its buttons' requests to the bot
// (record/areas/profiles/09-getting-and-submitting.md, "The bot's pages").

import { useEffect, useRef, useState } from "react"
import { createRoot } from "react-dom/client"

import type { NameAnswer, PageData, SignAnswer, SignStep } from "../../src/page-data.ts"
import { Frame, systemPalette } from "./frame.tsx"
import { NamePage } from "./name.tsx"
import { OpenPage } from "./open.tsx"
import { SignPage } from "./signature.tsx"

/** A request of a page's to the bot, with its answer, or none when it didn't go through. */
async function post<T>(path: string, body: unknown): Promise<T | null> {
  try {
    const sent = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    return sent.ok ? ((await sent.json()) as T) : null
  } catch {
    return null
  }
}

function NameApp({ data }: { data: Extract<PageData, { page: "name" }> }) {
  const [answer, setAnswer] = useState<NameAnswer>({ step: data.step, link: data.link })
  // The hand-back to VS Code goes once, as the page reaches it, and the page's button sends it again.
  useEffect(() => {
    if (answer.step.at === "done" && answer.link) window.location.href = answer.link
  }, [answer])
  const send = async (path: string, body: object) => setAnswer((await post<NameAnswer>(path, { linking: data.linking, ...body })) ?? { step: { at: "error" } })
  const step = answer.step
  return (
    <NamePage
      step={step}
      actions={{
        pick: (name) => {
          if (step.at === "pick") setAnswer({ step: { ...step, name, saving: true } })
          void send("/v1/link/name", { name })
        },
        sign: (hand) => {
          if (step.at === "sign") setAnswer({ step: { ...step, hand, saving: true } })
          void send("/v1/link/signature", { hand })
        },
        join: () => window.open(data.invite, "_blank", "noopener"),
        recheck: () => void send("/v1/link/member", {}),
        open: () => {
          if (answer.link) window.location.href = answer.link
        },
      }}
    />
  )
}

function OpenApp({ data }: { data: Extract<PageData, { page: "open" }> }) {
  useEffect(() => {
    if (data.step.at === "opening" && data.link) window.location.href = data.link
  }, [data])
  return (
    <OpenPage
      step={data.step}
      actions={{
        open: () => {
          if (data.link) window.location.href = data.link
        },
        post: () => {
          if (data.post) window.location.href = data.post
        },
      }}
    />
  )
}

function SignApp({ data }: { data: Extract<PageData, { page: "sign" }> }) {
  const [step, setStep] = useState<SignStep>(data.step)
  // The signature as the author left it at Save, so one that didn't save isn't lost.
  const left = useRef(data.step)
  return (
    <SignPage
      step={step}
      actions={{
        save: async (hand) => {
          if (step.at !== "pick") return
          left.current = { ...step, hand }
          setStep({ ...step, hand, saving: true })
          setStep((await post<SignAnswer>("/v1/signature", { signing: data.signing, hand }))?.step ?? { at: "error" })
        },
        again: () => setStep(left.current),
      }}
    />
  )
}

/** The page the Worker answered with, by its data. */
function App({ data }: { data: PageData }) {
  switch (data.page) {
    case "name":
      return <NameApp data={data} />
    case "open":
      return <OpenApp data={data} />
    case "sign":
      return <SignApp data={data} />
  }
}

const data = JSON.parse(document.getElementById("data")?.textContent ?? "{}") as PageData
createRoot(document.getElementById("page") as HTMLElement).render(
  <Frame palette={systemPalette()}>
    <App data={data} />
  </Frame>,
)
