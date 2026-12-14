// Writes what the site's build reads and git doesn't keep, before each `npm run build` and `npm run dev`:
//
// - generated/palette.css, Dual Input's colors from the palette under shadcn's names, which Fumadocs'
//   shadcn.css maps onto its own, so the docs and the apps share one palette
//   (record/decisions/049-docs-fumadocs-site-on-cloudflare.md): the apps' colors for the dark mode, and
//   the palette's light colors for the light one;
// - a picture for each <Shot> a page holds, the whole frame or a crop around one element, at 1x and 2x,
//   with generated/shots.json saying which picture each <Shot> shows;
// - for each place in docs/ui.yaml, its picture and its icon, which <Ui> shows, in generated/ui.json;
// - generated/site.json, the theme color link previews draw, and the site's favicon, the app's icon as a square
//   picture for link previews, and the home page's share picture, in
//   public/generated/, copied or drawn from what tools/icons.ts and tools/screenshots.ts keep, so the site keeps no
//   copy of its own;
// - generated/aircraft.json, each published profile's aircraft, from the profiles' site, which <SupportedAircraft>
//   lists.
//
//   node prepare.ts                 before a build
//   node prepare.ts --dev [args]    then runs `next dev` with args, writing the pictures again as pages change
import { spawn } from "node:child_process"
import crypto from "node:crypto"
import fs from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"

import { icons } from "lucide-react"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import sharp from "sharp"

import { colors, lightColors, lightWashes, washes } from "../packages/ui/palette/palette.ts"
import { GLYPH, ICON, placeGlyph } from "../packages/ui/src/glyph.ts"
import { writeSupportedAircraft } from "./lib/aircraft.ts"
import { APP_ICON, DOCS, GENERATED, PHOTOS, PHOTOS_OUT, PUBLIC_OUT, SCREENSHOTS, SHOTS_OUT } from "./lib/paths.ts"
import { layoutOf, parseFocus, shotFromTag, shotKey, type Shot, type ShotPicture } from "./lib/shots.ts"
import { altOf, pictureOf, tabIcons, uiEntries, type UiPlace } from "./lib/ui.ts"

fs.mkdirSync(GENERATED, { recursive: true })
writePalette()
await writeSiteImages()
await writeSupportedAircraft()
await writePhotos()
const dev = process.argv.indexOf("--dev")
if (dev < 0) {
  await writeShots()
} else {
  // A page edited while the dev server runs can add a <Shot>, and a screenshot retaken can change only its picture,
  // leaving its layout file as it was, so the pictures are written again after each change to docs/, and a mistake in
  // one, such as a focus the scene lacks, is printed rather than stopping the server.
  const write = () => writeShots().catch((error: Error) => console.error(`prepare.ts: ${error.message}`))
  await write()
  let pending: NodeJS.Timeout | undefined
  fs.watch(DOCS, { recursive: true }, (_event, name) => {
    if (!name || !/\.mdx$|\.json$|\.yaml$|\.png$/.test(name)) return
    clearTimeout(pending)
    pending = setTimeout(write, 300)
  })
  const next = createRequire(import.meta.url).resolve("next/dist/bin/next")
  spawn(process.execPath, [next, "dev", ...process.argv.slice(dev + 1)], { stdio: "inherit" }).on("exit", (code) => process.exit(code ?? 0))
}

/**
 * The theme color app/layout.tsx gives every page, the apps' sky blue, in generated/site.json, and the pictures
 * lib/site.ts's `siteImages` names: the app's own icon file as the favicon, the repository's social preview
 * as the home page's share picture, and the app's icon drawn square from the glyph at 512px, since a site that shows it
 * small, such as Discord beside a link, rounds its corners itself, as GitHub and Discord round our avatar.
 */
async function writeSiteImages(): Promise<void> {
  fs.writeFileSync(path.join(GENERATED, "site.json"), `${JSON.stringify({ themeColor: colors.primary })}\n`)
  fs.mkdirSync(PUBLIC_OUT, { recursive: true })
  fs.copyFileSync(APP_ICON, path.join(PUBLIC_OUT, "favicon.ico"))
  fs.copyFileSync(path.join(SCREENSHOTS, "social-preview.png"), path.join(PUBLIC_OUT, "social-preview.png"))
  const { scale, offset } = placeGlyph(ICON.side, ICON.share)
  const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ICON.side} ${ICON.side}">
  <rect width="${ICON.side}" height="${ICON.side}" fill="${colors.background}"/>
  <path d="${GLYPH}" transform="translate(${offset} ${offset}) scale(${scale})" fill="none" stroke="${colors.primary}" stroke-width="${ICON.stroke}" stroke-linecap="round"/>
