import type { ReactNode } from "react"

/**
 * A conversation with an AI tool that uses Dual Input's MCP server, drawn as a chat rather than a terminal, since the
 * server is for authors who'd rather talk to an agent than type commands, in the look of Claude's desktop app, taken
 * from screenshots of the user's (user, 2026-12-06): the author's message in a bubble, the agent's replies as plain
 * text, and the tools it used folded into a gray line between them. Its text is a real conversation's, trimmed and
 * lightly edited for a reader who wasn't there, with nothing personal in it. Its colors are dimmer than the app's, so
 * it shows what an agent can do without pulling the eye from the page's own text:
 *
 *   <Chat>
 *     <Said by="you">Press works, but holding doesn't work.</Said>
 *     <Did>Ran a command, used dualinput 2 times</Did>
 *     <Said by="claude">**Why the hold failed.** …</Said>
 *   </Chat>
 *
 * In a tile it's the picture, its messages centered from top to bottom and cut at both edges where they're taller than
 * the tile, as a screenshot's crop would cut them. `offset="5"` moves them that many pixels down, or up for a negative
 * number, since a conversation set dead center reads as placed rather than captured (user, 2026-12-06).
 */
export function Chat({ offset, children }: { offset?: string; children: ReactNode }) {
  return (
    <div className="not-prose flex flex-col justify-center overflow-hidden bg-[#1f1f1e] px-5 py-4 text-[13px] leading-[1.55] text-[#a8a6a0] [&_code]:rounded [&_code]:bg-black/40 [&_code]:px-1 [&_code]:py-px [&_code]:font-mono [&_code]:text-[11.5px] [&_code]:font-semibold [&_p]:my-0 [&_p+p]:mt-2 [&_strong]:font-semibold [&_strong]:text-[#cfcdc7]">
      <div className="flex flex-col gap-4" style={offset ? { transform: `translateY(${Number(offset)}px)` } : undefined}>
        {children}
      </div>
    </div>
  )
}

/** A message: the author's in a bubble on the right, the agent's as plain text. */
export function Said({ by, children }: { by: "you" | "claude"; children: ReactNode }) {
  if (by === "you") {
    return <div className="max-w-[85%] self-end rounded-2xl bg-[#2a2a28] px-3.5 py-2">{children}</div>
  }
  return <div>{children}</div>
}

/**
 * The tools the agent used between two messages, folded into one gray line, as the app shows them. The part in bold,
 * as `Ran a command, **used dualinput 2 times**`, shows lighter rather than bold, so the eye finds the use of Dual Input's
 * tools.
 */
export function Did({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-1 text-[#7f7e79] [&_strong]:!font-normal [&_strong]:!text-[#a8a7a1]">
      {children}
      <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
        <path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  )
}
