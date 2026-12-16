// Builds the submission bot's three pages into src/bot/public/pages/, which the bot's Worker serves
// as static files: the script, React and the kit with the pages' own code, the kit's stylesheet,
// and its fonts, with the handwritings people sign in
// (record/areas/profiles/09-getting-and-submitting.md, "The bot's pages"). A deploy runs this first,
// since the folder isn't committed.

import fs from "node:fs"
import path from "node:path"

import * as esbuild from "esbuild"

import { buildCss, fontFiles, SIGNATURE_FONTS } from "./css.ts"
import { ROOT } from "./repo.ts"

const OUT = path.join(ROOT, "src", "bot", "public", "pages")

/** The source files the pages' classes can come from, on top of the kit's. */
const CONTENT = ["src/bot/pages/src/**/*.{ts,tsx}"]

export async function buildBotPages(): Promise<void> {
  fs.rmSync(OUT, { recursive: true, force: true })
  fs.mkdirSync(OUT, { recursive: true })
  await esbuild.build({
    entryPoints: [path.join(ROOT, "src", "bot", "pages", "src", "main.tsx")],
    outfile: path.join(OUT, "app.js"),
    bundle: true,
    minify: true,
    format: "iife",
    target: "es2022",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "warning",
  })
  fs.writeFileSync(path.join(OUT, "app.css"), await buildCss(CONTENT, { own: SIGNATURE_FONTS }))
  fs.mkdirSync(path.join(OUT, "fonts"))
  for (const file of fontFiles(SIGNATURE_FONTS)) fs.copyFileSync(file, path.join(OUT, "fonts", path.basename(file)))
}
