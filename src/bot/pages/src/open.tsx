// The page a submission card's "Open in VS Code" opens. Discord won't link `vscode://` from a bot's message, so the
// button links here, and the page hands the browser that link (record/areas/profiles/09-getting-and-submitting.md, "What
// Submit does"). Its words and layout are a draft the user settles by eye, through `node tools/dev.ts bot`.

import { Button, Link } from "@dualinput/ui"
import { Check, CircleX, Plane, Puzzle, TriangleAlert } from "lucide-react"

import { Heading, Outcome } from "./frame.tsx"

/** The docs' pages for profile authors, which say how to set up VS Code with Dual Input's profile extension. */
const SET_UP = "https://docs.dualinput.app/profile-authors"

/** What the page shows of a submission, as its post and card name it: a profile's name and maker, or a module's name. */
export type Submission = { name: string; maker?: string; submitter: string; adds?: boolean; description: string }

/**
 * Where the opening stands. `opening` has handed the browser the submission's link. A card shows "Open in VS Code" only
 * while its submission waits, so `live`, `withdrawn`, and `closed` are for a page opened from an older tab or a copied
 * link, after the submission moved on.
 */
export type OpenStep = { at: "opening"; submission: Submission } | { at: "live" } | { at: "withdrawn" } | { at: "closed" } | { at: "error" }

/** What the page's buttons do, which the page's entry wires to the browser and the bench to its stand-ins. */
export type OpenActions = { open: () => void; post: () => void }

export function OpenPage({ step, actions }: { step: OpenStep; actions: OpenActions }) {
  const post = (
    <Button variant="outline" className="mt-4" onClick={actions.post}>
      Open on Discord
    </Button>
  )
  switch (step.at) {
    case "opening":
      return (
        <>
          <Heading title="Opening VS Code…">If your browser asks, let it open VS Code.</Heading>
          <Shown submission={step.submission} />
          <Button className="mt-4" onClick={actions.open}>
            Open in VS Code
          </Button>
          <p className="mt-4 text-xs text-muted-foreground">
            Needs VS Code with Dual Input's profile extension.{" "}
            <Link href={SET_UP} target="_blank" rel="noreferrer">
              Set it up
            </Link>
          </p>
        </>
      )
    case "live":
      return (
        <>
          <Outcome tone="live" icon={<Check />} title="This submission is live">
            It's part of the profiles now, so there's nothing to open. VS Code gets it the next time you switch to it.
          </Outcome>
          {post}
        </>
      )
    case "withdrawn":
      return (
        <>
          <Outcome tone="ended" icon={<CircleX />} title="This submission was withdrawn">
            Its submitter withdrew it, so there's nothing to open.
          </Outcome>
          {post}
        </>
      )
    case "closed":
      return (
        <>
          <Outcome tone="ended" icon={<CircleX />} title="This submission was closed">
            A reviewer closed it, so there's nothing to open.
          </Outcome>
          {post}
        </>
      )
    case "error":
      return (
        <Outcome tone="failed" icon={<TriangleAlert />} title="We couldn't open this submission">
          Something failed on Dual Input's side. Wait a minute, then click Open in VS Code on its card again.
        </Outcome>
      )
  }
}

/**
 * The submission, so the author knows which one is opening: what it's for, as the post names it, and who sent it, with
 * its submitter's words under them, quieter, since the card in Discord is where they're read.
 */
function Shown({ submission }: { submission: Submission }) {
  return (
    <div className="mt-4 rounded-2xl border border-border p-3">
      <div className="flex items-center">
        <span className="mr-3 flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground [&_svg]:size-5">
          {submission.maker ? <Plane /> : <Puzzle />}
        </span>
        <div className="min-w-0">
          <p className="truncate font-medium">{submission.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {submission.maker ?? "Module"} · {submission.adds ? (submission.maker ? "New profile" : "New module") : "New submission"} by {submission.submitter}
          </p>
        </div>
      </div>
      <p className="mt-3 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">{submission.description}</p>
    </div>
  )
}