</svg>`
  await sharp(Buffer.from(icon)).resize(512, 512).png().toFile(path.join(PUBLIC_OUT, "icon.png"))
}

/**
 * Copies each picture from the sim in docs/photos/ to the site, and writes generated/photos.json with the size each
 * shows at, half its own, since each is stored at twice that size for a screen that has twice the pixels.
 */
async function writePhotos(): Promise<void> {
  fs.mkdirSync(PHOTOS_OUT, { recursive: true })
  const sizes: Record<string, { width: number; height: number }> = {}
  for (const name of fs.existsSync(PHOTOS) ? fs.readdirSync(PHOTOS) : []) {
    const { width, height } = await sharp(path.join(PHOTOS, name)).metadata()
    sizes[name] = { width: Math.round(width! / 2), height: Math.round(height! / 2) }
    fs.copyFileSync(path.join(PHOTOS, name), path.join(PHOTOS_OUT, name))
  }
  fs.writeFileSync(path.join(GENERATED, "photos.json"), `${JSON.stringify(sizes, null, 2)}\n`)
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
  await writeUi()
}

/**
 * Each place in docs/ui.yaml, with its picture and, for a tab, the icon the app gives it, written as SVG markup here so
 * the site never bundles lucide-react's thousands of icons to show five. A tab the app no longer lists, or a place its
 * scene no longer shows, fails here, as a <Shot> does.
 */
async function writeUi(): Promise<void> {
  const tabs = tabIcons()
  const places: Record<string, UiPlace> = {}
  for (const place of uiEntries()) {
    let icon: string | undefined
    if (place.tab) {
      const name = tabs.get(place.label)
      if (!name) throw new Error(`docs/ui.yaml: the EFB app has no tab "${place.label}"; its tabs are ${[...tabs.keys()].join(", ")}`)
      const component = icons[name as keyof typeof icons]
      if (!component) throw new Error(`docs/ui.yaml: lucide-react has no icon ${name}, which the tab "${place.label}" shows`)
      icon = renderToStaticMarkup(createElement(component, { size: "1em", "aria-hidden": true }))
    }
    try {
      places[place.name] = { icon, picture: await writeShot(pictureOf(place)), alt: altOf(place) }
    } catch (error) {
      throw new Error(`docs/ui.yaml, ${place.name}: ${(error as Error).message}`)
    }
  }
  fs.writeFileSync(path.join(GENERATED, "ui.json"), `${JSON.stringify(places, null, 2)}\n`)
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
      if (shot.crop && shot.crop !== "row" && shot.crop !== "corner" && shot.crop !== "none") throw new Error(`${name}: a <Shot> of ${shot.scene} has crop="${shot.crop}", which isn't "row", "corner", or "none"`)
      // A corner crop can start inside its element, as a negative margin, to cut through what surrounds a tile's subject.
      const least = shot.crop === "corner" ? -Infinity : 0
      if ([shot.margin, shot.marginY].some((one) => one !== undefined && !(one >= least))) throw new Error(`${name}: a <Shot> of ${shot.scene} has a margin that isn't one or two numbers of pixels`)
      found.push({ file, shot })
    }
  }
  return found
}

