// The MCP server's island, under the recorder's: Set up copies the MCP server's programs into `mcp\` in Dual Input's
// data folder, and from then on the island copies what an author pastes into their AI tool, a command for Claude Code or
// a JSON block for another tool, each running the launcher by its full path (record/areas/profiles/08-the-mcp-server.md,
// "The island").

import { Button, cx, Link } from "@dualinput/ui"
import { Bot, Check, Copy } from "lucide-react"
import { useEffect, useId, useState } from "react"
import type { ReactNode } from "react"

import { GAP, ISLAND } from "./island.ts"
import type { McpView, PanelHost } from "./view.ts"

/** How long a copy button shows its check. */
const COPIED_MS = 2_000

export function Mcp({ mcp, host }: { mcp: McpView; host: PanelHost }) {
  const title = useId()
  return (
    <section aria-labelledby={title} className={cx("shrink-0 px-4 py-3", GAP, ISLAND)}>
      {/* The island's name, in the type of a tool island's title. */}
      <p id={title} className="flex items-center whitespace-nowrap text-[10px] font-semibold uppercase leading-4 tracking-widest text-muted-foreground [&>svg]:mr-2 [&>svg]:size-3">
        <Bot />
        MCP server
      </p>
      {mcp.kind === "not-set-up" && (
        <div className="mt-2 flex items-center">
          <p className="mr-3 min-w-0 flex-1 text-xs leading-4 text-muted-foreground">Hook your AI agent up to Dual Input's dev tools.</p>
          <Button size="xs" variant="secondary" className="shrink-0" onClick={host.setUpMcp}>
            Set up
          </Button>
        </div>
      )}
      {mcp.kind === "set-up" && (
        <div className="-mb-1.5 mt-2 flex flex-wrap">
          <CopyButton text={claudeCode(mcp.launcher)} copy={host.copy}>
            Claude Code
          </CopyButton>
          <CopyButton text={json(mcp.launcher)} copy={host.copy}>
            JSON
          </CopyButton>
        </div>
      )}
      {mcp.kind === "failed" && (
        <p className="mt-2 break-words text-xs leading-4 text-warning">
          Couldn't set it up. {breakable(mcp.why)} <Link onClick={() => host.setUpMcp()}>Try again</Link>
        </p>
      )}
    </section>
  )
}

/**
 * Claude Code's command, at the user's scope, so it works in every folder the author opens Claude Code in, since the
 * server finds each profile's workspace from its file's path. The quotes keep a path with a space in it whole.
 */
export function claudeCode(launcher: string): string {
  return `claude mcp add --scope user dualinput -- "${launcher}"`
}

/** The `mcpServers` block, as Claude Code's `.mcp.json` takes it; another AI tool may name its key differently. */
export function json(launcher: string): string {
  return JSON.stringify({ mcpServers: { dualinput: { command: launcher } } }, null, 2)
}

/** `text` with a place to break after each backslash, since the reason names a file or folder, a path with no spaces in it. */
function breakable(text: string): ReactNode[] {
  return text.split("\\").flatMap((part, at) => (at === 0 ? [part] : ["\\", <wbr key={at} />, part]))
}

/** A button that copies `text`, and shows a check for a moment after, keeping its words, so it doesn't change width. */
function CopyButton({ text, copy, children }: { text: string; copy: (text: string) => void; children: ReactNode }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), COPIED_MS)
    return () => window.clearTimeout(timer)
  }, [copied])
  return (
    <Button
      size="xs"
      variant="secondary"
      className="mb-1.5 mr-1.5"
      onClick={() => {
        copy(text)
        setCopied(true)
      }}
    >
      {copied ? <Check className="text-success" /> : <Copy />}
      <span>{children}</span>
    </Button>
  )
}
