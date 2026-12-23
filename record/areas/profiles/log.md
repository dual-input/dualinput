# Profiles: log

What our experiments and the build found about the tools for writing profiles, newest entry first.
Its entries about an aircraft or the sim itself moved into the [project memory](https://github.com/dual-input/memory) on 2026-12-17, those about the profile format, under [Profiles](https://github.com/dual-input/memory/blob/main/parts/profiles.md), on 2026-12-18, and those about bundles, publishing, loading, and the sandbox, under Profiles' [bundles](https://github.com/dual-input/memory/blob/main/parts/profiles/bundles.md), [publishing](https://github.com/dual-input/memory/blob/main/parts/profiles/publishing.md), [profile loader](https://github.com/dual-input/memory/blob/main/parts/profiles/loader.md), and [sandbox](https://github.com/dual-input/memory/blob/main/parts/profiles/sandbox.md), on 2026-12-18 too, and those about what the profile extension does while an author types, under the [profile extension](https://github.com/dual-input/memory/blob/main/parts/profile-extension.md), on 2026-12-18 as well, and those about what it does with the sim running, there too, on 2026-12-23, so a link to one of them finds no heading here: `node tools/memory.ts search <words>` finds what it said.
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

## 2026-12-15: A write that ends near its value gets a note in the Sync log pointing to `expect()`

**Asked:** which writes that never landed should the Sync log point to `expect()`, as [issue 19](https://github.com/dual-input/dualinput/issues/19) asks, after the Baron 58P's heading bug read a written 1° back as 1.0107° ([sync log](../sync/log.md#2026-11-16-the-drift-after-a-handover-was-the-hosts-heading-bug-which-no-write-moved-after-its-first-and-every-_set-preset-that-missed-took-the-value-of-its-first-call))?

**Expected:** that a reading close to the written value would be enough.

**Found:** closeness alone is wrong for a write the aircraft never took, since a bug that stands at 90° is within 2% of a written 91°.

- The entry also has to have moved to the reading after the write.
  The engine already logs that: as `passes` on the row for a write function, and as a local change of the entry for any other write (read in `src/engines/sync-engine/src/state.rs`, `reading`).
- Of the writes the first flight with friends' logs flag as never landed, only the heading bug's 1° ended within 5% of its value, 1% off, and the nearest of the others ended 17% off ([pilot A's log](../flight-model/results/2026-11-11-flight-with-friends-pilot-a-core-log.txt), [pilot B's log](../flight-model/results/2026-11-11-flight-with-friends-pilot-b-core-log.txt)).
- A step shows at most 3 decimals, so a write 0.0002 off reads `pending 4.2`, then `never landed 4.2`.

**Changed:** `serve` adds the note, by the rule in [06-the-sync-log](06-the-sync-log.md)'s note of this entry, so the view, the exported text, and the MCP server's `sync_log` all carry it.
It gives both values the decimals that tell them apart, and links to the docs' section on `expect()`.
It says the gap might be a difference between how the entry is written and how it's read, and names no cause, since rounding is only one (user, 2026-12-15).
It suggests no `tolerance`, which would let such a write land too, since a tolerance also keeps the pilot's own small changes from syncing.

Known limits:

- A value that rounds to 0, or past 360° to 0°, is too far off by the 5% to get the note.
- A stepping write gets none, since it can't call `expect()`.
- On a following machine, a write of what the pilot flying owns gets none, since the engine drops it at its check with `warning skipped` and no reading.

**Affects:** [06-the-sync-log](06-the-sync-log.md).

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

## 2026-12-03: Play during a recording stops it and plays it, in one command to the core

The user asked that Play be on while the recorder records, so one press goes from recording to playback rather than two, Stop and then Play.
They agreed to the rules below (user, 2026-12-03).

- `tape` takes a `tape.play` that arrives during a recording as Stop and then Play in the same command: it ends the recording, keeping what it has, and starts the playback.
  So the slice `tape` goes straight from `recording` to `restoring`, with no `recorded` between, and the island lights Play as the putting back starts, as it does for a Play pressed after Stop.
  The MCP server's `play` tool sends the same command through `serve`, so it does the same.
- During a playback, Play stays off, and Record stays off as before.
- Play sits beside Stop, so a press meant for Stop can land on Play, which keeps the recording and puts the cockpit back as any Play does; the user accepted that, with no confirm.

We added one rule for a case the user's rules didn't name, and the user kept it once the code review had run (user, 2026-12-03): a Play during a recording while the session runs a bundle other than the open text's, because the text is unsaved or its save hasn't loaded yet.

- `serve` sends that Play as `tape.stop`, because Play would be off once the recording stopped.
  Sent to the core as a Play, it would play the bundle the session pinned rather than the open text.
- The island then shows Play off, as after Stop: with "Save the profile to record or play" for unsaved text, and with no line for a save on its way.
- `serve`'s view of a recording, `Recorder::Recording`, carries `plays`, whether Play could act once the recording stopped; serde leaves it out of what the panel gets, so the panel's Play stays on through every recording.
- A Play pressed right after an edit waits in `serve` for the edit's bundle, up to 5s, as any Play does, and the recording runs on until the Stop goes.
- The MCP server's `play` tool waits its 7s for a playback that never starts, then answers with why Play is off, or with "the recorder can't do that now" when the save on its way has loaded meanwhile.
  The code review of this change found both waits, and we left them, since each needs an edit made during a recording.

`tape.play`'s doc comment in the messages crate says so too, so `messages::HASH` changes.
A core of the same version from an older build still serves the extension, since `clients` only logs "a client's version differs from the core's" for a client of another hash (read in `src/platform/clients/src/sockets.rs`, `hello`).
That core refuses a Play during a recording with "the recorder is running, so press Stop first", and keeps recording.

`serve`'s test `the_status_line_says_where_the_session_stands_and_unsaved_edits_show_only_with_a_crew`, in `tools/profile-builder/src/serve/tests/sim.rs`, checks that a Play during a recording reaches the core as a Play, and as a Stop with the open text unsaved.
The bench's `tape` scenario checks the core's side: a recording of the battery, played by one press 1.5s in, puts the battery back to Record's 0 and then plays it, and the slice shows no `recorded` between `recording` and `restoring`.

## 2026-11-30: The Sync log's filter hides what a word with a dash in front would find

The user, writing the C172's profile in the sim, asked to keep noisy entries such as the trim out of the Sync log by typing `-trim` in its filter box (user, 2026-11-30).
A word that starts with a dash, at the start of the box or after a space or a comma, hides every row that the same word without its dash would find, by the key's words, as a name finds them.
A dash inside a word still separates, so `alt-hold` still finds `ap_altitude_hold`.
A hidden word applies to the whole filter rather than to the name it sits in, so `-trim, -yoke` hides both, and `light, -taxi` shows every light but the taxi light.
Scoped to its name, `-trim, -yoke` would show nearly every row, since a row one name hides would show through the other.
A filter of hidden words alone shows every row but theirs.

When nothing shows, the log says which part emptied it: the filter's names find no entry, its hidden words hide every entry its names find or every entry in the log, or what the filter shows is all a playback's catch-up, which `Hide playback catch-up` hides apart from the filter.
Before, a filter whose rows were all a playback's catch-up said no entry matched it.
Export still takes every row.
The MCP server's `sync_log` tool takes one entry's key and matches it whole, so it takes no hidden words.
[06-the-sync-log](06-the-sync-log.md) gains a note of it.

## 2026-11-29: The list_changed patch's review found the launcher would try to start a server each second while none can

The user asked for a code review of [the list_changed patch](#2026-11-29-claude-code-reads-a-servers-tools-again-when-told-they-changed-if-the-server-said-they-can), and the `code-reviewer` agent found five things, each of which we confirmed in the code (user, 2026-11-29):

- With no server able to start, as with the core on another release and no network, `Router::failed` answered a 2026-07-28 client's `subscriptions/listen` with an error.
  Claude Code listened again 1s later, and the new listen had the launcher try to start a server again, so it tried a download each second, or downloaded the whole `.vsix` each second for a release whose `.vsix` carries no server.
  Before the patch, Claude Code opened no subscription, and the launcher tried again only at the model's next tool call.
- The narrowed known limit left out a swap back to a release from before the patch, whose server says nothing of its tools, so the AI tool keeps the newer server's.
- The bench's second stand-in AI tool stayed open if a check failed before its close, and a stand-in whose opening failed left its launcher running.
- The stand-in dropped the server's answer to its `subscriptions/listen`, so a refused subscription would fail as a missing acknowledgment, with no reason.
- The server's comment cited its source mid-comment, and gave no reason for `enable_tool_list_changed`.

We didn't measure whether Claude Code backs off after several errors, since the launcher holding the subscription designs the same either way.
We measured one step of a swap instead: a new server acknowledges again the `subscriptions/listen` the launcher gives it, so Claude Code gets a second acknowledgment of the subscription it holds.
[p22-tool-list-changed.mjs](../../../experiments/areas/profiles/p22-tool-list-changed.mjs) with `reack` found 2.1.330 read the tools again 2ms after the notification that followed that acknowledgment, and its model called the new tool (measured on our development machine, 2026-11-29, [results](../../../experiments/areas/profiles/results/p22-tool-list-changed.txt)).
In the run before it, 2.1.330 opened with `initialize` at 2025-11-25, so it opened with `server/discover` in 8 of its 10 runs that day.

Changed: the launcher keeps a `subscriptions/listen` waiting when no server runs, and gives it to the next server that starts with the other waiting requests.
A launcher from before keeps the retry until a newer extension's `serve` copies its launcher in.
The known limit names a swap back, the stand-in closes on a failed opening and from `t.after` and shows the subscription's answer when it fails, and the comment gives its reason and cites at its end.
Affects [08-the-mcp-server](08-the-mcp-server.md#staying-on-the-cores-release).

## 2026-11-29: Claude Code reads a server's tools again when told they changed, if the server said they can

We asked whether an AI tool reads the MCP server's tools again when the server sends `notifications/tools/list_changed`, since Claude Code kept the tools of a server the launcher had replaced, and sent `before` as text ([the Sync log's pages](#2026-11-29-a-16-minute-sync-log-came-to-12-million-characters-more-than-an-ai-tool-takes-as-one-result-so-the-tool-gives-100-rows-at-a-time)).
We expected Claude Code to read them again, since MCP's specification has a client read the tools again on that notification from a server that sets `tools.listChanged` (documented, [MCP's tools specification](https://modelcontextprotocol.io/specification/2026-07-28/server/tools)).
[p22-tool-list-changed.mjs](../../../experiments/areas/profiles/p22-tool-list-changed.mjs), a stub server whose tools gain one 1s after the first list, and [p22-tap.mjs](../../../experiments/areas/profiles/p22-tap.mjs), which logged Claude Code with our installed server, found (measured on our development machine, 2026-11-29, [results](../../../experiments/areas/profiles/results/p22-tool-list-changed.txt)):

- Claude Code 2.1.284 and 2.1.330 read the tools again within 4ms of the notification when the server set `tools.listChanged`, and 2.1.330's model then called the new tool.
- With `tools.listChanged` left out, as our server left it, 2.1.330 ignored the notification, and its model found no new tool.
- At 2026-07-28, 2.1.330 opens a `subscriptions/listen` for changes in the tools once `server/discover` says they can change, and reads them again when the notification comes on that subscription.
- When the subscription's request was answered with an error, as the launcher answers each waiting request when a server ends without asking for another release, 2.1.330 listened again 1s later and read the tools again.
- 2.1.330 opened with 2026-07-28's `server/discover` in 6 of its 7 runs, all but the first, whose exchange the results leave out, and fell back to `initialize` at 2025-11-25 when the stub refused it.
  With our installed server it spoke 2026-07-28, and opened no subscription, since the server set no `tools.listChanged`.
  2.1.284 opened with `initialize` in both its runs against the stub, and with `server/discover` in its run against the changed server below.

With the changed server installed, 2.1.330 and 2.1.284 each opened a `subscriptions/listen`, got its acknowledgment and the notification on it within 1ms, and listed the tools, through [p22-tap.mjs](../../../experiments/areas/profiles/p22-tap.mjs) (measured on our development machine, 2026-11-29, [results](../../../experiments/areas/profiles/results/p22-tool-list-changed.txt)).

Changed: the server sets `tools.listChanged` and says its tools changed at each opening, a 2025-11-25 client's once it's initialized and a 2026-07-28 client's once it listens, since it can't tell whether its client read another server's tools (user, 2026-11-29).
On a release's swap, the launcher gives the new server the client's opening again, a 2025-11-25 client's `initialize` and `notifications/initialized`, and then each request the old server left unanswered, which for a 2026-07-28 client includes its `subscriptions/listen`.
Either way the new server sends `notifications/tools/list_changed`, so the launcher needs no change.
A session opened against an older server keeps its tools until it reconnects, since that server said they don't change.
The bench's stand-in AI tool opens at both revisions and checks the notification.
Affects [08-the-mcp-server](08-the-mcp-server.md#known-limits) and [the MCP revision and the library](08-the-mcp-server.md#the-mcp-revision-and-the-library).

## 2026-11-29: A 16-minute Sync log came to 1.2 million characters, more than an AI tool takes as one result, so the tool gives 100 rows at a time

**Asked:** whether the MCP server's tools answer in a flight, on the build at `79ce57c6` (user, 2026-11-29).

**Expected:** each tool's answer as the AI's result.

**Found,** on MSFS 2024, 2026-11-29, in the C172SP Classic Passengers, with Claude Code in the Claude desktop app as the AI tool:

- Status, Values, Panels, and Instrument paths answered with live values.
- The Sync log answered with every row since its server started: 2,284 rows from 18:07 to 18:23, of an author's Runs and recorder playbacks, in 1,224,060 characters of pretty-printed JSON, 536 a row.
  Claude Code took none of it as the result, saved it to a file, and said it "exceeds maximum allowed tokens".
- The same rows came to 311 characters each as compact JSON, and to 219 with the fields that held nothing left out, such as each step's `links: []` and `also: null`.
  The newest 100 rows came to 22,966 characters that way.
- Claude Code kept the list of tools it had read from the server before `before` existed when the launcher started the new server under it.
  Its call with `before` 4 came back with every row, since the server read only a number there.
  Once the server read `before` as text too, the same session's calls paged: `before` 3 gave rows 0 to 2, and `entry` `cb_warn` with `before` 156 gave rows 72 and 155.
  So Claude Code sent `before`, a parameter its old list didn't type, as text.

**Changed:** the Sync log tool gives the newest 100 rows as compact JSON with their empty fields left out, and `earlier`, how many rows come before them, which the same call with `before` set to the first row's `id` gives (user, 2026-11-29).
It reads `before` as a number or as text, and answers a `before` it can't read with an error rather than the newest rows.

**Affects:** [08-the-mcp-server](08-the-mcp-server.md#the-tools).

## 2026-11-29: The Sync log's filter finds a key by its words in any order, so `alt hold` finds `ap_altitude_hold`

The filter matched each name, between commas, as one run of characters in the key, so `altitude hold` found nothing in `ap_altitude_hold`, and the user asked for a filter that takes what an author half remembers (user, 2026-11-29).
It takes fsc-editor's rules for its variable search (fsc-editor, `src/renderer/src/lib/var-search.ts`): separators and capitals split a key into words, each word of a name has to be part of one of the key's words, in any order, and a name typed with no spaces, as `battery1`, finds `battery_1`.
Commas still separate names, any of which a row may match.
We left out the rest of that search: its ranking, since a log keeps its rows in time order; its initials, as `bss`, which with no ranking would let through every key holding those letters in order; and its quotes, since an author wrote the keys and they're short.
[06-the-sync-log](06-the-sync-log.md) gains a note of it.

## 2026-11-29: The recorder's Play clears the Sync log first, and the log's two options are settings

The user asked for the Sync log to start empty at each playback, as a Clear before Play does by hand (user, 2026-11-29):

- `serve` empties its rows, and the view with them, as it sends the recorder's Play to the core, so the rows of the playback putting the cockpit back are the log's first, and `Hide playback catch-up` can hide them.
  The MCP server's `play` presses the same Play, so it clears that server's log too.
- Clear is a split button: Clear empties the log on a click, and a chevron beside it opens a menu with one line, `Clear when you press Play`, on by default.
  The chevron stays on with no rows, so the option can be set before the first playback.
- That option and `Hide playback catch-up` are VS Code settings, `dualInput.syncLog.clearOnPlay` and `dualInput.syncLog.hidePlaybackCatchUp`, since the filter lived in the view's page, which VS Code drops while the view is hidden, so it came back on each time the log reopened.
  `serve` reads the first from the `dualInput` settings it already takes.
- The kit gains shadcn's button group and its `icon-xs` button size for the split button, the group's rules written without the `:has()` Coherent GT drops ([coherent-gt](../architecture/coherent-gt.md#css)).

[06-the-sync-log](06-the-sync-log.md) gains a note of it.

## 2026-11-28: One dev page draws the profile extension in a copy of VS Code's window, which the screenshot tool pictures

The user asked for the Dual Input panel's and the Sync log's dev pages to become one, set out as the EFB app's was, and drawn inside a copy of their VS Code window, with VS Code's parts plain and ours real, so the screenshot tool can picture the extension where an author sees it (user, 2026-11-28).
`profile-extension` in `tools/lib/dev-pages.ts` replaces `profile-panel` and `sync-log`.
It draws a VS Code window of 1,300 by 886px, the size of the user's at 100% scale, holding the real panel, the real Sync log, and an editor of the 58P's profile, beside a navigator of its 54 scenes in blocks by situation, each a fixed ID such as `run-switch`, with toggles for the theme and the two views' sizes.

- The window copies VS Code 1.148's, which the user's screenshot showed: each part a card with rounded corners on the window's color, and the open tab of the editor, the panel, and the side bar joined to its card's body.
  Its places and sizes come from the screenshot's pixels, and its colors from the default themes Dark 2026 and Light 2026 (read in VS Code 1.148.0, `theme-defaults/themes/2026-dark.json` and `2026-light.json`).
  A first draft copied the flat layout of Dark Modern from the theme files alone, and the user turned it down as an old VS Code.
- Its icons are VS Code's own, from `@vscode/codicons`, a dev dependency.
- The editor's colors come from the profile grammar, run by vscode-textmate and vscode-oniguruma, the libraries VS Code highlights with, under the manifest's palettes.
  Its lenses, boxes, sticky scroll, and breadcrumbs follow from the panel's state as `serve` would draw them.
- The text is Consolas, VS Code's own font on Windows, at the user's 12.5px on 17px lines.
  The font isn't the user's: their settings name Lilex, which the development machine lacks, so their VS Code falls through to Courier New, the last font the setting names.
- Other extensions' parts are left out, and VS Code's logo is VS Code's own `media/code-icon.svg`.

`node tools/screenshots.ts profile-extension` pictures each scene's whole window at 2x into `docs/screenshots/profile-extension/`, about 130 KB a picture, and each picture's layout names the editor, the Sync log, the Dual Input view, and the status bar, so the docs site can crop to one.
[01-the-build](../build/01-the-build.md) gains a note of it.
[05-the-recorder](05-the-recorder.md), [06-the-sync-log](06-the-sync-log.md), and [08-the-mcp-server](08-the-mcp-server.md) each gain a note naming `profile-extension` as the page that replaces the one their drafts were refined on, `profile-panel` or `sync-log`.

## 2026-11-28: The 58P's two-client case lost nothing in the merge, and its two slowest inputs are the session's bundle and a client's open, each near 1ms

We asked why the authoring case "the slice for the 58P's profile stays under a message's 64 KiB, and each round, with two clients served, under a handler's 1ms" took 909µs on stage 22o's own tree and 1,080 to 1,104µs after its rebase onto stages 22l, 22m, and 22n, as [the entry on stage 22o's budgets](#2026-11-28-the-mcp-server-adds-at-most-06ms-to-a-tool-call-and-two-clients-of-the-58ps-profile-keep-the-cores-handlers-within-1ms) says.
We expected one of the three stages to have slowed the slice's build.

Run alone 5 times on each tree, alternating, on our development machine with MSFS 2024 closed, the two trees measured the same ([results](../../../experiments/areas/profiles/results/2026-11-28-58p-two-clients-case.txt)):

| Tree | Slowest input in each run | Runs with an input over 1ms |
| --- | --- | --- |
| `aa16067d`, stage 22o before its rebase | 1,004, 881, 1,232, 914, and 976µs | 2, with 1 each |
| `3b4fd49f`, main after the merge | 911, 958, 955, 1,194, and 895µs | 1, with 1 |

So the merge cost nothing we can measure, and 909µs was one run from a spread both trees share.

A timing patch, which the results hold, gave each input over 500µs by the units whose handlers ran in it.
Two inputs came near 1ms in every run, and neither is one of the rounds the case is named for, each of which builds two slices:

- The session's 58P bundle, arriving from its job as about the 130th input, took 874 to 1,110µs: state sync's engine 241 to 315µs, sim variables' watch of the engine's names 226 to 307µs, the sim service's 9 calls 198 to 301µs, and the profile loader 114 to 181µs.
  Every case that flies the 58P pays it, with one client or two.
- The first client's `authoring.open` of the 58P's 230 names took 817 to 1,070µs, and the second's 706 to 908µs.
  In the first, `clients` took 151 to 228µs to read the command, sim variables 119 to 163µs to start the watch, and the 178 values it already held reached authoring in about 80µs.
  `Names::open` took the rest, 426 to 586µs, spread across its steps: over the 2 runs with timers on them, reading the names took 150 and 167µs, writing their keys 135 and 169µs, and starting their watch 114 and 155µs.

Those rounds took at most 420 to 577µs over 11 runs.

The bench allows one input over 1ms in a run, for a pause of Windows' ([cores.ts](../../../tools/bench/cores.ts), `checkHandlers`).
The bundle's input took that allowance in 3 of the 10 runs without the patch, so the case fails whenever the first open goes over in the same run, as the first run after the merge did with 3 inputs over 1ms.
Sets in place of `Names::open`'s two searches of the names before each one saved nothing measurable, so the code stays as it was.
Changed: nothing yet; giving the case its margin back is a design call, and affects no design doc until it's made.

## 2026-11-28: The MCP server's status gives the aircraft's package folder, since its path doesn't find the aircraft on disk

The sim case's `status` gave the 58P as `bksq-aircraft-baronpropress`, the path a profile's variants name, which is only its folder's name under `SimObjects\Airplanes\`, with nothing naming the package that holds it, so an AI couldn't find the aircraft's files from it as [08-the-mcp-server](08-the-mcp-server.md#left-out) expected.
The status line inside it had an `aircraft` of its own, the profile's maker and name, so the answer held two fields of one name (user, 2026-11-28).

Changed: `authoring`'s status carries the loaded aircraft's package folder on this PC, which the sim service finds while a session is held, from the same search as the aircraft's facts (read in `src/platform/sim-service/src/aircraft.rs`, `package_folder`).
The core serves clients on this PC alone, so the folder, which can name the pilot's home folder, never reaches the crew.
The MCP server's `status` gives `aircraft` as its `path`, its `title`, and its `package`, and leaves the profile's name to `profile` alone.
`title` is `A:TITLE` as the sim gives it, which for the Baron ends with its livery's title, as the session log measured on 2026-11-17; nothing joins the two, and a field of its own for the tail would add nothing a profile needs (user, 2026-11-28).
The bench's cores find no packages folder, so the field is unmeasured until the next session in the sim.

## 2026-11-28: In the sim, Claude Code in the Claude desktop app ran each of the MCP server's tools on the 58P, and Build's bundle reached the real local folder

Stage 22o's case in the sim, alone in a session's flight in the Black Square Baron 58P, on main's build (measured on MSFS 2024, 2026-11-28, [results](results/2026-11-28-mcp-in-the-sim.txt)).
The island's Set up wrote the launcher, `release.txt`, and `0.1.0\` into `%APPDATA%\DualInput\mcp\`, and Claude Code took the command its Claude Code button copies, `claude mcp add --scope user dualinput -- "<launcher>"`, reporting the server connected.
A Claude Code 2.1.330 session in the Claude desktop app then ran each tool once, and each did what [the design's case](08-the-mcp-server.md#cases) asks:

- `run` on the left fuel pump's switch sent its one write and read it back, and after an edit of its write on disk to `.repeat(2)`, with no build, sent the write twice.
- `build` of an edit gave a new hash, and `status` then had the session running it from the local folder, so a write from inside the Claude desktop app's package reached the real `%APPDATA%\DualInput\profiles\local\`, which the core reads; the package's own `LocalCache\Roaming` held no `DualInput` folder.
- `record`, `stop`, and `play` around the author flipping the beacon on and off: the playback's two flips arrived 2.127s apart, as recorded, each landing within 35ms; and `play` right after an edit that wasn't built refused, saying to build first.
- `status`, `values`, `format`, `sync_log`, and `panels` gave what the tools say.

The AI found ten things unclear, and these changed: `status` reads the recorder once the bundle of the files as they stand has settled, where it read it one call behind an edit; the tools' descriptions say what `status`'s `aircraft`, `runs`, and `differs` hold, and what the fields of `run`, `sync_log`, `panels`, and `stop` mean; `values` gives each row's entry and takes an entry to keep to, where it gave about 200 rows of the whole file with line numbers alone; `play`'s refusal says the recording is kept, where it read as if the recording was gone; and `format` says how many lines it changed.
Left as they are, each the Sync log's or the core's own: a build whose hash equals the bundle the session runs leaves that bundle in place, and `status`'s `local` false; the Sync log doesn't mark a Run's rows apart from a pilot's change; and its verdict `sent` doesn't say whether anyone was there to take it.
[08-the-mcp-server](08-the-mcp-server.md) gains a note of `values`' entry.

## 2026-11-28: The Sync log exports itself as text, every row whatever its filters hide

The user asked for a way for an author to send us the Sync log of a sync that went wrong (user, 2026-11-27).
An Export menu beside Filters copies the whole log as text, or saves it to a file the author picks, as `sync-log-2026-11-27-1942.txt`.
The text reads as the log does, a line for each row by its time, entry, cause, value, and latest step, then each of its steps and notes, in the view's words, so it reads in a message or an issue with no tool.
It holds every row the log keeps, a playback's catch-up included, since the row someone filtered out is often the one that explains the rest, and the menu says how many rows that is.
The extension makes the text from its own copy of the rows and copies or saves it, so the webview never touches the clipboard or the disk.
[06-the-sync-log](06-the-sync-log.md) gains a note of it.

## 2026-11-28: The MCP server adds at most 0.6ms to a tool call, and two clients of the 58P's profile keep the core's handlers within 1ms

Stage 22o's [budgets](08-the-mcp-server.md#budgets), measured on our development machine on 2026-11-28 with MSFS 2024 closed ([results](results/2026-11-28-stage-22o-bench.txt)):

| Budget | Measured | Against |
| --- | --- | --- |
| What the launcher and the server add to a tool call | At most 0.6ms over 20 `status` calls, which read the view `serve` last sent and ask `serve` a command it answers at once | 10ms |
| What the two programs add to the `.vsix` | 1.64 MB: the launcher 0.72 MB and the server 0.92 MB packed, of 1.44 MB and 2.05 MB, in a 7.57 MB `.vsix` | 5 MB |
| An input's handler with two clients each watching the 58P's 230 names | The slowest took 909µs, none over 1ms | 1ms |

On main, after the merge with stages 22l, 22m, and 22n, the 58P's case with two clients is at its budget's edge: its slowest input took 1,104µs, 1,080µs, and 1,084µs over three runs, the first with 3 inputs over 1ms, which failed it, and the others with 1, which the bench allows; why it lost the margin it had before the merge is a follow-up.

The whole bench passed 211 of its 212 tests.
The one that failed, `clients-panels`' "no cockpit panel raises no trouble under a profile whose panel modules need none", failed on its own test: it removed the 58P's `displays: BlackSquareTablet` to leave a profile that needs no panel, and the 58P has written its displays as a list since a refactor on 2026-11-26, so the display stayed and pointer sync rightly wanted a panel.
With the test removing the list, the scenario passed 8 of 8.

The launcher's switch, which its own tests cover only in parts, passed 7 checks by hand, with a stand-in for an older release's server that answers `initialize` and then asks for another release: the launcher started that release's real server, replayed `initialize`, and answered the waiting `tools/list` on the AI tool's connection; a release whose folder wasn't there failed to download, with GitHub's 404 in the waiting request's error, and the next request, once the folder was there, started it; and a new start kept `release.txt`'s release and the newest, and deleted the rest.

## 2026-11-27: The Sync log hides a playback's catch-up from a Filters menu, and its toolbar keeps its place

A playback starts by putting every entry where the recording began, so a profile of 200 entries opens each playback with 200 catch-up rows above the changes it plays, and the user asked for a filter (user, 2026-11-27):

- A Filters menu at the toolbar's right holds `Hide playback catch-up`, on by default, with the count of such rows; a crew member's catch-up and a playback's recorded changes always show.
- The button tints and counts the filters hiding rows now, rather than those turned on, so it lights up only once a playback's catch-up arrives.
- A log of nothing but hidden catch-up says `Playback catch-up filtered out`, with a link that shows it.
- The row count sits beside Filters, first in the group at the right, so it grows leftward and Filters and Clear stay put; a switch left of the count moved each time the count changed width.
- A later filter becomes a line of the menu rather than a control in the toolbar.

We tried a switch in the toolbar first, shown only over a playback's catch-up, before the menu.
[06-the-sync-log](06-the-sync-log.md) gains a note of it.

## 2026-11-27: Stage 22o's code review found Play acting on text from before an edit, and tools crossing on one panel

The review of stage 22o's code found these, which the stage's tests hadn't, and each is fixed.

- **Record and Play.** The MCP server read the recorder's view straight after telling `serve` of an edit, and `serve` changes that view only once the edit's bundle builds, 300ms and a build later (read in `tools/profile-builder/src/serve/sim.rs`).
  So Play right after an edit that wasn't built played the bundle the session pinned, the case [the recorder's own rules](08-the-mcp-server.md#the-tools) exist to stop, and an author pressing Play in the island that soon after typing would have done the same.
  `serve` holds Record and Play as it holds a Run, until the core has the bundle of the text as it stands, and sends each of Record, Stop, and Play only while the recorder's view has that button on; the tool answers with the recorder's reason when it didn't act.
- **Run.** The tool read what Run sent from the panel's preview after the Run, which `authoring` plans again once the entry moves, so a toggle that reached its value showed nothing sent; it answered 1.2s after the core took the Run, before a stepping write's later steps; and it ran with no value typed first, so the Sync log's note of the Run had the empty field's plan.
  The tool types the value, as an author does, runs it, and answers once the entry's readings have held still for 1.2s, giving the plan `serve` sent with the Run.
- **Tools at once.** An AI tool can call tools at once, and `serve` holds one panel for each client, so two Runs could cross, one entry's value going to the other's.
  Run, Panels, and the recorder's tools take the panel one at a time.
- **Status.** The status line's `unpinned` says the files differ only with a crew, and its aircraft is the profile's name, so the tool gave neither the aircraft's path nor whether the files differ, which the design promised.
  `serve` answers a command of the MCP server's, `dualInput.status`, with both, once the bundle of the files as they stand has reached the core.
- **The launcher's cleaning.** At its start the launcher deleted every release's folder but `release.txt`'s, so a folder an updated extension's `serve` had copied in for the core's next release went, and the launcher downloaded it again, or with no network started nothing.
  It keeps the newest folder as well.
- **Smaller.** A Run in a file outside the session's profile said to check the value, after 10s, and says the file isn't the profile; Values waited 3s for boxes on a file that hadn't changed, which `serve` doesn't send again, and answers at once; Format said a file that doesn't parse was laid out, and gives its errors; Build gives warnings beside errors, each with its severity; the Sync log tool gives every row, not the newest 50; a server that didn't start says why rather than that it isn't set up; and a tool the server doesn't list is a protocol error, as MCP has it.

Left untested by the stage's tests: the launcher's swap end to end, and its retry after a failed download, which need a program standing in for a server of another release, and which the entry of 2026-11-28 tested by hand; the real download, which [stage 23](../build/plan.md#23-v1s-release) tests; the launcher renamed aside while it runs; and one TypeScript runtime for a client that takes no completion.
[08-the-mcp-server](08-the-mcp-server.md) gains a note of the first, third, and fifth.

## 2026-11-27: The MCP server's island copies its setup rather than showing it, and a failed setup says so in one line

We drafted [the MCP server's island](08-the-mcp-server.md#the-island) on the panel's dev page, and the user set its words and layout by eye (user, 2026-11-27).
The design had the set-up state show the snippet, with a button that copies it.

- Not set up: "Hook your AI agent up to Dual Input's dev tools.", with Set up at its right, since the line should say what the island does for an author.
- Set up: two buttons, Claude Code and JSON, with nothing above them, since the buttons say what they copy and an author pastes each once.
  Claude Code's copies `claude mcp add --scope user dualinput -- "<launcher>"`, at the user's scope, so it works in every folder an author opens Claude Code in, since the server finds each profile's workspace from its file's path.
  JSON's copies the `mcpServers` block.
- Failed: one amber line, "Couldn't set it up.", then the file or folder and the error, and Try again as a link at its end.
  So `serve` sends the reason alone, as `C:\...\mcp: Access is denied. (os error 5)`, and the island words the rest.

The island is 72px tall once set up and 80px before, at the side bar's 300px.
[08-the-mcp-server](08-the-mcp-server.md) gains a note of it.

## 2026-11-27: An MCP server run from another data folder built into the pilot's own local folder

The first run of the MCP server end to end, a script standing in for an AI tool and driving the launcher in a throwaway data folder, built the 58P's profile into the real `%APPDATA%\DualInput\profiles\local\` (measured on our development machine, 2026-11-27).
`serve` takes the core's data folder and its local folder from two settings, and with the local folder's empty it takes `%APPDATA%`'s, whatever data folder it was given (read in `tools/profile-builder/src/serve.rs`, `local`).
On a pilot's PC the two are the same folder, so only a bench or a throwaway layout tells them apart.

Changed: the MCP server answers `serve`'s `workspace/configuration` with the local folder inside its data folder as well, so its builds go where its core reads them.

## 2026-11-27: `rmcp` in the root workspace gives the loop's crates getrandom, so the MCP server is a Cargo workspace of its own

We asked whether the MCP server could sit in the root's Cargo workspace, as [08-the-mcp-server](08-the-mcp-server.md#how-it-works) has it.
We expected yes, since no loop crate depends on the server.
The map check failed every loop crate on its rule against I/O, each reaching `getrandom` through the kernel's `uuid` (measured on our development machine, 2026-11-27).
Cargo turns on a crate's features for every crate one build holds, and `rmcp`'s `server` feature takes `uuid` with `v4` (read in rmcp 3.12.0, `Cargo.toml`), which the kernel's `uuid` keeps off so the loop draws IDs from its seed.
Tauri failed the desktop app the same way ([build log](../build/log.md#2026-11-01-tauri-in-the-root-workspace-gives-the-loops-crates-getrandom-so-the-desktop-app-is-a-cargo-workspace-of-its-own)), and the server is built on `server`, so leaving a feature off can't avoid it.

Changed: `src/apps/mcp-server` is a workspace of its own, with its own `Cargo.lock` and `target/mcp-server`, and the root's `exclude` names it, as it names the desktop app.
Its lock started as a copy of the root's, so the two pin the same versions of what they share, tokio among them.
`tools/build.ts` builds it apart, `tools/check.ts` runs its Rustfmt, Clippy, and tests apart and fails if its version differs from the root's, a release writes its version, and the map check reads its source.
It depends on no crate of ours, so `messages::HASH` has nothing of it to cover.
Its release build repeats the root's `lto`, `strip`, and `panic = "abort"`, so a panic on any of its threads ends it, and the launcher starts it again at the AI tool's next request.
The launcher stays in the root's workspace, since its `reqwest` and `zip` are the ones `tools/msfs-sdk` builds already.

Affects [08-the-mcp-server](08-the-mcp-server.md), whose note at the top names this entry, and [the workspace](../architecture/02-code-map.md#the-workspace), whose note of stage 22o does too.

## 2026-11-27: Claude Code 2.1.284 and 2.1.330 open with MCP 2025-11-25's `initialize`, so the MCP server speaks both revisions

We asked which MCP revision Claude Code speaks to a stdio server it starts, the first case of stage 22o, since [the MCP server](08-the-mcp-server.md) was to speak only 2026-07-28.
We expected 2026-07-28, which the TypeScript SDK speaks.
[p05-mcp-revision.mjs](../../../experiments/areas/profiles/p05-mcp-revision.mjs), a stub server that logs what it receives, found that both Claude Code on our development machine's path, 2.1.284, and the one the Claude desktop app runs, 2.1.330, open with `"method":"initialize"` and `"protocolVersion":"2025-11-25"` (measured on our development machine, 2026-11-27, [results](../../../experiments/areas/profiles/results/p05-mcp-revision.txt)).
So a server that speaks only 2026-07-28 can't serve Claude Code.

Changed: the MCP server speaks 2026-07-28 and 2025-11-25, whichever its client opens with, and its launcher keeps a 2025-11-25 client's `initialize` to replay to each new server it starts (user, 2026-11-27).
Affects [08-the-mcp-server](08-the-mcp-server.md#the-mcp-revision-and-the-library) and [stage 22o](../build/plan.md#22o-the-mcp-server).

## 2026-11-27: MCP's newest revision, 2026-07-28, drops the opening handshake, and the official Rust SDK speaks it in beta

We asked which MCP revision and which Rust library [the MCP server](08-the-mcp-server.md) should use.
We expected the 2025-11-25 revision, whose `initialize` handshake the server's launcher would have to replay to each new server it starts.
We found a newer revision, 2026-07-28, which retires `initialize`, `initialized`, and the `Mcp-Session-Id` header, and has each request carry its protocol version, its client's identity, and its client's capabilities in `_meta` (documented, [the 2026-07-28 specification](https://blog.modelcontextprotocol.io/posts/2026-07-28/), read 2026-11-27).
Its post says the TypeScript, Python, Go, and C# SDKs speak it, and Rust's "in beta".
`rmcp`, the official Rust SDK, is at 3.12.0, released 2026-11-26, depends on tokio, which docs.rs lists among no optional dependencies, and gives a stdio server behind its `transport-io` feature (documented, [rmcp's releases](https://github.com/modelcontextprotocol/rust-sdk/releases) and [docs.rs](https://docs.rs/rmcp/latest/rmcp/), read 2026-11-27).
None of these pages says which revision Claude Code speaks.

Changed: the MCP server speaks only 2026-07-28, through `rmcp`, so its launcher replays nothing when it starts a new server, and stage 22o starts by checking which revision Claude Code speaks (user, 2026-11-27).
Affects [08-the-mcp-server](08-the-mcp-server.md#the-mcp-revision-and-the-library).

## 2026-11-26: The hint at the end of a `watch:` line goes, since an author who wants a verdict opens the Sync log

After using stage 22i's Sync log, the user judged the hint after each entry's first box, its latest step as `landed 84ms`, unnecessary: it repeats the log's verdicts on every watched line, beside the live values an author reads the line for, and an author who cares about a verdict opens the log (user, 2026-11-26).
A stopped entry still raises state sync's notification, and every word keeps its definition in the log.

Changed: `serve` sends the boxes alone, without a hint or the index of each entry's latest row that found it, and the extension draws the boxes alone, in one decoration type for each kind of box, which takes away the retry that kept the hint's types ordered after the box's.
[06-the-sync-log](06-the-sync-log.md) gains a note of it.

## 2026-11-26: In the sim, the Sync log's five cases passed on the 58P, and a step reached the extension 1.2ms after its input at p95

We ran `tools/sim/sync-log.ts` on MSFS 2024, alone in the Black Square Baron 58P Professional 0.1.1, cold and dark at a stand, to see whether the log holds up against the real core and sim, and to measure [a step to the view](06-the-sync-log.md#budgets) against its 150ms at p95.
We expected the cases to pass and the step to come well inside its budget, since state sync sends each engine call's steps in one message as the call returns.

All five passed (measured on MSFS 2024, 2026-11-26, [the run's report](results/2026-11-26-sync-log-in-the-sim.txt)):

- The beacon switch, flipped on and off twice by hand, gave 4 rows, one per flip, each a local change, then sent.
- The recording, of the battery, the heading knob, and the autopilot's ALT and VS buttons, held every change the stream sent of each: `battery` 2, `heading_bug` 64, `ap_altitude_hold` 2, and `ap_vs_hold` 1.
- Playing it back first put back the cockpit's state at Record, as 180 rows from the playback, each with a catch-up's value.
  It then played each recorded change as a row of its own: `battery` 2 of 2, `heading_bug` 64 of 64, `ap_altitude_hold` 2 of 2, and `ap_vs_hold` 1 of 1, and 3 more of entries the recording moved with them, `flight_director` twice and `ap_altitude` once.
  Of the playback's 252 rows, 72 landed, read back 32ms after their first step at the median and 133ms at most; 179 found the cockpit already at their value, as most of the putting back did; and 1 ended on a token used.
- A step reached the extension 0.4ms after its input at p50, 1.2ms at p95, and 2.1ms at worst, over 1,014 steps in 438 messages, against 150ms at p95.
- The core's replay of its recording replayed 64,553 inputs, and all 178 checkpoints matched.

A first run's recording case confused the pilot running it: right after the battery came on, the Baron's heading seemed to move on its own, likely the HSI's card swinging as its gyro spun up (unverified), so it read as the script moving the knob.
The guided prompts don't say that the recorder records only what the pilot does from Record to Stop.

Nothing in the design changes.
Docs affected: none.

## 2026-11-26: The Sync log's copy pass renamed five steps, dropped `goes`, and draws a bug in the profile in red

A copy pass over every word in place, on the dev page's `Every word` scene, asked whether each word and its definition reads once for an author who hasn't read the engine.
We expected the definitions to change and the words to hold.
Five words changed with them, and so did the look of a bug and of a value (user, 2026-11-26):

- `not sent before Ready` became `not sent during preflight`, `shadow taken` became `shadow restored`, `waits behind` became `waits for`, and `brought` became `now reads`, in the engine as in the log, since the log and the code share one word for each thing; the engine's queue of waiting writes is `waiting`.
- `unchecked` became `warning skipped`: the engine checks a following machine's write of what the pilot flying owns like any other, and only skips the `never landed` warning when it doesn't read back, so "unchecked" named something that didn't happen, and the user couldn't tell what the step meant from it.
- `withdrawn` always names its reason after a colon, as `stopped` does: `lost`, or the new `undone`.
  Before, only `lost` showed, after a comma, and the other reason went unnamed.
  So `withdrawn`'s definition says what withdrawing is, and each reason's definition says why.
  A colon comes before a second word that says why, and a comma before one that adds a further fact, as `read back 1, landed`.
- `goes` left the log: the step after it lands at the same moment and already shows the write's turn came.
- A bug in the profile shows in red, on the step that met it and on its row's line (user).
  The bugs are a write function that threw, an entry stopped because its function failed to compile or ran out of time or memory, a read the sim refused, and an event entry whose write sets a variable from an event that carries no value.
  What the aircraft or the sim did wrong stays in the kit's warning amber.
- A value in the log takes the profile's syntax colors, teal for a number and the string color for a text, where [the draft](#2026-11-25-the-sync-logs-draft-shows-a-steps-time-only-where-time-passed-and-a-live-value-turns-lime-everywhere) gave every value lime: each is what a step saw or wrote at its time, and lime means the sim's value right now, in the box after a `watch:` line and in the Dual Input panel's Run (user).
- The Dual Input panel's title bar has a button of VS Code's own, Show Sync log, so an author who reads the side bar doesn't miss the log in the bottom panel; the log's tab keeps the name Sync log, since a second view of ours in the bottom panel couldn't share a tab name of Dual Input with it (user).
- `ignored` and `ignore expired` carry the event the entry's `ignore` lists, as `ignored K('TOGGLE_STARTER1')`, which the engine knew and the step left out.
- Each word's definition is a sentence or two of what happened, in the words the profile format gives an author, at most 34 words, which the words' test checks: a step's own act in the past tense, waits included, since the log is a record, and a rule or what still holds in the present (user).

Docs affected: [06-the-sync-log](06-the-sync-log.md), in a note of this entry; [05-units](../sync/05-units.md), whose note of stage 22i gives the new words; and [interface decisions](../interface/decisions.md#the-apps-take-shadcns-luma-look-at-a-4px-radius-on-neutral-grays-with-tailwinds-sky-300-as-the-main-color-and-geist), whose live-value lines give the Sync log's values the profile's syntax colors.

## 2026-11-25: The Sync log's draft shows a step's time only where time passed, and a live value turns lime everywhere

Refining the Sync log's view by eye with the user, on its dev page, asked whether the design's view held once drawn.
We expected the words and the look to change, which the design leaves to the draft, and the rows and steps to hold.
They held, as a row that opens in place to its steps in order, and two parts of the design changed (user, 2026-11-25):

- **A step's time shows only where time passed.** [06-the-sync-log](06-the-sync-log.md#what-an-author-sees) gives each step its time from the row's first; the draft shows it, as `+212ms`, only on a step that came later than the one before, since most steps take no time and an author reads their order, not their milliseconds (user).
- **A live value is lime.** [04-the-extension-in-the-sim](04-the-extension-in-the-sim.md#the-box) draws a watched value in our sky, after fsc-editor's blue box, where blue meant the sim alone; sky is our main color here, and green already means a session's sync is on, so a value read from the sim takes a lime of its own, the kit's `live` ([interface decisions](../interface/decisions.md#the-apps-take-shadcns-luma-look-at-a-4px-radius-on-neutral-grays-with-tailwinds-sky-300-as-the-main-color-and-geist)), in the box after its line, in the Dual Input panel, and in every value the Sync log shows (user).
  Teal, the profile's color for a number, then means only a number its author wrote.

The draft also settled these, which the design left to it:

- Entry keys and the parts of a write's name calls take the token colors the extension's manifest gives the profile grammar's scopes, the ones VS Code paints a profile with, in the palette the profile takes (user).
- An open row rises into a card, its steps run down a rail with a mark on each, and each row's verdict carries an icon: trouble, done, under way, or ended with nothing to do.
- The kit gained shadcn's empty state, in its Luma style, with a compact size for a short panel, a flat look for a field over a list, and a link in the text's own color.

A panel 640px wide left the verdict's column no room, since a grid shares the room out to the columns before it first, so the column keeps 8rem.

Docs affected: [06-the-sync-log](06-the-sync-log.md) and [04-the-extension-in-the-sim](04-the-extension-in-the-sim.md), each in a note of this entry.

## 2026-11-25: Building stage 22i's Sync log changed five parts of its design, and its log costs nothing while off

Building the Sync log ([06-the-sync-log](06-the-sync-log.md)) and its code review asked whether the design held as written.
We expected it to.
It held in most of its parts, and these five changed, each with the user, on 2026-11-25:

- **A takeover moves a run's values.** When a newer row of an entry takes over an older row's stepping write, the values the older row's steps left pending, and a counting entry's tokens, belong to the newer row from then on, whether the log is on or not. Before that fix, a reading that lagged the steps read back on the older row, which could end `landed` at a value it never reached, as a crewmate's course knob turned 90 to 95 and then to 100 showed in an engine test.
- **Keys, not names.** A row, a step's links, and the hint name an entry by its key, since an author writes the key and the filter box matches it, so `serve` looks up no `name:` (user).
- **The extension keeps a copy of the rows.** `serve` keeps the last 10,000 rows and sends the rows that changed; the extension keeps a copy of them too, since VS Code throws away a hidden view's page, and repaints the view from it when it opens, with no request to `serve` (user).
- **The decisions' cases are the engine's tests.** Each of the design's cases about what the engine decides runs as a test of the engine alone, which checks each step exactly in about 2s; the bench scenario `sync-log` keeps the four that need a core: when state sync sends, whom a row names, a playback's rows, and the log's cost with a lever moving (user).
- **The hint draws in decorations of its own.** VS Code orders two texts after a line's end by class names from a counter every extension shares, so the hint takes two decoration types of its own, made right after the boxes', which the extension makes again once if they sort out of order (read in VS Code 1.147.0's source); the code review judged that it earns its place.

`serve` also keeps the session's profile files once the session ends, so an entry's link opens its line in a closed file after the flight.

The log costs nothing while it's off.
We timed the same engine calls in-process, with the log off, on the stage's starting commit, 30c50a4e, and on the stage's code: 200 entries, each round an arrival, its read back, a local change, and a frame, the best of 7 runs, alternating the two on our development machine at 5% to 9% CPU.
The first cut took 710ns to 754ns a call against 622ns to 692ns, since some branches cloned a value for their step before the log's check and the frame's check gathered what only a step needs; with those behind the check, and the check skipping an empty list of values to compare, the stage's code took 453ns and 461ns a call against 627ns and 635ns.
That last saving is larger than the log's own checks, so their cost can't be read apart from it.

On the bench, with the log on and a lever moved for 3s, state sync sent 247 messages, the largest 253 bytes against the protocol's 64 KiB, and the slowest input took 383µs against the code map's 1ms.

Docs affected: [06-the-sync-log](06-the-sync-log.md), in its note of this entry.

## 2026-11-24: The recorder's messages reached the stream within 3.8ms of their recorded times, and a recording held about 205 bytes an entry

**Asked:** do the recorder's two [budgets](05-the-recorder.md#budgets) hold, a message's arrival within 20ms of its recorded time, a sample's included, and what a recording's message costs in memory; and do the stage's scenarios pass on main with the session's two restart fixes?

**Expected:** arrival within a few ms, since `tape` sets a timer for each message's time, and a recording small enough to need no cap.

**Found:** on our development machine, 2026-11-24, with nothing else loading the PC, `node tools/bench.ts tape flight-model session` passed all 40 of its tests on main at `0eaca55e` with the stage on top, and `node tools/check.ts` passed all 19 checks on the same tree:

- `tape` logs how late its timer handed each playback's messages over, from the inputs' stamps, and the loop's stats for the run give the longest any input then waited in the queue, so their sum bounds how late a message reached the stream.
- Two playbacks of 13 messages each: the timer at most 0.5ms and 0.7ms late, and an input at most 3.1ms in the queue, so at most 3.8ms, against 20ms.
- A playback of 71 samples along a turn: the timer at most 0.5ms late, and an input at most 2.8ms in the queue, so at most 3.3ms.
- `tape` counts what a recording holds on the heap as its lists' slots, spare ones included, and each entry's key and body, without what the allocator adds: 13 messages took 29,830 bytes, most of it the catch-up's payloads at Record, and 71 samples over 3,527ms took 14,528 bytes, about 205 bytes an entry.
- At 205 bytes an entry, an hour of a lever moved without a pause while the aircraft flies, 144,000 entries, holds about 30 MB, so a recording needs no cap (arithmetic).

The stage's code review found that `tape`'s own figure left out the queue's wait, which is why the bench adds the loop's.

**Changed:** nothing; each budget holds.

**Affects:** [05-the-recorder](05-the-recorder.md)'s budgets.

## 2026-11-24: In the sim, playbacks flew the 58P back along its recorded paths, with `Follow` from Play to the end

**Asked:** do the design's two [cases in the sim](05-the-recorder.md#cases) for flying the recorded path hold in the 58P: the aircraft back where it stood at Record, the path flown with the cockpit's changes, and control back at the end?

**Expected:** what the bench's path case found in the entry below.

**Found:** in MSFS 2024, 2026-11-24, with the tree's release core, in the Black Square Baron 58P Professional 0.1.1 in the air, in a session of one ([the core's lines](results/2026-11-24-flight-model-replay-in-the-sim.txt)):

- The user made 6 recordings, of 4.1s to 175.4s, and each took 20 samples a second, from 81 in 4,077ms to 3,506 in 175,379ms.
- 4 of them held no cockpit change, one held 111 changes in 18.5s, and one 56 in 175.4s.
- Of 10 playbacks, 5 ran to their end, each within 1ms of its recording's length, the user stopped 4, and 1 stopped as the user went to the sim's main menu, which ended the session.
- Each Play started `Follow`, and each end or stop started `Lead` again, in the same input.
- The loop took 8 to 23 inputs over 1ms a minute, of about 26,000, alike in the minutes a playback ran and those it didn't.

The user watched each playback and found that it worked well.

Not measured: how far the aircraft strayed from its recorded path in the sim, and whether the 4 playbacks with no cockpit change put the aircraft back at once or eased it back over 3s.
The user judged that the second doesn't matter.

**Changed:** 05-the-recorder's known limits take the ease back over 3s, and its cases in the sim drop the case that would have watched for it.

## 2026-11-24: A playback flew the stand-in's aircraft back along a recorded turn within 0.09m of the recorded path

**Asked:** does a playback put the aircraft back at the recording's first sample at once, hold it there while the cockpit is put back, fly it along the recorded path, and let it go at the end, as [flying the recorded path](05-the-recorder.md#flying-the-recorded-path) has it; and does `Follow` running through a playback leave flight-model sync's own scenario as it was?

**Expected:** the played path within 5m of the recorded one, and `flight-model` passing as before.

**Found:** on our development machine, 2026-11-24, `node tools/bench.ts tape flight-model` passed all 7 of `tape`'s tests, the new path case among them:

- A recording of 3,536ms, with a 45° turn in it, held 71 samples, against 20 a second.
- As Play was pressed, the aircraft froze and went back to the recording's first sample in one frame, and held there 2,450ms, while the cockpit stream's test unit held the putting back open for 2s.
- It moved 456ms after the bench saw the playback's messages start, and flew the recorded path, the turn included, within 0.09m of where the recorded aircraft was one time shift earlier.
- Once the playback ended, it was unfrozen and flew on at its recorded speed, and `Lead` ran again.

In the same run, `flight-model` passed 6 of its 7 tests: James's core took 2 inputs over 1ms, the slowest 1,858µs, against one allowed under 2,000µs, while the sim and a review agent ran on the PC.
`node tools/bench.ts flight-model` alone passed all 7, each core with one input over 1ms, at 1,838µs and 1,820µs.

The code review found that a playback timer firing about 25s late, as after a debugger held the core, would hand 500 samples to the kernel in one input, past the 1,000 queued calls at which it panics, so `tape` hands over at most 100 messages an input and the rest in the inputs after.
It also found that when a playback's catch-up has nothing to write, the put-back and the first played sample can reach `Follow` in one frame of our module, which [flying the recorded path](05-the-recorder.md#flying-the-recorded-path) now leaves to a case in the sim.
After the fixes, `node tools/bench.ts tape flight-model` passed all 14 tests, the played path within 0.18m of the recorded one.

Not measured: the memory a recording's samples take.
Not yet run: the design's two cases in flight in the sim.

**Changed:** 05-the-recorder's flying the recorded path, with the unmeasured case of two feeds in one frame, and its cases in the sim.

## 2026-11-24: Stage 22h's recorder passed its bench scenario, and a playback that ended mid-step had left the stream pretending

**Asked:** do the recorder's [cases](05-the-recorder.md#cases) hold on the stand-in sim, and does the cockpit stream's pretend sender leave every other scenario as it was?

**Expected:** each case passes, and the whole bench as before.

**Found:** on our development machine, 2026-11-24, `node tools/bench.ts tape` passed its 5 tests:

- Play put each recorded entry back to its value at Record before the first played change, then played the changes in order, with a lamp's toggle after the heading knob's last step, and a pause recorded as 5,690ms to 5,723ms played as 5,723ms to 5,729ms.
- A second Play made the same calls as the first: 30 `HDG_INC`, 40 `HDG_DEC`, 2 `TOGGLE_LAMP`, 1 `AP_MASTER`, 3 `COM_INC`, and 5 `COM_DEC`, with the same writes.
- No banner notification showed while a playback's catch-up ran.
- A crewmate joining during a playback stopped it, the slice named them, and their catch-up and the messages after it ran with nothing left waiting in their stream.
- Stop while restoring and while playing left nothing waiting, and a crewmate who joined after a Stop mid-step waited on nothing.
- A save stopped a recording and a playback, and Play was refused while the reloaded profile loaded.

The scenario's first run found that a playback that reached its end while a knob still stepped left the stream pretending, so a crewmate who joined then waited on the pretend sender's counter for good: `tape` stopped the stream's pretending only when something ran.
The stage's code review found the same, and `tape` now stops it on every join and unload, after which the scenario passed.
Stop while restoring left a toggle that state sync held behind a knob's steps to go, which [when the recorder works](05-the-recorder.md#when-the-recorder-works) now says.

The whole bench passed 201 of its 202 tests in 57 minutes.
`authoring`'s check that every input takes under 1ms failed, with 2 inputs at 1,505µs early in its run, while other scenarios' cores shared the CPU, and `node tools/bench.ts authoring` alone passed all 8.

In the sim on MSFS 2024, 2026-11-24, the user recorded the 58P's battery, avionics master, heading bug, and left mixture with the tree's core and extension, moved them, and played the recording: the cockpit went back to where it stood at Record, and the changes played in order at their pace.

Not measured: the recorder's budgets of 20ms for a message's arrival, beyond the pause above, and of a recording's memory.
Not covered: the 58P's vertical-mode case, since the stand-in has no vertical-mode rules, and a new value cutting a knob's steps short, which the stand-in's calls can't tell from steps that ran out.

**Changed:** 05-the-recorder's line on Stop.
