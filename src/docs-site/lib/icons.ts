// A section's meta.json and a page's `<Card>` name an icon from lucide-react, the set Fumadocs draws its own with, as
// `"icon": "Plane"` or `icon="Plane"`. Only the icons listed here reach the site, so a page or section with a new icon
// adds it here.
import { CircleOff, Cpu, FileCode, Monitor, Mountain, Package, Plane, RefreshCw, Tag, Users, type LucideIcon } from "lucide-react"

export const icons: Record<string, LucideIcon> = { CircleOff, Cpu, FileCode, Monitor, Mountain, Package, Plane, RefreshCw, Tag, Users }

/** The icon a page names, failing the build for one this file doesn't list, since the card would otherwise show none. */
export function iconOf(name: string): LucideIcon {
  const icon = icons[name]
  if (!icon) throw new Error(`No icon "${name}" in src/docs-site/lib/icons.ts: add it there`)
  return icon
}