/**
 * Crops a screenshot around the elements `focus` names, with a margin of 48px of the page around it, across the frame's
 * full width for crop="row", from its top-left corner to the frame's edges, or to a size, for crop="corner", or keeps the whole frame,
 * with no focus or crop="none", and writes it at the screenshot's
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
    const boxes = parseFocus(shot.focus).map(({ role, label }) => {
      const found = layout.elements.find((e) => e.role === role && e.label === label)
      if (!found) {
        const labels = layout.elements.filter((e) => e.role === role).map((e) => `"${e.label}"`)
        throw new Error(`${shot.scene} shows no ${role} "${label}"; its ${role}s are ${labels.join(", ") || "none"}`)
      }
      return found
    })
    // Several focused elements are cropped and ringed as the one box that holds them all.
    const x = Math.min(...boxes.map((b) => b.x))
    const y = Math.min(...boxes.map((b) => b.y))
    const element = { x, y, width: Math.max(...boxes.map((b) => b.x + b.width)) - x, height: Math.max(...boxes.map((b) => b.y + b.height)) - y }
    if (shot.crop !== "none") {
      const margin = (shot.margin ?? 48) * layout.scale
      const marginY = (shot.marginY ?? shot.margin ?? 48) * layout.scale
      const left = shot.crop === "row" ? 0 : Math.max(0, element.x - margin)
      const top = Math.max(0, element.y - marginY)
      const size = shot.crop === "corner" ? shot.size : undefined
      const right = size ? Math.min(layout.width, left + size.width * layout.scale) : shot.crop === "row" || shot.crop === "corner" ? layout.width : Math.min(layout.width, element.x + element.width + margin)
      const bottom = size ? Math.min(layout.height, top + size.height * layout.scale) : shot.crop === "corner" ? layout.height : Math.min(layout.height, element.y + element.height + marginY)
      region = { left, top, width: right - left, height: bottom - top }
    }
    if (shot.ring) ring = { x: element.x - region.left, y: element.y - region.top, width: element.width, height: element.height }
  }
  // A banner picture with `sky` sits in more of the sky behind it, as the banner sits at the top right of a pilot's
  // screen: the crop runs half its height further down the frame, and half its width of sky goes on its left, copied
  // from the frame's left edge, since the backdrop's gradient is the same color all along each row.
  const skyLeft = shot.sky ? Math.round(region.width / 2) : 0
  if (shot.sky) region.height = Math.min(layout.height - region.top, Math.round(region.height * 1.5))
  const width = region.width + skyLeft
  const height = region.height
  const name = `${shot.scene.replace(/[^a-z0-9]+/gi, "-")}-${crypto.createHash("sha256").update(shotKey(shot)).digest("hex").slice(0, 8)}`
  /** Crops `file` as above and writes it at 2x and 1x under the picture's name and `suffix`, giving the two addresses. */
  const written = async (file: string, suffix: string): Promise<{ src: string; src2x: string }> => {
    let image = sharp(file).extract(region)
    if (ring) {
      const stroke = 3 * layout.scale
      const pad = 4 * layout.scale
      // An element at the frame's edge, such as the first tab, would have its ring cut off there, so the ring stays a
      // stroke's width inside the picture.
      const inside = stroke / 2
      const left = Math.max(inside, ring.x - pad)
      const top = Math.max(inside, ring.y - pad)
      const right = Math.min(region.width - inside, ring.x + ring.width + pad)
      const bottom = Math.min(region.height - inside, ring.y + ring.height + pad)
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${region.width}" height="${region.height}"><rect x="${left}" y="${top}" width="${right - left}" height="${bottom - top}" rx="${6 * layout.scale}" fill="none" stroke="#ef4444" stroke-width="${stroke}"/></svg>`
      image = sharp(await image.png().toBuffer()).composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
    }
    if (skyLeft) image = sharp(await image.png().toBuffer()).extend({ left: skyLeft, extendWith: "copy" })
    const full = await image.png().toBuffer()
    fs.writeFileSync(path.join(SHOTS_OUT, `${name}${suffix}@2x.png`), full)
    await sharp(full).resize(Math.round(width / layout.scale)).png().toFile(path.join(SHOTS_OUT, `${name}${suffix}.png`))
    return { src: `/generated/shots/${name}${suffix}.png`, src2x: `/generated/shots/${name}${suffix}@2x.png` }
  }
  // A scene drawn in a light theme too has a light copy beside it, as tools/screenshots.ts takes one for a scene a page
  // shows, and the same crop fits it only while both were taken of the same window. A run stopped between a scene's two
  // pictures, after its window changed, leaves them apart, and the crop would then take the wrong part of the light one.
  const lightPng = path.join(SCREENSHOTS, `${shot.scene}.light.png`)
  if (fs.existsSync(lightPng)) {
    const light = layoutOf(`${shot.scene}.light`)
    if (light.width !== layout.width || light.height !== layout.height) {
      throw new Error(`${shot.scene}'s light copy is ${light.width}x${light.height} and its picture ${layout.width}x${layout.height}: run \`node tools/screenshots.ts ${shot.scene.replace("/", " ")}\` to take both again`)
    }
  }
  return {
    ...(await written(png, "")),
    ...(fs.existsSync(lightPng) ? { light: await written(lightPng, ".light") } : {}),
    width: Math.round(width / layout.scale),
    height: Math.round(height / layout.scale),
  }
}
