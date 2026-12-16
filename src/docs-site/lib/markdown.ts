// A page's Markdown copy, which llms.txt lists for assistants and the page's copy button offers, keeps each component
// as the JSX the page wrote, so this writes our components as plain Markdown: a term as a link to its glossary entry,
// the glossary as a list, a screenshot or a picture from the sim as an image with its alt text, a button set in a
// sentence as its name in bold, an extension's lens as its words in bold, and a place in our apps as its words, with
// the app's label in bold
// (record/areas/docs/decisions.md, "A term's definition opens from the term").
// It drops the tags of Fumadocs' Steps, since each step's heading says what the step is, writes Fumadocs' cards as
// a list, each card's title in bold, linked where the card links, a callout as a quote under its title in bold, and the
// supported aircraft as a list, followed by the row that closes it, preflight's differences as a list, each with its
// level, a list of fields as each field's name, with what it takes and "required" in parentheses, then its lines, the
// pieces of a code block as a list under it, each piece before what it is, a code block beside or above its picture as one
// after the other, a
// check mark as "Yes", a caution sign as "Caution:", a problem and each technique that solved it under its label in
// bold, a page still to write as "Coming soon." or its own words,
// a hint's note in parentheses, a table written as HTML as
// plain HTML, its merged cells as <td>s with their spans, tiles as a numbered list, a code block of profile text as
// YAML, the language an assistant knows it by, and a piece of profile text in a sentence without its role. It leaves out a picture still
// to come and the seats' drawing, since the text around each says what it shows.
import fs from "node:fs"
import path from "node:path"

import { byMaker, credit, statusLabel, supportedAircraft } from "./aircraft.ts"
import { glossary, lookUp } from "./glossary.ts"
import { GENERATED } from "./paths.ts"
import { withoutRoles } from "./profile-code.ts"
import { shotFromTag, shotKey, type ShotPicture } from "./shots.ts"
import { lookUpUi, splitAtLabel } from "./ui.ts"

