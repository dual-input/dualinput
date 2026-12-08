// p46: stage 25e's exit. A script standing in for the profile extension sends a submission through
// the live bot's requests, and it goes from its card to Live in Dual Input's server and
// dual-input/profiles (record/areas/build/plan.md, "25e The submission bot").
//
//   node experiments/areas/profiles/p46-bot-exit.mjs
//
// It gives the owner's linked account a token of its own through the bot's D1, since linking needs
// Discord's sign-in in a browser and was checked by hand on 2026-12-07, then submits a comment at the
// end of the C172's profile, prints the card's link, and reports each change of the submission's
// state and checks until it's live. Someone presses Approve and Publish on the card. The token goes
// when the script ends. Reverting the comment is a commit to dual-input/profiles afterward.

import { spawnSync } from "node:child_process"
import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..")
const CONFIG = path.join(ROOT, "src", "bot", "wrangler.jsonc")
const WRANGLER = path.join(ROOT, "node_modules", "wrangler", "bin", "wrangler.js")
const BOT = "https://bot.dualinput.app"
const FILE = "aircraft/asobo-c172sp.yaml"
const COMMENT = "# Stage 25e's exit check: a submission through the bot, which a commit after takes out.\n"
const GIVE_UP_MS = 60 * 60 * 1000

const config = fs.readFileSync(CONFIG, "utf8")
const owner = /"DISCORD_OWNER":\s*"(\d+)"/.exec(config)?.[1]
if (!owner) throw new Error("no DISCORD_OWNER in src/bot/wrangler.jsonc")

/** Runs SQL on the live bot's D1, and returns its rows. */
function sql(command) {
  const run = spawnSync(process.execPath, [WRANGLER, "d1", "execute", "DB", "--remote", "--json", "--config", CONFIG, "--command", command], {
    cwd: ROOT,
    env: { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false" },
    encoding: "utf8",
  })
  if (run.status !== 0) throw new Error(`wrangler d1 execute exited with ${run.status}:\n${run.stdout}${run.stderr}`)
  return JSON.parse(run.stdout)[0].results
}

const stamp = () => new Date().toISOString().slice(11, 19)
const say = (line) => console.log(`${stamp()} ${line}`)

const account = sql(`SELECT id, name FROM accounts WHERE discord = '${owner}'`)[0]
if (!account) throw new Error("the owner hasn't linked an account")
const token = crypto.randomBytes(32).toString("base64url")
const hash = crypto.createHash("sha256").update(token).digest("hex")
sql(`INSERT INTO tokens (hash, account, created) VALUES ('${hash}', '${account.id}', ${Date.now()})`)
say(`gave ${account.name}'s account a token for this run`)

try {
  const found = await fetch(`https://api.github.com/repos/dual-input/profiles/contents/${FILE}?ref=main`, { headers: { Accept: "application/vnd.github+json" } })
  if (!found.ok) throw new Error(`GitHub answered ${found.status} for ${FILE}`)
  const live = Buffer.from((await found.json()).content, "base64")
  const base = crypto.createHash("sha256").update(live).digest("hex")
  // The format's layout puts a blank line before a comment at the end of the file, which the
  // profiles' CI checks, as the extension's formatter would have written it.
  const content = `${live.toString("utf8").replace(/\n*$/, "\n")}\n${COMMENT}`
  const sent = await fetch(`${BOT}/v1/submissions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ file: FILE, content, base, description: "Stage 25e's exit check: a comment at the end of the file, which a commit after takes out." }),
  })
  const answer = await sent.json()
  if (!sent.ok) throw new Error(`the bot answered ${sent.status}: ${JSON.stringify(answer)}`)
  say(`submitted ${answer.submission}; its card: ${answer.card}`)
  say("waiting for the checks, then Approve and Publish on the card")
  let last = ""
  let ended = false
  for (const started = Date.now(); !ended && Date.now() - started < GIVE_UP_MS; ) {
    const row = sql(`SELECT state, checks, pull, merge FROM submissions WHERE id = '${answer.submission}'`)[0]
    const now = `state ${row.state}, checks ${row.checks}, pull request ${row.pull ?? "none"}, merge ${row.merge ?? "none"}`
    if (now !== last) say(now)
    last = now
    if (row.state === "live") say("PASS: the submission went from its card to Live")
    else if (["stale", "withdrawn", "closed"].includes(row.state)) say(`FAIL: the submission ended ${row.state}`)
    ended = ["live", "stale", "withdrawn", "closed"].includes(row.state)
    if (!ended) await new Promise((resolve) => setTimeout(resolve, 15_000))
  }
  if (!ended) say(`FAIL: the submission wasn't live within ${GIVE_UP_MS / 60_000} minutes`)
} finally {
  sql(`DELETE FROM tokens WHERE hash = '${hash}'`)
  say("took the token away")
}
