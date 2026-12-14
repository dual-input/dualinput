import fs from "node:fs"
import path from "node:path"

import { GENERATED } from "@/lib/paths"
import { shotKey, type ShotPicture } from "@/lib/shots"

interface Props {
  /** The scene, as docs/screenshots/README.md lists it without its extension: "efb/preflight". */
  scene: string
  /** The elements to crop around, by role and name in the scene's layout file: `button "Host a session"`, or several with commas between. */
  focus?: string
  /** Draws a ring around the focused element. */
  ring?: boolean
  /**
   * "row" crops the frame's full width around the focused element, "corner" from its top-left corner to the frame's
   * edges, for a tile, and "none" keeps the whole frame for its ring.
   */
  crop?: "row" | "corner" | "none"
  /** The page's pixels kept around the focused elements, as `margin="12"`, 48 by default, or across and down, as `margin="110 0"`. */
  margin?: string
  /** Fills the page's width, for a picture that opens a page, rather than showing at its own size. */
  wide?: boolean
  /** Sets a banner picture in more of the sky behind it, on its left and below. */
  sky?: boolean
  /** A corner crop's width and height in the page's pixels, as `size="680 260"`, rather than to the frame's edges. */
  size?: string
  /** Sets a button's picture in a sentence, at the height of a line, where its alt text is the button's name. */
  inline?: boolean

  /** What the picture shows, in under 155 characters, for a reader who can't see it. */
  alt: string
  /** What to look at in it, under the picture. */
  caption?: string
}

/** A screenshot of our apps, which prepare.ts cropped and sized before the build. */
export function Shot({ scene, focus, ring, crop, margin, size, wide, sky, inline, alt, caption }: Props) {
  const manifest = JSON.parse(fs.readFileSync(path.join(GENERATED, "shots.json"), "utf8")) as Record<string, ShotPicture>
  const [across, down] = margin === undefined ? [] : margin.trim().split(/\s+/).map(Number)
  const [width, height] = size === undefined ? [] : size.trim().split(/\s+/).map(Number)
  const picture = manifest[shotKey({ scene, focus, ring, crop, margin: across, marginY: down, size: width === undefined || height === undefined ? undefined : { width, height }, sky })]
  if (!picture) throw new Error(`<Shot scene="${scene}"> has no picture: run \`npm run prepare-site\` in src/docs-site`)

  // A picture with a light copy shows each in the site's theme of the same name, the dark one only while the page is dark.
  // Tailwind writes only the classes it finds spelled out here, so each theme's display is written whole: a figure's
  // picture a block, as Tailwind's base styles make every image, and an inline one an inline block.
  const themes = (look: string, display: "block" | "inline-block") =>
    picture.light
      ? [
          { files: picture.light, className: `${look} ${display === "block" ? "block dark:hidden" : "inline-block dark:hidden"}` },
          { files: picture, className: `${look} ${display === "block" ? "hidden dark:block" : "hidden dark:inline-block"}` },
        ]
      : [{ files: picture, className: `${look} ${display}` }]

  if (inline) {
    return themes("mx-0.5 !my-0 h-[1.6em] w-auto rounded-md align-middle", "inline-block").map(({ files, className }) => (
      <img key={className} src={files.src} srcSet={`${files.src} 1x, ${files.src2x} 2x`} alt={alt} className={className} />
    ))
  }
  return (
    <figure className="my-6">
      {themes(wide ? "h-auto w-full rounded-lg border" : "rounded-lg border", "block").map(({ files, className }) => (
        <img
          key={className}
          // A wide picture shows larger than its 1x copy, which a 1x screen would pick and stretch, so it takes the 2x one.
          src={wide ? files.src2x : files.src}
          srcSet={wide ? undefined : `${files.src} 1x, ${files.src2x} 2x`}
          width={picture.width}
          height={picture.height}
          alt={alt}
          className={className}
        />
      ))}
      {caption ? <figcaption className="mt-2 text-sm text-fd-muted-foreground">{caption}</figcaption> : null}
    </figure>
  )
}
