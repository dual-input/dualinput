// Writes what the site's build reads and git doesn't keep, before each `npm run build` and `npm run dev`:
//
// - generated/palette.css, Dual Input's colors from the palette under shadcn's names, which Fumadocs'
//   shadcn.css maps onto its own, so the docs and the apps share one palette
//   (record/decisions/049-docs-fumadocs-site-on-cloudflare.md): the apps' colors for the dark mode, and
//   the palette's light colors for the light one;
// - a picture for each <Shot> a page holds, the whole frame or a crop around one element, at 1x and 2x,
//   with generated/shots.json saying which picture each <Shot> shows.
//
//   node prepare.ts                 before a build
//   node prepare.ts --dev [args]    then runs `next dev` with args, writing the pictures again as pages change
import { spawn } from "node:child_process"
import crypto from "node:crypto"
import fs from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"

import sharp from "sharp"

import { colors, lightColors, lightWashes, washes } from "../packages/ui/palette/palette.ts"
import { DOCS, GENERATED, SCREENSHOTS, SHOTS_OUT } from "./lib/paths.ts"
import { layoutOf, parseFocus, shotFromTag, shotKey, type Shot, type ShotPicture } from "./lib/shots.ts"

fs.mkdirSync(GENERATED, { recursive: true })
writePalette()
const dev = process.argv.indexOf("--dev")
if (dev < 0) {
  await writeShots()
} else {
  // A page edited while the dev server runs can add a <Shot>, so the pictures are written again after each change to
  // docs/, and a mistake in one, such as a focus the scene lacks, is printed rather than stopping the server.
  const write = () => writeShots().catch((error: Error) => console.error(`prepare.ts: ${error.message}`))
  await write()
  let pending: NodeJS.Timeout | undefined
  fs.watch(DOCS, { recursive: true }, (_event, name) => {
    if (!name || !/\.mdx$|\.json$/.test(name)) return
    clearTimeout(pending)
    pending = setTimeout(write, 300)
  })
  const next = createRequire(import.meta.url).resolve("next/dist/bin/next")
  spawn(process.execPath, [next, "dev", ...process.argv.slice(dev + 1)], { stdio: "inherit" }).on("exit", (code) => process.exit(code ?? 0))
}

function writePalette(): void {
  const dark = { ...colors, border: washes.border, input: washes.input }
  const light = { ...lightColors, border: lightWashes.border, input: lightWashes.input }
  const block = (selector: string, palette: Record<string, string>) => {
    // Fumadocs' sidebar reads shadcn's sidebar variables, which the palette has no colors of its own for.
    const sidebar = {
      sidebar: palette.background,
      "sidebar-foreground": palette.foreground,
      "sidebar-border": palette.border,
      "sidebar-accent": palette.accent,
      "sidebar-accent-foreground": palette["accent-foreground"],
      "sidebar-ring": palette.ring,
      "sidebar-primary-foreground": palette["primary-foreground"],
    }
    const lines = Object.entries({ ...palette, ...sidebar }).map(([name, value]) => `  --${name}: ${value};`)
    return `${selector} {\n${lines.join("\n")}\n}\n`
  }
  fs.writeFileSync(
    path.join(GENERATED, "palette.css"),
    `/* Written by prepare.ts from src/packages/ui/palette/palette.ts. */\n${block(":root", light)}${block(".dark", dark)}`,
  )
}

/** Every <Shot> in the pages, written as a picture at 1x and 2x, the old pictures cleared first. */
async function writeShots(): Promise<void> {
  fs.rmSync(SHOTS_OUT, { recursive: true, force: true })
  fs.mkdirSync(SHOTS_OUT, { recursive: true })
  const manifest: Record<string, ShotPicture> = {}
  for (const { file, shot } of shotsInPages()) {
    const key = shotKey(shot)
    if (manifest[key]) continue
    try {
      manifest[key] = await writeShot(shot)
    } catch (error) {
      throw new Error(`${path.relative(DOCS, file)}: ${(error as Error).message}`)
    }
  }
  fs.writeFileSync(path.join(GENERATED, "shots.json"), `${JSON.stringify(manifest, null, 2)}\n`)
}