export function forAssistants(text: string): string {
  return withoutRoles(text)
    .replace(/<Term(?:\s+of="([^"]*)")?\s*>([\s\S]*?)<\/Term>/g, (_, of: string | undefined, words: string) => `[${words}](/glossary#${lookUp(of ?? words).id})`)
    .replace(/<Ui(?:\s+of="([^"]*)")?\s*>([\s\S]*?)<\/Ui>/g, (_, of: string | undefined, words: string) => withLabel(words, lookUpUi(of ?? words).label))
    .replace(/<GlossaryList\s*\/>/g, () => glossary().map((e) => `- **${e.term}**: ${e.definition}`).join("\n"))
    .replace(/^([ \t]*```)profile\b/gm, "$1yaml")
    .replace(/^[ \t]*<\/?Tiles>[ \t]*\n?/gm, "")
    .replace(/[ \t]*<Tile\b([^>]*)>([\s\S]*?)<\/Tile>/g, (_, attributes: string, body: string) => tileAsStep(attributes, body))
    .replace(/<Shot\b([^>]*?\binline\b[^>]*?)\/>/g, (_, attributes: string) => `**${shotFromTag(attributes).values.alt}**`)
    .replace(/<Lens\b[^>]*>([\s\S]*?)<\/Lens>/g, (_, words: string) => `**${words.trim().replace(/&lt;/g, "<").replace(/&gt;/g, ">")}**`)
    .replace(/<Shot\b([^>]*?)\/>/g, (_, attributes: string) => shotAsImage(attributes))
    .replace(/<Photo\s+src="([^"]*)"\s+alt="([^"]*)"\s*\/>/g, (_, src: string, alt: string) => `![${alt}](/generated/photos/${src})`)
    .replace(/^[ \t]*<\/?Steps?>[ \t]*\n?/gm, "")
    .replace(/^[ \t]*<\/?Cards\b[^>]*>[ \t]*\n?/gm, "")
    .replace(/[ \t]*<Card\b([^>]*?)(?:\/>|>([\s\S]*?)<\/Card>)/g, (_, attributes: string, body?: string) => cardAsItem(attributes, body))
    .replace(/<Callout\b([^>]*?)>([\s\S]*?)<\/Callout>/g, (_, attributes: string, body: string) => calloutAsQuote(attributes, body))
    .replace(/^[ \t]*<\/?Differences>[ \t]*\n?/gm, "")
    .replace(/<Difference\s+level="(\w+)"\s+title="([^"]*)"\s*>([\s\S]*?)<\/Difference>/g, (_, level: string, title: string, body: string) => `- **${title}** (${level}): ${body.replace(/\s+/g, " ").trim()}`)
    .replace(/<Question\b[^>]*?\btitle="([^"]*)"[^>]*>([\s\S]*?)<\/Question>/g, (_, title: string, body: string) => `**${title}**\n\n${body.trim()}`)
    .replace(/<Question>([\s\S]*?)<\/Question>/g, (_, body: string) => body.trim())
    .replace(/<Problem>([\s\S]*?)<\/Problem>/g, (_, body: string) => `**Problem:** ${body.trim()}`)
    .replace(/<Technique\s+title="([^"]*)"\s*>([\s\S]*?)<\/Technique>/g, (_, title: string, body: string) => `**Technique: ${title}**\n\n${body.trim()}`)
    .replace(/^[ \t]*<\/?Fields>[ \t]*\n?/gm, "")
    .replace(/<Field\b([^>]*)>([\s\S]*?)<\/Field>/g, (_, attributes: string, body: string) => fieldAsLines(attributes, body))
    .replace(/^[ \t]*<\/?(?:Parts|SideBySide|Stacked)>[ \t]*\n?/gm, "")
    .replace(/[ \t]*<Part>([\s\S]*?)<\/Part>/g, (_, body: string) => pieceAsItem(body))
    .replace(/<SupportedAircraft\b([^>]*?)(?:\/>|>([\s\S]*?)<\/SupportedAircraft>)/g, (_, attributes: string, body?: string) =>
      aircraftAsList(/href="([^"]*)"/.exec(attributes)?.[1], body),
    )
    .replace(/<Check\s*\/>/g, "Yes")
    .replace(/<Caution\s*\/>\s*/g, "Caution: ")
    .replace(/\s*<Hint>([\s\S]*?)<\/Hint>/g, (_, note: string) => ` (${note.replace(/\s+/g, " ").trim()})`)
    .replace(/<ComingSoon\s*\/>/g, "Coming soon.")
    .replace(/<ComingSoon>([\s\S]*?)<\/ComingSoon>/g, (_, words: string) => `Coming soon: ${words.replace(/\s+/g, " ").trim()}`)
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
  const list = byMaker(supportedAircraft())
    .flatMap(([, aircraft]) => aircraft)
    .map((a) => `- ${a.maker} ${a.name} (${statusLabel(a.status)})${a.contributors.length ? `, profile by ${credit(a.contributors)}` : ""}`)
    .join("\n")
  const words = body?.replace(/\s+/g, " ").trim()
  return words ? `${list}\n\n${href ? `[${words}](${href})` : words}` : list
}

/** A field as its name, with what it takes and "required" where every entry needs it, then what it does. */
function fieldAsLines(attributes: string, body: string): string {
  const [name = "", ...rest] = body.trim().split(/\n[ \t]*\n/)
  const notes = [/\btakes="([^"]*)"/.exec(attributes)?.[1], /\brequired\b/.test(attributes) && "required"].filter(Boolean)
  return [notes.length > 0 ? `${name} (${notes.join(", ")})` : name, ...rest].join("\n\n")
}

/** A piece of the code block above, then what it is, as one item of a list. */
function pieceAsItem(body: string): string {
  const [piece = "", ...rest] = body.trim().split(/\n[ \t]*\n/)
  return `- ${piece}: ${rest.join(" ").replace(/\s+/g, " ").trim()}`
}

function cardAsItem(attributes: string, body?: string): string {
  const values = Object.fromEntries([...attributes.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]))
  const title = values.href ? `[**${values.title}**](${values.href})` : `**${values.title}**`
  const text = [values.description, body].filter(Boolean).join(" ").replace(/\s+/g, " ").trim()
  return text ? `- ${title}: ${text}` : `- ${title}`
}

/**
 * A tile as a numbered step, its title in bold, linked where the tile links, without the pictures on lines of their
 * own, since its words say what the step is; a button set in a sentence stays, for the rule after to write as its name.
 */
function tileAsStep(attributes: string, body: string): string {
  const values = Object.fromEntries([...attributes.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]))
  const title = values.href ? `[**${values.title}**](${values.href})` : `**${values.title}**`
  const words = body
    .replace(/^[ \t]*<(Shot|Photo)\b[^>]*?\/>[ \t]*$/gm, "")
    .replace(/<Placeholder>[\s\S]*?<\/Placeholder>/g, "")
    .replace(/<Chat>[\s\S]*?<\/Chat>/g, "")
    .replace(/\s+/g, " ")
    .trim()
  return words ? `1. ${title}: ${words}` : `1. ${title}`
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
