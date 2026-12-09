import fs from "node:fs"
import path from "node:path"

import { GENERATED } from "@/lib/paths"

/**
 * A picture from inside the sim, from docs/photos/, which the screenshot tool can't draw: `<Photo src="c172-panel.webp"
 * alt="…" />`. Each is cropped from a screenshot so it shows nothing personal and none of Developer Mode's overlays,
 * and stored at twice the size it shows at, as a screenshot's 2x picture is.
 *
 * The one file is offered by its width, with `sizes` giving the width it shows at, so the browser always draws it at
 * half its pixels. Offered as `src` and as a `2x` candidate, it was also a 1x candidate, and where a tile's CSS sets a
 * picture to its own size, a browser that picked the 1x one, as it did on some loads and not after a reload, drew the
 * photo at twice its size.
 */
export function Photo({ src, alt }: { src: string; alt: string }) {
  const sizes = JSON.parse(fs.readFileSync(path.join(GENERATED, "photos.json"), "utf8")) as Record<string, { width: number; height: number }>
  const size = sizes[src]
  if (!size) throw new Error(`<Photo src="${src}"> isn't in docs/photos/: run \`npm run prepare-site\` in src/docs-site`)
  return (
    <figure className="my-6">
      <img
        src={`/generated/photos/${src}`}
        srcSet={`/generated/photos/${src} ${size.width * 2}w`}
        sizes={`${size.width}px`}
        width={size.width}
        height={size.height}
        alt={alt}
        className="rounded-lg border"
      />
    </figure>
  )
}
