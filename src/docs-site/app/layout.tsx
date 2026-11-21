import localFont from "next/font/local"
import type { ReactNode } from "react"

import { Provider } from "@/components/provider"

import "./global.css"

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
