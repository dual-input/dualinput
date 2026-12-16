// The page Discord's sign-in returns to at an author's first Submit, where they pick the name their profiles credit them
// by. It comes filled in with their Discord username, so most authors click Continue
// (record/areas/profiles/09-getting-and-submitting.md, "Linking Discord"). Its words and layout are a draft the user
// settles by eye, through `node tools/dev.ts bot`.

import { useState } from "react"

import { Button, Input, Spinner } from "@dualinput/ui"
import type { Hand } from "@dualinput/signature"
import { CircleX, TriangleAlert } from "lucide-react"

import { displayName, NAME_LENGTH, nameKey } from "../../src/names.ts"
import type { NameStep } from "../../src/page-data.ts"
import { Heading, Outcome } from "./frame.tsx"
import { MakeSignature } from "./signature.tsx"

/** What the page's buttons do, which the page's entry wires to the bot and the bench to its stand-ins. */
export type NameActions = { pick: (name: string) => void; sign: (hand: Hand) => void; join: () => void; recheck: () => void; open: () => void }

export function NamePage({ step, actions }: { step: NameStep; actions: NameActions }) {
  switch (step.at) {
    case "pick":
      return <Pick key={step.name} step={step} pick={actions.pick} />
    case "sign":
      return <MakeSignature name={step.name} from={step.hand} linking saving={step.saving} save={actions.sign} />
    case "join":
      return (
        <>
          <Heading title="Join Dual Input's Discord">Submissions are discussed in Dual Input's Discord server. Join it, then click Continue.</Heading>
          <div className="mt-4 flex">
            <Button onClick={actions.join}>Join the server</Button>
            <Button variant="outline" className="ml-2" onClick={actions.recheck}>
              Continue
            </Button>
          </div>
        </>
      )
    case "done":
      return (
        <>
          <Heading title="Finish in VS Code">If your browser asks, let it open VS Code, then click Open when VS Code asks too. Then you can close this tab.</Heading>
          <Button variant="outline" className="mt-4" onClick={actions.open}>
            Open VS Code
          </Button>
        </>
      )
    case "canceled":
      return (
        <Outcome tone="ended" icon={<CircleX />} title="Sign-in canceled">
          Your Discord account wasn't linked, so you can't submit yet. To try again, click Submit in VS Code.
        </Outcome>
      )
    case "error":
      return (
        <Outcome tone="failed" icon={<TriangleAlert />} title="We couldn't link your Discord account">
          Something failed on Dual Input's side. Wait a minute, then click Submit in VS Code to try again.
        </Outcome>
      )
  }
}

function Pick({ step, pick }: { step: Extract<NameStep, { at: "pick" }>; pick: (name: string) => void }) {
  const [name, setName] = useState(step.name)
  // The name that broke the rules at the last Continue, so the rules show once the author tries, not at their first letter.
  const [tried, setTried] = useState(step.broken)
  const trimmed = name.trim()
  // Each refusal holds only while the field still says the refused name, so it goes as soon as the author types another.
  const refused = step.taken !== undefined && nameKey(trimmed) === nameKey(step.taken)
  const broken = tried !== undefined && tried === name
  return (
    <>
      <p className="mb-3 text-xs text-muted-foreground">Signed in to Discord as {step.discord}</p>
      <Heading title="Pick a contributor name">Each profile you contribute to will credit you by this name, on Dual Input's website and in its history on GitHub.</Heading>
      <form
        className="mt-4 flex"
        onSubmit={(event) => {
          event.preventDefault()
          if (!trimmed || refused || step.saving) return
          const shaped = displayName(name)
          if (shaped === null) setTried(name)
          else pick(shaped)
        }}
      >
        <Input className="mr-2" aria-label="Contributor name" value={name} invalid={refused || broken} spellCheck={false} autoFocus onChange={(event) => setName(event.target.value)} />
        <Button type="submit" disabled={!trimmed || refused || step.saving}>
          {step.saving && <Spinner />}
          Continue
        </Button>
      </form>
      {refused && <p className="mt-2 px-3 text-xs text-destructive">Someone already uses {step.taken}. Pick another.</p>}
      {broken && (
        <p className="mt-2 px-3 text-xs text-destructive">
          Use {NAME_LENGTH.min} to {NAME_LENGTH.max} letters, digits, spaces, or . - _ '
        </p>
      )}
      <p className="mt-4 text-xs text-muted-foreground">
        You can change it later with <span className="font-mono">/profiles name</span> in Discord.
      </p>
    </>
  )
}
