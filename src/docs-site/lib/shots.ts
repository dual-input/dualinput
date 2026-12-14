// The screenshots tools/screenshots.ts writes into docs/screenshots/: each scene's picture, and beside it a layout
// file holding the box of every element with a role and a name, in the picture's own pixels.
import fs from "node:fs"
import path from "node:path"

import { SCREENSHOTS } from "./paths.ts"

/** What a page's <Shot> asks for: a scene, such as "efb/preflight", and optionally the elements to crop around. */
export interface Shot {
  scene: string
  /**
   * A role and an accessible name, as the scene's layout file lists them: `button "Host a session"`. Several, with
   * commas between, crop around them all, as `button "Ready", button "Go without"` keeps two crew rows centered.
   */
  focus?: string
  /** Whether to draw a ring around the focused element. */
  ring?: boolean
  /**
   * How to crop around the focused element: by default, close around it; `row`, across the frame's full width, to show
   * the row it sits in, since a layout file lists only elements with a role and a name, such as the Join button at the
   * end of a crew member's row, and not the row's other text; `corner`, from the focused element's top-left corner to
   * the frame's right and bottom edges, for a tile's picture, which shows from that corner and runs off the tile's edges;
   * or `none`, keeping the whole frame, for a ring on a screen the reader hasn't seen.
   */
  crop?: "row" | "corner" | "none"
  /**
   * The page's pixels kept around the focused element, 48 by default; <Ui> keeps fewer around a tab bar, and a page sets
   * fewer, as `margin="12"`, where 48 would take in half of the next line. Two numbers keep different pixels across
   * and down, as `margin="110 0"`, for a corner crop that takes in more beside an element than above it, and a corner
   * crop's can be negative, as `margin="26 -42"`, to start inside the element, so the picture cuts through what
   * surrounds its subject rather than along an edge, which frames the subject and keeps the eye off the edge.
   */
  margin?: number
  /** The pixels kept above and below, where a page's margin gives two numbers. */
  marginY?: number
  /**
   * A corner crop's width and height in the page's pixels, as `size="680 260"`, where it would otherwise run to the
   * frame's edges, for a picture in a page's text rather than in a tile.
   */
  size?: { width: number; height: number }
  /** For a banner picture: sets the banner in more of the sky behind it, on its left and below, as it sits on a screen. */
  sky?: boolean

}

/**
 * A <Shot> tag's attributes, from the page or from its Markdown copy, which writes every value in double quotes and a
 * double quote inside one as `\"`. A page's value decodes `&apos;` and `&quot;` as MDX does, so a focus in single
 * quotes can name a label with an apostrophe, as `focus='button "Get Dual Input&apos;s profiles"'`. A bare attribute
 * such as `ring` is looked for outside the values, since alt text can hold the same word.
 */
export function shotFromTag(attributes: string): { shot: Shot; values: Record<string, string> } {
  const value = /(\w+)=(?:"((?:[^"\\]|\\.)*)"|'([^']*)')/g
  const decoded = (text: string) => text.replace(/&apos;/g, "'").replace(/&quot;/g, '"')
  const values = Object.fromEntries([...attributes.matchAll(value)].map(([, k, a, b]) => [k, a !== undefined ? a.replace(/\\(.)/g, "$1") : decoded(b!)]))
  const bare = new Set(attributes.replace(value, " ").match(/\w+/g))
  const [margin, marginY] = values.margin === undefined ? [] : values.margin.trim().split(/\s+/).map(Number)
  const [width, height] = values.size === undefined ? [] : values.size.trim().split(/\s+/).map(Number)
  const size = width === undefined || height === undefined ? undefined : { width, height }
  return { shot: { scene: values.scene, focus: values.focus, ring: bare.has("ring"), crop: values.crop as Shot["crop"], margin, marginY, size, sky: bare.has("sky") }, values }
}

/** A picture prepare.ts wrote for a <Shot>, at 1x and 2x, sized in the page's pixels. */
export interface ShotPicture {
  src: string
  src2x: string
  width: number
  height: number
  /** The picture's copy in the app's light theme, where the screenshots hold one, which the site shows in its light theme. */
  light?: { src: string; src2x: string }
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

export function parseFocus(focus: string): { role: string; label: string }[] {
  const one = /(\S+)\s+"([^"]*)"/g
  const found = [...focus.matchAll(one)].map(([, role, label]) => ({ role, label }))
  if (found.length === 0 || focus.replace(one, "").replace(/[\s,]/g, "") !== "") {
    throw new Error(`focus '${focus}' isn't a role and a quoted name, or several with commas between, as in focus='button "Host a session"'`)
  }
  return found
}

/** The key generated/shots.json files a <Shot>'s picture under. */
export function shotKey(shot: Shot): string {
  return `${shot.scene}|${shot.focus ?? ""}|${shot.ring ? "ring" : ""}|${shot.crop ?? ""}${shot.margin === undefined ? "" : `|${shot.margin}`}${shot.marginY === undefined ? "" : ` ${shot.marginY}`}${shot.size ? `|${shot.size.width}x${shot.size.height}` : ""}${shot.sky ? "|sky" : ""}`
}
