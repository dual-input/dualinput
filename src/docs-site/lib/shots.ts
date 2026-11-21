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
  return `${shot.scene}|${shot.focus ?? ""}|${shot.ring ? "ring" : ""}`
}
