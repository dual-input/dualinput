// A page's Markdown copy, which llms.txt lists for assistants and the page's copy button offers, keeps each component
// as the JSX the page wrote, so this writes our components as plain Markdown: a term as a link to its glossary entry,
// the glossary as a list, a screenshot as an image with its alt text, and a place in our apps as its words, with the
// app's label in bold (record/areas/docs/decisions.md, "A term's definition opens from the term").
// It drops the tags of Fumadocs' Steps, since each step's heading says what the step is, writes Fumadocs' cards as
// a list, each card's title in bold, linked where the card links, a callout as a quote under its title in bold, and the
// supported aircraft as a list, followed by the row that closes it, preflight's differences as a list, each with its
// level, known limits as a list as cards are, a check mark as "Yes", a caution sign as "Caution:", a hint's note in parentheses, and a table written as
// HTML as plain HTML, its merged
// cells as <td>s with their spans. It leaves out a picture still to come and the seats' drawing, since the text around
// each says what it shows.
import fs from "node:fs"
import path from "node:path"

import { byMaker, maturityLabel, supportedAircraft } from "./aircraft.ts"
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
    .replace(/^[ \t]*<\/?Cards\b[^>]*>[ \t]*\n?/gm, "")
    .replace(/[ \t]*<Card\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Card>)/g, (_, attributes: string, body?: string) => cardAsItem(attributes, body))
    .replace(/<Callout\b([^>]*?)>([\s\S]*?)<\/Callout>/g, (_, attributes: string, body: string) => calloutAsQuote(attributes, body))
    .replace(/^[ \t]*<\/?Differences>[ \t]*\n?/gm, "")
    .replace(/<Difference\s+level="(\w+)"\s+title="([^"]*)"\s*>([\s\S]*?)<\/Difference>/g, (_, level: string, title: string, body: string) => `- **${title}** (${level}): ${body.replace(/\s+/g, " ").trim()}`)
    .replace(/^[ \t]*<\/?Limits>[ \t]*\n?/gm, "")
    .replace(/[ \t]*<Limit\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Limit>)/g, (_, attributes: string, body?: string) => cardAsItem(attributes, body))
    .replace(/<Question\b[^>]*?\btitle="([^"]*)"[^>]*>([\s\S]*?)<\/Question>/g, (_, title: string, body: string) => `**${title}**\n\n${body.trim()}`)
    .replace(/<SupportedAircraft\b([^>]*?)(?:\/>|>([\s\S]*?)<\/SupportedAircraft>)/g, (_, attributes: string, body?: string) =>
      aircraftAsList(/href="([^"]*)"/.exec(attributes)?.[1], body),
    )
    .replace(/<Check\s*\/>/g, "Yes")
    .replace(/<Caution\s*\/>\s*/g, "Caution: ")
    .replace(/\s*<Hint>([\s\S]*?)<\/Hint>/g, (_, note: string) => ` (${note.replace(/\s+/g, " ").trim()})`)
    .replace(/^[ \t]*<Placeholder>[\s\S]*?<\/Placeholder>[ \t]*\n?/gm, "")
    .replace(/^[ \t]*<SeatBubbles\s*\/>[ \t]*\n?/gm, "")
    .replace(/<(\/?)Table>/g, "<$1table>")
    .replace(/\sstyle=\{\{\s*textAlign:\s*"(\w+)"\s*\}\}/g, ' align="$1"')
    .replace(/<Merged\b([^>]*)>([\s\S]*?)<\/Merged>/g, (_, attributes: string, body: string) => mergedAsCell(attributes, body))
}

function mergedAsCell(attributes: string, body: string): string {
  const rows = /rows=\{(\d+)\}/.exec(attributes)?.[1] ?? "1"
  const cols = /cols=\{(\d+)\}/.exec(attributes)?.[1] ?? "1"
  return `<td rowspan="${rows}" colspan="${cols}">${body.trim()}</td>`
}

function calloutAsQuote(attributes: string, body: string): string {
  const title = /title="([^"]*)"/.exec(attributes)?.[1]
  const lines = body.split("\n").map((line) => line.trim()).filter(Boolean)
  return [...(title ? [`**${title}**`, ""] : []), ...lines].map((line) => (line ? `> ${line}` : ">")).join("\n")
}

/** The aircraft as a list, and the row that closes it, where the page gives one, as a paragraph linking where it does. */
function aircraftAsList(href?: string, body?: string): string {
  const list = byMaker(supportedAircraft)
    .flatMap(([, aircraft]) => aircraft)
    .map((a) => `- ${a.maker} ${a.name} (${maturityLabel(a.maturity)})${a.authors ? `, profile by ${a.authors}` : ""}`)
    .join("\n")
  const words = body?.replace(/\s+/g, " ").trim()
  return words ? `${list}\n\n${href ? `[${words}](${href})` : words}` : list
}

function cardAsItem(attributes: string, body?: string): string {
  const values = Object.fromEntries([...attributes.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]))
  const title = values.href ? `[**${values.title}**](${values.href})` : `**${values.title}**`
  const text = [values.description, body].filter(Boolean).join(" ").replace(/\s+/g, " ").trim()
  return text ? `- ${title}: ${text}` : `- ${title}`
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
