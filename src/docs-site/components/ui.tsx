import fs from "node:fs"
import path from "node:path"
import type { ReactNode } from "react"

import { UiPopover } from "@/components/ui-popover"
import { GENERATED } from "@/lib/paths"
import { lookUpUi, splitAtLabel, type UiPlace } from "@/lib/ui"

/**
 * A place in our apps, as a page writes it: `<Ui>Session tab</Ui>`, or `<Ui of="Session tab">Session</Ui>` where the
 * words differ from its name. The words keep the app's label in bold, as every label is, and a place docs/ui.yaml
 * lacks fails the build.
 */
export function Ui({ children, of }: { children: ReactNode; of?: string }) {
  const words = typeof children === "string" ? children : ""
  if (!of && !words) throw new Error("A <Ui> whose words aren't plain text names its place with of=\"…\"")
  const place = lookUpUi(of ?? words)
  const places = JSON.parse(fs.readFileSync(path.join(GENERATED, "ui.json"), "utf8")) as Record<string, UiPlace>
  const made = places[place.name]
  if (!made) throw new Error(`<Ui>${place.name}</Ui> has no picture: run \`npm run prepare-site\` in src/docs-site`)
  return (
    <UiPopover icon={made.icon} picture={made.picture} alt={made.alt} note={place.note}>
      {words ? withLabel(words, place.label) : children}
    </UiPopover>
  )
}

function withLabel(words: string, label: string): ReactNode {
  const split = splitAtLabel(words, label)
  if (!split) return <strong>{words}</strong>
  return (
    <>
      {split.before}
      <strong>{split.label}</strong>
      {split.after}
    </>
  )
}
