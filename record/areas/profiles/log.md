# Profiles: log

What our experiments and the build found about the tools for writing profiles, newest entry first.
Its entries about an aircraft or the sim itself moved into the [project memory](https://github.com/dual-input/memory) on 2026-12-17, those about the profile format, under [Profiles](https://github.com/dual-input/memory/blob/main/parts/profiles.md), on 2026-12-18, and those about bundles, publishing, loading, and the sandbox, under Profiles' [bundles](https://github.com/dual-input/memory/blob/main/parts/profiles/bundles.md), [publishing](https://github.com/dual-input/memory/blob/main/parts/profiles/publishing.md), [profile loader](https://github.com/dual-input/memory/blob/main/parts/profiles/loader.md), and [sandbox](https://github.com/dual-input/memory/blob/main/parts/profiles/sandbox.md), on 2026-12-18 too, and those about what the profile extension does while an author types, under the [profile extension](https://github.com/dual-input/memory/blob/main/parts/profile-extension.md), on 2026-12-18 as well, and those about what it does with the sim running, the recorder, the Sync log, and the MCP server, there too, on 2026-12-23, so a link to one of them finds no heading here: `node tools/memory.ts search <words>` finds what it said.
The raw output of this log's probes is in [experiments/areas/profiles/results](../../../experiments/areas/profiles/results).

## 2026-12-17: Every commit in the profiles' history became xip's, with the same files, dates, and messages

**Asked:** can the 41 commits of `dual-input/profiles`, 38 under the user's own name and address and 3 through the bot at its first address, name xip's account, as [credit](09-getting-and-submitting.md#credit) needs, with nothing changing for pilots?

**Expected:** yes, since a bundle is named by the hash of its bytes, and those come from the files alone.

**Found:**

- We wrote each commit again from its own bytes, changing only its author's and committer's name and address, and its parent (`git hash-object -t commit`).
  Each of the 41 has the tree, dates, and message of the one it replaces.
- The old history and the new publish the same 16 files, and the builder credits xip with every line of the 12 profiles and modules, where it credited nobody for the old one.
- CI passed on the new history, and `index.json` on the site lists the bundles it listed before.
- The old commits can still be reached on GitHub, by the refs it keeps for each pull request and by 3 `submission/` branches left from submissions that went live, since nothing deletes a branch once it's merged.

**Changed:** the history was replaced on 2026-12-17, with the user's word, up to `0f73e4e0`.
The commit after it, `9962b6e1`, gives CI the whole history and adds `people.yaml`.
The one old commit this record cites, `c75cd98e`, is `9454b341`.

**Affects:** [the profiles' repository](09-getting-and-submitting.md#the-profiles-repository).
## 2026-12-16: GitHub answers a comparison of two unrelated commits with a 404, which would have stopped the bot's push webhook

**Asked:** what does the submission bot do when a push replaces `main`'s whole history, as [rewriting the profiles' commits](09-getting-and-submitting.md#the-profiles-repository) to name xip's account does?

**Expected:** that GitHub's comparison of the push's two commits, which the bot asks for to tell a renamed file from one taken out, would list the files that differ.

**Found:** GitHub answers a comparison of two commits with no shared ancestor with a 404, `{"message":"No common ancestor between main and pages."}` (asked of `dual-input/profiles` with `gh api repos/dual-input/profiles/compare/main...pages`).
The bot took the 404 as a failure, so a push like that which took a file out would have stopped its webhook with nothing done, the waiting submissions' rebases included.

**Changed:** the bot reads that 404 as two commits with nothing between them, so it follows no rename, and moves each waiting submission onto the new history.

**Affects:** [the bot's steps](09-getting-and-submitting.md#the-bots-steps).

## 2026-12-16: The formatter's layout isn't the one the bot's YAML library writes, so CI checks the layout of profiles and modules alone

**Asked:** does `people.yaml`, which the bot writes into the profiles' repository, pass the check of the files' layout that repository's CI runs?

**Expected:** that the check read only profiles and modules.

**Found:** no: `format <folder> --check` takes every `.yaml` file under the folder, and wants single quotes and a blank line between top-level entries, where the bot's library, `yaml`, writes double quotes and no blank lines.

**Changed:** CI runs the check on `aircraft/` and `modules/`, and the bot keeps its library's layout, since only the bot writes the file.

**Affects:** [the profiles' repository](09-getting-and-submitting.md#the-profiles-repository).

## 2026-12-09: VS Code opens an extension's walkthrough on install only where its walkthroughs already run

**Asked:** why the extension's walkthrough, which [getting the profiles](09-getting-and-submitting.md#getting-the-profiles) has open on install, never opened for the user, who installed the extension from the Marketplace with one VS Code window open and focused (user, 2026-12-09).

**Expected:** VS Code opens an extension's walkthrough the first time the extension is installed, while `workbench.welcomePage.walkthroughs.openOnInstall` is on, as it is by default.

**Found:** read in VS Code 1.148.0, `out/vs/workbench/workbench.desktop.main.js`:
- VS Code makes its walkthroughs service only when something asks for it: the Welcome page, a walkthrough, a walkthrough command, or the Remote Explorer's help view.
- The service hears installs and registers each extension's walkthroughs, so an extension installed while it isn't running gets no walkthrough, and none opens.
- Where it runs, it opens the walkthrough when that window installed the extension, the window had the last focus, the profile hasn't seen the walkthrough before, which it records under `workbench.welcomePage.walkthroughMetadata`, and the setting is on.
- `workbench.startupEditor` shows the Welcome page by default when no editor is restored, so a new VS Code starts the service, and a window that restores editors, or a setting such as the user's `newUntitledFile`, never does.

The user's profile recorded walkthroughs only from the day VS Code was installed, and none of Dual Input's (read in the profile's `state.vscdb`, 2026-12-09).
The extension can't open its walkthrough itself in that window, since none of its activation events fires after an install in a window with no profiles, and starting it in every window, with `onStartupFinished`, would start its language server in every window too.

**Changed:** nothing in the extension, which keeps the walkthrough for someone on a new VS Code (user, 2026-12-09).
The docs' Install the tools gets the profiles through File > New Window and the Explorer's "Get Dual Input's profiles", which shows in any window with no folder open until the profiles are on the PC.
[09](09-getting-and-submitting.md) gains a note.

## 2026-12-08: The merge clashes changes on neighboring lines, as git's does, so two entries next to each other can clash

**Asked:** whether the three-way merge behind "Bring in" counts changes on neighboring lines as one clash, which [the merge](09-getting-and-submitting.md#the-merge) left to the crate stage 25f picks.

**Expected:** yes, if the crate merges as git does.

**Found:** diffy 0.5.2, the crate `serve` merges with, makes changes on lines next to each other, with no unchanged line between, one clash, and merges cleanly changes one unchanged line apart, from `serve`'s tests in `tools/profile-builder/src/serve/tests.rs`.
The formatter puts no blank line between entries, so an author who changes an entry's last line, while the live version changes the next entry's first, gets a clash, and "Keep both" there puts the entry's old last line, the other side's lines, then its new last line, which the author fixes by hand.
Formatting the three versions first holds: a test merging them raw clashed after a layout change, and formatted first, didn't.

**Changed:** nothing in the merge; [09](09-getting-and-submitting.md#known-limits) names the limit.

## 2026-12-08: The panel's changed files became a tile that opens pages, where "Bring in" replaces the dialog at Submit, on the panel's bench

**Asked:** stage 25f's designs first: how the Dual Input panel shows the files an author changed, their submissions, and the dialogs around submitting.

**Expected:** an island of the changed files, each with Submit and a line on where it stands, and VS Code's dialogs for loading the changes at Submit and for linking, as [09](09-getting-and-submitting.md#submitting) sketches.

**Found:** in rounds on the panel's bench with the user, from a first draft the user rated 4 out of 10 (user, 2026-12-08):
- A fifth island always open, with every file's line, button, and menu in full sentences, made the panel hard to read, since each of the panel's islands holds one thing in a line or two.
- An author needs one thing at a time: a one-line tile that says "Your changes" and the one thing most worth knowing, as "1 needs you" or "1 in review", then pages in the islands' place, the overview and a file's page, each one island cut into pieces as the status island is.
- An edit on this PC and a submission are two kinds of thing, so they're two kinds of row, the submissions first since they're the newest news and soon gone; a submission shows a pull request's icon and a track of its checks, approval, and going live.
- Each status reads best in the icon and color its card on Discord gives it (`src/bot/dev/icons.ts`): an hourglass for a wait, a spinner for a run, amber for Outdated, red for a failure, and gray for every other status the panel shows.
- "Mia's change went live" and a button named Update didn't say what they meant, and 09's dialog at Submit asked about something the page could show before it: the page says "A newer version is live", why it matters, and offers "Bring in Mia's changes".
- Linking asked first held the author back from seeing their changes, and asked at the end sprang the requirement after the work, so it stands where the field goes on a file they can submit, before they write a word.
- Rows whose hover faded in a background and slid a chevron flickered as the pointer swept over them, under the mask that fades the page's scrolling edges, so a row's hover changes color at once, as the picker's and the inspector's rows do.

**Changed:** the draft, in `src/apps/profile-extension/panel/src/changes.tsx` and the words of VS Code's own messages in `src/apps/profile-extension/src/submit-words.ts`, with the bench's scenes of each state.
[09](09-getting-and-submitting.md) gains a note naming this entry.

## 2026-12-08: A submission went from its card to Live through the live bot, once the bot's webhook secret matched the GitHub App's

**Asked:** stage 25e's exit: whether a submission sent through the live bot's requests, by a script standing in for the extension, goes from its card to Live in Dual Input's server and `dual-input/profiles`.

**Expected:** yes, as the bot's own tests have it against stand-ins.

**Found:** yes, on the second try ([p46-bot-exit](../../../experiments/areas/profiles/p46-bot-exit.mjs), [results](../../../experiments/areas/profiles/results/p46-bot-exit.txt)).
- The first try's change, a comment at the end of the C172's profile, failed the profiles' check with `profiles\aircraft\asobo-c172sp.yaml: not in the format's layout`, since the layout puts a blank line before a comment at the file's end.
- The card never showed that failure: the bot answered each of GitHub's webhooks with 401, from `wrangler tail --format json` while the check ran again, so the secret the Worker held didn't match the one the GitHub App signs with.
  This was the first webhook to reach the live bot, and the bot's tests sign with the secret they give it, so nothing caught it before.
  The user set a new one with `node tools/bot.ts secret GITHUB_WEBHOOK_SECRET` and pasted it into the App's settings.
- The second try sent the change with its blank line as a new version of the same submission: its checks passed and reached the card 48s later, the user pressed Approve and Publish, and it went live at 12:50 UTC as `9454b341`, with the post's "Submission is live." update mentioning its followers' role.
  The script's 60-minute window had closed before the user pressed, so the live state comes from the bot's D1 and the post.
- Approve's question stayed several seconds after Publish, since the bot removed it after the merge, which takes GitHub some seconds (user, 2026-12-08).

**Changed:** the bot removes the question as soon as Publish is pressed, and a merge GitHub refuses says so in a message of its own.
A commit that takes the comment back out waits in the profiles' checkout for the user's push.

## 2026-12-08: Each run of a queue's consumer gets 50 calls of its own

**Asked:** whether a Worker on the Workers Free plan that sends work to a Cloudflare Queue gets a fresh limit of 50 calls in each run of the queue's consumer, which Cloudflare's [limits](https://developers.cloudflare.com/workers/platform/limits/) count "per invocation" without saying what a consumer's run is.

**Expected:** yes, since each run of the consumer is an invocation of its own.

**Found:** yes.
[p45-queue-budget](../../../experiments/areas/profiles/p45-queue-budget/worker.js), a Worker of its own on the Free plan, made 45 calls to `https://example.com/` in its request, then queued three steps that its consumer took one a run.
Two steps made 45 calls each, and the third made 50 and failed its 51st with `Error: Too many subrequests by single Worker invocation`, the error the bot's daily check hit on 2026-12-07 ([results](../../../experiments/areas/profiles/results/p45-queue-budget.txt)).
The consumer took each step within 4s of the request.
So the limit is 50 exactly, as [the 2026-12-07 entry](#2026-12-07-the-bots-daily-check-ran-past-the-workers-limit-of-calls-in-one-run) guessed.

**Changed:** the bot sends the work a run would do for each of many posts, submissions, or people to a queue, each item a step of its own, on the Free plan ([the bot's steps](09-getting-and-submitting.md#the-bots-steps)).
Deployed that way, its daily check at 09:20 local time sent 12 post steps, which ran one a run and all finished, within 20s, from `wrangler tail`.

## 2026-12-07: The bot's daily check ran past the Worker's limit of calls in one run

**Asked:** whether the daily check makes, reopens, and redraws every post in one run.

**Expected:** yes, at a dozen posts.

**Found:** the run at 23:46 local time made the 10 module posts, then failed to redraw 8 of their summaries with `Error: Too many subrequests by single Worker invocation`, from `wrangler tail`.
The Workers Free plan allows a Worker 50 subrequests in one invocation (unverified, from memory of Cloudflare's Workers limits), and each post takes several: GitHub's file, Discord's post, its reaction, its reopening, and its redraw.
The same limit reaches any run that does a step for each of many things: rebasing every waiting submission after a push, and giving the followers' role to each new follower.

**Changed:** nothing yet; the bot needs its work split across runs, or fewer calls, before the profiles grow, which the stage's next session designs.

## 2026-12-07: A new Cron Trigger first ran 7 to 9 minutes after its deploy

**Asked:** how soon a schedule added to the bot's Worker runs, to run the daily check outside its 06:00 UTC schedule ([the bot's setup](bot-setup.md#cloudflare)).

**Expected:** within its first two minutes, as `*/2 * * * *` reads.

**Found:** twice, a deploy that added `*/2 * * * *` saw its first run in `wrangler tail` or the posts it made 7 to 9 minutes later, and every 2 minutes after: deployed about 22:36 local time, first run 22:44:54; deployed about 23:39, first posts 23:46.

**Changed:** [the bot's setup](bot-setup.md#cloudflare) gives the steps and the wait.

## 2026-12-07: Modules get a forum of their own, so the Aircraft list holds only aircraft

**Asked:** whether one Profiles forum can hold both profiles and modules, once the bot's first daily check made a post for each file in `dual-input/profiles`.

**Expected:** a module's badge to tell its post from a profile's well enough.

**Found:** the check made 12 posts, 2 profiles and 10 modules, so the list a pilot opens to find an aircraft was mostly modules, and each new aircraft's own modules add to them.
Tags for aircraft and modules would only filter the list once someone clicked one, since a forum opens on all its posts, and a tag's icon has to be one of the server's own emoji, which takes one of its slots (documented, [Forum Tag object](https://discord.com/developers/docs/resources/channel#forum-tag-object)).

**Changed:** the user made a Profiles category holding Requests, the old Profile requests forum; Aircraft, the old Profiles forum renamed, which keeps its ID; and a new Modules forum, each of the two with a Closed tag, and with Create Posts off for everyone but the bot's role (user, 2026-12-07).
The bot puts each file's post in its kind's forum and closes an ended one with its forum's tag, and [09](09-getting-and-submitting.md#discord)'s Discord section describes the layout.

## 2026-12-07: The bot leaves the check that two profiles cover one aircraft to the extension and CI

**Asked:** how the bot refuses a new profile whose variants cover an aircraft a waiting submission's do, which [09's cases](09-getting-and-submitting.md#cases) give the bot.

**Expected:** a check the bot could make from the paths it reads in each submitted file.

**Found:** whether two variants' paths cover one aircraft is `paths_overlap` in `src/engines/profile-engine/src/variants.rs`, with the walk behind it, about 300 lines that meet two patterns part by part, `*`s included.
The extension already runs that code through its language server, and [09](09-getting-and-submitting.md#a-new-profile) has it show the error on the variant's line as the author types, from the waiting paths the bot gives it, and the profiles' CI fails two profiles that cover one aircraft.
Two authors who submit at once both reach the bot; the first goes live, the bot rebases the second onto it, and the second's checks fail on its card.

**Changed:** the bot refuses only a second submission for a file that has one waiting, and the extension and CI refuse a profile whose aircraft another covers, since a copy of `paths_overlap` in the bot would have to agree with the engine's for good, and compiling the engine for the Worker would put WebAssembly in it for one check (user, 2026-12-07).
[09](09-getting-and-submitting.md) gains a note naming this entry.

## 2026-12-07: Discord's light theme lost the bot's icons drawn for its dark one, and mid-tones read in both

**Asked:** whether the bot's emoji and badges, drawn for Discord's dark theme, read in its light one, since an emoji or a picture keeps its colors in both ([a submission's card](09-getting-and-submitting.md#a-submissions-card)).

**Expected:** the colored icons to read, and the gray and text-colored ones to go faint.

**Found**, with the user's Discord switched to its light theme and read in its web client, where a card is white and a button's fill is about `#efeff0`:

- The icons in the dark theme's text color, `#dbdee1`, the More button's dots, the added-changes plus, and the comment bubble, couldn't be seen: 1.35:1 against the card, and the More button looked empty.
- The gray icons, `#a1a1a1`, measured 2.58:1, and the status colors from the apps' dark palette 1.72:1 for the amber, 1.81:1 for the green, and 2.80:1 for the red.
- In the forum's list and on a post's card, the badge tiles, white at 5% to 20% over the dark theme, left Complete and Module about invisible, and Partial, Flawless, and the new post's hourglass faint; Experimental's amber read.
- Mid-tones keep about 3:1 or more against both the white card and the dark theme's `#393a41`: gray `#8b8b93` at 3.38:1 and 3.35:1, green `#28a05a` at 3.35:1 and 3.38:1, red `#e5534b` at 3.70:1 and 3.06:1, and amber `#c98a12` at 2.95:1 and 3.84:1, computed from their colors and checked by eye on a mock of both cards.

**Changed:** the user picked the mid-tones for every icon (user, 2026-12-07), in `src/bot/dev/icons.ts`, so the dark theme's More, plus, and comment icons are gray where they were the text's color.
For the badges, mid-tones made Complete and Module look like Partial and Flawless look purple, so the user picked opaque tiles drawn on their own: dark grays with a hairline edge, Complete a step lighter than Partial, Flawless a gray only tinted violet to sky, and Experimental a dark amber (user, 2026-12-07).
On the light theme's forum list they read as dark chips, every one.
The edge, drawn 1px wide on the 2x tile, looked thin and uneven at the corners on a screen of ordinary density once Discord drew the tile at 85px, so the user dropped it, and the tiles are flat (user, 2026-12-07).

## 2026-12-07: Discord shows a bot's `vscode://` link as plain text, and refuses one on a link button

**Asked:** whether a bot's card can link `vscode://` itself, so "Open in VS Code" needs no page at the bot's address ([what Submit does](09-getting-and-submitting.md#what-submit-does)), since our earlier test was of a link a person wrote, and an app's message might be allowed more (user, 2026-12-07).

**Expected:** what that test found of a `dualinput://` link: Discord showed it as plain text, even written as a Markdown link (tested in Discord, 2026-10-02, [ideas](../product/ideas.md#one-click-invite)).

**Found**, posting as the bot in Dual Input's server and reading the messages in Discord's web client:

- Discord refused a link button to `vscode://dual-input.dualinput-profiles/open?submission=test` with a 400: `Scheme "vscode" is not supported. Scheme must be one of ('http', 'https', 'discord').`
- It took a card whose text held that link as a Markdown link, bare, and in angle brackets, and a plain message with it as a Markdown link, and showed all four as plain text, with no link on the page.

**Changed:** [09-getting-and-submitting](09-getting-and-submitting.md#what-submit-does)'s reason for the page at the bot's address is measured.

## 2026-12-07: What Discord's cards, forums, and emoji allow the bot, as its preview found

**Asked:** what Discord lets a bot's messages look like and do, so the submission bot's posts, cards, and replies could be designed by eye ([09's Discord section](09-getting-and-submitting.md#discord), stage 25e).

**Expected:** what Discord's documentation of its newer message components describes, with the rest to find.

**Found**, in Dual Input's own server, by posting every message through `node tools/bot.ts preview` on 2026-12-06 and 2026-12-07, in Discord's web client:

- A card, Discord's container, is as wide as its widest part, at most 600px, and keeps 8px between its parts.
  A blank separator adds 8px more, or 16px at its larger size, and no size between.
- A picture in a media gallery shows at its own pixel size, so a transparent picture wider than any card widens a card to 600px.
- A section's picture shows cropped to an 85px square with 8px corners.
- The forum's list shows a post's first picture as its thumbnail beside its title, with its reaction counts, and none of a card's text.
- Renaming a post leaves a system message in it, and closing it and opening it again leave none.
- A closed post shows under "Older Posts" at the end of the forum's list, with its title dimmed, once the list is scrolled to its end.
- A link to a post, `<#id>`, shows its title cut at about 30 characters: "Baron 58P Professional · Black…".
- A button shows an emoji at 19.25px, where Discord draws its own buttons' icons at 16px with lines 1.33px wide.
- The bot uploads its own emoji to its app, and an animated WebP is taken as animated: Discord serves all 25 frames of the card's spinner icon, with see-through edges, and played it while the pointer was over its message.
- Discord refused an overflow menu, its ⋯ menu that's listed as in preview, in a bot's message: `Value of field "type" must be one of (2, 3, 5, 6, 7, 8).`, so a button row takes only buttons and dropdowns.
- Discord keeps a picture it failed to fetch by its address, so a picture is deployed before a message names it, and a redrawn one gets a new name.
- The bot reads a message's reactions over REST, with no connection to Discord held open.

**Changed:** [09-getting-and-submitting](09-getting-and-submitting.md#discord)'s posts, cards, updates, and replies are designed around these, and the cards' code is in `src/bot/src/profiles/`.

## 2026-12-06: Discord saved the bot's address once its Worker answered a signed ping and refused a bad signature

**Asked:** whether Discord sends a bot's commands and button presses to an address over HTTPS, signed with Ed25519, so the submission bot can run in a Worker that holds no connection to Discord ([how it works](09-getting-and-submitting.md#how-it-works)).

**Expected:** yes, as Discord's documentation describes an interactions endpoint ([Setting up an endpoint](https://discord.com/developers/docs/interactions/overview#setting-up-an-endpoint)).

**Found:** the bot's Worker, deployed at `bot.dualinput.app`, answers a ping whose Ed25519 signature over the timestamp header and the body verifies against the app's public key, and gives a 401 to anything else.
With it deployed, the user set the app's Interactions Endpoint URL to `https://bot.dualinput.app/discord/interactions` in Discord's Developer Portal, and Discord saved it, which it does only once the address passes its checks.

**Changed:** [09-getting-and-submitting](09-getting-and-submitting.md)'s two claims on how Discord delivers interactions are measured.