/** The <Shot> tags in every page, read with a pattern, since a page writes each attribute as a plain string. */
function shotsInPages(): { file: string; shot: Shot }[] {
  const found: { file: string; shot: Shot }[] = []
  for (const name of fs.readdirSync(DOCS, { recursive: true }) as string[]) {
    if (!name.endsWith(".mdx")) continue
    const file = path.join(DOCS, name)
    for (const [, attributes] of fs.readFileSync(file, "utf8").matchAll(/<Shot\b([^>]*?)\/>/g)) {
      const { shot } = shotFromTag(attributes)
      if (!shot.scene) throw new Error(`${name}: a <Shot> has no scene`)
      if (shot.crop && !shot.focus) throw new Error(`${name}: a <Shot> of ${shot.scene} has crop="${shot.crop}" but no focus`)
      if (shot.crop && shot.crop !== "row" && shot.crop !== "none") throw new Error(`${name}: a <Shot> of ${shot.scene} has crop="${shot.crop}", which isn't "row" or "none"`)
      found.push({ file, shot })
    }
  }
  return found
}

/**
 * Crops a screenshot around the element `focus` names, with a margin of 48px of the page around it, across the frame's
 * full width for crop="row", or keeps the whole frame, with no focus or crop="none", and writes it at the screenshot's
 * own 2x and at half that. A ring is
 * red, Tailwind's red-500, the color every reader knows from a circle drawn on a screenshot, and apart from the
 * palette's own sky, which would vanish around a primary button.
 */
async function writeShot(shot: Shot): Promise<ShotPicture> {
  const png = path.join(SCREENSHOTS, `${shot.scene}.png`)
  if (!fs.existsSync(png)) throw new Error(`no screenshot ${shot.scene}.png in docs/screenshots/`)
  const layout = layoutOf(shot.scene)
  let region = { left: 0, top: 0, width: layout.width, height: layout.height }
  let ring: { x: number; y: number; width: number; height: number } | null = null
  if (shot.focus) {
    const { role, label } = parseFocus(shot.focus)
    const element = layout.elements.find((e) => e.role === role && e.label === label)
    if (!element) {
      const labels = layout.elements.filter((e) => e.role === role).map((e) => `"${e.label}"`)
      throw new Error(`${shot.scene} shows no ${role} "${label}"; its ${role}s are ${labels.join(", ") || "none"}`)
    }
    if (shot.crop !== "none") {
      const margin = 48 * layout.scale
      const left = shot.crop === "row" ? 0 : Math.max(0, element.x - margin)
      const right = shot.crop === "row" ? layout.width : Math.min(layout.width, element.x + element.width + margin)
      const top = Math.max(0, element.y - margin)
      region = { left, top, width: right - left, height: Math.min(layout.height, element.y + element.height + margin) - top }
    }
    if (shot.ring) ring = { x: element.x - region.left, y: element.y - region.top, width: element.width, height: element.height }
  }
  let image = sharp(png).extract(region)
  if (ring) {
    const stroke = 3 * layout.scale
    const pad = 4 * layout.scale
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${region.width}" height="${region.height}"><rect x="${ring.x - pad}" y="${ring.y - pad}" width="${ring.width + 2 * pad}" height="${ring.height + 2 * pad}" rx="${6 * layout.scale}" fill="none" stroke="#ef4444" stroke-width="${stroke}"/></svg>`
    image = sharp(await image.png().toBuffer()).composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
  }
  const full = await image.png().toBuffer()
  const name = `${shot.scene.replace(/[^a-z0-9]+/gi, "-")}-${crypto.createHash("sha256").update(shotKey(shot)).digest("hex").slice(0, 8)}`
  fs.writeFileSync(path.join(SHOTS_OUT, `${name}@2x.png`), full)
  await sharp(full).resize(Math.round(region.width / layout.scale)).png().toFile(path.join(SHOTS_OUT, `${name}.png`))
  return {
    src: `/generated/shots/${name}.png`,
    src2x: `/generated/shots/${name}@2x.png`,
    width: Math.round(region.width / layout.scale),
    height: Math.round(region.height / layout.scale),
  }
}
