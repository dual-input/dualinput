// The screenshots tools/screenshots.ts writes into docs/screenshots/: each scene's picture, and beside it a layout
// file holding the box of every element with a role and a name, in the picture's own pixels.
import fs from "node:fs"
import path from "node:path"

import { SCREENSHOTS } from "./paths.ts"

/** What a page's <Shot> asks for: a scene, such as "efb/preflight", and optionally one element to crop around. */
export interface Shot {
  scene: string
  /** A role and an accessible name, as the scene's layout file lists them: `button "Host a session"`. */
  focus?: string
  /** Whether to draw a ring around the focused element. */
  ring?: boolean
  /**
   * How to crop around the focused element: by default, close around it; `row`, across the frame's full width, to show
   * the row it sits in, since a layout file lists only elements with a role and a name, such as the Join button at the
   * end of a crewmate's row, and not the row's other text; or `none`, keeping the whole frame, for a ring on a screen
   * the reader hasn't seen.
   */
  crop?: "row" | "none"
  /** The page's pixels kept around the focused element, 48 by default; <Ui> keeps fewer around a tab bar. */
  margin?: number
}

/**
 * A <Shot> tag's attributes, from the page or from its Markdown copy, which writes every value in double quotes and a
 * double quote inside one as `\"`. A bare attribute such as `ring` is looked for outside the values, since alt text
 * can hold the same word.
 */
export function shotFromTag(attributes: string): { shot: Shot; values: Record<string, string> } {
  const value = /(\w+)=(?:"((?:[^"\\]|\\.)*)"|'([^']*)')/g
  const values = Object.fromEntries([...attributes.matchAll(value)].map(([, k, a, b]) => [k, a !== undefined ? a.replace(/\\(.)/g, "$1") : b]))
  const bare = new Set(attributes.replace(value, " ").match(/\w+/g))
  return { shot: { scene: values.scene, focus: values.focus, ring: bare.has("ring"), crop: values.crop as Shot["crop"] }, values }
}

/** A picture prepare.ts wrote for a <Shot>, at 1x and 2x, sized in the page's pixels. */
export interface ShotPicture {
  src: string
  src2x: string
  width: number
  height: number
}

interface Layout {
  width: number
  height: number
  scale: number
  elements: { role: string; label: string; x: number; y: number; width: number; height: number }[]
}

export function layoutOf(scene: string): Layout {
  const file = path.join(SCREENSHOTS, `${scene}.json`)
  if (!fs.existsSync(file)) throw new Error(`no layout file ${scene}.json in docs/screenshots/, which tools/screenshots.ts writes beside each picture`)
  return JSON.parse(fs.readFileSync(file, "utf8")) as Layout
}

export function parseFocus(focus: string): { role: string; label: string } {
  const match = /^(\S+)\s+"(.*)"$/.exec(focus.trim())
  if (!match) throw new Error(`focus '${focus}' isn't a role and a quoted name, as in focus='button "Host a session"'`)
  return { role: match[1], label: match[2] }
}

/** The key generated/shots.json files a <Shot>'s picture under. */
export function shotKey(shot: Shot): string {
  return `${shot.scene}|${shot.focus ?? ""}|${shot.ring ? "ring" : ""}|${shot.crop ?? ""}${shot.margin === undefined ? "" : `|${shot.margin}`}`
}
