// The bot's pages as a browser runs them: the Worker writes the page's data into its HTML, and this
// draws the page from it and sends its buttons' requests to the bot
// (record/areas/profiles/09-getting-and-submitting.md, "The bot's pages").

import { useEffect, useState } from "react"
import { createRoot } from "react-dom/client"

import type { NameAnswer, PageData } from "../../src/page-data.ts"
import { Frame, systemPalette } from "./frame.tsx"
import { NamePage } from "./name.tsx"
import { OpenPage } from "./open.tsx"

function NameApp({ data }: { data: Extract<PageData, { page: "name" }> }) {
  const [answer, setAnswer] = useState<NameAnswer>({ step: data.step, link: data.link })
  // The hand-back to VS Code goes once, as the page reaches it, and the page's button sends it again.
  useEffect(() => {
    if (answer.step.at === "done" && answer.link) window.location.href = answer.link
  }, [answer])
  const send = async (path: string, body: unknown) => {
    try {
      const sent = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      setAnswer(sent.ok ? ((await sent.json()) as NameAnswer) : { step: { at: "error" } })
    } catch {
      setAnswer({ step: { at: "error" } })
    }
  }
  const step = answer.step
  return (
    <NamePage
      step={step}
      actions={{
        pick: (name) => {
          if (step.at === "pick") setAnswer({ step: { ...step, name, saving: true } })
          void send("/v1/link/name", { linking: data.linking, name })
        },
        join: () => window.open(data.invite, "_blank", "noopener"),
        recheck: () => void send("/v1/link/member", { linking: data.linking }),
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

const data = JSON.parse(document.getElementById("data")?.textContent ?? "{}") as PageData
createRoot(document.getElementById("page") as HTMLElement).render(
  <Frame palette={systemPalette()}>{data.page === "name" ? <NameApp data={data} /> : <OpenApp data={data} />}</Frame>,
)
