// A page's Markdown copy, which llms.txt lists for assistants and the page's copy button offers, keeps each component
// as the JSX the page wrote, so this writes our components as plain Markdown: a term as a link to its glossary entry,
// the glossary as a list, a screenshot as an image with its alt text, and a place in our apps as its words, with the
// app's label in bold (record/areas/docs/decisions.md, "A term's definition opens from the term").
// It drops the tags of Fumadocs' Steps, since each step's heading says what the step is.
import fs from "node:fs"
import path from "node:path"

import { glossary, lookUp } from "./glossary.ts"
import { GENERATED } from "./paths.ts"
import { shotFromTag, shotKey, type ShotPicture } from "./shots.ts"
import { lookUpUi, splitAtLabel } from "./ui.ts"

export function forAssistants(text: string): string {
  return text
    .replace(/<Term(?:\s+of="([^"]*)")?\s*>([\s\S]*?)<\/Term>/g, (_, of: string | undefined, words: string) => `[${words}](/glossary#${lookUp(of ?? words).id})`)
    .replace(/<Ui(?:\s+of="([^"]*)")?\s*>([\s\S]*?)<\/Ui>/g, (_, of: string | undefined, words: string) => withLabel(words, lookUpUi(of ?? words).label))
    .replace(/<GlossaryList\s*\/>/g, () => glossary().map((e) => `- **${e.term}**: ${e.definition}`).join("\n"))
    .replace(/<Shot\b([^>]*?)\/>/g, (_, attributes: string) => shotAsImage(attributes))
    .replace(/^[ \t]*<\/?Steps?>[ \t]*\n?/gm, "")
}

function withLabel(words: string, label: string): string {
  const split = splitAtLabel(words, label)
  return split ? `${split.before}**${split.label}**${split.after}` : `**${words}**`
}

function shotAsImage(attributes: string): string {
  const { shot, values } = shotFromTag(attributes)
  const manifest = JSON.parse(fs.readFileSync(path.join(GENERATED, "shots.json"), "utf8")) as Record<string, ShotPicture>
  const picture = manifest[shotKey(shot)]
  const image = `![${values.alt ?? ""}](${picture?.src ?? ""})`
  return values.caption ? `${image}\n\n${values.caption}` : image
}
