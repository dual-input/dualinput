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

  if (inline) {
    return <img src={picture.src} srcSet={`${picture.src} 1x, ${picture.src2x} 2x`} alt={alt} className="mx-0.5 !my-0 inline-block h-[1.6em] w-auto rounded-md align-middle" />
  }
  return (
    <figure className="my-6">
      <img
        // A wide picture shows larger than its 1x copy, which a 1x screen would pick and stretch, so it takes the 2x one.
        src={wide ? picture.src2x : picture.src}
        srcSet={wide ? undefined : `${picture.src} 1x, ${picture.src2x} 2x`}
        width={picture.width}
        height={picture.height}
        alt={alt}
        className={wide ? "h-auto w-full rounded-lg border" : "rounded-lg border"}
      />
      {caption ? <figcaption className="mt-2 text-sm text-fd-muted-foreground">{caption}</figcaption> : null}
    </figure>
  )
}
