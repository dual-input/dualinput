// The glossary, docs/glossary.yaml, which holds every definition <Term> shows and the glossary page lists, so each
// definition is written once (record/areas/docs/decisions.md, "A term's definition opens from the term").
import fs from "node:fs"

import { parse } from "yaml"
import { z } from "zod"

import { GLOSSARY } from "./paths.ts"

const entry = z.object({
  term: z.string().min(1),
  /** Other forms a page may wrap in <Term>, such as a plural. */
  also: z.array(z.string()).default([]),
  definition: z.string().min(1),
})

export type Entry = z.infer<typeof entry> & { id: string }

/** Read again on each call, so a definition edited while `npm run dev` runs shows on the next load. */
export function glossary(): Entry[] {
  const entries = z.array(entry).parse(parse(fs.readFileSync(GLOSSARY, "utf8")))
  return entries.map((e) => ({ ...e, id: anchor(e.term) })).sort((a, b) => a.term.localeCompare(b.term))
}

/** The entry a page's <Term> names, by its term or one of its other forms, ignoring case. */
export function lookUp(word: string): Entry {
  const wanted = word.trim().toLowerCase()
  const found = glossary().find((e) => [e.term, ...e.also].some((w) => w.toLowerCase() === wanted))
  if (!found) throw new Error(`<Term>${word}</Term> names no entry in docs/glossary.yaml: add its definition there`)
  return found
}

function anchor(term: string): string {
  return term.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
}
