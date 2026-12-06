import fs from "node:fs"
import path from "node:path"

import { GENERATED } from "@/lib/paths"

/**
 * A picture from inside the sim, from docs/photos/, which the screenshot tool can't draw: `<Photo src="c172-panel.webp"
 * alt="…" />`. Each is cropped from a screenshot so it shows nothing personal and none of Developer Mode's overlays,
 * and stored at twice the size it shows at, as a screenshot's 2x picture is.
 */
export function Photo({ src, alt }: { src: string; alt: string }) {
  const sizes = JSON.parse(fs.readFileSync(path.join(GENERATED, "photos.json"), "utf8")) as Record<string, { width: number; height: number }>
  const size = sizes[src]
  if (!size) throw new Error(`<Photo src="${src}"> isn't in docs/photos/: run \`npm run prepare-site\` in src/docs-site`)
  return (
    <figure className="my-6">
      <img src={`/generated/photos/${src}`} srcSet={`/generated/photos/${src} 2x`} width={size.width} height={size.height} alt={alt} className="rounded-lg border" />
    </figure>
  )
}
