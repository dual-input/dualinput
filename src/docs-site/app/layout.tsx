import fs from "node:fs"
import path from "node:path"

import type { Metadata, Viewport } from "next"
import localFont from "next/font/local"
import type { ReactNode } from "react"

import { Provider } from "@/components/provider"
import { GENERATED } from "@/lib/paths"
import { siteImages, siteUrl } from "@/lib/site"

import "./global.css"

/** Every page's addresses in full from the site's own, and the app's icon as the favicon; each page adds its own tags. */
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  icons: { icon: siteImages.favicon, apple: siteImages.icon.url },
}

/**
 * The apps' sky blue, which Discord draws down the left edge of a link's preview, and some phones' browsers tint their
 * bar with. prepare.ts writes it from the palette, whose module brings the kit's Tailwind 3 plugin the site doesn't load,
 * and it's read as each page renders, since `npm run dev` would keep a failed read from before prepare.ts first wrote it.
 */
export function generateViewport(): Viewport {
  const { themeColor } = JSON.parse(fs.readFileSync(path.join(GENERATED, "site.json"), "utf8")) as { themeColor: string }
  return { themeColor }
}

// Geist is the apps' typeface, and the kit keeps its files, so the site serves the same ones.
const geist = localFont({
  src: [
    { path: "../../packages/ui/fonts/Geist-Regular.ttf", weight: "400" },
    { path: "../../packages/ui/fonts/Geist-Medium.ttf", weight: "500" },
    { path: "../../packages/ui/fonts/Geist-SemiBold.ttf", weight: "600" },
  ],
  variable: "--font-geist",
})
const geistMono = localFont({
  src: [
    { path: "../../packages/ui/fonts/GeistMono-Regular.ttf", weight: "400" },
    { path: "../../packages/ui/fonts/GeistMono-Medium.ttf", weight: "500" },
  ],
  variable: "--font-geist-mono",
})

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <body className="flex min-h-screen flex-col">
        <Provider>{children}</Provider>
      </body>
    </html>
  )
}
