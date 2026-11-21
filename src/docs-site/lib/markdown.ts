// A page's Markdown copy, which llms.txt lists for assistants and the page's copy button offers, keeps each component
// as the JSX the page wrote, so this writes our components as plain Markdown: a term as a link to its glossary entry,
// the glossary as a list, and a screenshot as an image with its alt text
// (record/areas/docs/decisions.md, "A term's definition opens from the term").
import fs from "node:fs"
import path from "node:path"

import { glossary, lookUp } from "./glossary.ts"
import { GENERATED } from "./paths.ts"
import { shotKey, type ShotPicture } from "./shots.ts"

export function forAssistants(text: string): string {
  return text
    .replace(/<Term(?:\s+of="([^"]*)")?\s*>([\s\S]*?)<\/Term>/g, (_, of: string | undefined, words: string) => `[${words}](/glossary#${lookUp(of ?? words).id})`)
    .replace(/<GlossaryList\s*\/>/g, () => glossary().map((e) => `- **${e.term}**: ${e.definition}`).join("\n"))
    .replace(/<Shot\b([^>]*?)\/>/g, (_, attributes: string) => shotAsImage(attributes))
}

function shotAsImage(attributes: string): string {
  // The Markdown copy writes every attribute in double quotes, and a double quote inside one as `\"`.
  const values = Object.fromEntries(
    [...attributes.matchAll(/(\w+)=(?:"((?:[^"\\]|\\.)*)"|'([^']*)')/g)].map(([, k, a, b]) => [k, a !== undefined ? a.replace(/\\(.)/g, "$1") : b]),
  )
  const manifest = JSON.parse(fs.readFileSync(path.join(GENERATED, "shots.json"), "utf8")) as Record<string, ShotPicture>
  const picture = manifest[shotKey({ scene: values.scene, focus: values.focus, ring: /\bring\b/.test(attributes) })]
  const image = `![${values.alt ?? ""}](${picture?.src ?? ""})`
  return values.caption ? `${image}\n\n${values.caption}` : image
}
