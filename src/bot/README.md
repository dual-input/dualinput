# The submission bot

Dual Input's Discord bot, a Cloudflare Worker that takes a profile author's change from VS Code to a post on Discord, and into `dual-input/profiles` once it's approved.
How it works, and why it's built this way, is in the project memory, under [Submission bot](https://github.com/dual-input/memory/blob/main/parts/profiles/submission-bot.md).

This page is its setup: everything it depends on outside this repository, and how to make or redo each piece.
Every ID the bot reads is a key in [wrangler.jsonc](wrangler.jsonc), named below rather than copied.
"The user" is the person who runs Dual Input, and owns its Discord server.

## Cloudflare

| Piece | What it is | How to make or redo it |
| --- | --- | --- |
| The Worker | `dualinput-bot`, at the custom domain `bot.dualinput.app` | `node tools/bot.ts deploy`, which builds the bot's pages, applies D1's migrations, then deploys the Worker; `.github/workflows/bot.yml` runs it on main's commit whenever CI passes on main |
| The database | D1's `dualinput-bot`, bound as `DB` (`database_id`) | `node node_modules/wrangler/bin/wrangler.js d1 create dualinput-bot`, then its printed ID into `database_id`, then `node tools/bot.ts deploy`, which applies the migrations; a deploy alone makes no database |
| The daily check | A Cron Trigger at 06:00 UTC (`triggers`) | Deployed with the Worker; the Workers Free plan allows an account 5 Cron Triggers ([Cloudflare's Workers limits](https://developers.cloudflare.com/workers/platform/limits/)), and the backend's hourly sweep and [the status bot](https://github.com/dual-input/memory/blob/main/notes/decisions/why-do-we-check-our-servers-with-a-bot-of-our-own.md) use two more |
| The steps' queue | The Queue `dualinput-bot-steps`, bound as `STEPS`, whose consumer is the same Worker (`queues`) | `node node_modules/wrangler/bin/wrangler.js queues create dualinput-bot-steps`, then `node tools/bot.ts deploy`; a deploy alone makes no queue |
| The log | The Worker's live log, which shows each step as a run of its own | `node node_modules/wrangler/bin/wrangler.js tail dualinput-bot` |

A migration in `src/bot/migrations/` that has been applied can't change: a change to the tables takes a new file.

The workflow reaches Cloudflare with the repository's secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, which the backend's workflow uses too.
The token needs edit rights to D1, Workers Scripts, and Queues on the account, since a deploy sets the Worker as the queue's consumer, and Workers Routes on `dualinput.app`'s zone, for the Worker's custom domain.

To run the daily check outside its schedule:

1. Add `"*/2 * * * *"` to `triggers.crons`, and run `node tools/bot.ts deploy`.
2. Run the live log and wait for the check's run, which started 7 to 9 minutes after the deploy both times we measured it, on 2026-12-07.
3. Take the schedule out, and run `node tools/bot.ts deploy` again.

## Secrets

Each is set with `node tools/bot.ts secret <name>`, which never shows the value, and takes effect at once, with no deploy.

| Secret | What it is | Where it comes from |
| --- | --- | --- |
| `DISCORD_BOT_TOKEN` | The bot's token | The Developer Portal's Bot page, Reset Token. `node tools/bot.ts preview <channel ID>` asks for it once and keeps it encrypted for this Windows account in `target/bot-preview/token`, and `secret` reads that copy |
| `DISCORD_CLIENT_SECRET` | The app's OAuth2 secret, for Discord's sign-in | The Developer Portal's OAuth2 page, Reset Secret, copied with its button; `secret` reads the clipboard and clears it |
| `GITHUB_APP_KEY` | The GitHub App's private key | The App's page, Generate a private key; give `secret` the downloaded `.pem`, as `secret GITHUB_APP_KEY <file>`, then delete the file |
| `GITHUB_WEBHOOK_SECRET` | What GitHub signs each webhook with | Drawn by `secret` and copied to the clipboard; paste it into the App's Webhook secret |

## The Discord app

In the Developer Portal, the app `DISCORD_APPLICATION_ID`:

| Setting | Value |
| --- | --- |
| Interactions Endpoint URL | `https://bot.dualinput.app/discord/interactions` |
| OAuth2 redirect | `https://bot.dualinput.app/v1/link/discord` |
| The bot's permissions in the server | View Channels, Send Messages, Send Messages in Threads, Create Public Threads, Manage Threads, Manage Roles, Add Reactions, Read Message History, and Mention Everyone, which pings the followers' roles, since those aren't mentionable |

- `node tools/bot.ts commands` registers the commands in `src/bot/src/commands.ts`, in place of the ones the server had.
- `node tools/bot.ts preview <channel ID>` posts every sample message in `src/bot/dev/messages.ts` in that channel, as the bot, and edits them whenever a file in `src/bot/` changes, until Ctrl+C, so give it a channel only you can see; its forum samples go in the Aircraft forum. Each round uploads any of the bot's own emoji in `src/bot/dev/icons.ts` that changed, and writes their IDs into `src/bot/src/emojis.ts`.
- `node tools/bot.ts chips` draws the badges, deploys the pictures, writes their addresses into `src/bot/src/chips.ts`, and deploys again so the Worker names them.

## The Discord server

| Piece | Setup | Config key |
| --- | --- | --- |
| Requests | A forum in the Profiles category, where everyone opens posts | None; the bot doesn't use it |
| Aircraft | A forum in the Profiles category, with a Closed tag; Create Posts off for @everyone, and allowed for the bot's role, "Dual Input" | `DISCORD_AIRCRAFT_FORUM`, `DISCORD_AIRCRAFT_CLOSED_TAG` |
| Modules | As Aircraft | `DISCORD_MODULES_FORUM`, `DISCORD_MODULES_CLOSED_TAG` |
| Reviewer | A role the user gives, and holds | `DISCORD_REVIEWER_ROLE` |
| Profile developer | A role in `#74d4ff`, which the bot gives at a first merge | `DISCORD_DEVELOPER_ROLE` |
| Each post's followers | A role for each post, which the bot makes when a change first goes live | The bot's own `posts` table |
| The invite | The docs' invite, which never expires | `DISCORD_INVITE` |
| The user | The server's owner, who alone may `/block` and `/unblock`, and who may close a waiting submission without the Reviewer role, as a reviewer may | `DISCORD_OWNER` |

- Turning off Create Posts for @everyone turns it off for the bot too, unless the forum allows it for the bot's role.
- "Mention @everyone, @here, and All Roles" is off for @everyone, Reviewer, and Profile developer, so @everyone and @here are the user's alone, as the server's owner; Discord turns it on for @everyone in a new server.
  The bot's role, "Dual Input", keeps it, since a post's followers' role isn't mentionable, and only someone holding it pings a role that isn't; every message the bot sends allows mentions of people and roles at most, never @everyone or @here, and the bot makes each followers' role with no permissions of its own.
- The bot's role must sit above every role it gives, since a role manages only the roles below it.
- No role but the bot's holds Manage Threads or Manage Messages, in the server or in either forum, so only the server's owner can delete a post or a card (read from Discord's roles and the forums' overrides, 2026-12-08), and the bot doesn't remake either, so [a deleted post or card](#a-deleted-post-or-card) is put right by hand.
- Before the daily check first runs, link `DISCORD_OWNER`'s account: the check records a file from before the bot as that account's only when it makes the file's post, so for a post made before the link, the account never counts as the file's first submitter.

## GitHub

The GitHub App, owned by the dual-input organization, `GITHUB_APP_ID`, installed as `GITHUB_INSTALLATION_ID`:

| Setting | Value |
| --- | --- |
| GitHub App name | Dual Input, so its account on GitHub is `dual-input[bot]`; renaming the App renamed that account too (2026-12-08) |
| Homepage URL | `https://dualinput.app` |
| Webhook | Active, to `https://bot.dualinput.app/github/webhooks`, with `GITHUB_WEBHOOK_SECRET` |
| Repository permissions | Actions: Read-only; Contents: Read and write; Issues: Read and write; Pull requests: Read and write; Metadata: Read-only |
| Events | Issue comment, Pull request, Pull request review, Pull request review comment, Push, and Workflow job |
| Where it installs | Only on the dual-input organization, and installed on `dual-input/profiles` alone |
| Logo | `target/icons/avatar.png`, which `node tools/icons.ts` draws, on the badge background `#0a0a0a` |

In `dual-input/profiles`:

- Settings, General, Pull Requests: Allow rebase merging stays on, since the bot merges by rebasing.
- Settings, Rules, Rulesets: "Submission branches, the bot's alone", active, targets the branches `submission/*`, restricts their creation and updates, and lets the Dual Input App bypass it always.
- The bot follows two jobs of its CI by their names, "Build and check every profile" and "Publish to profiles.dualinput.app", which `src/bot/src/webhooks.ts` names too, so a rename changes both.

## A deleted post or card

A deleted card leaves its submission with no Approve button, and a deleted post stops every submission of its file, and fails the daily check every day, until its record goes.

If a submission's card is gone:

1. Close its pull request on GitHub, or have its submitter withdraw it.
   The submission ends, the bot's log shows the card's edit failing, and if it was the file's first submission, its post stays open until the file's next submission takes it over.
2. Ask the submitter to submit again, which posts a new card.

If a post is gone:

1. Remove the bot's record of it, with the file's path, such as `aircraft/asobo-c172sp.yaml`, in place of `<file>`:

   ```powershell
   node node_modules/wrangler/bin/wrangler.js d1 execute DB --remote --config src/bot/wrangler.jsonc --command "DELETE FROM posts WHERE file = '<file>'"
   ```

   The answer shows `"changes": 1`.
2. If a submission of the file was waiting, close its pull request on GitHub, since its card went with the post, and ask its submitter to submit again.
3. Delete the post's followers' role, which has the post's title as its name, in the server's Roles.

The next daily check makes a live file's post again, with its contributors, and a file that isn't live gets one at its next submission.
Its followers follow again with the new post's bell.

## Known traps

- A copy in the Claude app's Browser pane doesn't reach the system's clipboard, so copy a secret in a browser of your own.
- A secret pasted at a hidden prompt can arrive wrapped in the terminal's paste markers, and Discord refused one as `invalid_client`; the secret step reads the clipboard instead.
