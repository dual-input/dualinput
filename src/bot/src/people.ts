// What people picked for themselves since their commits, a new name and a signature, kept in
// people.yaml in the profiles' repository, where the publish reads them into the index
// (record/areas/profiles/09-getting-and-submitting.md, "Credit"). A person's commits carry their
// account's ID and the name they had at the time, so the file holds only who changed something.

import { parseDocument, Scalar } from "yaml"

import { handFrom } from "@dualinput/signature/hand"

import { commitFile, fileAt, mainHead, moveMain } from "./github.ts"
import type { Env } from "./index.ts"
import { send } from "./steps.ts"

/** `PEOPLE` in tools/profile-builder/src/credits.rs reads the same file, so change both together. */
export const PEOPLE = "people.yaml"

/** How many times the step starts again from main's newest commit when another lands under it. */
const TRIES = 5

type Picked = { id: string; name: string; renamed: number; signature: string | null }

/**
 * Who the file should hold: whoever picked a name or a signature and has a change that went live. Someone no profile
 * credits yet has nothing to sign, so they stay out of the repository's public history until one does, and someone
 * blocked keeps the name and signature pilots saw before.
 */
const PICKED = "blocked = 0 AND (renamed = 1 OR signature IS NOT NULL) AND EXISTS (SELECT 1 FROM contributions WHERE account = accounts.id)"

/**
 * A person step, after someone picked a name or a signature, or had their first change go live, and each day: writes what
 * they picked into people.yaml, unless it says so already.
 */
export async function personStep(env: Env, account: string): Promise<void> {
  for (let tried = 0; tried < TRIES; tried++) {
    const parent = await mainHead(env)
    // Read after main's newest commit, so a step that starts again never writes an older pick over a newer one: a pick
    // that landed before that commit is read here, and one saved after this read has a step of its own to come.
    const person = await env.DB.prepare(`SELECT id, name, renamed, signature FROM accounts WHERE id = ? AND ${PICKED}`).bind(account).first<Picked>()
    if (!person) return
    const file = await fileAt(env, PEOPLE, parent)
    // The repository always holds the file, if only its comment, so one that isn't found is GitHub's mistake, and a new
    // one in its place would drop everyone else in it.
    if (!file) throw new Error(`GitHub has no ${PEOPLE} at ${parent}`)
    const before = new TextDecoder().decode(file.bytes)
    const content = withPerson(before, person)
    if (content === before) return
    const commit = await commitFile(env, { parent, path: PEOPLE, content, message: `chore: write what ${person.name} goes by and signs with`, author: person })
    if (await moveMain(env, commit)) return
  }
  throw new Error(`main moved under ${PEOPLE} ${TRIES} times`)
}

/** The daily check's: a step for each person the file should hold, which writes nothing when it has what they picked. */
export async function dailyPeople(env: Env): Promise<void> {
  const picked = await env.DB.prepare(`SELECT id FROM accounts WHERE ${PICKED}`).all<{ id: string }>()
  await send(
    env,
    picked.results.map(({ id }) => ({ kind: "person", account: id })),
  )
}

/** `text`, people.yaml as it is, with what `person` picked, and everyone else's entry as it was. */
export function withPerson(text: string, person: Picked): string {
  const doc = parseDocument(text)
  if (person.renamed) {
    // Always in quotes, since YAML reads some names as numbers, and the builder's parser reads more of them so than this
    // one does, such as 0x-1F.
    const name = new Scalar(person.name)
    name.type = Scalar.QUOTE_DOUBLE
    doc.setIn([person.id, "name"], name)
  }
  // The fields in one order, so a signature saved again as it was changes nothing.
  const hand = handFrom(person.signature === null ? null : JSON.parse(person.signature))
  if (hand) {
    const { handwriting, color, underline, slant, tilt, spacing, width } = hand
    doc.setIn([person.id, "signature"], doc.createNode({ handwriting, color, underline, slant, tilt, spacing, width }))
  }
  return doc.toString()
}
