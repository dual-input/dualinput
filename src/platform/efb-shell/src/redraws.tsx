// Keeps an error in one tab's code to that tab, and draws the tab again. React takes a whole page off the screen for an
// error nothing catches, and nothing draws ours again until the sim restarts, so one bad measurement on the Session tab
// left a pilot in a flight with no Leave and no Take control (record/areas/interface/log.md, "The EFB app went black").

import { Button, Root } from "@dualinput/ui"
import { Component } from "react"
import type { ErrorInfo, ReactNode } from "react"

import type { PageError } from "../../../engines/messages/ts/clients/PageError.ts"
import type { CoreLink } from "../../../engines/page-client/src/core-link.ts"
import { FailureBox } from "./lost-service.tsx"
import { useViewSize } from "./view.ts"

/** The command that writes the error to the core's log, for a bug report. `PAGE_ERROR` in src/engines/messages/src/clients.rs names it too, so change both together. */
const PAGE_ERROR = "clients.page-error"

/** An error this soon after a redraw, in milliseconds, means redrawing doesn't help, so the next one waits for the pilot. */
const AGAIN_WITHIN = 10_000

/** How much of React's list of the components around the error goes to the log, in characters, which is the innermost few dozen. */
const WITHIN_MAX = 2_000

type Props = {
  link: CoreLink
  /** What the log calls the part, such as `session`. */
  part: string
  /** What the box says broke. */
  title: string
  /** What the box draws in, where the part that broke held the kit's root. */
  around?: (box: ReactNode) => ReactNode
  children: ReactNode
}

/** The error the part broke with, and whether it waits for the pilot to ask for a redraw. */
type State = { error: string | null; waits: boolean }

export class Redraws extends Component<Props, State> {
  state: State = { error: null, waits: false }
  private redrawnAt = -Infinity
  private timer = 0

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : String(error) }
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    const said: PageError = { part: this.props.part, error: error instanceof Error ? error.message : String(error), within: (info.componentStack ?? "").trim().slice(0, WITHIN_MAX) }
    void this.props.link.client.command(PAGE_ERROR, said).catch(() => {})
    if (performance.now() - this.redrawnAt < AGAIN_WITHIN) this.setState({ waits: true })
    // In a task of its own, since React counts a redraw from here toward the 50 in a row that it gives up at.
    else this.timer = window.setTimeout(this.redraw, 0)
  }

  componentWillUnmount(): void {
    window.clearTimeout(this.timer)
  }

  private readonly redraw = () => {
    this.redrawnAt = performance.now()
    this.setState({ error: null, waits: false })
  }

  render(): ReactNode {
    const { error, waits } = this.state
    if (error === null) return this.props.children
    if (!waits) return null
    const box = (
      <div className="flex flex-1 flex-col items-center justify-center px-12">
        {/* React's own errors go on with advice for developers after a semicolon. */}
        <FailureBox title={this.props.title} detail={error.split(";")[0]!}>
          <div className="mt-3 flex items-center justify-center">
            <Button variant="danger" onClick={this.redraw}>
              Reload
            </Button>
          </div>
        </FailureBox>
      </div>
    )
    return this.props.around ? this.props.around(box) : box
  }
}

/** The app's window with nothing in it but `children`, for an error in the window itself. */
export function BareWindow({ host, children }: { host: HTMLElement; children: ReactNode }) {
  const { width, height, scale } = useViewSize(host)
  return (
    <Root scale={scale} style={{ width, height, overflow: "hidden" }}>
      <div className="flex h-full flex-col bg-background">{children}</div>
    </Root>
  )
}
