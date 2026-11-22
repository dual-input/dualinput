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
  /** "row" crops the frame's full width around the focused element, and "none" keeps the whole frame for its ring. */
  crop?: "row" | "none"
  /** The page's pixels kept around the focused elements, as `margin="12"`, 48 by default. */
  margin?: string
  /** Fills the page's width, for a picture that opens a page, rather than showing at its own size. */
  wide?: boolean
  /** Sets a banner picture in more of the sky behind it, on its left and below. */
  sky?: boolean
  /** What the picture shows, in under 155 characters, for a reader who can't see it. */
  alt: string
  /** What to look at in it, under the picture. */
  caption?: string
}

/** A screenshot of our apps, which prepare.ts cropped and sized before the build. */
export function Shot({ scene, focus, ring, crop, margin, wide, sky, alt, caption }: Props) {
  const manifest = JSON.parse(fs.readFileSync(path.join(GENERATED, "shots.json"), "utf8")) as Record<string, ShotPicture>
  const picture = manifest[shotKey({ scene, focus, ring, crop, margin: margin === undefined ? undefined : Number(margin), sky })]
  if (!picture) throw new Error(`<Shot scene="${scene}"> has no picture: run \`npm run prepare-site\` in src/docs-site`)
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
