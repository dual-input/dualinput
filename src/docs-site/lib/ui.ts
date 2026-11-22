// The places in our apps that a page names with <Ui>, from docs/ui.yaml, such as the EFB app's Session tab. The app's
// tabs show an icon and no words, so a page that names a tab shows its icon too, and a picture of it in place on hover,
// for the reader who can't find it (record/areas/docs/decisions.md, "A place in our apps shows its icon").
import fs from "node:fs"
import path from "node:path"

import { parse } from "yaml"
import { z } from "zod"

import { EFB_TABS, UI } from "./paths.ts"
import type { Shot, ShotPicture } from "./shots.ts"

const entry = z.object({
  name: z.string().min(1),
  also: z.array(z.string()).default([]),
  label: z.string().min(1),
  tab: z.boolean().default(false),
  scene: z.string().min(1),
  focus: z.string().optional(),
  crop: z.enum(["row", "none"]).optional(),
  ring: z.boolean().default(false),
  note: z.string().optional(),
})

export type UiEntry = z.infer<typeof entry>

/** What prepare.ts writes for each place into generated/ui.json: its icon as SVG markup, if it has one, and its picture. */
export interface UiPlace {
  icon?: string
  picture: ShotPicture
  alt: string
}

/** Read again on each call, so an entry edited while `npm run dev` runs shows on the next load. */
export function uiEntries(): UiEntry[] {
  return z.array(entry).parse(parse(fs.readFileSync(UI, "utf8")))
}

/** The place a page's <Ui> names, by its name or one of its other forms, ignoring case. */
export function lookUpUi(words: string): UiEntry {
  const wanted = words.trim().toLowerCase()
  const found = uiEntries().find((e) => [e.name, ...e.also].some((w) => w.toLowerCase() === wanted))
  if (!found) throw new Error(`<Ui>${words}</Ui> names no place in docs/ui.yaml: add it there`)
  return found
}

/**
 * The picture a place shows: a tab's is the tab bar across the frame, with the tab ringed, and none of the page above
 * it, since what a scene shows there has nothing to do with the tab.
 */
export function pictureOf(place: UiEntry): Shot {
  if (place.tab) return { scene: place.scene, focus: `button "${place.label}"`, crop: "row", ring: true, margin: 0 }
  return { scene: place.scene, focus: place.focus, crop: place.crop, ring: place.ring }
}

/** A page's words for a place, split around the app's label in them, which the page sets in bold: "**Session** tab". */
export function splitAtLabel(words: string, label: string): { before: string; label: string; after: string } | undefined {
  const at = words.toLowerCase().indexOf(label.toLowerCase())
  if (at < 0) return undefined
  return { before: words.slice(0, at), label: words.slice(at, at + label.length), after: words.slice(at + label.length) }
}

/** What a reader who can't see the picture gets instead. */
export function altOf(place: UiEntry): string {
  return place.tab ? `The EFB app's tabs, with the ${place.name} ringed.` : `${place.name}, ringed.`
}

/**
 * The lucide-react icon the EFB app gives each tab, by the tab's label, read from the app's source: the shell's
 * `{ id: "session", icon: Users, label: "Session", … }` and each feature's `tab: { icon: Plane, label: "Traffic", … }`.
 * Reading the app's own list, rather than naming each icon again in docs/ui.yaml, keeps a page's icon the one the app
 * shows when a tab's icon changes.
 */
export function tabIcons(): Map<string, string> {
  const icons = new Map<string, string>()
  for (const folder of EFB_TABS) {
    for (const name of fs.readdirSync(folder, { recursive: true }) as string[]) {
      if (!name.endsWith(".tsx")) continue
      const source = fs.readFileSync(path.join(folder, name), "utf8")
      const lucide = new Map<string, string>()
      for (const [, list] of source.matchAll(/import\s*\{([^}]*)\}\s*from\s*"lucide-react"/g)) {
        for (const part of list.split(",")) {
          const [imported, local] = part.trim().split(/\s+as\s+/)
          if (imported) lucide.set(local ?? imported, imported)
        }
      }
      for (const [, local, label] of source.matchAll(/icon:\s*(\w+),\s*label:\s*"([^"]+)"/g)) {
        const icon = lucide.get(local)
        if (!icon) throw new Error(`${name}: the tab "${label}" has the icon ${local}, which isn't imported from lucide-react`)
        icons.set(label, icon)
      }
    }
  }
  return icons
}
