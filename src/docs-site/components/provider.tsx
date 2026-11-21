"use client"
import { RootProvider } from "fumadocs-ui/provider/next"
import type { ReactNode } from "react"

import Search from "@/components/search"

// The docs follow the reader's system between their light and dark modes, with a switch in the sidebar.
export function Provider({ children }: { children: ReactNode }) {
  return (
    <RootProvider search={{ SearchDialog: Search }} theme={{ defaultTheme: "system", enableSystem: true }}>
      {children}
    </RootProvider>
  )
}
