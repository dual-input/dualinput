# Profiles: log

What our experiments and the build found about building profiles' bundles and delivering them to pilots, newest entry first.
TypeScript's own compiler type-checks and compiles inside the QuickJS-ng we embed, with the same results as under Node, in about 0.66s for a profile of 300 write functions once it's loaded, which takes 0.24s.
GitHub Pages answers a repeat fetch of an unchanged file with a 304 and no body.
The sandbox's context runs QuickJS-ng's base objects and lacks JSON, Map, Set, Date, and Promise, which level 1's declarations follow.
TypeScript's language service answers inside a write function in about 40ms in QuickJS-ng, and about 3ms in Node.
The probes are [p01-pages-conditional.mjs](../../../experiments/areas/profiles/p01-pages-conditional.mjs), [p02-typescript-in-quickjs.mjs](../../../experiments/areas/profiles/p02-typescript-in-quickjs.mjs), [p03-sandbox-globals.mjs](../../../experiments/areas/profiles/p03-sandbox-globals.mjs), and [p04-language-service.mjs](../../../experiments/areas/profiles/p04-language-service.mjs), and their raw output is in [experiments/areas/profiles/results](../../../experiments/areas/profiles/results).
None needs the sim.

## 2026-12-17: Authoring's check of `O()` paths ran in the sim, and stopped after the first session of a core's run

**Asked:** does the check of an `O()` name's path, which had run only on the bench ([2026-12-03](#2026-12-03-profiles-name-a-components-o-variable-with-o-and-authoring-checks-its-path-in-the-flight)), tell a right path from a wrong one in a flight?

**Found:** on MSFS 2024 SunRise 12.2.282174.999, in the C172SP Classic Passengers, with the user's C172 profile open in VS Code and the core of b7335858:

- In the core's first session, the check said "an O: name's path names no component" of the profile's IFD 540 and IFD 550 paths, which the Classic doesn't have.
  Whether it passed every right path in that aircraft we didn't look at.
- In the next session of the same core, in the same flight, it left every name unchecked, with "the made-up path didn't hold the marker" for each, after 420 lines of "a write named no watch of its unit, or values that don't fit it".
  Authoring closes its connection to the sim at a session's end, and the check kept the write definitions it had made there, so its markers went nowhere.
  An author saw no error on a wrong path from their second session on, until Dual Input restarted.

**Changed:** the check forgets its definitions as authoring closes the connection, and the bench's live values case hosts a second session and sees the marker go out again.

**Affects:** nothing in the designs.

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

## 2026-12-06: The profiles moved to dual-input/profiles, whose CI publishes with release 0.3.0's builder, and profiles.dualinput.app serves from it

**Asked:** whether the profiles could leave Dual Input's repository for one of their own, which checks and publishes them with the builder from the newest release's `.vsix`, with every bundle still fetchable at its old address ([09-getting-and-submitting](09-getting-and-submitting.md#the-profiles-repository), stage 25d).

**Expected:** release 0.3.0's builder to build every profile on `main`, since the release came out after the newest change to the format.

**Found:**

- Release 0.3.0's `dualinput-profile-builder.exe`, from `extension/bin/` in its `.vsix`, built, formatted, and published every profile on local `main`, and its bundles had the same hashes as those Dual Input's CI had published from `main`'s builder.
- `git subtree split --prefix=profiles` took the folder's 30 commits, with `aircraft/` and `modules/` at the root, in 132s on our development machine.
- Each GitHub runner and our development machine checked the files out with CRLF line ends, `core.autocrlf` being true on both, and the builder then found all 12 files out of the format's layout; the profiles' repository's `.gitattributes`, `* text=auto eol=lf`, checks them out as stored.
- GitHub made `pages` the new repository's default branch, since it was pushed first, and a scheduled workflow runs from the default branch, so `main` was made the default by hand.
- Removing the custom domain from Dual Input's Pages settings through the API committed "Delete CNAME" to its `pages` branch, as the account that called it.
- In the profiles' repository's CI: a push published, and added only `builder.txt` where the bundles were unchanged; a pull request whose profile named a `status` the format doesn't take failed with ``error status: `status` is `flawless`, `complete`, `partial`, or `experimental` ``; one that added a copy of the Baron failed with "Two profiles can't cover one folder or preset, so nothing is published"; and a run of the hourly check published nothing while `builder.txt` named 0.3.0, and published again once it named 0.2.0.
- Once the domain moved, `profiles.dualinput.app` served `builder.txt`, which only the new repository holds, the index, the C172's and Baron's bundles, and the oldest of the 16 bundles, each matching the hash it's named by.

**Changed:** stage 25d's code and the profiles' repository, and the notes of stage 25d in [01-format-and-delivery](01-format-and-delivery.md), [02-units](02-units.md), the code map, and the build's design.
Dual Input's own `pages` branch and its Pages site are gone (user, 2026-12-06).

**Affects:** [09-getting-and-submitting](09-getting-and-submitting.md), whose known limits gained the gap a release that breaks one live profile leaves.

## 2026-12-06: An import's `exclude` leaves out entries its module brings, and the profile may define its own under their keys

An import item took only `variants`, and a key defined in two files failed the load, so a profile had no way to drop or replace an entry a module brought, as another aircraft taking the G1000 module without some of its buttons would need.
The user agreed on 2026-12-05 that an import item takes `exclude`, a list of the module's entry keys, with these rules: exact keys only, since a pattern would drop an entry a module adds later; a key the module doesn't have fails the load; a profile replaces an entry by excluding it and defining its own under its key; and a read of an excluded entry fails as a read of a missing entry does.
Excluding a module's displays, and excluding an entry from some variants alone, wait for a profile that needs them.
The user made it a patch rather than a build stage, and chose to have the formatter write `exclude` a line to a key, as it writes `ignore`, over brackets on one line, as it writes `variants` (user, 2026-12-06).

What we built:

- `exclude` is a field of an import written as a key, and a module can't hold it (`IMPORT_ITEM` in `src/engines/profile-engine/src/blocks.rs`), so a module's own import that takes it fails with `module-only`, as one with `variants` does.
- Each of the profile's imports carries its `exclude` (`Import` in `src/engines/profile-engine/src/source.rs`), and a module that another module imports comes in through each of the profile's imports of that other module, carrying that import's `exclude`, so `exclude` reaches the entries of a module's own imports, as `variants` does.
  We chose that over a module's own entries alone, since otherwise a profile would have no way to drop an entry of a module the G1000's module imports: importing that module itself, with `exclude`, would leave the entry coming in through the G1000's import.
- The checker leaves out an entry that every import bringing it excludes, before it reads the entry (`Brought::keeping`).
  So `key-twice` never counts it, neither the program TypeScript checks nor the bundle holds it, and the profile's own entry under its key replaces it.
  When two imports reach one module, an entry that one of them excludes stays wherever the other applies, as `an_entry_two_imports_bring_stays_where_one_keeps_it` shows with `gns`, which imports `adf`.
- An excluded key that names no entry the import brings fails with `exclude-missing` at the key: "`gns` brings no entry `gns_cmo`, so there's nothing to exclude. The nearest is `gns_com`", the nearest being a key a letter or two off, as a missing module's is.
  An import whose module didn't load adds no error for its keys beside its `module-missing`.
- A write function that reads an excluded entry, the profile's or another of the module's own, fails TypeScript's check as a read of a key no entry has does, since its check file's `state` doesn't declare it.
- A core needs no change: a bundle holds no `import`, and at release 0.2.0 too its writer skipped `import` and its checker refused one in a bundle (read in Dual Input 0.2.0, the release commit `db46b1d1`, `src/engines/profile-engine/src/bundle.rs` and `check.rs`), so the bundle of a profile that excludes holds the entries it keeps and nothing new.

The editor's half (`src/engines/profile-language/src/navigate.rs` and `complete.rs`):

- `exclude` completes under an import written as a key, and accepting it writes `exclude:` with a dash on the line below.
  At the dash, the key of each entry the import brings completes, its own module's and its imports', with the entry's name beside it, leaving out keys the list holds on other lines.
  In brackets the next key completes too, but a key the open list already holds isn't left out, since the outline reads a list in brackets only once it's closed.
  The language server hands completion the folder's files for this, as it does Go to Definition.
- Go to Definition goes from an excluded key to the entry in whichever of the module's files declares it, and a hover on the key names the entry, its kind, and that file.
- Find All References and Rename on an entry reach each import that excludes it, so renaming a module's entry keeps the profiles that exclude it loading.
- The formatter puts an import's fields in their table's order, `variants` then `exclude`, and Enter stays at an import's fields' indent until it has both.

The checker skips an excluded entry, so an entry with a mistake that every profile importing its module excludes shows no error until a profile keeps it, which the user accepted as no issue (user, 2026-12-06).
The check of a module's quotes still reads the whole file, so a double-quoted text in an excluded entry fails the load all the same.

Navigation read an entry's key as one entry across the files of every program that holds it, which held while a key named one entry in a program.
With a replacement, Rename on the profile's entry renamed the module's entry too, with the reads of it in every profile that imports the module, and Rename on the module's entry renamed the replacement.
The user asked to fix that, since a rename shouldn't change what its author can't see, and picked having navigation follow each profile's exclusions over refusing such a rename (user, 2026-12-06):

- A `state.<key>` reads, in each program that holds its file, the entries that program keeps under the key (`named_in` in `src/engines/profile-language/src/navigate.rs`), by the checker's rule: a profile's own, or a module's that one of the profile's imports reaching it doesn't exclude.
  Navigation keeps the rule a second time, so `kept` there and `Brought::keeping` say to change both together.
- Go to Definition from a read goes to those entries, Find All References from an entry lists the reads that reach it, and Rename edits the entry, those reads, and each `exclude` that names it.
- A read in a module that reaches one entry in one profile and another in a second, as the G1000 module's script reading `map_range` does when one profile replaces it, fits no rename, so Rename refuses with "A `state.map_range` in modules/g1000.yaml reads this entry in some profiles and another `map_range` in others, so no rename fits them all".
  Find All References still lists that read.
  A profile that has no entry under the key doesn't count, since the read fails TypeScript's check there whatever a rename does.
- Two profiles that import one module and each define an entry the module reads, with no `exclude`, refuse a rename the same way.
  Before, Rename on one profile's entry renamed the module's read and left the other profile reading a key no entry had, and Rename from the read renamed both profiles' entries.
- The language server's TypeScript help inside a module's script came from the first profile that imports the module, which holds none of an entry it excludes, so it goes to the first profile that holds the script.

The code-reviewer agent's review, which the user asked for, found four faults, each fixed or noted above (user, 2026-12-06):

- Rename refused wherever a profile that imports a module had no entry under the key, as `b` in the language's tests, which imports the radio module without the `battery` it reads.
- The language server's TypeScript help went missing inside a module's entry that the first profile importing it excludes.
- Completion left out a key one import of a module excludes from a second import of it too, since it matched the list by the module rather than the import.
- The quote check read excluded entries, where the format's note said the checker skips them whole.

`src/engines/profile-engine/tests/exclude.rs` holds the engine's tests, `a_read_of_an_excluded_entry_fails_until_the_profile_defines_its_own` in `src/engines/profile-build/tests/checks.rs` the dangling read's, `cases.rs` and `indent.rs` in `profile-language` the editor's, and `a_module_script_a_profile_excludes_gets_typescripts_hover_from_another_profile` in `tools/profile-builder/src/serve/tests.rs` the language server's.
We haven't watched it in VS Code or the sim yet.
This affects [01-format-and-delivery](01-format-and-delivery.md) and [03-the-extension](03-the-extension.md).

## 2026-12-06: A check holds only while as many notes say the same, so a note deleted by hand checks no other

After [the review](#2026-12-05-the-test-checks-review-found-delete-checked-passing-a-check-to-the-note-below-with-the-same-words), a checked note deleted by hand still passed its check to the next note with the same words, entry, and field, which took its order.
The user named how that goes wrong on a test flight: an author fixes an entry mid-flight, deletes its passed note while there, and the note below shows passed though nobody tested it, which reads as done (user, 2026-12-06).
Two notes on one entry and field are rare, but every note about no entry shares one group in its file.

Changed:

- A check also names how many of the file's notes say the same about the same entry and field (`of` in `Check`, in `tools/profile-builder/src/serve/test_notes.rs`), and holds only while as many do.
  Deleting one of them, by hand or with Delete checked, or adding one, leaves the others unchecked until they're checked again, or until an undo brings the count back and their checks with it.
  So a check can show a tested note unchecked, and never an untested one checked.
- This replaces the review's fix: `deleteChecked` asks the editor for the edit and leaves the checks alone, and the MCP server's tests tool gives no advice on unchecking.
- Each note in `dualInput/tests` carries its `of`, and the panel sends it with the note's key.

[03-the-extension](03-the-extension.md)'s and [08-the-mcp-server](08-the-mcp-server.md)'s notes of 2026-12-05 hold the rule.

## 2026-12-05: The test checks' review found Delete checked passing a check to the note below with the same words

The user asked for a code review of [the test checks' patch](#2026-12-05-two-test-notes-with-the-same-words-check-separately-each-check-keyed-by-its-notes-text-entry-field-and-order), and the `code-reviewer` agent found these, each of which we confirmed in the code (user, 2026-12-05):

- Delete checked passed a deleted note's check to the note below it with the same words, entry, and field, which took the deleted note's order.
  With two `# @test confirm this works` above `battery_1` and the first checked, the second showed checked once the first was gone, the bug the patch set out to fix.
  `deleteChecked` drops such a check, and keeps every other, so undoing the delete still brings a note alone in its words back checked.
  A note deleted by hand still passes its check down, so the MCP server's tests tool tells the AI to uncheck a passed note before taking its comment out.
- A `test-checks-2.json` that failed to read, as one another program held open, brought back `test-checks.json`'s checks as a missing one does, and the next write would have kept them in place of the keyed ones.
  Only a missing file brings them back.
- A `serve` with no `test-checks-2.json` yet never looked at `test-checks.json` again, so a check an older `serve` made showed only after a command.
  It watches `test-checks.json`'s time until the new file exists, which the carry-over test waits on.
- Renaming an entry, or a blank line put between a note and its entry, unchecks the note, since the entry is in its key; the design's known limits name it.
- The key's four fields live in `Check` and in the panel's `TestKey`, and each says the other holds them.

[03-the-extension](03-the-extension.md)'s note of the patch and [08-the-mcp-server](08-the-mcp-server.md)'s gain what changed.

## 2026-12-05: Two test notes with the same words check separately, each check keyed by its note's text, entry, field, and order

The user found that checking one of two notes with the same words in one file, as two `# @test confirm this works`, checked both (user, 2026-12-05).
The checks file held each file's checks as a set of note texts, so two notes that say the same were one check.
Each note already knows the entry and field it's about, which the Testing panel shows, so the user agreed to key a check by those with its text, and by its order where several notes match in all three, rather than by its line, since an edit above a note would move its check onto another (user, 2026-12-05).

Changed:

- `serve` keys a note's check by its text, its entry, its field, and its order among the file's notes with the same three, from 0 (`Check` in `tools/profile-builder/src/serve/test_notes.rs`).
  Two lines added above the notes leave each check on its note, which the language server's tests show.
  A note with the same words, entry, and field written above a checked one takes its check, since order is all that tells the two apart.
- The checks live in `test-checks-2.json` in the core's data folder.
  An older release's `serve`, which a VS Code window runs until it reloads, reads `test-checks.json` and writes it whole, so had the keyed checks gone in that file, it would drop each one's `entry`, `field`, and `order` the next time it saved a check.
  It never opens the new file.
  Once a new `serve` has written `test-checks-2.json`, a check made in a window still running an older `serve` goes only into `test-checks.json`, so only such windows show it.
- Until a `serve` writes `test-checks-2.json`, its checks start from `test-checks.json`'s, and each of those counts for the one note in its file that says its text.
  A `serve`'s first write matches each to that note's own check, and drops one that several notes say, since nothing tells which of them was checked.
  One that no note says waits in the new file's `by_text`, for a `serve` whose unsaved text holds the note, and goes with Uncheck all.
- `dualInput.tests.check` takes a note in place of its text: its `text`, and its `entry`, `field`, and `order`, as the panel sends them, or its `line` from 0, as the MCP server does.
  `serve` refuses text that names several notes, and says to give the line.
  Each note in `dualInput/tests` carries its `order`, and the panel's own check of a row, ahead of the list `serve` sends back, flips that row alone.
- The MCP server's `check_test` takes `line`, from 1 as the tests tool gives it, to pick one of several notes that say the same text.

[03-the-extension](03-the-extension.md) and [08-the-mcp-server](08-the-mcp-server.md) gain a note of it.

## 2026-12-05: Each write function is checked once for each way what it reads differs, and a save checks only what changed

After variant patterns, the user noticed saves taking longer.
The checks across variants walked an aircraft at each variant's path and one where each two paths in a folder meet, and TypeScript checked every write function once in a file for each set of variants those aircraft carry.
The user's C172 has 11 such sets, so its program held 11 files of 11,093 lines, and TypeScript took 2.96s on it, once loaded (measured on our development machine, 2026-12-05).
The count of sets grows with the square of a folder's paths, and an aircraft family, such as Fenix's A319, A320, and A321, could have far more paths than the C172 (user, 2026-12-05).
And a walk of each two paths misses a problem that only three overlapping variants show.

The user decided (user, 2026-12-05):

- Check each write function against what it can see: what it reads of `state`, on each set of variants it runs on, so most functions get one check.
- Cover every combination of variants an aircraft can carry, with a bound we choose.
- Keep each check's result, in `serve`'s warm runtime and wherever a build runs, so a save checks only the functions that changed.
- Leave the checks that need no TypeScript, `watch-twice`, `variant-none`, and `location-tie`, as they are, and keep them quick on every combination.
- Show "Building" in the status island from the moment a save's build starts until it's done.

What we built:

- The walk takes every set of a folder's presets and patterns that one aircraft can match together, growing each set one path at a time, and only by a path that meets each of its own (`witnesses` in `src/engines/profile-engine/src/variants.rs`).
  It takes an aircraft wherever two patterns meet, as `*a*` and `*b*` meet in `*a*b*` and in `*b*a*`, which closes the first limit of the entry below.
  Where one set of paths meets at several such aircraft, the walk keeps one for each different group of other paths that covers it too, since those paths decide which variants it carries.
  On the family below, the kept aircraft give the same 334 sets of variants as every meeting does, in 21ms against 2.0s.
- Since the editor runs these checks on every pause in typing, the walk stops at 1,000 aircraft, and a profile that needs more fails with `variant-overlap` at `aircraft.variants`.
  The C172 takes 11 aircraft and the family 390.
  Ten patterns that can each match anywhere in a part, as `*_cfm*` can, all match one aircraft together, so the walk needs an aircraft for each of their 1,023 sets, past the bound.
- TypeScript checks each write function once for each different group of entries its `state.<key>` reads reach across the sets of variants it runs on (`program` in `src/engines/profile-engine/src/program.rs`).
  Sets that give it the same entries share one file, which declares only those keys.
  Where the function names `state` any other way, or reads an entry that a set lacks, its file declares that set's whole `state`, since TypeScript's error then prints the type and suggests a key it holds.
  A `state` in a comment or a string counts as a use, which costs a check and misses no read; a read the scan missed would still fail, since the file declares only the keys it found.
  An error names every set its file stands for, as `(on aerial_advertising + g1000, ifd + aerial_advertising + basic)`.
- The language service keeps a file for each set of variants, in the walk's order, that is the first some function runs on, declaring that set's whole `state` for completion, with each function in the file of its first set.
- A `Compiler` keeps two caches (`src/engines/profile-build/src/lib.rs`).
  One holds each check file's diagnostics, keyed by the file's text, the declarations' hash, and whether the file holds an event's function.
  The other holds each function's compiled output, keyed by its text.
  Past 10,000 texts, each cache keeps only what the compiler's last call was handed.
  `serve`'s worker holds one compiler for its checks and its builds, so when a save follows the check that runs once typing pauses, its build finds every function that check already checked.
  driver.js keeps the level's declarations parsed and bound, which TypeScript reuses in every program after, since parsing them took 0.33s of each check.
- CI's build keeps results only within its run, where one compiler builds every profile, and nothing between runs.
  A cache on disk would have to know the builder's and TypeScript's versions to stay true, and CI's run is where a profile gets a check with nothing kept, while a cold build of the C172 takes under 2s.
- The status island shows "Profile", a spinner, and "Building" while a save builds, then "Loading" in the same place, and the bundle's short hash only once the save settles, with In the sim, Not in the sim, or a failed build, as before.
  The user asked for Loading without its hash too, so the line doesn't shift for the second or two a save takes to load (user, 2026-12-05).
  `serve` counts each profile's builds from the job's start to its result, and the MCP server's tools read a building profile as `loading`.

| Built from the command line, or saved in `serve` | Before | After |
| --- | --- | --- |
| The user's C172: 187 functions, 11 sets, built with `dualinput-profile-builder build` | 3.38s to 3.45s | 1.74s to 2.11s, and 2.85s on the new builder's first run |
| The Baron, 3 variants with no overlap | 0.88s to 0.91s | 0.87s to 0.96s |
| A made-up family, `src/engines/profile-build/tests/family/`: 25 overlapping paths in one folder, 116 functions, 334 sets | Fails after 4.3s and 4.8s with `Exception generated by quickjs: Null` | 1.67s to 1.80s |
| The C172 saved in `serve`, the first save after it starts | 3.66s, every save | 1.38s to 1.50s |
| The C172 saved after the check that runs once typing pauses | 3.66s | 50ms to 52ms |
| The C172 saved with no check between the edit and the save | 3.66s | 125ms to 130ms |

We measured each on our development machine on 2026-12-05, at least three runs of each but the old builder on the family, which ran twice, with MSFS 2024 running and holding the CPU at about 50%.
The command-line builds ran the old and new builders one after the other on the same files, and each pair wrote the same bytes.
A save's times are the builder's `build` call that `serve`'s worker makes, once TypeScript has loaded, on a copy of the C172's files with one function edited; the old builder's 3.66s is the same call on that day's earlier C172, of 186 functions.
The C172 built in 2.3s to 2.4s when the user timed it earlier that day, before its profile grew.
The old builder's failure on the family is likely the builder's 128 MB memory budget, past which QuickJS-ng throws (`MEMORY` in `src/engines/profile-build/src/lib.rs`), unverified: a check of every set, 334 files of about 100 functions each, fails the same way in the new builder.
The engine's checks, the walk among them, take 5.5ms on the C172, as before, and 25ms on the family.

Tests: `checks.rs` in `src/engines/profile-build/tests/` holds the C172's and the Baron's profiles in this repository, functions that read an entry some sets lack, a reserved name, and `expect` in an event, each checked by what each function reads and by each set, with the same report; a module imported for `[t1, -cabin]` and `[t1, -engine]` whose entry only the three variants together lack; the family, each function checked once; and a compiler that checks one file after one function's edit, none after an entry no function reads, and builds a second time with nothing new.
`variants.rs` tests every way two patterns meet, a set of three patterns that meet only together, and a walk past its bound; `build-state.test.ts` and `a_save_shows_building_until_its_build_is_done` test the island's Building.

This affects [01-format-and-delivery](01-format-and-delivery.md), [02-units](02-units.md), and [03-the-extension](03-the-extension.md), which gain a note of it.

## 2026-12-05: A push button's press written from outside lands after the write that follows it, so a hold needs a wait before its timeout

The user synced the C172 floats' gear advisory acknowledge button through its input event, `B:LANDING_GEAR_ADVISORY_ACKNOWLEDGE`, and found that on the other machine a press landed but a hold didn't (user, 2026-12-05).

The button is an Asobo momentary push button (read in MSFS 2024 SDK 1.8.1, `ModelBehaviorDefs\Asobo_EX1\Generic\Interior\Templates\ParametersFn\Variants\Interaction_XStates_ParametersFn.xml`, `UPDATE_MOMENTARY_RELEASE_TIMEOUTS` and `PROCESS_MOMENTARY_RELEASE_TARGETS`).
Each `_Set` writes `O:XMLVAR_LANDING_GEAR_ADVISORY_ACKNOWLEDGE_Pos_Push_Hold_Timeout` to the sim time plus 0.15s, and the update releases the button once the sim time passes it, so a clicking pilot's held mouse keeps renewing it.
The button's own `_Set` code fires `H:Generic_Gear_Advisory_Push` on a press and holds `O:SAFETY_Push_Gear_Advisory` at 1 until the release (read in Developer Mode's behaviors debugger).

So the entry writes `_Set` with the button's value, and on a press writes the timeout as 1,000,000,000, as the G1000 module's animation entries hold a button down.
Through the MCP server's Run (measured on MSFS 2024, 2026-12-05, the C172SP IFD Passengers Floats, [results](results/2026-12-05-c172-gear-advisory-hold.txt)):

- With the timeout in the action right after the press, the button went back up 216ms after the press, and the timeout read the time a press writes, not ours: the press landed after our timeout and wrote its own over it.
- With `wait('2 frames')` between the press and the timeout, the button stayed down for the 3s watched, with the safety variable at 1.
- `_Set` 0 released it, with the safety variable back at 0 and no second push event.

The entry waits 2 frames before the timeout.
We tried only no wait and 2 frames, so a shorter wait is untested, and `wait()` holds every other crew change behind it while it waits.
This affects no design doc.

## 2026-12-05: A variant's path may be a pattern, and an aircraft carries every variant that covers it

The C172 Classic has no folder of its own for the IFD: each IFD preset sits in `asobo_c172sp/presets/workingtitle/`, as `c172sp_ifd_passengers` and `c172sp_ifd_aerialad`.
So covering every IFD preset meant listing each one, and every import that left the IFDs out had to name each one.
And a core loaded one variant for an aircraft, the most specific, so a preset that's both an IFD and an aerial advertising preset could load only one of the two variants' entries.

The user decided (user, 2026-12-05):

- A variant's path may hold `*`, which stands for any text, none included, within one part of the path, and never crosses a `/`.
  Matching ignores case, and `*` is the only special character.
- An aircraft carries every variant that covers it: its folder's, its preset's, and each pattern it matches.
  So the IFD's aerial advertising preset carries `basic`, `ifd`, and `aerial_advertising`, and the C172's variants become layers: two folders, the IFD as `asobo_c172sp/presets/workingtitle/c172sp_ifd_*`, and attachments such as skis and aerial advertising as patterns, each adding a control or two.
- A variant names its folder exactly, so a `*` goes only after the first `/`, and a layer in both C172 folders lists one path for each.
  The design review found that a folder pattern such as `asobo_*` would let one profile claim other aircraft, since a core takes the first published profile that covers an aircraft.
- In a `location` map, an aircraft takes the point of the most specific variant it carries that the map gives one: a preset's beats a pattern's, and a pattern's beats a folder's.
  Two patterns that both give an entry a point and can cover one aircraft fail the build with `location-tie`, since picking one by the order of `aircraft.variants` would let a reorder move a hand.
- A seat applies as an entry does, so every seat whose `variants` apply stays.
- Older builds aren't a consideration, since no release has reached anyone outside the project.
- `import-twice` stays as it is.

What we built:

- A `variants` list applies to an aircraft when it names a variant the aircraft carries, or names none, and leaves out none it carries, on entries, imports, displays, and seats alike.
  A preset needs no inheritance: its folder's variant covers it, so it carries that variant too.
  `variants::Nesting`, the expansion into plain IDs, and the points copied to presets at build are gone.
- A bundle writes each list as written, `-<id>` included, under `variants`, the key a source uses, and each `location` map as written.
  An entry a module brings through two imports with different lists keeps both, as `- [basic, -ifd]` and `- [aerial_advertising]` under its `variants`, a form only a bundle holds, since one list can't always say "either".
  A display named twice stays two items.
- `watch-twice`, `variant-none`, `location-tie`, and the TypeScript check walk each set of variants an aircraft can carry, worked out from an aircraft at each variant's path, its `*`s kept as text, and one where each two paths in one folder meet (`witnesses` in `src/engines/profile-engine/src/variants.rs`).
  The TypeScript check has a file for each such set, as `ifd+aerial_advertising+basic.ts`, so an `aerial_advertising` function that reads an entry imported for `[basic, -ifd]` fails, and its error ends `(on ifd + aerial_advertising + basic)`.
  `watch-twice` goes on the entry, or the import, that's there through the less specific variant, says to leave it out of the other with `-<id>`, and names both patterns when two patterns overlap.
- The checker refuses `**`, since an author who writes it expects it to cross a `/`, which no `*` does.
- CI refuses two profiles whose paths can cover one aircraft, a pattern and a preset it matches included.
- In the editor, the variant filter marks each variant the loaded aircraft carries as the current aircraft's, Add says when a pattern covers the loaded aircraft, and an error box shows wherever its entry loads in the loaded aircraft.
  A hover on a variant's path says what it covers, and one on a `location` map's variant names each more specific variant whose point an aircraft that carries both takes instead.
  The grammar paints a `*` in a variant's path as it paints a regular expression's quantifier in a script.
- The seat and location tools write a new point or seat under the most specific carried variant whose path names a folder or a preset whole, since a point under a pattern would move the hand in every cockpit the pattern covers.
  The user put a redesign of those tools out of scope until the extension's authoring features are designed.

Two limits we know of:

- Two patterns can overlap in two ways at once, as `*a*` and `*b*` do in `ab` and `ba`, and the checks walk one aircraft for each two paths, so a check misses what holds only where they meet the other way.
- A core of release 0.2.0 refuses every bundle that holds a `variants` list, since its checker names that field `only` and refuses `variants` as a field it doesn't know (read in release 0.2.0's `src/engines/profile-engine/src/check.rs`, at `db46b1d1`), and it reads a bundle with no list as before.
  We didn't measure it, since the user ruled older builds out.

`messages::HASH` doesn't change, since nothing in `src/engines/messages` did.
The tests are `src/engines/profile-engine/tests/nested.rs` and the unit tests in `variants.rs` for the engine, `a_variant_path_and_a_location_point_say_what_covers_and_which_point_applies` in `profile-language`'s `cases.rs` for the hovers, and `grammar.test.ts` and `variant-filter.test.ts` for the extension.

This affects [01-format-and-delivery](01-format-and-delivery.md), [03-the-extension](03-the-extension.md), and [07-adding-an-aircraft](07-adding-an-aircraft.md), which gain a note of it.

## 2026-12-04: An `instrument()` ending in `.fallback()` reads its value where its path meets null or undefined, and a 0.2.0 core refuses the bundle

The user's IFD 550 module syncs the IFD's page tab through `instrument('wt-ifd_1', 'fsInstrument.viewService._activePageTab.value.tabInfo.title', 'string')`.
On the FREQ and SVS pages, which have no tabs, `_activePageTab.value` holds `undefined`, so the read fails with "nothing at tabInfo" (measured on MSFS 2024, 2026-12-04, while building the C172's profile).
When one pilot left FREQ for FMS, the other pilot's IFD stayed on FREQ: its entry read an error there, and the sync engine holds a write to an entry with no reading.
The session building the C172's profile found no other field of the IFD's that names the page on every page.

The user decided (user, 2026-12-04):

- An `instrument()` may end in `.fallback(value)`, and it reads `value` wherever its path meets `null` or `undefined`, at any step or at its end, in place of the error.
  The user picked the name `fallback` over the `ifNothing`, `nothingAs`, `orEmpty`, and `or` we proposed.
- The value is of the read's own kind: text in quotes on a read that ends in `'string'`, as `.fallback('')`, and a number on any other, as `.fallback(-1)`, since a number has no empty value of its own, so the author picks one the field never holds.
- A field that doesn't exist is still an error, with the call or without it, and so is null or undefined on a path without the call, so a typo, or a field an aircraft update renamed, still shows at the first load.

The core sends each path's fallback to the panel module `instrument-reads` beside its path, and the module reads it in place of `null` or `undefined`, through the conversion a field's value takes ([its values](../plugins/01-plugins.md#its-values)).
We passed over turning the error into the fallback in the core, which would have had to tell "nothing at" from "no data property" by the error's words.
So `messages::HASH` changes, and so does the sim package, whose panel module reads the fallback.

The call joins level 1, which can change until 1.0.0, as it did for `notes` ([the entry on notes](#2026-12-02-an-entrys-description-is-notes-on-every-entry-which-a-020-core-refuses-in-a-bundle)).
We expected a core of release 0.2.0 to refuse a bundle that holds a `.fallback()`, since its name reader takes nothing after a call's `)`.
It does: 0.2.0's profile engine, taken from the release commit `db46b1d1`, failed each such `read:` line with "has more after its `)`", and so refused the whole bundle ([raw results](results/2026-12-04-fallback-on-0.2.0.txt)).
So from the push that puts a `.fallback()` in the C172's profile, every core on 0.2.0 refuses that profile until its crew updates, as with `notes`, and a bundle with none reads on 0.2.0 as before.

In the editor, a `.` after an `instrument()` completes `.fallback()` with a value of the read's kind, a hover on an `instrument()` says what it reads where its path meets null or undefined, the formatter lays the method out as it does a call, and the grammar paints it as a write function's `.repeat()`.

This affects [01-plugins](../plugins/01-plugins.md) and [01-format-and-delivery](01-format-and-delivery.md), which gain a note of it.

## 2026-12-04: A preset's variant inherits its folder's, `variants` replaces `only`, and a 0.2.0 core reads the expanded bundle

The user's C172 profile named the IFD's preset, `asobo_c172sp/presets/workingtitle/c172sp_ifd_passengers`, as its own variant, `ifd_passengers`, inside the folder its variant `basic` names, `asobo_c172sp`.
A core loads one variant for an aircraft, the preset's over its folder's (`covering` in `src/engines/profile-engine/src/index.rs`), so the IFD's preset lost everything marked `only: basic`, its imports included.
The user decided five things (user, 2026-12-04):

- A preset's variant inherits the variant that names its folder: loading the IFD's preset makes `ifd_passengers` and `basic` both active, so whatever names `basic` reaches it, as a bare folder already covered every preset in it.
- `variants:` replaces `only:` on entries, seats, imports, and displays, as a list of IDs where `-<id>` leaves a variant out, the minus the Sync log's filter uses.
  `only` goes with no alias, since level 1 can change until 1.0.0, as `description` did when it became `notes` (2026-12-02's entry below).
- In a `location` map, a preset's variant with no point of its own takes the point of the variant that names its folder, as `ifd_passengers` takes `basic`'s.
- When inheriting makes two entries watch one name in a preset's variant, `watch-twice` goes on the import that brought one of them there, and says to leave the variant out with `-<id>`.
- The builder expands each list into plain variant IDs, so a core needs no inheritance of its own, and the editor's variant filter reads each list as written.

We settled four readings the decisions left to us.
A list that only leaves variants out, as `variants: -ifd_passengers`, starts from every variant.
Leaving out `basic` leaves out every variant that inherits it, since loading the IFD's preset makes `basic` active.
An entry the profile itself wrote that reaches the preset by inheriting gets the `watch-twice` error on its own `variants`.
A variant that names presets in two folders inherits the variant that names each folder, whichever of its presets the sim loads, since the builder expands each list by variant ID: a hypothetical `passengers` naming a preset in `asobo_c172sp` and one in `asobo_c172sp_g1000` gets both `basic`'s and `g1000`'s entries in either aircraft.

We asked whether a core of release 0.2.0 loads an expanded bundle as this builder meant it.
We expected it to, since the bundle keeps 0.2.0's shape: each list under `only:`, as plain IDs the profile declares, and a `location` map keyed by those IDs.
It does: 0.2.0's own profile engine, taken from the release commit `db46b1d1`, read a C172-shaped bundle with a preset in `basic`'s folder, an import that leaves the IFD out, and a list that only leaves it out, and loaded the right entries, seat, and point for each aircraft ([raw results](results/2026-12-04-nested-variants-on-0.2.0.txt)).
The IFD's preset loaded `basic`'s clock and its point, and none of what left it out.
That run held no display, since 0.2.0 refuses a display written as a key (2026-12-02's entry below).
`messages::HASH` doesn't change, since nothing in `src/engines/messages` did, and the core reads the same `Profile` types.

The user's C172 profile, as it stood in their working tree on 2026-12-04, builds with no error once its 84 `only:` lines read `variants:`, with `g1000_skis` inheriting `g1000`.

This affects [01-format-and-delivery](01-format-and-delivery.md), [03-the-extension](03-the-extension.md), and [stage 22k](../build/plan.md#22k-filtering-a-profile-by-variant).

## 2026-12-04: The status island says why a saved profile isn't in the sim

After a restart, the installed 0.2.0 release had started at login, so a 0.2.0 core answered an extension and a sim package built from `main`.
The island said `Loading` for 10s after each save, then `Not in the sim`, and nothing said why (user, 2026-12-04).
The two builds' message crates differ, and the core only logs a client of another hash ([a client whose version differs](../core/02-clients-and-panel-bridge.md#a-client-whose-version-differs)), while the released 0.2.0 core also can't read a bundle that names `O()`, which `main`'s can.
The user decided that a failure says why wherever Dual Input knows it, in the author's terms, and says what to do only where the author can act on it, since advice about how our builds differ means nothing to an author who can't see what went wrong (user, 2026-12-04).

`serve` already holds what tells why, so neither the core nor its messages change.
When the sim still runs another bundle 10s after the build, the line under `Not in the sim` gives the first of these that holds, and `Not in the sim` turns amber:

1. **None of the bundle's variants covers the loaded aircraft.**
   `serve` checks with `profile_engine::covers`, as the core's loader does before it offers a bundle, so the core never offered it.
   "This profile doesn't cover the aircraft you're flying. Add it to `variants`."
2. **`authoring` refused the bundle with an error of the profile engine's.**
   `serve` takes the first error's words from the report in the refusal, since the report's places are lines of the bundle rather than of the author's files.
   "Dual Input can't read this profile: \`O\` isn't a name."
3. **The core's slice `core` names another `messages::HASH` than `serve`'s.**
   "The running Dual Input and this extension come from different code, though both say 0.2.0."

When none holds, `Not in the sim` stays muted, with "Dual Input gave no reason. Check its log: EFB app › Settings › Recordings."
We drew each reason with a way to fix it first, as "Start the Dual Input that matches this extension", before the user cut the advice an author can't act on.

- The first two hold only while the open text's bundle is the one in the local folder, since `authoring` reports on the open text, and typing after the save changes it.
- A refusal with no error of the engine's, as one for a profile the session doesn't fly, tells nothing of the load.
- A core of the extension's own build shares the builder's profile engine, so it reads every bundle the builder reads, and a core that refuses one is another build.
- The reason waits out the 10s too, since a core of another build may yet load the bundle, and `authoring`'s word on the text before a save can trail the save by a moment.
- Every 0.2.0 core already sends the slice `core`'s hash, and words its refusal as "the bundle doesn't read: bundle.yaml:270:42: error name-kind: \`O\` isn't a name", the form `serve` reads, so the case that prompted this shows its reason.
- A save's reload unloads the session's profile until the core has read the new bundle, and the slice names no profile meanwhile, so `serve` keeps the program it found last as the session's while this pilot is in the flight, and the build's `sim` is empty, which reads as loading.
  Without it, the island showed the hash alone for the moment of the reload.
- The MCP server's `status` and `build` give `inSim`, `yes`, `loading`, `no`, or null, and `whyNot`, which `serve` works out for the file a tool names, as the island does; `build` waits while it's `loading`.
  The code review found that reading them from the panel's view gave the panel's file's build, and stopped `build`'s wait at the reload's view.

A known gap: when a crew member's later save is the one the session pinned, the island still says nothing of it, since the slice `profiles` that names whose bundle is pinned is one `serve` doesn't watch.

[04-the-extension-in-the-sim](04-the-extension-in-the-sim.md) and [08-the-mcp-server](08-the-mcp-server.md) gain a note of it.

## 2026-12-04: Nothing but Dev Mode's UI saves a model's behaviors, so devmode.mjs's export is the route we have

The export in the entry below takes Developer Mode on, a flight in the aircraft, and about 8.5s a model, so we asked whether a command, an API, or a file gives the same tree without the UI (user, 2026-12-04).
We expected an SDK tool or an undocumented call to reach it.

Read on MSFS 2024 1.9.24.0 and the MSFS 2024 SDK 1.8.1, 2026-12-04:

- SimConnect has no call for it: the sim's `SimConnect_internal.dll` exports one function beyond `SimConnect.h`, `SimConnect_InternalOpen`, and the SDK's `SimConnect.dll` none (read in both DLLs' export tables).
- The sim's own export table holds 48 functions, the WASM compiler's helpers, memory traces, and GPU hooks, none of them for behaviors (read in `FlightSimulator2024.exe`'s export table).
- `model_behaviors.user.cfg`, which the Behaviors window writes, holds only its window, option, and interaction flags, such as `show_behavior_viewer` and `restrict_selection_to_user_container` (read in `%APPDATA%\Microsoft Flight Simulator 2024\model_behaviors.user.cfg`).
- No file holds the tree.
  The C172 Classic and Asobo's attachment libraries stream, so none of their files is on disk.
  The Baron's interior ships as plain XML with 452 `<Component>` elements and 877 `<UseTemplate>` uses, against the 1,051 components of its export, so the sim's templates make more than half of its tree (read in bksq-aircraft-baronpro 0.1.1, `SimObjects\Airplanes\bksq-aircraft-baronpro\model.base\BaronProfessional_Base_INT.xml`).

The SDK's WASM and SimConnect headers have no call that lists components either, as the 2026-12-02 entry below found.

Changed: nothing; `devmode.mjs export` is how an agent gets a model's tree.
The other routes cover less, and none is tried:

- Dev Mode's Behavior viewer opens a model's XML from disk and compiles it ([Behaviors Debug](https://docs.flightsimulator.com/msfs2024/retail/devmode/menus/tools_info/behaviors-debug-window/)), which needs the UI too, and a model whose XML is readable, so third-party aircraft only.
- Expanding a model's templates ourselves, from its plain XML and `fs-base-aircraft-common`'s `ModelBehaviorDefs`, would need no sim, but would be a second template engine to keep in step with the sim's, again for third-party aircraft only.

## 2026-12-04: Dev Mode's Behaviors window saves each model's whole component tree, and an agent can drive it with the sim behind another window

A component's path, which [`O()`](#2026-12-03-profiles-name-a-components-o-variable-with-o-and-authoring-checks-its-path-in-the-flight) takes, came from Dev Mode's Behaviors window, read off a screenshot the user took ([the 2026-12-02 entry](#2026-12-02-a-simconnect-write-to-a-buttons-o_buttonanimvar-by-its-component-path-plays-its-press-and-click-with-no-input-event)).
We asked whether an agent can read Dev Mode's windows, and act in them, with nobody at the sim.
We expected them to be drawn natively, so that only their pixels would say what they hold.

Measured on MSFS 2024 1.9.24.0, as its window's title gives it, on 2026-12-02 and 2026-12-04, with Developer Mode on, in a C172SP Classic Passengers flight and a Black Square Baron 58P Professional one:

- Dev Mode's windows are Dear ImGui, drawn into the sim's frame.
  `%APPDATA%\Microsoft Flight Simulator 2024\imgui.ini` keeps their layout, Windows' UI Automation finds no child in the sim's window, and the inspector on 127.0.0.1:19999 lists no Dev Mode page.
  Nothing on disk, in the SDK's SimConnect or WASM headers, or in our earlier records lists a model's components.
- `PrintWindow` reads the frame, Dev Mode included, with the sim's window behind another and without bringing it forward.
- Mouse and character messages posted to the sim's window reach Dev Mode while the sim is behind another window.
  With the sim in front and the cursor over it, Dev Mode follows the real cursor, and a posted click lands where the cursor is.
  A submenu opens when the pointer rests on it, and a click on it closes it again.
- A Dev Mode window outside the sim's window is a top-level window of its own, titled as the Dev Mode window is.
  The Aircraft Selector opened at x −554, off the screen, where an earlier layout had left it; `PrintWindow` read it there, and posted clicks in it loaded the C172 into the Baron's flight.
- Windows' own OCR reads Dev Mode's menu labels well enough to click them by name, in about 100ms, and garbles long file names, reading `classic` as `c1assic` and `.xml` as `.xm1`.
- The Behaviors window's General → File → Save.. → Behavior (.behavior.xml) saves the selected model's behaviors, compiled, through a Save As dialog of Windows' own.
  The export lists every component of the model in one flat list, where `OwnerID` is the index of the component's parent, and its mouse rects, animations, updates, visibility, materials, and input events each name their component by that index, with their code in a table of strings at the end.
  Rebuilt from `OwnerID`, the interior's flap lever is `HANDLING:HANDLING_LEVER_FLAPS`, as the window's Inspector shows it, and the clock's buttons are `CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON` and `…_SELECT_BUTTON`, the paths SimConnect took on 2026-12-02.
- The export reads as XML but isn't well formed, since its string table names each element by a number, such as `<11295986230710394147>`.
  Asobo's exports say `Version="2"` and the Baron's `Version="1"`, and both rebuild alike.
- Inputs (.actiondb) saves the model's input events as actions, in XML too.
  Each ticked type opens its own Save As, and the sim writes the files once the last one closes.
  The dialog opened on the folder and name the user had typed in their own earlier try, Downloads and `behaviors-export-test` (user, 2026-12-03), so it remembers the last save rather than offering a default.
  The dialogs never took the focus from the window in front: 100 of 100 samples over 20s of saving found the Claude app there.
- Each model keeps its own ticks, Behavior off and Inputs on until someone changes them, and Save is grayed while both are off.
- The window opens on whichever SimObject it last showed, which was a windmill in the scenery, `VO_Windmill24 (AI)`.
  Its SimObject list names each object by its `A:TITLE`, and its filter matches the title and not the `(User)` after it.

So an agent can export every model of the user's aircraft and search the exports for a path.
The C172 Classic's 42 models, the interior, the exterior, and each attachment, hold 655 components and exported in 357s from one command, about 8.5s a model; the Baron's 2 hold 1,210 and exported in 34s.
Each model's export came out byte for byte the same in every run, and the C172's interior and clock matched the ones saved by hand on 2026-12-02.

Changed: [devmode.mjs](../../../experiments/tools/devmode.mjs) does it.
`export <folder>` saves each model as `NN.behavior.xml`, a picture of its entry in the list, and `NN.txt`, each component's path with the code that touches it.
Its steps also capture any of the sim's windows, read their text by OCR, click and type in them, and fill a Save As.
It needs Developer Mode on, a flight loaded, and the sim behind another window, and the Save As dialog shows for about a second per model where the sim's window is.

Untried: Ctrl+G, which the Inspector says shows the interaction under the cursor; the Console's Log To File; and the Variables tab's live values, which SimConnect reads anyway once the path is known.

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

## 2026-12-03: After a TEST written from outside, the standby battery springs back from ARM too, unless the hold variable is 1 there

The user played back a recording of the switch going TEST, OFF, ARM, OFF as the other pilot, with the entry writing the hold variable 1 for TEST and 0 otherwise, as the entry below has it.
TEST held, and each ARM after a TEST went back to OFF 74ms to 107ms after it landed, while an ARM with no TEST before it held (measured on MSFS 2024, 2026-12-03, the C172SP G1000 Passengers, [results](results/2026-12-03-c172-standby-battery-arm.txt)).

The template's timer explains it (read in MSFS 2024 SDK 1.8.1, `ModelBehaviorDefs\Asobo\Generic\Subtemplates\Interactions_Subtemplates.xml`, `ASOBO_GT_Interaction_LeftSingle_MultiStates_Base_2`).
At TEST the update sets `O:XMLVAR_SwitchStateTimer`, and while the hold variable is 1 it leaves the timer run out without springing.
Only a spring or a click to ARM clears the timer, and the update looks at it only at ARM and TEST, so a written OFF leaves it run out, and the next ARM springs to OFF.
The clicking pilot's switch holds, since its spring from TEST and its click to ARM each clear the timer.

Written through SimConnect as the entry writes it, TEST, then OFF, then ARM with the hold variable 0 went back to OFF 155ms after it landed, and the same with the hold variable 1 at ARM stayed for the 1.9s watched.
The entry writes the hold variable 1 for ARM and TEST and 0 for OFF, where the template never springs a switch.

## 2026-12-03: An Asobo momentary switch written from outside springs back unless its hold variable is 1

The user synced the G1000 C172's standby battery switch through its input event, `B:ELECTRICAL_BATTERY_STBY_2`, and found the other machine's switch wouldn't stay at TEST (user, 2026-12-03).

The switch's template, `ASOBO_ELECTRICAL_Switch_Battery_STBY_SubTemplate`, makes it a momentary `ASOBO_GT_Switch_3States`, with 0 as ARM, 1 as OFF, and 2 as TEST, and names its hold variable `L:XMLVAR_STBYBattery_IsHeld` (read in MSFS 2024 SDK 1.8.1, `ModelBehaviorDefs\Asobo\Common\Subtemplates\Electrical_Subtemplates.xml`).
An update 5 times a second moves a momentary switch from its last position to the one before once a timer runs out there, 0.1s for this switch, unless the hold variable is 1, and only a click sets it, while the click's release clears it (read in the same SDK, `ModelBehaviorDefs\Asobo\Generic\Subtemplates\Interactions_Subtemplates.xml`, `ASOBO_GT_Interaction_LeftSingle_MultiStates_Base_2`).
The input event's value is the switch's position: both read 1 at OFF.

Through SimConnect, as the core writes (measured on MSFS 2024, 2026-12-03, the C172SP G1000 Passengers, [results](results/2026-12-03-c172-standby-battery-hold.txt)):

- The input event set to 2 alone showed TEST and went back to OFF 414ms later.
- The hold variable written to 1, then the input event to 2, held TEST for the 3s watched.
- The hold variable written back to 0 put the switch at OFF 176ms later.

The profile's two entries for the switch, one on the standby battery's line and one on `L:XMLVAR_STBYBattery_Test`, became one `standby_battery` entry: it reads the input event, and its write function writes the hold variable, 1 for TEST and 0 otherwise, before the position.

Every Asobo momentary switch built on this template works the same way, and the template's default hold variable is `O:XMLVAR_MomentarySwitch_IsHeld`, which `O()` names, where a subtemplate names none of its own.
The magneto key's starter names `L:XMLVAR_Magneto_Starter_IsHeld` (read in the same SDK, `ModelBehaviorDefs\Asobo\Common\Subtemplates\Engine_Subtemplates.xml`, `ASOBO_ENGINE_Magneto_SubTemplate`), so the C172's magnetos entry, whose key springs back from START after about 2.7s, could hold it the same way; that's unverified, since a test runs the starter.

## 2026-12-03: Run follows the cursor into each entry it can run, once a Run has finished showing

The user asked that Run's island follow the cursor while it shows Run, and agreed to the rules below (user, 2026-12-03).
Until then, Run changed entry only from a lens or "Run entry", so an author working down a profile clicked a lens for every entry.

- The extension waits until the active editor's cursor has rested 200ms, in a profile or a module, and while the panel shows Run, sends `serve` its place in `dualInput.panel.follow`.
  A lens, "Run entry", and another editor becoming active each drop a move still settling, so a lens's entry isn't overridden by a move just before it.
- `serve` shows Run for the entry at that place when it has a Run lens: it writes, in the session's profile or a module it imports.
  A line outside every entry's own lines keeps Run where it is, as a top-level key's, or a blank line or heading between entries, and so does an entry that writes nothing, so the island never empties.
  The display picker and the instrument inspector don't follow the cursor, and the author has no way to pin Run to stop it following.
- A review of this entry found that `serve`'s `entry_at`, which "Run entry" uses, counts the blank and comment lines below an entry as the entry's, so a heading between two entries would have moved Run to the entry above.
  Following counts an entry's own lines alone, from its key to its last field, as the entry's fold does.
- `serve` keeps each entry's value field as the author left it while `serve` runs, so coming back to an entry, by the cursor or by a lens, finds what was typed.
- Run holds its entry while a Run of it is under way, and then moves to the entry the cursor last settled in during the Run.
  A Run is under way in three spans: while `serve` holds it for the bundle, while `serve` has sent it and the slice hasn't reported it, and while the slice's `last` says `going`.
  `authoring` reports `going` from a Run's taking until 1s after its last action, when its revert notice's window closes, even once the notice has come, so the notice stays in sight.
  Typing in Run's field, running it, and a lens each drop the entry the cursor settled in during a Run, since each is the author at work on an entry of their own choosing.
  `going` is a new field of the messages crate, so `messages::HASH` changes; a slice without it, from an older build of the core, reads it as false, so Run follows without the hold until the core updates.
- Run's value field took the focus as Run opened, which a Run that follows the cursor would take from the editor, along with the keys typed there.
  The field takes the focus when the panel has it, as a lens and "Run entry" give it, or else at the panel's next focus, since VS Code focuses the page inside a webview 50ms after the webview itself, and `serve`'s view can come first (read in VS Code 1.148.0, `workbench.desktop.main.js`, the webview element's `_doFocus`).

The code-reviewer agent's review of this change, which the user asked for, found four ways it went wrong, and each is fixed (user, 2026-12-03):

- A cursor that settled in another entry during a Run stayed pending after the author went back to the panel to type in Run's field, so the Run's end swapped Run's entry, and its field took the focus and the rest of the typing.
- `going` had no default, so an older build of the core, which the extension meets between its install and the core's restart after a landing, sent a slice `serve` couldn't read once a Run had a result, and the panel stopped updating.
- A write whose chain opens with a `wait()` sends nothing as it's taken, so `authoring` never reported it as going; it counts from its taking while its steps are still to go, and its revert notice watches it as any Run's does.
- A Run held Run's switch after a lens had taken Run off its entry, where its notice could no longer show.

`serve`'s test `run_follows_the_cursor_into_each_entry_it_can_run_once_a_run_has_finished`, in `tools/profile-builder/src/serve/tests/sim.rs`, checks which lines Run follows to, the fields kept, the holds, and what drops a pending entry, and `src/apps/profile-extension/src/follow.test.ts` checks the extension's wait.
The bench's authoring scenario checks `going` on the core, through a Run that steps, a Run that holds, and one whose value comes back.
In all three runs on 2026-12-03, its test of the 58P's slice with two clients missed its handler budget, its slowest input at 1,509µs, 1,217µs, and 1,604µs against 1ms, with 3 to 9 of about 2,200 inputs over, while MSFS ran on the same PC; that test runs no Run, so the change reaches it only as an empty `last`, and a run on a quiet PC settles whether the budget holds.
The cursor's events and where the focus lands are VS Code's, which only a check in VS Code covers, and we haven't watched either there yet: whether a click into an editor in another group reports its selection before VS Code makes that editor active, which the extension would drop, and whether an edit another tool makes moves the cursor into another entry.

## 2026-12-03: Profiles name a component's `O:` variable with `O()`, and authoring checks its path in the flight

From the entry below, the user decided that profiles get `O()`, read and written through the core's SimConnect as `A:`, `L:`, and `Z:` variables are, and that authoring checks each path with the marker while the author is in a flight (user, 2026-12-03).
A wrong path would otherwise read back what a Run wrote, and the user's rule is that a failure we can detect gets a check (user, 2026-12-02).

- `O(name, unit)` takes the component's path and the variable's name as one string, as SimConnect takes it after `O:`, and goes wherever `L()` goes.
  A name with no path, an empty part between its `:`s, or `O:` in front fails the load, and a write function's name fails its run the same way.
- `authoring` checks the path of each `O()` the open files watch, the bundle names, or a Run plans, on its own connection, with the marker of [lib/path-check.mjs](../../../experiments/areas/profiles/lib/path-check.mjs) and the made-up path `DUALINPUT_AUTHORING_CHECK`.
  A wrong path shows in its name's box, Run's preview refuses with it, and Run refuses to send it; a pilot's session runs no check.
  The code review found that checks overlapping on one made-up path read each other's marker, so the checks run in rounds, one at a time, shared by every client, and reset when this pilot's aircraft changes.
  The bench's authoring scenario runs a round on the stand-in sim, which keeps every name apart, so it shows the marker going out and coming back, and not a wrong path.
- A wrong path in the session's own profile shares the made-up path's variable, so state sync sends the marker's coming and going to the crew, which [04-the-extension-in-the-sim](04-the-extension-in-the-sim.md)'s note of 2026-12-03 states as a known limit.
- The check misses a variable the component doesn't have, and a path that stops at a component above the one meant, as `CLOCK_DIGITAL_01` does above the clock's OAT button, as the entry below found, so `O()`'s hover and the profile authors' page say so.

Older cores, measured with 0.2.0's profile engine, built alone from the release commit `db46b1d1`, reading bundles the new builder made from three test profiles (measured, 2026-12-03, no sim needed):

- An `O()` in a `read:` makes a 0.2.0 core refuse the whole bundle, with "bundle.yaml:10:11: error name: `O` isn't a name", so the pilot can't load the profile until they update.
- An `O()` as a `write:` line, or in a write function, loads, since 0.2.0 takes a `write:` it can't read as a name for a write function.
  0.2.0 compiles a write function at its first run, and its prelude defines no `O`, so that entry's write fails each time it runs, and the rest of the profile syncs (read in Dual Input 0.2.0, `src/engines/sync-engine/src/script.rs`).
- `messages::HASH` and `SLOTS_HASH` stay as they were, since neither the messages crate nor the module's slots changed.

`O()` goes into level 1 in place, as `notes` and `only` did, since CI compares a level's files with its release tag only from 1.0.0 on.
The authoring check hasn't run against the built core in the sim yet.

## 2026-12-03: An `O:` variable reads and writes through SimConnect in either kind of aircraft, our module's Vars API reaches only the C172's, and a marker in the shared variable catches a wrong path but not a wrong name

Before profiles get `O()`, we asked how far the clock's press, in the 2026-12-02 entry below, reaches.
The cases were a variable that holds a control's state, a component inside an attachment with an alias, a button only an `H:` event reaches, and our module's Vars API.
The user also asked for a check that tells an author their path is wrong, if one holds (user, 2026-12-02).
We expected every case to behave as the clock had.

Measured on MSFS 2024 SunRise 12.2.282174.999, 2026-12-02 and 2026-12-03, in a C172SP Classic Passengers flight and a Black Square Baron 58P Professional one, the user watching and listening at each cued press:

- **Aliases:** the GNS 530's CLR button, at `AS530:AS530_PUSH_CLEAR_1` (the user's screenshot of the behaviors debugger), pressed and clicked with no alias and with its attachment's alias, `@GNS530`.
  With `@Interior_Classic` it fell into the shared variable.
  The flap lever, at `HANDLING:HANDLING_LEVER_FLAPS`, sits in the interior model itself, and read the same with no alias and with `@Interior_Classic`.
  So an alias reaches a component when it names the attachment or model the component sits in, and no alias reached every component we tried.
- **The press's value is the template's:** a write of 1 to the CLR button's `_ButtonAnimVar` moved it 1% of its travel, which the user didn't see, and a write of 100 pressed it.
  The CLR button is Asobo's `ASOBO_GT_Push_Button_Timed`, which animates `(O:_ButtonAnimVar)` from 0 to 100, where the clock's `ASOBO_GT_Push_Button` animates `100 (O:_ButtonAnimVar) *` (read in the sim's fs-base-aircraft-common, `ModelBehaviorDefs\Asobo\Generic\Complex\PushButton.xml`, and `ModelBehaviorDefs\Asobo\GPS\AS430.xml`, whose CLR button sets `EXTRA_OPTION` to `_Timed`).
  The behaviors debugger's animation code shows which scale a button has.
- **A state variable reads but drives nothing:** the flaps' input event keeps the handle in `O:HANDLING_Flaps_Position`, in position 16k (read in the same package, `ModelBehaviorDefs\Asobo\Common\Inputs\Handling_Inputs.xml`).
  `O:HANDLING:HANDLING_LEVER_FLAPS:HANDLING_Flaps_Position` followed it, from 0 to 8192.5 at half flaps.
  A write of 8192.5 held, and moved neither the lever, which the user watched, nor `FLAPS HANDLE PERCENT`, nor the input event's value.
  The panel dimmer has no such variable: Asobo's lighting input event keeps its state in an `L:` variable named for its preset, `L:LIGHTING_PANEL_1` (read in `ModelBehaviorDefs\Asobo\Common\Inputs\Lighting_Inputs.xml`).
- **A button only `H:` reaches:** the Baron's weather radar range buttons run only `(>H:bksq_wradar1_radarRangeInc)` and `(>H:bksq_wradar1_radarRangeDec)` on a click, through `ASOBO_GT_Push_Button` (read in bksq-aircraft-baronpro, `SimObjects\Airplanes\bksq-aircraft-baronpro\model.base\BaronProfessional_Base_INT.xml`, which the 58P's interior includes).
  A SimConnect write of 1 to each one's `_ButtonAnimVar` pressed and clicked it, and the radar's range stayed.
  Their path, `AVIONICS:WeatherRadar:RadarRangeUp`, came from the nesting of `<Component>` elements in that file, with no debugger, and `@interior` reached it too.
- **Our module:** a probe module's `fsVarsRegisterOVar(name, path)` and `fsVarsOVarSet` pressed and clicked the clock's OAT button twice, and its lookups found the GNS 530's button and the flap lever at the same paths and aliases as SimConnect.
  In the Baron its lookups refused every path, the real ones included, while SimConnect reached them, and back in a C172 flight after the Baron they found the C172's paths again.
  So the Vars API reached the components of the C172 Classic, an aircraft built of 2024 attachments, and none of the Baron's, a single model of the 2020 kind; with one aircraft of each, that the kind of aircraft decides it is unverified.

Two checks that a path names a real component, run on real paths and wrong ones:

| What's wrong | SimConnect marker | Module's `fsVarsGetOVarId` |
| --- | --- | --- |
| The path names no component: the button's name alone, or part of its path | Caught: the shared variable | Caught: -1 |
| The alias names nothing | Caught: the alias drops the marker | Caught: -1 |
| The alias names a model the component isn't in, `@interior` on the clock | Caught: the shared variable | Caught: -1 |
| The component has no variable of that name, made up or misspelled | Missed: reads as the component's own | Caught: -1, until a SimConnect data definition creates it |
| The path stops at a real ancestor, `CLOCK_DIGITAL_01` | Missed: reads as the component's own | Untested before SimConnect had read it |
| A real path in the Baron | Passes | Wrongly refused: -1 |

- The marker check, [lib/path-check.mjs](../../../experiments/areas/profiles/lib/path-check.mjs), writes a marker at a made-up path with the author's alias and variable name, reads that path and the author's, and puts back what the shared variable held.
  It writes only that shared variable, which every path naming no component shares and no component reads.
- A SimConnect data definition of a name a real component doesn't have creates the variable there.
  `fsVarsGetOVarId` refused three fresh names at real components, and after one SimConnect read of each returned new ids, 682 to 684, where the real variables had 140 to 450.
  A flight's load clears them: a made-up name SimConnect had read in the first C172 flight was refused again in the second.
- `fsVarsRegisterOVar` creates a name a real component doesn't have, and returns -1 for a path that names no component, so the module never reaches the shared variable.

So SimConnect reads and writes an `O:` variable in both kinds of aircraft, and the module only in the C172.
The marker check holds in both, and misses a wrong variable name.
The module's lookup catches a wrong name too, but only in an aircraft whose components the Vars API reaches, and only before anything defines that name through SimConnect.

Nothing in the product changes yet; the design for `O()` goes to the user.
The probes are [p26-reach-sitting.mjs](../../../experiments/areas/profiles/p26-reach-sitting.mjs), [p27-module-sitting.mjs](../../../experiments/areas/profiles/p27-module-sitting.mjs), and the probe module in [p27-module](../../../experiments/areas/profiles/p27-module), and their runs are in [results](../../../experiments/areas/profiles/results).
p26's first check guessed the dimmer's variable, and its first `sit` and first `watch press` came before the user knew where to look and before we wrote 100 to the CLR button, so the later runs are the ones the findings rest on.

## 2026-12-02: The PMDG 777 puts a tank's level back within a frame, and an `A:` write in calculator code needs its unit

The entry below left open whether the 777 puts its own tank level back or makes the sim ignore a write, and the user asked whether calculator code, which FS Copilot's PMDG profile writes, behaves differently (user, 2026-12-02).
That profile writes `${value} 1 (>A:FUEL TANK CENTER LEVEL)` and the same for the other tanks and stations 1 to 33, with no unit (FS Copilot profiles, `definitions/PMDG 777-300ER.yaml`).

In the same flight, calculator code run through fsc-editor's Link module, `0.7 (>A:FUEL TANK LEFT MAIN LEVEL, percent over 100)`, showed for one sim frame, 0.7 with the total fuel at 46,915 kg, and the next frame, 22ms later, read 0.7988 and 50,006 kg again (measured on MSFS 2024, 2026-12-02, pmdg-aircraft-77w 2.4.146, [results](results/2026-12-02-c172-fuel-and-payload.txt)).
So the 777 writes its own level back every frame, and a SimConnect write never shows because it lands before that in the frame.
FS Copilot's form, `0.7 1 (>A:FUEL TANK LEFT MAIN LEVEL)`, never showed in 182 frames, and on payload station 1, whose writes hold, neither `3000 1 (>A:PAYLOAD STATION WEIGHT:1)` nor `3000 (>A:PAYLOAD STATION WEIGHT:1)` changed it, while `3000 (>A:PAYLOAD STATION WEIGHT:1, pounds)` did.
An `A:` write in calculator code without its unit changes nothing, so that profile's fuel and payload writes did nothing in the 777, whatever its fuel model does.

Changed: nothing in the modules, whose writes go through SimConnect with each variable's unit; the 777's profile still needs a fuel route of PMDG's own.

## 2026-12-02: The PMDG 777's stock tanks take no write from outside, while its payload stations do

The fuel module writes each stock tank's level, and the user asked whether an airliner that keeps its own fuel model would let it (user, 2026-12-02).
FS Copilot's PMDG 777 profile writes the stock tank levels and stations 1 to 33 itself, which says only that someone tried (FS Copilot profiles, `definitions/PMDG 777-300ER.yaml`).

In the PMDG 777-300ER on the ground, powered with its engines off, with 50,000 kg loaded through its tablet, a SimConnect write of `FUEL TANK LEFT MAIN LEVEL` from 0.7988 to 0.7, as Dual Input's core writes, never showed: the level read 0.7988 at every one of the 180 sim frames after it, and 8s later, with no exception, and a write from a panel did the same (measured on MSFS 2024, 2026-12-02, pmdg-aircraft-77w 2.4.146, [results](results/2026-12-02-c172-fuel-and-payload.txt)).
The same SimConnect write took in the C172, so the 777 either puts its own level back within the frame or makes the sim ignore the write; for the fuel module both mean the same.
A write of `PAYLOAD STATION WEIGHT:1` from 2,280 to 3,000 lb held for 40s, and the total weight followed it, so the payload module can write the 777's stations, at least on the ground; whether the tablet writes them again later, as at a loadsheet, is unverified.

Changed: nothing in either module. The PMDG 777's profile leaves the fuel module out and syncs fuel through the aircraft's own route, which the profile's author finds, as [modules](01-format-and-delivery.md#modules) has it, and it can import the payload module.

## 2026-12-02: A SimConnect write to a button's `O:_ButtonAnimVar`, by its component path, plays its press and click with no input event

An entry that writes through a control's input event, `B:…_Push`, moves the button on the other PC and plays its click, while one that can reach the control only through `H:`, `K:`, or an `L:` variable lands with the button still.
We asked whether anything, documented or not, plays a button's press, and so its click, on the receiving PC, without touching the pilot's input or the flight.
We expected whatever plays the press animation to play the click, since the click is a sound trigger on that animation.

Dev Mode's behaviors debugger shows how the C172 Classic's clock plays a press (the user's screenshot, 2026-12-02):

- The M803 clock is an attachment of its own, `asobo_clock_as803` from `asobo-simattachmentlib-instruments`, and its OAT button is the component `INSTRUMENT_CLOCK_OAT_BUTTON`, at the path `CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON`.
- The button's animation is `100 (O:_ButtonAnimVar) *`, and its update takes 0.2 off `_ButtonAnimVar` ten times a second, down to 0.
- The animation plays `CLOCK_PUSH_BUTTON_ON` as it passes 10% going forward, and `CLOCK_PUSH_BUTTON_OFF` as it passes 50% coming back.
- A mouse click runs `1 (>O:_ButtonAnimVar) (>B:INSTRUMENT_Clock_OAT_Push)`, and an input event's press writes the same `1 (>O:_ButtonAnimVar)` (read in the sim's `fs-base-aircraft-common`, `ModelBehaviorDefs\Asobo\Inputs\Generic.xml`, `ASOBO_GIE_Anim_Handling`).

So a write of 1 to that variable plays the press and its click, and leaves the button's own code, which sends the event, unrun.
We tried it, the user watching and listening, each attempt cued by beeps (measured on MSFS 2024 SunRise 12.2.282174.999, 2026-12-02, in a C172SP Classic Passengers flight):

- A SimConnect data definition of `O:CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON:_ButtonAnimVar`, set to 1, moved the button and played its click, as the input event's press did, and the variable fell 1, 0.8, 0.6, 0.4, 0.2, 0 at the button's 10 Hz, as it had after the input event.
- The same write to the Select button's path, `CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_SELECT_BUTTON`, played its click and fell the same way, but the user saw the button stay still; whether it moves on a mouse click we didn't check.
- Calculator code writing the same variable, through fsc-editor's link module, did nothing, and read 0 where SimConnect had written.
- An earlier run, the user listening, heard nothing from `Coherent.call('PLAY_INSTRUMENT_SOUND', 'gns530_push_button_on')` from the AS530's panel or the KR87's, or from `SimVar.SetSimVarValue('W:gns530_push_button_on', 'number', 1)` from the AS530's, though each call resolved.

SimConnect reads the path in a way the SDK's page on `SimConnect_AddToDataDefinition` doesn't say, which its "I and O Vars" remark gives as `O:Path:To:Component@alias:NAME` (p24, the same flight):

- A path that names no component isn't refused: a write there reads back, and every such path, with no alias or inside a valid one, reads and writes one variable per name, apart from any component's.
- An alias must name a model, such as `interior` or `ENGINE`, or an attachment's alias in the preset's `attached_objects.cfg`, such as `Interior_Classic` or `GNS530`, or the variable reads 0 and a write does nothing; the clock's attachment has no alias.
- The real path reached the button only with no alias: with `@interior` or `@Interior_Classic` it fell into the shared variable, though the clock attaches to the interior model.
- Case doesn't matter: the same path in lowercase reached the button.

So a wrong path fails silently, and only a test tells a real one: we wrote 0.01, which the button's update takes to 0 within 100ms only at the real button, and which moves the press 1% of its travel and never reaches the click.
None of 1,333 guessed paths for the OAT button fell, to three levels deep, and the real path and its Select sibling did, so a path comes from the behaviors debugger, not from guessing.

The other leads went nowhere or stayed untried:

- None of the 430 `Coherent.call` and `Coherent.trigger` names in the sim's `fs-base-*` JavaScript sets a component's variable or plays an animation, and `SimConnect.h` has nothing for a component beyond data definitions (read in MSFS 2024 SDK 1.8.1).
- The WASM API's `fsVarsRegisterOVar(name, componentPath)` and `fsVarsOVarSet` would do the same from our module, which already binds them; untried, since a new module loads only at the sim's start.
- Shadowing a shared template from a Community package, to add a trigger of our own, would change every aircraft that uses the template, and a sim update to it would meet our stale copy; untried.
- Every button we tried has an input event, because the C172 Classic's do; a button reached only through `H:` should behave the same, since the variable belongs to the button's template and not its input event, but that's unverified.
- The M803's top display didn't move on a direct `H:oclock_oat` in this flight, so it couldn't show whether any attempt sent an event.

Nothing in the product changes; whether a profile gets a way to write a press is the user's call.
The probes are [p24-component-paths.mjs](../../../experiments/areas/profiles/p24-component-paths.mjs) and [p25-press-sitting.mjs](../../../experiments/areas/profiles/p25-press-sitting.mjs), and their runs are in [results](../../../experiments/areas/profiles/results); p24's first two runs came from earlier versions of it, which wrote at paths with no alias only.

## 2026-12-02: The fuel module covers the newer fuel system's numbered tanks, and the payload module 50 stations

The user asked whether the 11 named tanks and 15 stations are all an aircraft can have (user, 2026-12-02).
They aren't: the newer fuel system numbers an aircraft's own tanks from 1, as `Tank.N`, read as `FUELSYSTEM TANK LEVEL:N`, and an aircraft declares its own `max_number_of_stations`, numbered from 0, and neither page gives a limit ([flight_model.cfg](https://docs.flightsimulator.com/msfs2024/retail/content-configuration/cfg-files/flight_model.cfg/); [modular fuel system information](https://docs.flightsimulator.com/msfs2024/retail/content-configuration/cfg-files/flight-model/modular-fuel-system-information/)).
The PMDG 777-300ER keeps the older system, with `center1`, `center2`, `leftmain`, and `rightmain`, and declares `max_number_of_stations = 50`, of which it uses 35, `station_load.0` to `.35` without `.16` (read in pmdg-aircraft-77w 2.4.146, `SimObjects\Airplanes\PMDG 777-300ER\presets\pmdg\PMDG 777-300ER\config\flight_model.cfg`).
In the C172, a Run setting `FUELSYSTEM TANK LEVEL:1` to 0.6 moved `FUEL TANK LEFT MAIN LEVEL` with it, and `:4` reads 0 (measured on MSFS 2024, 2026-12-02, [results](results/2026-12-02-c172-fuel-and-payload.txt)).

Changed:

- The fuel module gains tanks 1 to 20 of the newer system beside the 11 named ones, in one module, since entries an aircraft doesn't fill do nothing (user, 2026-12-02).
  In an aircraft on the newer system, a numbered tank and its named twin read the same, so a change goes out twice and lands as one value; whether every aircraft maps them one to one, as the C172 does, is unverified.
- The payload module syncs stations 1 to 50, the PMDG's declared maximum.
- An aircraft that runs its own fuel model writes the sim's tanks from it, so its profile leaves the fuel module out and syncs that model, as [modules](01-format-and-delivery.md#modules) has it.

## 2026-12-02: The fuel and payload modules sync each tank's level and each station's weight, and both write in the C172

The fuel and payload modules the format promised were never written, so no profile synced fuel, payload, or weight and balance, and the user asked for them, as modules that work in any aircraft, as FS Copilot's do (user, 2026-12-02).
FS Copilot's two modules read the 11 legacy tanks' `FUEL TANK <name> LEVEL` and `PAYLOAD STATION WEIGHT:1` to `:15` (read in the FS Copilot fork, `Definitions/modules/fuel.yaml` and `payload.yaml`).
We expected the legacy tank variables to miss an aircraft built on the newer fuel system, as the C172 is.

They don't: in the C172 Classic, the legacy left and right main tanks read the same 12.9 gal as `FUELSYSTEM TANK QUANTITY:1` and `:2`, the center tank's 1.6 gal capacity is the third, and the other 8 legacy tanks read a capacity of 0 (measured on MSFS 2024, 2026-12-02, [results](results/2026-12-02-c172-fuel-and-payload.txt)).
A Run setting the left main's level to 0.6 moved both variables to 15.3 gal, and the total weight by the fuel's 14.4 lb, and a Run setting payload station 3 to 150 lb moved the total weight by 150 lb and the CG with it; both held 3s later, and both went back.
`PAYLOAD STATION COUNT` reads 6, the pilot, the copilot, two passengers, and two baggage areas, and a station past it reads 0.
`LEVEL` counts 1.5 gal per tank that `QUANTITY` leaves out, most likely the unusable fuel, so the modules sync the level, which carries all of it.

Changed:

- `profiles/modules/fuel.yaml` holds the 11 tanks, each read and written as its `LEVEL` in `Percent Over 100`, and `profiles/modules/payload.yaml` stations 1 to 15 in pounds, every entry owned by the pilot flying.
- Each tank takes `tolerance: 0.002`, a fraction of the tank, so the pace of sending follows the burn's share of the tank, not its size: about every 50s for a C172 main at 4 gal/h, and about every 95s for a 40,000 kg airliner tank at 3,000 kg/h; the other machine's own burn is put back past it, as the C172's gyro drift is.
  An aircraft that lacks a tank or a station reads 0 there, which never changes, so the modules need no list per aircraft.
- [01-format-and-delivery](01-format-and-delivery.md)'s Modules section says how the fuel module paces a burning tank.

## 2026-12-02: An import or a display takes `only`, and a 0.2.0 core refuses a bundle whose display has one

The C172's profile covers three variants, and the GNS 530, which the user is writing a module for, is only in `basic`, the C172 Classic, while `import` and `displays` took bare names, so every module and every display applied to every variant (user, 2026-12-02).
A module is shared between aircraft and can't know any aircraft's variant IDs, so the profile that imports it scopes it.
The user agreed to this shape that day:

```yaml
import:
  - asobo_autopilot_as140
  - asobo_mpa_gns530:
      only: basic

displays:
  - AS530
  - AS1000_PFD:
      only: [g1000, g1000_skis]
```

What it does:

- An item of `import` or `displays` is a name, or a list item written as a key with its fields below it, of which `only` is the one so far.
- An import with `only` brings everything its module holds to those variants alone: its entries, its displays, and the modules it imports.
  The checker sets the `only` of each entry the module brings to its import's variants, the field a profile's own entries already take (`scopes` in `src/engines/profile-engine/src/source.rs`).
  So `Profile::resolve` picks a variant's entries by one rule, and a bundle, which has no `import`, carries each entry's variants in its `only`.
  Two entries watching one name fail with `watch-twice` only where both apply, so two modules imported for different variants may both watch a radio's variable.
- A display with `only` is in pointer sync's list on those variants alone, and a bundle writes it as a key with `only:` below it.
- A variant ID the aircraft doesn't have fails with `variant-unknown`, as on an entry.

The task left two rules to us, and we chose these:

- A module has no variants, so `only` in a module's own `import` or `displays` fails with `module-only`, as on its entries.
  An item written as a key with no fields, `- gns-430:`, loads in a module and in a profile, as the name alone, so the checker raises nothing while an author types the field.
- A module two imports reach applies to the variants of both, and to every variant once either import has no `only`, since each import says the module belongs on its variants.
  A display named twice joins the same way.
  Refusing two imports with different variants was the other choice, and it would have made an author restructure modules that each bring a third.
  A module named twice in one file still warns with `import-twice`, whose message says to import it once with every variant it applies to.

An item written as a key needs its dash: `import:` with `gns-430:` below it and no dash fails with `type`, since it reads as a map of the block's own fields.

The editor reads the key form (`Head::Item` in `src/engines/profile-language/src/outline.rs`):

- Enter at the end of `- gns-430:` indents the next line 6 spaces, 2 past the key, where `only` completes in a profile and nothing does in a module, and `only:` completes the profile's variant IDs.
  After `only:`, Enter goes back to the list's indent, where the next module completes, as after a bare import.
- Go to Definition, the hover, the missing module's quick fix, and `import-twice` work on an import's key, and the quick fix replaces the key alone, so its `:` and its `only` stay.
- The formatter keeps each item's form, and writes a keyed item's `only` 2 spaces past its key, in brackets, as an entry's.
- The grammar colors the key as it colors a bare item, its colon as a key's, and the IDs in `only` as variants, as in an entry.
- The variant filter folds and dims an import or a display whose `only` names none of the variants it shows, as it does an entry.
- The display picker's Sync keeps each display's `only`, and writes a display it adds for every variant.

One limit stays: the picker ticks a row by the display's name, whatever its `only`, so a display limited to other variants shows ticked when the loaded cockpit has its panel, and unticking it takes it out of every variant.

The code-reviewer agent's review of this change, which the user asked for, found five faults in the editor's half, each fixed (user, 2026-12-02):

- A list item whose comment held `: `, as `- radio  # TODO: check`, read as a key, so the formatter didn't write its TODO, its import named no module, and the grammar colored the comment as the item's name.
  The outline and the grammar take a list item's comment off before they look for a key.
- A field typed at its keyed item's own column, `    only:` under `  - gns-430:`, which YAML reads as a second key of the item, took completion's offer of `only`, and the formatter refused the file as a fault of its own.
  The formatter places a keyed item's field 2 spaces past its key, as its author meant, and Enter measures from the key rather than the dash.
- The display picker's Sync looked up a display's `only` by its exact name, so a display whose key the pick writes another way, as `KAS297B_1` for `KAS297B_1|Index=1`, or one listed twice, lost its variants.
  Sync joins the `only` of every listed display a written one names or that names it.
- Each format moved a keyed item's value broken across lines 2 spaces further right.
- The grammar read no quoted key, as `- 'AS430|Index=1':`, which the outline reads.

We asked whether a core of release 0.2.0, which crews run, reads a bundle whose profile uses the key form, since `profiles.dualinput.app` serves the bundles built from `main` to every core.
It reads one whose imports alone take `only`, if none of their modules holds a display, and refuses one with a display that has `only` (read in Dual Input 0.2.0, the release commit `db46b1d1`):

- At 0.2.0 a state entry and an event entry each take `only` in a bundle (`src/engines/profile-engine/src/blocks.rs`), so a bundle's entries carrying their import's variants read as a profile's own do.
- At 0.2.0 pointer sync reads each display as text (`check_block` in `src/engines/profile-engine/src/features/pointer_sync.rs`), so a display written as a key fails with `type`, and the core refuses the whole bundle, as [the entry on notes](#2026-12-02-an-entrys-description-is-notes-on-every-entry-which-a-020-core-refuses-in-a-bundle) traces.
  That holds for a display an import with `only` brings, since the bundle writes it with its import's variants.

So from the push that gives the C172's profile a display with `only`, or an import with `only` whose module holds a display, every core on 0.2.0 refuses the C172's profile until its crew updates.
The GNS 530 module in the user's copy held no `displays` on 2026-12-02, so limiting its import alone leaves the profile readable on 0.2.0.

The key form goes into level 1 in place, as `notes` did, since CI compares a level's files with its release tag only from 1.0.0 on ([01-format-and-delivery](01-format-and-delivery.md)'s note of stage 22c).
The change leaves `messages::HASH` as it was, since the messages crate depends on no profile crate.

`src/engines/profile-engine/tests/scoped.rs` holds the engine's half, `cases.rs`, `indent.rs`, and `keys.rs` in `profile-language` the editor's, `an_import_written_as_a_key_completes_fixes_hovers_and_warns_as_a_bare_one`, `a_filter_folds_an_import_or_a_display_written_as_a_key_as_an_entry`, and `a_written_display_keeps_the_variants_of_every_listed_display_it_names` the language server's, and `grammar.test.ts` the grammar's.
We haven't watched it in VS Code or the sim yet.
This affects [01-format-and-delivery](01-format-and-delivery.md), [03-the-extension](03-the-extension.md), and [the build plan's 22k](../build/plan.md#22k-filtering-a-profile-by-variant).

## 2026-12-02: Calculator code calls the presets of the C172 Classic's `[UID]` input events, so our module sends their names

The C172 Classic's KR87 ADF names its input events with a literal `[UID]`, as `AS87_FREQUENCY_MHZ_[UID]`, which SimConnect lists in that spelling, and the aircraft's own code writes as `[uid]`.
A profile's `B('AS87_FREQUENCY_MHZ_[UID]_Set')` passed the checker and reached our module, which took no name with a bracket and dropped the write without a word, while Run's outcome was `taken`.
We asked whether calculator code, which our module sends each `B:` write as, reaches such an input event in either spelling, before letting the module send brackets.

It does (measured on MSFS 2024 SunRise 12.2.282174.999, 2026-12-02, in a C172SP Classic Passengers flight with its engine running, through fsc-editor's link module):

- `1410000 (>B:AS87_FREQUENCY_MHZ_[UID]_Set)` and `1420000 (>B:AS87_FREQUENCY_MHZ_[uid]_Set)` each set `A:ADF STANDBY FREQUENCY:1` to the value, and fired the aircraft's own `K:ADF_STBY_SET` with it in BCD, 336592896 (`0x14100000`) and 337641472 (`0x14200000`), so the knob's own `_Set` code ran.
- `(B:AS87_FREQUENCY_MHZ_[UID], Number)` read the value in both spellings, and SimConnect's input event read it within 800ms.
- An input event no aircraft has read 0 and took a write with no error, so calculator code never tells us a name is wrong.
- A first run, in a flight the user saw hadn't loaded properly, gave the same results, except that SimConnect's input event read one write behind.

What changed:

- Our module takes `[` and `]` in an event's name, beside letters, digits, and `_ - . :` (`plain` in `src/sim-package/wasm-module/src/aircraft.rs`).
- The checker refuses, at load, a `B()`, `K()`, or `H()` that a field sends whose name is empty or holds any other character, with the code `sent-name`, and the sync engine refuses one that a write function builds, so such a name fails where the author can see it rather than in the module (`sent_name_problem` in `src/engines/profile-engine/src/names.rs`).
  That covers `=` too: the `Events` slot carries a preset as `B<name>=<value>` and splits at the first `=`, so a name holding one became another write, as `B('A=5')` called `5 (>B:A)`, or was dropped.
  A name a profile only watches takes any character, since the sim reports it by its own spelling.
- A bundle built before this change that sends such a name fails to load, where it loaded before with that one write doing nothing, and a write function that sends one fails whole, where it sent its other writes; no profile in `profiles/` holds one.
- `plain` lives outside the slots' structs, so the change leaves the slots hash and the module's version as they were, and an older module in Community keeps dropping bracketed names while it shows as running; only development builds carry one, so the user accepted that (user, 2026-12-02).

One limit stays, which the user accepted (user, 2026-12-02): a Run of a `B:`, `K:`, or `H:` name the aircraft lacks has the outcome `taken`, since calculator code fires nothing for it and reports nothing.

The probe is [p23-uid-input-events.mjs](../../../experiments/areas/profiles/p23-uid-input-events.mjs), and its two runs are in [results](../../../experiments/areas/profiles/results).
Its "main bus" reads `A:ELECTRICAL MAIN BUS VOLTAGE`, which read 0 V in this aircraft while `A:ELECTRICAL BUS VOLTAGE:1` read 28 V.
This affects [01-format-and-delivery](01-format-and-delivery.md) and [04-the-extension-in-the-sim](04-the-extension-in-the-sim.md).

## 2026-12-02: The editor colors an entry's notes block as text, as the rest of the extension reads it

The code review of the `notes` change found that the editor's grammar had a block rule only for a write function's `|` block, so it read every other block's lines as YAML.
In a `notes: |` block, a `# @test` line took a test note's orange, a `# TODO` line a TODO's yellow, and a line such as `Tip: set it first` a field key's blue.
The Testing panel, the formatter, and the TODO writer read each of those lines as part of the notes, which the checklist shows pilots.
So an author could write a test note there, see it colored as one, and never find it in the Testing panel, while every pilot read it under the entry's checklist row.
A description's block had the same fault, and no profile wrote one.
The grammar's `text-block` rule takes any block but a write function's `|` block as text, in the green of text an author writes, as `blocks` in `profile-language`'s `test_notes.rs` tells the two apart, and the grammar's test covers a `notes: |` block's three kinds of line.
This affects [03-the-extension](03-the-extension.md).

## 2026-12-02: An entry's description is notes, on every entry, which a 0.2.0 core refuses in a bundle

The user renamed a state entry's `description` to `notes`, and let every entry take them, an event entry included (user, 2026-12-02).
The checklist shows a counting entry's notes under its name, as it showed the description, and where pilots read any other entry's notes is a later call, so no part of Dual Input shows them yet.
`description` went with no alias, since no profile in `profiles/` used it, and CI holds level 1's files to no release tag before 1.0.0 ([01-format-and-delivery](01-format-and-delivery.md)'s note of stage 22c).
`ChecklistRow`'s field, which carries the notes from the core to the EFB app, is `notes` too, so one word names them from the profile to the checklist.

We asked whether a core of release 0.2.0 reads a bundle whose entry carries `notes`, since `profiles.dualinput.app` serves the bundles built from `main` to every core, and that decides when the C172's profile can use them.
We expected a refusal, since the checker refuses any field its tables lack.
It refuses the whole bundle (read in Dual Input 0.2.0, the release commit `db46b1d1`):

- `profile_engine::read` checks a bundle at the core's level, 1, and returns an error when the check reports any (`src/engines/profile-engine/src/lib.rs`).
- At 0.2.0, a state entry's fields hold `description` and no `notes`, and an event entry's hold neither, so `notes` raises `unknown-field` (`src/engines/profile-engine/src/blocks.rs`, and `field_in` in `check.rs`).
- The loader's `checked_bundle` passes the error on, `read_back` logs "couldn't get the session's profile, since its bundle doesn't read" and marks the load failed, and the match check shows that pilot "Your PC couldn't download this aircraft's profile", over "Your switches, knobs, and displays won't sync" (`src/platform/profile-loader/src/lib.rs`, `compare`).
- A 0.2.0 core takes the newest bundle the index lists at level 1 or below (`bundle_for` in `src/engines/profile-engine/src/index.rs`), and CI publishes `main`'s bundles at level 1, the level 0.2.0 released, since publishing counts the level of every release, one before 1.0.0 included, so each gets the tree's profiles, though a release before 1.0.0 freezes no level (`tools/lib/levels.ts`; user, 2026-11-21).

So from the push that puts `notes` in the C172's profile, every core on 0.2.0 refuses the C172's profile, and a later release changes that only for the crews that update.
That's the trade `tools/lib/levels.ts` names for a release before 1.0.0: its core may refuse a bundle published after its level changed, until it updates.
A bundle with no notes reads on 0.2.0 as before, since a bundle writes `notes` only on an entry that has them.
This affects [01-format-and-delivery](01-format-and-delivery.md), [03-the-extension](03-the-extension.md), [the profile entries](../sync/01-profile-entries.md), and [the interface's tentative decisions](../interface/decisions.md#the-profile-format-gains-a-name-a-status-and-an-entrys-notes).

## 2026-12-01: A filtered entry folds once the cursor leaves it, and each profile's filter outlasts a reload

The user, writing the C172's profile with its three variants filtered by [stage 22k's lens](../build/plan.md#22k-filtering-a-profile-by-variant), found two faults (user, 2026-12-01):

- Typing ` @tes` after `only: g1000`, in an entry the filter showed, folded the entry once typing paused, since `only` read as one variant, `g1000 @tes`, that the filter didn't show.
  VS Code moves the cursor out of a region it folds, so the cursor and the view jumped.
  The user saw the same while adding a variant to an entry's `only`.
- `serve` held the filter only while it ran, so each Reload Window, extension update, and restart of VS Code lost it, including each rebuild of the extension installed after a landing.

What changed, by rules the user agreed to (user, 2026-12-01):

- `serve` folds no entry whose `only` names a variant missing from `variants:`.
  Text being typed into `only` reads as such a variant until it's done, and one left that way is an error the checker reports, which a fold would hide once the cursor left.
- The extension holds back a new fold on an entry any selection reaches into, a cursor's among them, until every selection has left the entry, and dims the entry meanwhile, so an edit that takes an entry out of the filter, as `only: g1000` to `only: basic` while the filter shows `g1000`, moves neither the cursor nor the view.
  An entry an author opened by hand stays open until the filter changes, as before, and one the filter stops listing before the cursor leaves stays open too.
- The extension saves each profile's picked variants in VS Code's workspace state, by the profile's URI, and removes them on a pick of every variant or none.
  As a server starts, the extension hands each saved filter back through `dualInput.showVariants`, as the picker does.
  `serve` keeps a filter for a profile whose text it doesn't have, or whose YAML has never parsed, until it has facts to read it by, so a filter can come before or after the client opens the file.
  `serve` reads a saved filter as it reads a picked one, so it forgets a variant the profile no longer names.

The code-reviewer agent's review of this change, which the user asked for, found four ways the hold still let go too soon or folded the wrong lines, and each is fixed (user, 2026-12-01):

- The C172's entries end on `only:`, so Enter after it, to write the next key, put the cursor on a line with nothing on it yet, below the entry's own last line, and the entry folded once `serve`'s next folds came.
  `serve` sends each fold with the last of the entry's lines and the blank and comment lines after it, up to the next entry, and the hold holds while a selection is anywhere in those.
  Between `serve`'s folds, a line added at a held entry's end counts as the entry's own.
- A held entry whose key line an edit deleted kept its line number, and once the cursor moved, the extension folded whatever region held that line.
  An edit that adds or takes away lines from the key line on drops the hold, since its lines can't tell a key moved down from a key deleted, and the entry stays open until `serve`'s next folds hold or fold it again.
- VS Code moves a selection's start or end that a fold hides to the end of the key line (read in VS Code 1.148.0, `workbench.desktop.main.js`, `adjustSelections`), so a selection run out of a held entry with Shift+Down came to cover every line the fold hid, ready for Delete.
  The hold tests every line each selection runs over.
- `editor.fold` acts on whichever editor is active as it runs, so a fold asked for one editor ran in another once the author had switched.
  A fold for an editor that's no longer active waits until it's active again.

Four limits stay, the last two from the review, which the user accepted as limits (user, 2026-12-02):

- Each new server folds every entry the filter hides, including those the author had opened by hand.
- A saved filter stays in the workspace state, unused, after its profile is renamed or deleted.
- A held entry whose `only` the author sets back to a shown variant, then leaves within `serve`'s 300ms pause, folds on the folds from before the edit, and unfolds once the next ones come.
  Closing it would take `serve` sending folds after every pause in a filtered file, changed or not, and a check in the extension.
- VS Code reports no editor for an input box such as Source Control's message or a Chat input, so folds that come while the focus is in one land there, and the entries stay dimmed but open until the filter changes; VS Code's API can't aim a fold at an editor.

`serve`'s tests `a_filter_folds_no_entry_whose_only_names_a_variant_the_profile_lacks` and `a_filter_given_before_its_file_opens_folds_once_it_opens`, in `tools/profile-builder/src/serve/tests/sim.rs`, check its half, and `src/apps/profile-extension/src/variant-filter.test.ts` checks the extension's rules for holding a fold by each selection, moving or dropping a held entry with an edit, and saving a pick.
The folding itself and the workspace state are VS Code's, which only a check in VS Code covers, and we haven't watched either there yet.

[The build plan's 22k](../build/plan.md#22k-filtering-a-profile-by-variant) gains a note of it.

## 2026-12-01: The review of the TODO change found a second format rewriting what the first wrote

The code-reviewer agent's review of the entry below, which the user asked for, found these (user, 2026-12-01):

- A paragraph's reflow could open a wrapped line with a `todo` from the middle of a sentence, and the next format wrote it `TODO:` and kept it apart from its paragraph; `@test` there read as a test note the same way.
  A wrapped line never opens with either: the word before it goes down too.
- A `// todo` in a script on its `write:` line was YAML's text until the format moved the script into a block, so only the next format wrote it, and CI's `format --check` would refuse a file saved once.
  The formatter writes TODOs again once its same-profile check has passed.
- The TODO pass and the Testing panel each found a file's comments in code of their own, and the panel read a tab-indented file's blocks wrongly, listing a description's `# @test` and missing a script's `// @test`.
  Both read the comments `test_notes::comments` finds, from the outline with each tab counted as 2 spaces.
- `script_comment` skips a `/* */` comment on its line, so the panel lists `/* don't */ // @test x`, which the apostrophe had hidden.
- The outline reads no block whose header has a tag or an anchor, as `description: !!str |`, or that sits under a list's dash, as `- description: |`, so a `# todo` in one is written in capitals.
  No profile uses either, so it joins the known limits.

`a_wrapped_line_never_opens_with_a_todo_or_a_notes_word` in `src/engines/profile-language/src/comments.rs`, and a one-line `write:` and a paragraph whose `todo` falls at the wrap, each formatted twice, in `cases.rs`, check the first two.

## 2026-12-01: A comment's opening `todo`, in any case, is written `TODO`, on Enter and on each format

The user, writing the C172's profile, wanted `todo` typed in any case to come out as `TODO:`, since the editor colors a TODO's word only in capitals (user, 2026-12-01).
The rules below are the ones the user agreed to that day.

| Typed | Written |
| --- | --- |
| `# todo find the variable` | `# TODO: find the variable` |
| `# TODO find the variable` | `# TODO: find the variable` |
| `# todo: find the variable` | `# TODO: find the variable` |
| `# todo` | `# TODO` |
| `// todo check the range` | `// TODO: check the range` |

- The formatter writes a comment's opening `todo`, in any case, followed by a space, a tab, a colon, or the line's end, as `TODO`, in a YAML comment on a line of its own or after a value, and in a write function's `//` comment.
  A description's `|` block takes no comments, so a `# todo` there stays.
- It puts a colon right after the word when the text after it starts with a letter, a digit, a quote, or a backtick, and leaves a lone `TODO`, and text after another separator, as `# TODO - find`, as typed.
- It writes the word in `format()`, before it places lines, as it writes a bare test note's `#`, so a save, Format Document, and the MCP server's `format` tool all write it, and Enter at the end of the line writes it at once.
- The highlight and the formatter's rule that keeps a TODO's line still match `TODO` in capitals alone, since the formatter writes it so.

A write function's `//` comment started at the first `//` that came at the line's start or after a space, so `'a // todo b'` held one inside its string.
For a test note, that only listed a note too many, but writing a TODO's word there would change what the script does, and the formatter's check that the file reads as the same profile can't catch it, since it reads the script after the word is written.
`script_comment` in `profile-language` finds that `//` as the first outside the line's strings, for test notes too.
It counts `'`, `"`, and `` ` `` strings on the line alone, so a line inside a template literal that spans lines, or a regular expression holding a quote, can still mislead it.
The outline reads a line that starts with `#` as a comment even inside a quoted value broken across lines, so a `# todo` there would be written in capitals too.
We haven't seen either in a profile.

Tests hold this: `a_todo_in_any_case_is_written_as_the_editor_colors_it_wherever_a_comment_goes` in `src/engines/profile-language/tests/cases.rs`, on the C172's profile, and `enter_after_a_todo_writes_its_word_in_capitals` in `tools/profile-builder/src/serve/tests.rs`.
We haven't watched it in VS Code yet.

[03-the-extension](03-the-extension.md) gains a note of it.

## 2026-12-01: Code lenses stay while a profile is typed, through a build that fails and YAML that doesn't parse

The user, writing the C172's profile in the sim, found every lens disappearing for a second whenever the open text had an error, and the line being typed jumping up by as many lines as there were lenses above it, sometimes a couple dozen, then back down (user, 2026-12-01).
VS Code gives each lens a line of height, so a lens that disappears moves every line below it.
Two of `serve`'s rules removed them:

- A Run lens showed only while `authoring` held the open text's bundle as loaded, and `authoring` refuses the bundle of text that doesn't build, so a new entry with no `write:` yet, or a TypeScript error, removed every Run lens.
- `serve` read a file's lenses from the engine's tree, which has nothing for YAML that doesn't parse, so a key half typed with no `:` removed every lens: Run, Pick displays, Pick from the cockpit, the variant filter, and Add.

What changed:

- Once the open text's bundle has loaded in the session's flight, the Run lenses stay until the flight ends, and a Run of text that doesn't build opens the panel on the build's first error.
  The core sets the loaded aircraft only while a flight loads ([the aircraft](../core/03-sim-seam-and-wasm-module.md#the-aircraft)), so after that first load a refusal comes from the open text, as a build that fails, a bundle that doesn't read, a `maker:` or `name:` other than the session's profile's, or `variants:` that stop covering the loaded aircraft.
  The one other is "the session's profile hasn't loaded yet", for the moment a save in a test session takes to load the new pin, since the profile loader unloads the old one first (read in `src/platform/profile-loader/src/lib.rs`, `load`).
  Before any bundle has loaded in the flight, a refusal still keeps the Run lenses away, as for a profile that doesn't cover the loaded aircraft.
  The lens's title stays `▶ Run`, since a title that changed with each pause's build would flicker above every entry.
- When the YAML doesn't parse, `serve` reads the lenses' places from the profile language's outline, the reading of a file's lines that every feature of the language uses on text mid-edit.
  The outline reads by indentation and leaves out a line that's neither a key nor a list item, so a key still missing its `:` takes no other lens with it: a new entry's Run lens comes once its `write:` has its `:`, and every other lens stays on its key's line.
  The profile language gives the outline's keys as `keys`, and `serve`'s facts take the same reading from the tree or from those keys; a test checks that both give the same facts for text that parses.
- The instrument inspector's item in the completion list reads the outline the same way.
  The variant filter's folds are unchanged: `serve` sends them only once the YAML parses, and until then VS Code moves the folds it already has along with the text.

An edit that drops the variant covering the loaded aircraft keeps the Run lenses too.
A key that loses its `:`, as one renamed by backspacing, takes its own entry's lenses with it until the `:` is back, so the line being typed moves up a line.
The user accepted that, since keeping them means changing how the outline, which every feature of the language reads, takes a line with no `:` (user, 2026-12-01).
Two tests in `tools/profile-builder/src/serve/tests/sim.rs` hold this, `run_lenses_stay_through_text_that_doesnt_build_once_a_bundle_loaded_in_the_flight` and `every_lens_stays_through_yaml_that_doesnt_parse_on_the_line_its_key_moved_to`; we haven't watched it in VS Code yet.

[04-the-extension-in-the-sim](04-the-extension-in-the-sim.md) gains a note of it.

## 2026-11-30: The review of the `@test` change found notes it left without their `#`, and a tab-indented script's note given `#`

The code-reviewer agent's review of the two entries below, which the user asked for, found these (user, 2026-11-30):

- A note typed less indented than the lines below it, which the outline reads as an item, held those lines as its value's, so a second note among them kept no marker, the whole file went unformatted, and the error still said to format it.
  The formatter writes markers in passes until a pass finds none.
- In a file indented with tabs, the outline found no blocks, since it counts spaces alone, so a note in a script took `#`, and one in a description became a comment, which changed the description's text.
  The outline reads each tab before a line's text as 2 spaces, as the formatter's placing does.
- A note indented under a value YAML had already closed, with a quote or a comment after it, counted as part of the value, and kept no marker.
  Only a plain value with no comment after it, or a quote or a bracket its line leaves open, takes the lines below it.
- Blank lines between a script's leading comments went, though the comment said they stayed as typed, so one blank line stays for each run of them.
- The test of where a note's `@test` starts lived in the engine and in the profile language, and it lives in the engine alone, as `tree::note_start`.
  The walk that finds a file's blocks is written once too, so the Testing panel no longer lists a `// @test` in a folded `write: >`, which `script-block` refuses anyway.

## 2026-11-30: A TODO comment's word shows in bold yellow, and keeps its line

The user asked for `# TODO` lines to stand out, and said highlighting alone would do, since VS Code keeps no list of TODOs of its own (user, 2026-11-30).

- A comment whose text starts with the word `TODO`, as `# TODO: find the variable`, on its own line or after a value, or `// TODO …` in a write function, shows its `TODO` in bold yellow, `#e3dc6a` in the dark palette and `#746d00` in the light, and the rest of its line keeps a comment's gray.
- The user picked it from three looks drawn in the palette: the word in yellow, the word in red, and the whole line in red, as a test note's is all orange (user, 2026-11-30).
- The palette's gold, `#f0c45a` dark and `#8f6a00` light, marks Dual Input's own functions in a script, so the TODO's yellow leans green of it, and the grammar's tests check that only a TODO's word takes it.
- The formatter keeps a TODO's line, as it keeps a test note's, since the editor colors the word only at a comment's start, and a reflow would join the TODO to the line above it and the line below it to the TODO.
- The extension lists TODOs nowhere.

[03-the-extension](03-the-extension.md) gains a note of it.

## 2026-11-30: A test note typed without its `#` becomes a comment on Enter and on each format

The user, writing the C172's profile in the sim, found typing the `#` before each `@test` a chore, and asked for `@test` alone to start a note (user, 2026-11-30).
A line that starts with `@` can't stay in the file as typed.
YAML reserves `@`, so saphyr stops at it with "unexpected character: `@'" (measured with profile-engine's `tree::parse`, 2026-11-30).
The docs site's build, `src/docs-site/lib/aircraft.ts`, parses every profile in `profiles/aircraft/` with the `yaml` package and stops on an error.
So the file holds `# @test …`, and the extension writes the `#` (user, 2026-11-30):

- The formatter writes a line that's `@test`, alone or followed by whitespace and text, as `# @test …` among YAML's lines, and as `// @test …` in a write function's `|` block, before it places lines or lays out a script, so the comment takes a comment's indent and the script's layout keeps it.
  The note's text stays as typed.
- Enter at the end of such a line writes its marker at once, through the same formatting as you type that sets the new line's indent, and the new line takes the indent it takes after a comment.
  Before, Enter after a line such as `@test holds: START`, which reads as a key, went where it goes after a field's value.
- A line of a description's block, or of any block but a write function's `|` block, stays text, and so does `@test` after a value, or on a line YAML reads as the value going on.
- A file that reaches Build or the checker with such a line, as an agent writing it directly can leave one, fails with an error that says to write the marker or format the file: at a YAML line, the `yaml` error says so in place of saphyr's words, and in a script, the new error `test-note` does.
  The engine's check runs before TypeScript's, so the build no longer shows the six errors TypeScript gave on such a line, `TS1146: Declaration expected.` and five on unknown names (measured with `dualinput-profile-builder build`, 2026-11-30).

We found a slip older than this change while trying it: a comment above a script's function, such as a `// @test` note, left the function indented 2 spaces under it, since the formatter lays a script out as an assignment's value, `x = …`, and dprint indents a value below a comment after the `=`.
The formatter keeps a script's comments above its function as typed, and lays out the rest.

[03-the-extension](03-the-extension.md) gains a note of it.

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

## 2026-11-30: An import completes on the line Enter makes, and names its module from `profiles/modules/`

The user found that completion offered nothing on the new line under the C172's `import:`, and asked us to check everything the editor does with an import (user, 2026-11-30).
We drove the language server through each case with a copy of the user's C172 profile and its two modules, as its tests do, and found ten problems:

1. Enter after an import puts the caret at the list's indent, 2 spaces in, where completion took the line for a key and found none.
2. A dash with no space after it completed nothing.
3. Completion offered modules the file already imported.
4. No list opened while typing a value or, with an inline completion provider such as Copilot on, a key, until Ctrl+Space.
   A plain value takes the grammar's `string.unquoted.plain`, which VS Code counts as a string, and VS Code's default `editor.quickSuggestions` is `strings: "off"` and `other: "offWhenInlineCompletions"` (read in VS Code's `workbench.desktop.main.js` and in vscode-textmate's standard token types, 2026-11-30).
5. A misspelled import's error named no module, and while one was missing, the profile's every other error, TypeScript's among them, went from the editor, since a missing module fails the whole load.
6. Go to Definition on the second item of `import: [a, b]` opened `a`, since every item took the whole value's range.
7. The MCP server's build tool, on a module no profile imports, waited 5s and answered with no build and no reason.
8. A module imported twice in one file raised nothing.
9. A hover on an import showed nothing.
10. The extension took only `profiles/modules/*.yaml` as modules, while `serve` and the engine took a module anywhere under `profiles/modules/`, so a module in a subfolder imported and built but got no editor.

An import named a module by its path from `profiles/`, as `modules/gns-430`, so every import repeated `modules/`, and an import such as `aircraft/asobo-c172sp` loaded a profile as a module.
The user asked why it couldn't name `gns-430` and `garmin/gns-430` alike, so it does (user, 2026-11-30):

- An import is a module's path from `profiles/modules/` without `.yaml`, as `gns-430` or `garmin/gns-430`, and a module may sit in a subfolder of `profiles/modules/`.
- A missing module's error names the nearest module, one with the same file's name in another folder or one a letter or two off it, and a quick fix imports it, so an import written with `modules/` before its path takes one click.
- In the editor, the rest of a profile is checked while an import is missing, and TypeScript's check waits until it's found; a build still fails on it.
- A module imported twice in one file is the warning `import-twice`.
- A hover on an import gives the module's file, how many entries of each kind it holds, and its authors.
- The extension turns quick suggestions on in profiles, for strings too, and word-based suggestions off, so the server's list opens as you type and no words from the file fill it.
- An explicit build of a module nothing imports fails with "No profile imports …, so there's nothing to build", which Build now and the MCP server's build tool show.

[01-format-and-delivery](01-format-and-delivery.md) and [03-the-extension](03-the-extension.md) each gain a note of it.

## 2026-11-29: A Run of `K('ELECTRICAL_LINE_CONNECTION_SET', 'BUS_1_To_AVIONICS_BUS_1')` turned the C172's avionics bus 1 off and on

Stage 25c's check in the sim asked whether our module's calculator code with a component's name, `0 'BUS_1_To_AVIONICS_BUS_1'_n (>K:2:ELECTRICAL_LINE_CONNECTION_SET)`, reaches the line as the avionics switch's own code does.
We ran a copy of the user's C172 profile with its `avionics_bus_1` write put back, since the user had set it to `none` while `K()` took no name, through stage 25c's core, package, and MCP server.
A Run with 0 sent the line's name, then 0, and `A:LINE CONNECTION ON:'BUS_1_To_AVIONICS_BUS_1'_n` read false; a Run with 1 sent the name, then 1, and it read true, each before the Run answered (measured on MSFS 2024, 2026-11-29, C172SP Classic, [results](results/2026-11-29-c172-avionics-line-by-name.txt)).
The Sync log shows each Run as a local change, sent.
It's the exit stage 25c asks for in the sim, and it changes no design.

## 2026-11-29: A test note is about the entry or field it touches, and shows orange in the editor

A note between entries or after an entry's last field named the entry nearest it, since a comment's lines above an item run back to the item before it, blank lines and all, and the user asked that one touching nothing say its line instead (user, 2026-11-29):

- A note is about what it touches: the field or entry whose line it sits after, the field whose write function holds it, or the field or entry right below it, with no blank line between.
  Anywhere else, before a blank line, after an entry's last field, or outside `entries:`, it's about none.
- A note names its field by the keys from its entry down, as `read` or `write.inc`, in `serve`'s list and the MCP server's `tests` as `field` beside `entry`.
- The Testing panel names the place as `pilot_door.read`, a link drawn as the Sync log draws a key, the entry's look on the link itself, so a hover's line is in its color, and the field in the editor's look for a field's key, from the profile's own token colors, since the kit's link color made the same key look two ways in two panels (user, 2026-11-29).
  A note about none shows its line, muted, as `line 24`, since a line number names nothing in the profile, and a checked note's place fades with its words.
- A press on a note's place checked the note rather than opening its line, and the place drew no line on a hover, since the whole row was the checkbox's element, and the kit takes the mouse from everything inside a checkbox, so a press and its release land on one element (read in `src/packages/ui/src/kit.css`).
  The checkbox's role sits on the note's box and words alone, the place beside them, and the row still checks the note wherever it's pressed but on its place.
- In the editor, a note's `@test` and its text take a color of their own, an orange, `#e69250` in the dark palette and `#b54c1b` in the light, with `@test` bold and its `#` or `//` a comment's.
  The user found the first draft, Tailwind's orange-400 `#fb923c` with a bold `@test`, too loud, and the second, `#d29164` in regular weight, too muted, so the orange sits between the two, and with it calmer, `@test` is bold again to mark where each note starts (user, 2026-11-29).
  A write function's `// @test` takes it through an injection into VS Code's JavaScript grammar's line comment, whose text after `//` that grammar scopes as `comment.line.double-slash.js` (read in VS Code 1.117.0, `extensions/javascript/syntaxes/JavaScript.tmLanguage.json`).
- The panel's empty state says "Write a comment with `@test` anywhere in the file, and it shows here.", with a fainter note under it that says what it is, `# @test this is an example test comment` (user, 2026-11-29).

[03-the-extension](03-the-extension.md) gains a note of it.

## 2026-11-29: The Testing panel's review found one server's write dropping the other's checks, and a note with spaces after it crashing `serve`

The user had the Testing panel landed and then reviewed by the `code-reviewer` agent, with what it found fixed apart (user, 2026-11-29).
Each finding below we confirmed in the code:

- Each write of the checks file kept only the checks of notes the writing `serve` held.
  VS Code's `serve` reads an open file's unsaved text and the MCP server's reads the disk, so a check of a note only one of them held went at the other's next write.
- The outline reads a comment after a value from its line with the trailing whitespace cut, and the note's place was measured from the whole line.
  So a note with spaces after it started past its `#`: with 1 or 2 spaces Delete checked left the `#` behind, with more the note didn't list, and where the place fell inside a character of more than a byte, `serve` panicked on every keystroke and every start.
- A note on a file's last line, with no line break after it, took the break before it too, which overlapped the removal of a note on the line above, and an editor refuses overlapping edits.
- Two `serve`s wrote the checks file through one file beside it of the same name, so two writes at once could rename half a file into place, which every `serve` then read as no checks.
- A profile in a diff's other side, as Source Control's `git:` copy, moved the panel to a file `serve` doesn't hold, and a failed Uncheck all or Delete checked said it couldn't change the test's check.

Changed:

- A check stays after its note goes, so undoing Delete checked brings its notes back checked, and a note written again in the same words starts checked; a reworded note still starts unchecked, since a check matches its note's text.
- A comment after a value starts where the line's text ends, and a note on the last line loses its own text alone.
- The builder's `write_whole` names the file it writes beside its target for its process, and a `serve` reads the checks file again at its next look after each of its own writes, so another's write in between isn't missed.
- The panel follows only an editor of a file on disk, and each command's failure names it.

The user accepted two limits, which [03-the-extension](03-the-extension.md)'s note names: the tab's badge shows once the panel has been opened in the window, since VS Code gives a webview its badge only after drawing it, and two `serve`s checking in the same instant can lose one of the two checks, since the file has no lock (user, 2026-11-29).

## 2026-11-29: A name's text takes double quotes when it holds more single quotes than double, as a script's strings do

Outside scripts a profile took single quotes alone, so a name that holds `'` wrote each as `\'`, as in `A('LINE CONNECTION ON:\'BUS_1_To_AVIONICS_BUS_1\'_n', 'Bool')`, and the user asked for double quotes there (user, 2026-11-29).
A script's layout already took single quotes but for a string holding more single quotes than double ([scripts](03-the-extension.md#scripts)), so a name's text on a YAML line takes the same rule: `A("LINE CONNECTION ON:'BUS_1_To_AVIONICS_BUS_1'_n", 'Bool')`.
The engine's one writer of a name's text, `js_quoted`, picks the quotes, so the formatter, the quick fix, the `quotes` error's example, and the bundle write the same, and the checker flags a text in double quotes only where that writer would pick single.
The parser read both quotes already, and the Sync log's view and the extension's grammar color both.
A YAML value keeps single quotes alone, since a `'` inside one rarely needs quotes at all, and `''` stands for one where it does.
[03-the-extension](03-the-extension.md) and [01-format-and-delivery](01-format-and-delivery.md) gain a note of it.

## 2026-11-29: A comment starting `@test` lists in a Testing panel beside the Sync log, and the checks are a file on the PC, so the MCP server reads and checks the same notes

The user asked for a way to mark in a profile what to test, and to go through the marks on a test flight with a crew member, checking each off, then to delete the notes that passed (user, 2026-11-29).
They picked a panel of its own beside the Sync log, in our style as an island rather than VS Code's own tree, named Testing, since "Tests" reads as unit tests, and asked that the MCP server read and check the same notes (user, 2026-11-29).

VS Code and each AI tool's MCP server run a `serve` of their own ([how it reaches the core](08-the-mcp-server.md#how-it-reaches-the-core)), so a check kept in VS Code's own state would never reach the AI.
The checks are a file every `serve` on the PC reads, `test-checks.json` in the core's data folder, which the user picked over writing each check into the profile, since a flight's checks would then show in git, and unchecking them for the next flight would edit every profile tested (user, 2026-11-29).

Changed:

- A test note is a comment whose text starts with the word `@test`: `# @test the key holds START`, on a line of its own or after a value, or `// @test …` in a write function, where a `//` after a space or at the line's start begins it.
  The note is about the entry it sits in, or the entry below the comment it's part of.
- A note is its line: the formatter keeps it as written, joining it to no other line and breaking it at no width, since a note the formatter ran into the prose below would carry that prose into the panel.
- `serve` reads each file's notes as it reads the file and as it changes, and sends the extension every file's notes, `dualInput/tests`, when they change.
  Its commands each take one file: `dualInput.tests` lists its notes, `.check` checks or unchecks one by its text, `.uncheckAll` unchecks them all, and `.deleteChecked` asks the editor to delete the checked notes' comments, the whole line of one on a line of its own, as one edit, which shows the file changed until it's saved and which one undo takes back.
- The checks file holds each file's checked notes by their text, so a reworded note starts unchecked, and a check goes when its note goes from a file the writing `serve` holds.
  Each `serve` looks at the file once a second for another's write, so a check the AI makes shows in the panel within a second.
- The Testing panel, a webview in the bottom panel beside the Sync log, shows the notes of the profile or module last in the editor alone, since a workspace's every profile, written by every author, would bury the one being flown (user, 2026-11-29).
  Its head holds how many of the file's notes are checked, with a bar, and Hide checked, Uncheck all, and Delete checked, which asks first in the kit's popover, since it deletes from the file; it doesn't name the file, which the editor shows (user, 2026-11-29).
  A note's whole row is its checkbox, a checked note's words fade, and the entry's key at its end opens the note's line; the tab's badge counts the notes left to check.
- The MCP server's `tests` lists a file's notes, and `check_test` checks or unchecks one, and both work outside a session, as Build and Format do.

[03-the-extension](03-the-extension.md) and [08-the-mcp-server](08-the-mcp-server.md) gain a note of it.
The profile authors' docs section is still to be written, so no page there changes.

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

## 2026-11-29: Six kinds of write in the C172 each landed from a Run, the altimeter's write line among them

We asked whether the writes stage 25 changed land in the sim, with the checks stages 22m and 22n left for one, alone in a session's flight in the C172 Classic, on stage 25's core and the user's profile of the C172 as it stood (measured on MSFS 2024, 2026-11-29, [results](results/2026-11-29-writes-in-the-sim.txt)).
We expected each to land where the stage's code sends it.
[writes.ts](../../../tools/sim/writes.ts) ran each entry to a value and back, and read where the aircraft ended through the live value of the entry's `read:` name, and all 14 Runs landed:

- The altimeter's write line, `K('KOHLSMAN_SET', Math.round(value * 16), 0)`, set 1020.5mb, and 1013.2mb read back as 1013.1875mb, the nearest sixteenth, so the setting goes first and the altimeter's index after it, as the SDK orders them.
- `K('FUELSYSTEM_PUMP_SET', 1)`, whose written value goes after the pump's index, as the SDK's "[0]: Pump Index [1]: Status" orders them, moved the fuel pump's switch both ways.
- `K('PITOT_HEAT_SET')`, an event of one value, moved the pitot heat both ways, and `K('COVER_SET', 2, value)` the pitot cover, each as calculator code from our module.
- `K('ELEVATOR_TRIM_SET')` took -3000, which read -3000.18 in `Position 16k`, since the event's end is 16,383 and the unit's 16,384.
- `Z('Anim_CARGO_LEFT_Position')`, written 100 and then 0, read 100 and then 0, with no reading between in the slices that reached the script.
  So the entry's `read:` follows the variable a Run moves; whether the door animates between its ends, which the slices may not show, is unverified.

The checks ran in the C172 alone, since the user wasn't changing the Baron's profile that evening, so the Baron's heading bug, breaker, circuit switch, and trim didn't run, and no function in the C172's profile calls `expect()`, which the sync engine's tests cover (user, 2026-11-29).
The core's recording replayed with all 27 checkpoints matched.
[The build plan's stage 25](../build/plan.md#25-a-writes-value-its-expressions-and-expect) gains its `Done on` line.

## 2026-11-29: The units change's review found a bracketed list's unit completing as a call, and an empty unit warning as a typo of `Meters`

The user asked for a quick code review of [the units change](#2026-11-29-a-names-unit-completes-from-the-sdks-158-units-and-only-a-unit-a-letter-or-two-off-one-of-them-warns-since-the-sdk-names-units-its-list-leaves-out), and the `code-reviewer` agent found five things, each of which we confirmed in the code (user, 2026-11-29):

- In a bracketed list, as `ignore: [A('X', '`, completion split the list at its last comma, the call's own, so the unit's quote opened the name calls, and picking one wrote `[A('X', L('')`.
  The quote opening completion made it reachable by typing alone.
- `A('PLANE ALTITUDE', '')`, which tabbing past the call's second blank leaves, warned that the empty unit was a letter or two off `Meters`, since one letter makes it `m`.
- A unit inside a script isn't checked, since the engine reads no names inside scripts, and the notes stated the check without that limit.
- A test said it covered the quote opening completion, and passed without it, since the server never reads which character opened a request.
- Two comments gave examples their files contradict.

Changed:

- A bracketed list's item starts after the last comma outside a call's parentheses and quotes.
- An empty unit is no unit, so `A('X', '')` gets the error `A('X')` gets.
- The user kept a script's units unchecked, a known limit, since TypeScript offers the SDK's units there as they're typed (user, 2026-11-29).
- The test checks the trigger characters the server's `initialize` answer gives.

[01-format-and-delivery](01-format-and-delivery.md) and [03-the-extension](03-the-extension.md)'s notes of the units change say the check holds in a profile's fields alone.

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

## 2026-11-29: The C172's magneto key on BOTH springs back from START in 2.76s when another machine engages the starter, and holds it only when set every frame

**Asked:** whether the Cessna 172 Classic's magneto key syncs a held START through what it sets, as [the annunciator switch below](#2026-11-29-a-spring-loaded-switch-held-from-another-machine-flickers-unless-its-set-every-frame-and-the-c172s-annunciator-switch-syncs-through-what-it-sets) does (user, 2026-11-29).
The key's input event, `B:ENGINE_MAGNETO_1`, reads 0 for OFF, 1 for RIGHT, 2 for LEFT, 3 for BOTH, and 4 for START, which springs back to BOTH, and START engages the starter, `A:GENERAL ENG STARTER:1`.

**Expected:** a state entry on the starter, written with `K('SET_STARTER1_HELD')`, keeps the other machine's engine cranking for as long as the first pilot holds START.

**Found,** on MSFS 2024, 2026-11-29, in the C172SP Classic Passengers with the battery on and the mixture at cutoff, reading about every 30ms ([results](results/2026-11-29-c172-magneto-key.txt)):

- With the key on OFF, one `K:SET_STARTER1_HELD` with 1 engaged the starter, which cranked at 450 to 600 RPM until a write of 0, 9s later, and the key stayed on OFF.
- With the key on BOTH, where a pilot's key passes on the way to START, the same event moved the key to START, and 2.76s later the key sprang back to BOTH and the starter disengaged.
  Sending the event again every 500ms didn't keep it, in a run with a flat battery: the starter dropped about 3s after it engaged, and the next send engaged it again.
- Setting the key itself, `B('ENGINE_MAGNETO_1_Set')` with 4, every frame held it on START, and the starter cranked for the 6.3s of writes without a break, then disengaged as the key sprang back.
- With the key on BOTH, `K:SET_STARTER_ALL_HELD` with 1 did nothing, and `K:TOGGLE_STARTER1` moved the key to START too, where the starter ran for 0.6s without turning the engine and the key sprang back at 3.15s.
  The key's own routes to START did the same: its preset `B('ENGINE_MAGNETO_1_START')` sprang back at 3.07s, and `K:MAGNETO1_START`, which its bindings route into it, at 2.69s.
- Asobo's 2024 template for a magneto key watches both magnetos and the starter, and reads the key as on START whenever all three are on (read in MSFS 2024 SDK 1.8.1, `ModelBehaviorDefs\Asobo_EX1\Common\Interior\Templates\ParametersFn\Engine_ParametersFn.xml`, `IS_ENG_MAGNETO_SWITCH_START`, and `InteractionPresets\Engine_Interactions.xml`, `ASOBO_Engine_Magneto_Settings_Config`), so any route that engages the starter with the magnetos on puts the key on START, from which it springs back, and with the key on OFF it doesn't.
  The template keeps the spring's deadline and the flag that a pilot holds the key in `O:` variables, `O:_Interaction_Is_Locked` among them, which only the key's own component reaches, so the Baron's way, a far-future return time written to the knob's own `L:` variable, has no counterpart here.

**Changed:** nothing yet.
A state entry on the starter cranks another machine's engine for at most about 2.7s, while a start can take longer, so a held START syncs only if a receiving machine sets the key again each time it springs back, which a write function's chain can't do without holding the crew's other changes behind it ([the entry below](#2026-11-29-a-spring-loaded-switch-held-from-another-machine-flickers-unless-its-set-every-frame-and-the-c172s-annunciator-switch-syncs-through-what-it-sets)).
Putting back may do it with today's engine, untested: on a following machine, a reading of an entry the PF owns that differs from its synced value is written back at once through the entry's `write` (read in `src/engines/sync-engine/src/state.rs`), so an entry reading `B('ENGINE_MAGNETO_1')`, writing `B('ENGINE_MAGNETO_1_Set')`, and owned by the PF would set the key back to START, and with it the starter, each time it springs back, about every 2.7s, with no entry on the starter.
A session with a second pilot settles it, with the PF on the key.

## 2026-11-29: A spring-loaded switch held from another machine flickers unless it's set every frame, and the C172's annunciator switch syncs through what it sets

**Asked:** how a profile syncs a control while a pilot holds it, such as the Cessna 172 Classic's annunciator switch, whose TEST, 0, and DIM, 2, spring back to bright, 1 (user, 2026-11-29).

**Expected:** a state entry on the switch's input event, `SAFETY_Light`, with the other machine holding the switch where it's sent.

**Found,** on MSFS 2024, 2026-11-29, in the C172SP Classic Passengers, with [p21-held-switch.mjs](../../../experiments/areas/profiles/p21-held-switch.mjs) reading the input event about every 30ms ([writes every 100ms](../../../experiments/areas/profiles/results/p21-held-switch-2026-11-29-17-30-58.txt), [writes every frame](../../../experiments/areas/profiles/results/p21-held-switch-2026-11-29-17-31-32.txt)):

- One Run of `B('SAFETY_Light_Set')` with 0 or 2 sprang back to 1 within 293ms to 403ms.
- A write function setting 0 every 100ms flickered: 0 for 240ms to 370ms, then 1 for 50ms to 110ms.
  Setting it every frame held it at 0 for the chain's 2.3s, and it sprang back once the chain ended.
- Asobo's 2024 template sets a spring-loaded position's hold timeout at each set, and returns it to its rest position once nobody holds the mouse and the sim's time passes the timeout (read in MSFS 2024 SDK 1.8.1, `ModelBehaviorDefs\Asobo_EX1\Generic\Interior\Templates\ParametersFn\Variants\Interaction_XStates_ParametersFn.xml`).
- The user's write of a state's own preset every frame, `B('SAFETY_LIGHT_DIM')`, flickered the lights and replayed the switch's motion at each write (measured by the user).
- The switch keeps no state of its own: its template sets `K:ANNUNCIATOR_SWITCH_ON` for TEST and `K:ANNUNCIATOR_SWITCH_OFF` for the others, sets `L:XMLVAR_WarningsAttenuated` to 1 for DIM and 0 for the others, and reads its position back from those two (read in MSFS 2024 SDK 1.8.1, `ModelBehaviorDefs\Asobo\Common\Subtemplates\Safety_Subtemplates.xml`, the `TEST_OFF_DIM` switch type).
- Runs of two state entries, one reading `A('ANNUNCIATOR SWITCH', 'Bool')` and writing `toggle: K('ANNUNCIATOR_SWITCH_TOGGLE')`, the other reading and writing `L('XMLVAR_WarningsAttenuated')`, turned the test and the dimming on, and both held for over 5s, while the switch, which nothing touched, stayed at 1.

**Changed:** nothing in the format.
A control held right now syncs through the values it sets while held, as plain state entries, when those values don't spring back on their own: the other pilot's lights test and dim for as long as the first pilot holds the switch, while their switch stays where it is.
A held control whose own effect springs back would need the engine to set it again at every frame, and a long chain can't do it, since the engine applies no arrival behind a write function's chain until the chain's last action, its release included ([05-units](../sync/05-units.md)'s note of stage 14c).
That waits for a profile that meets one, and the magneto's START position is the likeliest.

## 2026-11-29: The C172's heading indicator keeps its setting as the gyro's drift, which moves on its own, so a state entry gains a tolerance

**Asked:** how the Cessna 172 Classic's heading indicator syncs: its card, which a pilot sets against the compass with a knob (user, 2026-11-29).

**Expected:** a knob with a value of its own, as the airspeed calibrator's input event has.

**Found,** on MSFS 2024, 2026-11-29, in the C172SP Classic Passengers ([results](results/2026-11-29-c172-heading-indicator.txt)):

- The knob's input event, `B:INSTRUMENT_GYRO_DRIFT`, reports the card's heading divided by 3.6, as 29.419 for 105.908° and 7.222 for 26.000°, and `B:INSTRUMENT_GYRO_DRIFT_Set` takes a heading in degrees and lands on a whole one: in a playback that wrote the reported values into it, writing 42.5 read back 11.667, which is 42° ÷ 3.6, and writing 63.056 read back 17.5, which is 63° ÷ 3.6.
  Asobo's 2024 template for the knob, `ASOBO_Heading_Settings_Config`, reads `(A:HEADING INDICATOR:1, Degrees)` and sets the card with `dnor (>K:GYRO_DRIFT_SET_EX1)` (read in MSFS 2024 SDK 1.8.1, `ModelBehaviorDefs\Asobo_EX1\Common\Interior\Templates\ParametersFn\InteractionPresets\Instrument_Interactions.xml`, and `ASOBO_Heading_Parameters` in `ParametersFn\Instrument_ParametersFn.xml`).
- So the knob keeps no value of its own: its input event is the card, which turns with the aircraft, as `A:HEADING INDICATOR:0` does, and neither makes a state entry.
- The setting is the gyro's drift, `A:GYRO DRIFT ERROR:0`, which read the card minus `A:PLANE HEADING DEGREES MAGNETIC`, 8.465° = 203.744° − 195.279°.
  Cold and dark, it moved by thousandths of a degree from one second to the next, with the magnetic heading.
  With the engine idling and `A:SUCTION PRESSURE` at 4.345 inHg, it rose from 0.740° to 0.856° in 60s, by 0.009° or 0.010° every 5s, about 7° an hour.
- `K:GYRO_DRIFT_SET`, which the SDK documents as setting the drift angle in degrees (fsc-editor, `src/main/catalog/sdk-var-catalog.json`), adds its value to the drift: the user's Runs of an entry writing it moved the drift error by 5, 2, 0, 20, and -9 with those values (measured by the user).

**Changed:** the user settled these (user, 2026-11-29):

- The C172's heading indicator will read `A('GYRO DRIFT ERROR:0', 'Degrees')` and write, in a function, the difference from the receiving machine's own drift with `K('GYRO_DRIFT_SET')`, rounded to a whole degree, since a `K:` event's values go as integers ([stage 22m](../build/plan.md#22m-a-profiles-k-events-as-calculator-code)).
  It will take `owner: pilot_flying`, since the gyro's drift is physics, which the PF's sim owns as it owns the flight model.
- Since the drift moves at every frame, the flying machine would send the entry as often as a state entry can, 20 times a second ([left open](../sync/04-order-and-recovery.md#left-open)), all flight.
  Each following machine would put its own drift back at every frame ([putting back](../sync/04-order-and-recovery.md#putting-back)), and its writes of the flying machine's value would miss their check as the drift moved on.
  A shared entry that drifts would fall to [the driven-entry test](../sync/04-order-and-recovery.md#entries-the-aircraft-drives-itself) in 30s, and a fuel module's burning tank has the same trouble, which [modules](01-format-and-delivery.md#modules) leaves to the module.
- So a state entry gains `tolerance`, a number in the units its `read:` gives: two of the entry's values closer than it are the same value wherever the engine compares them, which [stage 25b](../build/plan.md#25b-a-tolerance-on-a-state-entry) builds.
- It's a number, not a function: each case so far is closeness on a fixed scale, a function would run in the sandbox at every reading, and a later level can take one in the same field.

**Affects:** [the build plan](../build/plan.md#25b-a-tolerance-on-a-state-entry), and [01-format-and-delivery](01-format-and-delivery.md), [05-units](../sync/05-units.md), and [04-order-and-recovery](../sync/04-order-and-recovery.md), which gain notes once the stage's design is agreed.

## 2026-11-29: A name's unit completes from the SDK's 158 units, and only a unit a letter or two off one of them warns, since the SDK names units its list leaves out

The user found that a name's unit had no completion, and asked what units the sim takes and how many the format supports (user, 2026-11-29).
The checker took a unit's place, never its spelling: `A()` takes one, `L()` and `Z()` read `Number` without one, and the text goes to the sim as written, so a typo built, and what the sim reads a variable as in a unit it doesn't know is unmeasured.
[03-the-extension](03-the-extension.md) had units completing only once a database of the sim's names exists (user, 2026-11-22), and units need no database: the sim's list is one page.

The SDK's [Simulation Variable Units](https://docs.flightsimulator.com/msfs2024/retail/programming-apis/simvars/simulation-variable-units/) page lists 166 units in 23 groups under 353 names, as `foot`, `feet`, and `ft`, of which 8 are struct units, such as `XYZ`, which a name never reads in (read 2026-11-29).
The page isn't the whole of what the sim reads:

- The SDK's variable pages give 14 names the units page doesn't, as `Feet per second` for 23 variables, among them `A:DESIGN SPEED CLIMB`, and `Litres` and `Kilo pascal` (fsc-editor, `src/main/catalog/sdk-var-catalog.json`, read from the SDK's pages 2026-08-24).
- The 58P's profile has read `A:AUTOPILOT VERTICAL HOLD VAR:1` in `Feet per minute` since 2026-11-10, which the page doesn't list, and the sim read it: a crew member's 100 reached the other cockpit's entry (measured on MSFS 2024, 2026-11-11, [core log](../flight-model/results/2026-11-11-flight-with-friends-pilot-a-core-log.txt)).
- FS Copilot's profiles name a unit on 16,704 `A:` and `L:` lines, and use 30 units, all on the page but `feet per minute`, 41 times; ours use 11 across 71 names.

So a warning on every unit off the list would fall on `Feet per second`, which the SDK's own pages document, and the user picked a warning only for a unit a letter or two off one of the list's names, as `Feeet` (user, 2026-11-29).

Changed:

- `src/engines/profile-engine/units.txt` holds the page's 158 units that aren't structs, with its `position` row split into its four scales, 161 in all, each with the spelling completion writes and the page's other names, the variable pages' 14 and `Feet per minute` marked with their source.
  The spelling is the one FS Copilot's profiles and ours write most, as `Number`, else the page's plural, capitalized.
- In a field that takes a name, the text after an `A()`, `L()`, or `Z()` call's name completes its unit: the dozen units profiles use most first, then the rest by spelling, each found by any of its names, so `ft` finds `Feet`.
  The call's other texts complete nothing, since they're the sim's names.
- Inside a script, the declarations type a unit as `Unit`, the list's spellings or any other text, so TypeScript completes the same units.
- A quote is one of the language server's trigger characters, so the list opens as a unit's quote is typed.
- A unit within one edit of a name of the list, or two for a unit of more than 4 characters, that isn't one itself, warns at the unit with the unit it's close to.

The user kept `A()`'s unit required rather than reading `Number` when it's left out, since a stepping write's `range`, a write function's arithmetic, and `expect()` turn on the scale the unit picks, and what the sim reads a dimensioned variable as in `Number`, such as `A:NAV OBS:1` in degrees or radians, is unmeasured (user, 2026-11-29).

[03-the-extension](03-the-extension.md) and [01-format-and-delivery](01-format-and-delivery.md) gain a note of it.

## 2026-11-29: The Sync log's filter finds a key by its words in any order, so `alt hold` finds `ap_altitude_hold`

The filter matched each name, between commas, as one run of characters in the key, so `altitude hold` found nothing in `ap_altitude_hold`, and the user asked for a filter that takes what an author half remembers (user, 2026-11-29).
It takes fsc-editor's rules for its variable search (fsc-editor, `src/renderer/src/lib/var-search.ts`): separators and capitals split a key into words, each word of a name has to be part of one of the key's words, in any order, and a name typed with no spaces, as `battery1`, finds `battery_1`.
Commas still separate names, any of which a row may match.
We left out the rest of that search: its ranking, since a log keeps its rows in time order; its initials, as `bss`, which with no ranking would let through every key holding those letters in order; and its quotes, since an author wrote the keys and they're short.
[06-the-sync-log](06-the-sync-log.md) gains a note of it.

## 2026-11-29: A workspace opened at `profiles/aircraft/` showed its profile not built after each restart, since `serve` looked one folder too deep

After VS Code restarted or reloaded its window, the status island said "Profile not built yet" until the author saved, though the local folder held the profile's bundle and the sim ran it (user, 2026-11-29).
At its start, `serve` reads every profile in each workspace folder's `profiles/` and announces the bundle the local folder holds of each.
The user's window had `profiles\aircraft\` open as its folder, so `serve` looked in `profiles\aircraft\profiles\`, read no profile, and announced no bundle; a save still built, since a build finds its profiles' folder from the saved file's own path.
`serve` takes the profiles' folder from whichever level the author opens: the folder above `profiles/`, `profiles/` itself, or its `aircraft/` or `modules/`.

The user suggested building each profile as VS Code starts instead.
The core skips a bundle whose hash the session already runs (read in `src/platform/profile-loader/src/test_sessions.rs`), so a rebuild of unchanged text would cost only the build, but text changed on disk since its last build, as by a pull, would go into the sim with no save.
Reading what the local folder holds shows "In the sim" at once and writes nothing.
[03-the-extension](03-the-extension.md) gains a note of it.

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

## 2026-11-29: An `instrument()` path takes any name between its dots, and the inspector's review fixed five bugs

The `code-reviewer` agent reviewed the instrument inspector's 21 commits at the user's asking, and found five bugs an ordinary use reaches:

- The inspector listed a field no `instrument()` path could name, such as `nav-1`, and a pick of it wrote a `read:` line the profile refused, since the engine took only identifiers and whole numbers between a path's dots.
- Reopened on the same instrument, the inspector showed the list from before until its first new walk, and the MCP server's Instrument paths answered with that list.
- Instrument paths couldn't open a big object inside another, since it opened only the path it was given, and the panel module lists an object's rows only while every object above it is open.
- Sizing a closed object read every name of each object inside it, so one with more names than the walk's reads had left cut the list short at the closed object, on every walk, and no row after the closed object showed.
- A chain of single objects that ended in an empty one showed as an open object with nothing under it.

The panel module reads each step of a path as an own data property, which runs no code whatever the step's text, so the identifier rule guarded nothing the read didn't, and the user chose to widen what a path takes rather than hide such fields (user, 2026-11-29).

Changed:

- A path is names separated by dots, none of them empty, so `radios.nav-1` and `VOR 1` load, and the path `getWaypoint()` reads a field named `getWaypoint()`, parentheses included, and calls nothing.
  A field whose name holds a dot is the one no path reaches, and the inspector leaves it out.
  The engine's `instrument_path`, the panel module's `walk`, and the inspector's `names` each name the other two as reading paths the same way.
  The change stays at level 1, since CI holds a level's files only to release tags from 1.0.0 on ([01-format-and-delivery](01-format-and-delivery.md)'s note of stage 22c).
- The core drops the list it holds for a client once that client's inspector stops showing the instrument.
- Instrument paths opens each object along its `open` path.
- The walk takes no more of an object's names than it can still read, and only its reads' ceiling cuts the list, so a big object the author never opened starts closed with the rows after it showing.
- A chain ends before an empty object, which shows as a row of its own.
- Comments that overstated their evidence, or cited the flat list's entry, say what this log says.

Affects: the notes of 2026-11-29 in [01-plugins](../plugins/01-plugins.md) and [01-format-and-delivery](01-format-and-delivery.md).

Left out: merging the inspector's count of each instrument's panels with the display picker's, which the review offered as a tidy-up.

## 2026-11-29: The instrument inspector hides `eventBus` and `eventMappings` too, as common fields

After trying the inspector, the user asked to hide `eventBus` and `eventMappings` by default as well: whether a gauge holds them on an avionics framework's advice or as its own, no profile reads them (user, 2026-11-29).
The list the filter hides then holds more than what Asobo's base classes assign, so "Hide base fields" became "Hide common fields", and the label over those rows "Common fields".

Changed: the module's fixed list, `COMMON_FIELDS`, holds the 71 base names and those two, 73 in all, and the panel, `serve`, the messages, and the MCP server's Instrument paths call the hidden rows common fields.

## 2026-11-29: The instrument inspector opened the PMS50 GTN 750 through VS Code with no crash, and a list cut short no longer says so

With the fixed list of base names installed, the user opened the inspector on the Baron 58P's `GTN750_INT`, with the PMS50 GTN 750 selected, from VS Code through the build from main, and MSFS 2024 stayed up (user, 2026-11-29).
The user then dropped the line at the end of a list the walk's ceiling cut short, "The list stops here, at as many rows as Dual Input reads at once. Close an object to see more.", as more than an author needs (user, 2026-11-29).
The panel's view keeps `cut`, and the MCP server's Instrument paths gives it to the AI.

## 2026-11-28: The inspector crashed the sim on the PMS50 GTN 750 because it read Asobo's base classes' source before walking, so the base names are a fixed list

With [the hardened walk](#2026-11-28-msfs-2024-crashed-in-webkits-wtfdll-with-the-instrument-inspector-open-on-the-58p-so-its-walk-enters-only-plain-objects-and-arrays) installed, the user opened the inspector on the Baron 58P's `GTN750_INT`, PMS50's GTN 750, and MSFS 2024 crashed again before the first list arrived, at offset `0x3c245` in `WTF.dll`, three bytes from the first crash's (Windows' Application log, 2026-11-28).
With the TDS GTN selected, `GTN750_INT` is PMS50's stand-in, a bare `BaseInstrument` (read in bksq-aircraft-baronpro, `html_ui\Pages\VCockpit\Instruments\NavSystems\bksq-aircraft-baronpro\pms50_gtn750_int\gtn750_int.js`), so the crash needs the PMS50 GTN.

Three probes then ran on the PMS50 `GTN750_INT` through the sim's inspector, and the sim stayed up for all three (measured on MSFS 2024, 2026-11-28):

- [p12-walk-breadcrumbs.mjs](../../../experiments/areas/profiles/p12-walk-breadcrumbs.mjs) read 3,000 of its objects and 17,844 names, breadth first, with every read the module makes: names, descriptors, `Object.prototype.toString`, and the class name.
- [p13-walk-depth.js](../../../experiments/areas/profiles/p13-walk-depth.js) ran the module's walk once inside the panel: 5ms, 1,990 reads, cut at the ceiling, its sizing 10 levels deep.
- [p14-socket-sizes.mjs](../../../experiments/areas/profiles/p14-socket-sizes.mjs) sent messages of 1 KiB to 64 KiB from the panel's WebSocket to a local server, ASCII and with a "…" in them, and every one arrived whole.

So no one read, one walk, or one large message takes the sim down by itself, and the cause lies in the module as it runs under the bridge: its start, its walks arriving, its walk every 250ms, or its sends through the page client, which none of the three exercised.

[p15-watch-bridge.mjs](../../../experiments/areas/profiles/p15-watch-bridge.mjs) then watched the GTN panel every 100ms while the user opened the inspector on it, and the sim crashed a third time.
The bridge connected and started `inspector` and `outline` at 19:00:49.9; the panel answered every poll for nine seconds, stopped answering at about 19:00:59, and the sim went down at 19:01:07; the panel logged nothing to its console.
So the panel's JavaScript ran for nine seconds and then stopped for eight before the crash, which reads as work or memory growing until the engine gives up, not one bad read.
The core sends a panel its walks only when they change (read in `src/features/authoring/core/src/lib.rs`, `send_walks`, and `inspecting.rs`, `told`), so no loop through the core drives the module.
[p16-walk-repeat.mjs](../../../experiments/areas/profiles/p16-walk-repeat.mjs) then ran the module's own `list()`, bundled from `src/`, inside the GTN panel every 250ms, with no bridge and no send, and the sim crashed a fourth time: 15 walks in about four seconds, the slowest 8ms, each list about 40 KB, then the panel stopped answering and the sim went down seven seconds later.
So repeating the walk takes the sim down by itself, where one walk (p13) didn't.
The module's walk does one thing p13's didn't: it cuts each text over 120 characters with `substring`, and a string a gauge builds by joining pieces stays those pieces until something reads its characters, which copies the whole (unverified for Coherent GT's engine; p16's rerun counts the long texts it meets).

Changed: a text longer than the 4 KB an `instrument()` reads shows as "Text of N characters", by its length alone, and the walk never reads its characters.

That didn't stop it: p16 ran again with the change and the sim crashed a fifth time, the panel silent before its first second's count, so within the first few walks.
So the long texts weren't the cause, or not the only one, and the crash doesn't come on every walk: 15 walks ran clean before the fourth, and fewer than 4 before the fifth.
Among p12's 3,000 objects, none held more than 2,001 names, and the only objects that weren't plain were `Map`s, `Float64Array`s, and a `MutationObserver`.
What the module's `list()` does beyond p13's copy: it formats each value, names each object it doesn't enter by its class, through its prototype's `constructor`, and joins chains of single objects.
Two more runs, on MSFS 2024, 2026-11-28:

- [p18-allocate.mjs](../../../experiments/areas/profiles/p18-allocate.mjs) allocated in the GTN panel what one walk allocates, every 250ms for a minute, reading nothing of the gauge: 234 ticks, the slowest 3ms, and no crash, so allocating isn't the cause.
- p16 ran [p17-walk-parts-entry.ts](../../../experiments/areas/profiles/p17-walk-parts-entry.ts), a copy of the walk with switches, with formatting, class names, and chains all off, and the sim crashed a sixth time after 4 walks, so the cause is in the walk's core.

The walk's core repeats four operations on the same objects every 250ms: `Object.getOwnPropertyNames`, `Object.getOwnPropertyDescriptor`, `instanceof Node`, and `Object.prototype.toString` to decide whether to enter an object.
WebKit's JavaScript engine caches `Object.prototype.toString`'s answer on each object's shape and watches the shape for changes, which a gauge that keeps reshaping its objects sets off (unverified for Coherent GT's engine).
p16 with `tag` off too, deciding by `instanceof` against maps, sets, and typed arrays, crashed the sim a seventh time, silent within its first second, so `toString` isn't the cause.
What's left of the core, `getOwnPropertyNames`, `getOwnPropertyDescriptor`, and `instanceof Node`, ran clean 3,000 objects deep in p12, where each step was a short evaluation of its own.
p16 held to depth 0, reading only the GTN's own 299 fields and entering none, crashed the sim an eighth time, silent within its first second.
A few hundred reads of one element are unlikely to take the sim down, so the reads may not be the trigger at all.
Every crashing run calls the module's `baseNames()` first, which reads the source of `UIElement`, `TemplateElement`, and `BaseInstrument` through `Function.prototype.toString` and scans it, and no clean run did; the GTN's panel also logs `SyntaxError: Can't create duplicate variable: 'NavSystemTouch_NRST_Airport'` as it loads, PMS50's scripts declaring one name twice.
Then, on MSFS 2024, 2026-11-28, in one sim session:

- p16 calling `baseNames()` with a timer that walks nothing ran a minute clean, 234 ticks, so neither `baseNames()` nor the bundle is the cause.
- [p19-root-ops.mjs](../../../experiments/areas/profiles/p19-root-ops.mjs), hand-written ES5, repeated on the GTN's own fields every 250ms the names, the descriptors, `instanceof Node`, `toString`, and the list as JSON, one more each 15s phase: every phase ran clean, 293 ticks.
- In the GTN's panel, every built-in the walk uses is native; PMS50 adds only `humanSort` to `Array.prototype`.
- [p20-es5-walk-repeat.mjs](../../../experiments/areas/profiles/p20-es5-walk-repeat.mjs) ran p13's hand-written ES5 copy of the whole walk every 250ms for a minute: 233 walks of 1,990 reads and 214 objects, the slowest 18ms, and no crash.
- The module rewritten with index loops and arrays in place of `for...of` and `Set`, bundled and run by p16, crashed the sim a ninth time within its first second, so those weren't the cause; its loops stay, since they read as well.

So every walk esbuild compiled to ES2017 crashed, and every hand-written ES5 one ran clean, with the same reads.
The compiled code keeps `let` and `const` in loops, arrow functions, closures, and template strings, and an engine that compiles hot code may handle one of those wrongly (unverified for Coherent GT).
p16 then ran the module's own walk with esbuild lowering its arrows, template strings, and default parameters and every `let` and `const` made `var`, no ES2015 syntax left, and the sim crashed a tenth time within the first second, so the syntax isn't the cause either.
What still sets the crashing runs apart from p20, the clean one: they call `baseNames()` first, part the GTN's fields into its own and its 63 base ones, and read the base ones before walking, where p20 calls no `baseNames()` and reads every field in order; `baseNames()` with no walk ran clean.
Then, in one sim session on MSFS 2024, 2026-11-28, every run clean:

| Run | Base names | Walks in a minute |
| --- | --- | --- |
| p20 again | none | 234 |
| p16 `nobase`, the module's walk | none | 234 |
| p16 `listbase`, the module's walk | the 71 names as a fixed list, read from the classes' source on disk | 235 |
| p16 `listbase` again | the same | 233 |
| p16 with the changed module | its own fixed list | 233 |

So taking the base classes' source with `Function.prototype.toString` and then walking the GTN crashes the sim, where either alone runs clean; why the engine fails after giving out that source is unknown.

Changed: the module carries the 71 base names as a fixed list, `BASE_FIELDS`, read from the sim's `html_UI/JS/common.js` and `html_UI/Pages/VCockpit/Instruments/Shared/BaseInstrument.js`, and calls no `toString`.
A field a sim update adds to those classes shows as the gauge's own until the list gains it, the fallback the user agreed to when the names were first read at run time.
The module keeps the index loops and the hardening above, which cost nothing, and the inspector still needs a try on the PMS50 GTN 750 through VS Code.

## 2026-11-28: MSFS 2024 crashed in WebKit's WTF.dll with the instrument inspector open on the 58P, so its walk enters only plain objects and arrays

The user reloaded the Baron 58P's profile and opened the instrument inspector while it loaded, and MSFS 2024 crashed with an access violation, `0xc0000005`, at offset `0x3c242` in `WTF.dll`, WebKit's base library under the JavaScript engine the panels run in (Windows' Application log, 2026-11-28).
The core's log shows the profile loading about five minutes before the crash, and four of the 58P's panels, `VCockpit47`, `48`, `63`, and `64`, coming back with no instrument about 30s before it, and nothing that names the instrument the inspector walked.

Nothing proves the walk caused it, but the panel module had three paths without a bound:

- It entered any object but a DOM node, a window included, and asking a browser object for a property's descriptor can run the browser's native code for it.
- It listed all of an object's names before its ceiling counted any, so an object used as a dictionary made its whole list again every 250ms.
- It went on walking an instrument after its panel had taken it out of the page.

Changed: the walk enters only plain objects and arrays, as `Object.prototype.toString` names them, and shows any other object as one row by its class; an object with more names than the walk can still read cuts the list short there; and an instrument no longer in its panel's page isn't walked.
If the sim crashes again with the inspector open, the next step is the module reporting each walk's instrument, reads, and names to the core's log, which this crash's log couldn't say.

## 2026-11-28: The instrument inspector shows an instrument's fields as a tree, and names the instrument as the display picker does

The user reviewed the instrument inspector's frames on the profile extension's dev page, and changed the design [the entry below](#2026-11-28-an-instruments-own-fields-are-those-its-base-classes-dont-assign-and-the-instrument-inspector-lists-them-flat-with-big-groups-closed) gives (user, 2026-11-28):

- The fields show as a tree in the instrument's field order, since the flat list under whole-path headings was hard to parse: each object is a row with a chevron over its fields a level in, with a faint guide down each level.
  An object of 50 rows or fewer starts open, so an author flipping a switch sees most rows change in place, and an instrument with nothing to fold, as most Asobo gauges, is a plain list.
- Base fields hide behind a filter button that says how many it hides, in place of a switch, which drew too much of the eye; shown, they come after the instrument's own fields under a label, so turning them on moves none of the rows an author was watching.
- The position warning is left out for now.
- A click puts you on a field, and Enter, a double-click, or Select value writes it.
- shadcn/ui has no tree of its own, and the tree is drawn from the panel's own rows, as the display picker's list is, since `serve` holds which objects are open, which decides what the panel walks, and sends the rows with their depth.

Building it added two more:

- A walk stops at 2,000 reads or 32 KiB of rows, and a list cut there says so at its end.
  MSFS 2024 went down twice while our probes read its panels, once within a second of a walk of all of the WT530's 149,333 rows, which nothing proves caused it, so the panel module walks only the objects that are open and sizes each closed one at most 51 rows in.
- A pick names the instrument as the display picker names a display: by its identifier when no other instrument in the cockpit carries it, and by its full key otherwise, or for a WASM gauge, since a key's query can carry the livery, as the A220's `DisplayUnits|config=N324DU` does ([displays](01-format-and-delivery.md#displays)).
  `instrument()` already reads an identifier as `displays` does (read in `src/platform/sim-variables/src/panels.rs`, which matches with the profile engine's `key_names`).

[04-the-extension-in-the-sim](04-the-extension-in-the-sim.md)'s note of 2026-11-28 points here.

## 2026-11-28: An instrument's own fields are those its base classes don't assign, and the instrument inspector lists them flat with big groups closed

The user asked for a way to see the values inside a cockpit's instruments, since an author writing `instrument(key, path)` can't see what a path could name (user, 2026-11-28).
We read each of the six instruments of the Asobo C172SP Classic through the sim's inspector, changing nothing, with [p09-instrument-fields.js](../../../experiments/areas/profiles/p09-instrument-fields.js) and [p10-flat-rows.js](../../../experiments/areas/profiles/p10-flat-rows.js), whose output is in [results](../../../experiments/areas/profiles/results).

Found, on MSFS 2024, 2026-11-28:

- Every instrument is an element whose class extends Asobo's `BaseInstrument`, which extends `TemplateElement` and `UIElement`.
  The three classes assign 71 field names between them, and each instrument carried 63 or 64 of them among its 73 to 86 fields.
- Coherent GT gives a class's whole source through `Function.prototype.toString` as the sim runs, so a panel module can take the 71 names from Asobo's code rather than from a list of ours.
  A top-level class is a global binding but not a property of `window`, so the code names `BaseInstrument` directly.
- With the base fields, functions, and screen elements left out, what's left is the gauge's own state:

| Instrument | Fields | Rows left | Among them |
| --- | --- | --- | --- |
| KR87 | 76 | 5 | `AntMode`, `BfoMode`, `RightDisplayMode`, `chronoStarted`, `chronoValue` |
| KT76C | 73 | 7 | `newCode.0` to `newCode.3`, `currEdit`, `editTime` |
| M803 | 74 | 8 | `topSelectorMode`, `bottomSelectorMode`, `chronoValue` |
| KAP140 | 86 | 14 | `RollMode`, `PitchMode`, `BaroMode` |
| AS530 | 75 | 149,333 | `mainScreen._instance.cdiNavSource.gnsCdiMode.value` |
| AS430 | 75 | over 20,000, where the walk stopped | |

- The AS530 is Working Title's `WT530`, on Asobo's avionics framework: its 149,333 rows run 41 levels deep, 145,703 of them inside arrays, and 139,793 under `mainScreen._instance.pageContainer`, its screen pages.
  Leaving arrays of more than 16 entries closed leaves 48,898 rows, and stopping at 6 levels as well leaves 2,942.
  Walking all of it took 311ms inside its panel.
- Its state sits in small objects deep down, each in an own data field a path reaches: a setting's in `_value`, as `settingSaveManager.entries.12.setting._value` reads `"NorthUp"`, and a subject's in `value`, as `gnsCdiMode.value` reads 1.
- The 12 is that setting's position among 59, and its name, `map_orientation`, sits beside it in `definition.name`, which a path can't pick by.
  An update that adds a setting ahead of it moves the path onto another setting, which still reads a value, so nothing reports it.
- A `Map`'s or a `Set`'s entries, such as the event bus's topics, and a value behind a getter, such as a screen element's text, are beyond any path.
- `cdiNavSource.cdiSimVar` reads `"L:AS530_CDI_Source_1"`, so the WT530 may keep its CDI source in that variable, which a profile would watch instead (unverified; reading it while pressing CDI would settle it).

Changed: the user designed an instrument inspector for the profile extension with us, and decided it's a patch rather than a stage (user, 2026-11-28):

- A lens on each `read: instrument(...)` line, and an item in the completion list inside `instrument(`, open it in Run's island during a session's flight.
- It lists the cockpit's instruments as the display picker does, outlining the one you're on in the sim, and opening one lists its fields with their live values.
- The list is flat: each object is a heading over its fields, and a chain of single objects is one heading, as GitHub shows a folder that holds only a folder.
  An object of more than 50 rows, a starting value, shows as one closed heading with its count, and opens in place, so the Asobo gauges show whole and an author flipping a switch sees every row at once; counting stops at 50.
- "Hide base fields" is on by default, from the base classes' own source; functions and screen elements never show; an empty field shows, since it can take a value later, as `BaseInstrument` fills `debugFps` once the panel's `displayVCockpitFps` attribute turns true (read in the sim's `html_UI/Pages/VCockpit/Instruments/Shared/BaseInstrument.js`, through its inspector, 2026-11-28).
- Picking a row replaces the value of the `read:` line it opened on with the row's `instrument()`, with `'string'` for text; a row whose path has a number in it says it picks by position, and can break when an update to the aircraft reorders that list.
- The MCP server gains Instrument paths, the inspector as a tool, since the AI has no other way to see an instrument's fields.
- A changing value isn't highlighted, since a live value in the editor isn't either, and both get one or neither.
- A change finder, which lists the fields that changed after a press, was turned down, since fsc-editor's was unreliable, with noise that differed from run to run; so was a search by value, since what a display shows may be a number in the gauge (user, 2026-11-28).

[04-the-extension-in-the-sim](04-the-extension-in-the-sim.md) and [08-the-mcp-server](08-the-mcp-server.md) gain a note of it.

## 2026-11-28: The status bar's build item goes, since the status island shows the build

The user found two Dual Input items in the status bar, the extension's `Dual Input 0002cd6` and VS Code's language mode, `Dual Input Profile`, and the first ambiguous and of no use (user, 2026-11-28).
The status island shows the profile's build: its short hash, whether the sim runs it, and a failed build's errors with Show problems ([the island's build](#2026-11-27-the-status-island-shows-the-profiles-build-and-whether-the-sim-runs-it)).
The item showed the same hash with less said, its count of errors repeated VS Code's own count of problems a few items away, and the match by eye against the EFB app's session card that its hash was for, the island makes for the author, as "In the sim".
So the extension's item goes, which the user had kept on 2026-11-27, when the island first showed the build.

- Lost: a build's result while the Dual Input panel is closed, which Problems still shows when a build fails, and in a module's file, the builds of the profiles importing it.
- `status.ts` becomes `builds.ts`, which keeps the builds "Remove local bundle" offers a module's importers from.
- VS Code's own `Dual Input Profile`, the language mode, stays, since VS Code draws it.
- The profile extension's dev page drops the item from its window's status bar too.

[03-the-extension](03-the-extension.md) gains a note of it.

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

## 2026-11-28: An open's names are read in a job, off the loop

The entry below found the first client's `authoring.open` of the 58P's 230 names taking 817 to 1,070µs against a handler's 1ms, 426 to 586µs of it in `Names::open`, so the two-client case passed or failed on whether that input and the session's bundle both went over 1ms in one run.
A profile with more names takes an open further over, and an open comes each time an author's typing pauses in a flight, so the user chose to take the reading off the loop (user, 2026-11-28).

Changed: `authoring` reads each open's names in a job, as it reads a bundle: the job parses each name, keeps each text and each name's key once, and writes the keys, and on the loop the job's result only starts the names' watch.
A newer open's job takes the place of an older one's, and until a client's first names are read, its slice shows them as waiting, as before its flight.

Run alone 5 times, alternating with `aa16067d`, on our development machine with MSFS 2024 closed ([results](results/2026-11-28-names-in-a-job.txt)):

| Tree | Slowest input in each run | Runs with an input over 1ms |
| --- | --- | --- |
| `aa16067d`, stage 22o before its rebase, which measured as `3b4fd49f` did in the entry below | 952, 1,324, 999, 930, and 1,071µs | 2, with 1 each |
| This change | 929, 932, 930, 941, and 915µs | none |

With this change the session's bundle was the slowest input of every run.
It went over 1ms in none of these 5 runs and in 2 of the 3 with the timing patch, and the bench allows any one input over 1ms in a run.

With the timing patch, the slowest of each of these in each of 3 runs was:

- a client's `authoring.open`, 235 to 385µs
- the job's result, which starts the watch and hands on the 178 values sim variables already held, 417 to 495µs
- a round of the two slices, 494 to 609µs

Both of the open's inputs still grow with its names: scaled in proportion from the job's result's 495µs at 230 names, an open of about 465 names takes it past 1ms (unverified; a bench case with a profile of that many names would settle it).

Our first 5 runs of each tree measured the PC instead: another session's release build ran through them, total CPU stood at 69 to 82%, and the unchanged tree failed too, so the results keep those runs as block 1, and we ran both trees again once the build had ended.
[04-the-extension-in-the-sim](04-the-extension-in-the-sim.md) gains a note of it.

## 2026-11-28: The 58P's two-client case lost nothing in the merge, and its two slowest inputs are the session's bundle and a client's open, each near 1ms

We asked why the authoring case "the slice for the 58P's profile stays under a message's 64 KiB, and each round, with two clients served, under a handler's 1ms" took 909µs on stage 22o's own tree and 1,080 to 1,104µs after its rebase onto stages 22l, 22m, and 22n, as [the entry on stage 22o's budgets](#2026-11-28-the-mcp-server-adds-at-most-06ms-to-a-tool-call-and-two-clients-of-the-58ps-profile-keep-the-cores-handlers-within-1ms) says.
We expected one of the three stages to have slowed the slice's build.

Run alone 5 times on each tree, alternating, on our development machine with MSFS 2024 closed, the two trees measured the same ([results](results/2026-11-28-58p-two-clients-case.txt)):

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

## 2026-11-28: A live value's box sits after the name, before a trailing comment, and keeps its place as the line is edited

The user saw a box drawn after the comment of `watch: B('ELECTRICAL_BREAKER_XPNDR') # Not a typo`, away from the name it reads (user, 2026-11-28).
[The box](04-the-extension-in-the-sim.md#the-box) put each live value at the end of its line, so a trailing comment came between the name and its value.
The extension draws the box right after the line's YAML value instead, before the first `#` that starts a YAML comment, which is one after a space and outside quotes, so the `#` of `L('LIGHT #1')` stays part of the name.

When the user deleted the comment and typed it again, the comment landed before the box once more, and stayed there until the file was next shown: VS Code moves a drawn decoration as its line is typed in, and `serve` sends no new boxes while their lines stay the same.
So when an edit adds or removes no lines, the extension draws every box in the file again at once, each after its line's YAML value as the line then reads.
When an edit adds or removes lines, the extension waits for `serve`'s next boxes, whose lines take the change into account.
[04-the-extension-in-the-sim](04-the-extension-in-the-sim.md) gains a note of it.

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

## 2026-11-27: `L:1:` is `Z:`, MSFS 2024's own templates keep their state in it, and the format gains `Z()`

We asked which kinds of variable an aircraft keeps state in that the format can't name, starting with `Z:` and `L:1:`, which the format has no call for.
We expected `L:1:X` and `Z:X` to be one variable, as our foundations chapter has it ([03-01](../../learn/foundations/03-01-units-and-variables.md#l-and-z-local-variables)).

They are, by three sources and three runs:

- The SDK names them as one three times: the Reverse Polish Notation page's `L:1` row, "Local Variable (Scoped)", gives each instance of an aircraft its own copy, where an `L:` "is shared between aircraft" (documented, [Reverse Polish Notation](https://docs.flightsimulator.com/msfs2024/retail/programming-apis/reverse-polish-notation/), "Variable Types"); `SimConnect_AddToDataDefinition` takes "Z:VARIABLE_NAME" and "L:1:VARIABLE_NAME" alike (documented, [SimConnect_AddToDataDefinition](https://docs.flightsimulator.com/msfs2024/retail/programming-apis/simconnect/api-reference/events-and-data/simconnect_addtodatadefinition/), "Z (or L:1) variables"); and each `Z:` function in `MSFS_Vars.h` is "same as L:1 Var" (read in the MSFS 2024 SDK 1.8.1, `WASM/include/MSFS/MSFS_Vars.h`).
- A model of our own read the variables our module wrote on its object through `fsVarsZVarSet` under both spellings, `(Z:CROSSCHECK_SCALE)` and `(L:1:CROSSCHECK_COLOR)` (measured on MSFS 2024, 2026-10-03, [avatars log](../avatars/log.md#2026-10-03-a-model-of-our-own-compiles-from-generated-gltf-and-its-size-and-color-follow-variables-of-its-own-object)).
- The user wrote `L('1:Anim_CARGO_LEFT_Position')` in a profile of the C172, which they call the C172 basic, and it worked (measured by the user on MSFS 2024, 2026-11-27): the core sends an `L()` to SimConnect as `L:` and the name, `L:1:Anim_CARGO_LEFT_Position`, which SimConnect reads as the `Z:` variable.
- With stage 22n's core, which sends a `Z()` to SimConnect as `Z:` and the name, a Run of an entry written `write: Z('Anim_CARGO_LEFT_Position')` moved the same C172's cargo door, so SimConnect takes the `Z:` spelling too (measured by the user on MSFS 2024, 2026-11-28).

MSFS 2024's own behavior templates keep their state in these variables.
The 2024 set, `ModelBehaviorDefs/Asobo_EX1`, reads or writes `L:1:` 30 times and `L:` twice, in names such as `L:1:XMLVAR_3D_EFB_Hidden` and `L:1:XMLVAR_WIPER_POSITION`, while the 2020 set, `Asobo`, has `L:` 289 times and `L:1:` 9 (counted in the MSFS 2024 SDK 1.8.1, every `(L:` and `(>L:` in each set's XML).
The page's `L` row says of sharing between instances, "In general this is not what you want and you should use the scoped L:1 variable type instead."
Third-party aircraft use them less: of the installed aircraft whose behavior XML we can read, the A220 has 10, the Aerostar 600 8, the PA-24 4, and the Fenix A320 1, the Baron, the Bonanza, the 777, and the L-1011 none, and none has a `Z:` (counted on 2026-11-27).
FS Copilot's 128 profiles hold 26 `Z:` lines, nearly all `Z:AUDIO_Knob_Selector_1`, and no `L:1:` (counted on 2026-11-27).
The WASM API's `Z:` calls only register, look up, read, and write a name (read in the same header), and nothing lists them, as the gauge API's `get_name_of_named_variable` lists `L:` names, so an author finds them in the aircraft's XML.

Two other gaps came up, which no aircraft we fly needs yet:

- An `O:` or `I:` variable, local to one component or one instrument, which SimConnect takes with the component's path, as `O:Path:To:Component@alias:NAME` (documented, same `SimConnect_AddToDataDefinition` page, "I and O Vars"); the L-1011 has 14,241 `O:` names in its XML, the Bonanza 623, and the Baron 386, the commonest drag and animation helpers such as `O:_MouseDownRelativePosX` and `O:lastAnimValue`.
- An `A:` variable with a second parameter, which calculator code pops from the stack, as `2 (A:1:WEAR AND TEAR LEVER:39, Percent)` (documented, [Simulation Variables](https://docs.flightsimulator.com/msfs2024/retail/programming-apis/simvars/simulation-variables/), "SimVars With Multiple Indices"), and which we haven't found SimConnect's form for, so whether `A()` can name one is unknown.

Changed: the user decided that the format gains `Z(name, unit)`, supported wherever `L()` is, and that a `Z:` variable has one spelling, so `L('1:X')` fails the load with an error that names `Z('X')` (user, 2026-11-27).
[Stage 22n](../build/plan.md#22n-a-z-variable-in-the-format) builds it, and [01-format-and-delivery](01-format-and-delivery.md) gains a note of it.

## 2026-11-27: The Baron took each index event of its profile through SimConnect and as calculator code, so a profile's `K:` events go as calculator code

After the C172's covers ignored `K:COVER_SET` sent through SimConnect's `_EX1` ([entry below][cover]), we asked whether the Baron 58P takes its own profile's `K:` events that carry an index, the way the core sends them, and as calculator code.
The profile writes 7 breakers with two-value events, which the core sends by `_EX1`, and 7 circuit switches with one-value events, which it sends by the legacy call, and nobody had run the breakers in the sim.
We expected the breakers might not move.

[p08-baron-index-keys.mjs](../../../experiments/areas/profiles/p08-baron-index-keys.mjs) read each entry's watched variable, sent its write the core's way twice, then as calculator code twice through fsc-editor's link module, and listened on each event (measured on MSFS 2024, 2026-11-27, in bksq-aircraft-baronpro 0.1.1, [results](../../../experiments/areas/profiles/results/p08-baron-index-keys-2026-11-27-19-09-44.txt)):

| Entries | The core's way | Calculator code |
| --- | --- | --- |
| 7 breakers, through `ELECTRICAL_BUS_TO_BUS_CONNECTION_TOGGLE` and `ELECTRICAL_BUS_TO_CIRCUIT_CONNECTION_TOGGLE` | `_EX1`, two values: each flipped and flipped back, 2 of 2 | `value index (>K:2:NAME)`: each flipped and flipped back, 2 of 2 |
| 7 circuit switches, through `PITOT_HEAT_TOGGLE` and `ELECTRICAL_CIRCUIT_TOGGLE` | The legacy call, one value: the same | `index (>K:NAME)`: the same |

Our listener heard each event with the values sent, both ways, and from calculator code a two-value event came as `_EX1`'s message and a one-value event as the legacy call's.
FS Copilot's profile writes the avionics relay's breaker as `5 3 (>K:2:ELECTRICAL_BUS_TO_CIRCUIT_CONNECTION_TOGGLE)` (read in the FS Copilot profiles, `definitions/bksq-aircraft-baronpro.yaml`), and that event left the breaker where it was both ways, while ours, `ELECTRICAL_BUS_TO_BUS_CONNECTION_TOGGLE` with 3 and 5, moved it.

So `_EX1` with two values works in the Baron, and the C172's covers are the one case we've measured where an aircraft ignored an event through SimConnect; calculator code acted in every case, there and here.
[01-format-and-delivery](01-format-and-delivery.md#which-call-sends-an-event) leaned on "FS Copilot sends every `K:` event with `_EX1`", which is half of what it does: its `Set` also runs every `L:`, `A:`, and `K:` write as calculator code, since its branches are `if`s with no `else` (read in the FS Copilot fork, `FsCopilot/Connection/SimClient.cs`, `Set`), so every write FS Copilot made ran as calculator code.

Changed: the user decided that every `K:` event a profile writes goes as calculator code from our module, in the feed that carries presets and `H:` events, and that the engine writes calculator code's count of the values itself, so a count in a `K()` name, such as `K('2:COVER_SET', 2, value)`, fails the load (user, 2026-11-27).
The user chose an error over dropping the count with a warning, since a count an author writes goes stale when they add a value.
The platform's own `K:` events keep their routes, since each works where we measured it: avatars' and traffic's freezes of their objects, rate and pause's sim rate, and our module's freeze and flight-control axes.
[Stage 22m](../build/plan.md#22m-a-profiles-k-events-as-calculator-code) builds it, and [01-format-and-delivery](01-format-and-delivery.md) and [04-the-extension-in-the-sim](04-the-extension-in-the-sim.md) gain notes of it.

[cover]: #2026-11-27-the-c172s-pitot-cover-takes-kcover_set-from-calculator-code-and-not-through-simconnect-and-flips-only-when-its-preset-gets-1-so-b-takes-a-value-of-its-own

## 2026-11-27: The status island shows the profile's build, and whether the sim runs it

The status bar's `Dual Input 1a2b3c4` says a save built, but not whether the sim took the build up.
An author had to read that off the EFB app's session card, and the user found the build's state too hidden (user, 2026-11-27).
The Dual Input panel's status island gains a lower part, under a 1px cut, which speaks of the sim rather than the flight, since an author works in the sim (user, 2026-11-27):

| When | It says |
| --- | --- |
| The sim runs the bundle in the local folder | `Profile 1a2b3c4`, a check, and `In the sim`, with the build's time |
| The sim runs another bundle, up to 10s after the build | `Profile 1a2b3c4` and `Loading`, with the build's time |
| The sim still runs another bundle after 10s | `Profile 1a2b3c4` and `Not in the sim`, with the build's time |
| The last build failed | `Profile build failed · 2 errors`, then `An older build is in the sim.` when it is, and `Show problems`, which opens the Problems panel |
| No bundle and no errors | `Profile not built yet` and `Save with Ctrl+S to build it` |
| Outside the session's flight | `Profile 1a2b3c4`, with the build's time |

- The hash is always the local bundle's, never the one the sim runs.
- It shows the build of the panel's file when that's a profile, and the session's profile's when it's a module that profile imports; in any other module, the cut and the lower part go.
- The 10s covers a save's way to the sim, up to 2s for the build and about 3s more for the reload ([test sessions](02-units.md#test-sessions)).
- `serve` reports a build only once it's done, so there's no "Building" state; one would need a message of its own when a build starts.
- `serve` keeps when each bundle in the local folder was built, and the panel's view carries the bundle's hash, its last build's errors, and the hash the session pinned.
- The status bar keeps its item, which says a save built where the panel is closed, and for every profile a module's save builds (user, 2026-11-27).

We drew it as an island of its own, first under the recorder's and then under the status island, before the user folded it into the status island.
[04-the-extension-in-the-sim](04-the-extension-in-the-sim.md) gains a note of it.

## 2026-11-27: The Sync log hides a playback's catch-up from a Filters menu, and its toolbar keeps its place

A playback starts by putting every entry where the recording began, so a profile of 200 entries opens each playback with 200 catch-up rows above the changes it plays, and the user asked for a filter (user, 2026-11-27):

- A Filters menu at the toolbar's right holds `Hide playback catch-up`, on by default, with the count of such rows; a crew member's catch-up and a playback's recorded changes always show.
- The button tints and counts the filters hiding rows now, rather than those turned on, so it lights up only once a playback's catch-up arrives.
- A log of nothing but hidden catch-up says `Playback catch-up filtered out`, with a link that shows it.
- The row count sits beside Filters, first in the group at the right, so it grows leftward and Filters and Clear stay put; a switch left of the count moved each time the count changed width.
- A later filter becomes a line of the menu rather than a control in the toolbar.

We tried a switch in the toolbar first, shown only over a playback's catch-up, before the menu.
[06-the-sync-log](06-the-sync-log.md) gains a note of it.

## 2026-11-27: An entry for another variant shows no error box for a name the loaded aircraft lacks

The user saw "the loaded aircraft has no input event of this name" boxed on `standby_battery`, whose `only: g1000` leaves out the variant that covers the loaded C172 (user, 2026-11-27).
[The entry of 2026-11-26](#2026-11-26-a-profile-for-another-aircraft-shows-no-box-for-a-name-the-sim-refuses) left out error boxes only in a profile none of whose variants covers the loaded aircraft.
`serve` also leaves out the error box of each entry whose `only` doesn't name the variant that covers it; an entry with no `only` is every variant's and keeps its errors, and values show in every entry.
[04-the-extension-in-the-sim](04-the-extension-in-the-sim.md) gains a note of it.

## 2026-11-27: The extension's islands are cut rather than lined, and a tool's island ends at its content

Trying the extension in the sim, the user reworked the islands of the Dual Input panel and the Sync log (user, 2026-11-27):

- Every divider in the two webviews is a 1px cut between two pieces of an island, which shows VS Code's color behind the view as the gap between islands does, rather than a line of one more color.
- An island's head, a tool's title or the Sync log's toolbar, is 44px, the Sync log's filter field and the room around it, and the content under a cut starts 16px down, as far as it sits from the sides.
- A tool's island, Run, Pick displays, or Add this aircraft, is as tall as its content, up to the room between the status island and the recorder's, where a long list scrolls, and an empty island fills the rest, so its buttons sit under what they act on and the panel keeps its shape.

We tried a tool's island at its content with nothing below it, and its buttons right under its content in an island that filled the room; the user found both odd.
[04-the-extension-in-the-sim](04-the-extension-in-the-sim.md) gains a note of it.

## 2026-11-27: The C172's pitot cover takes `K:COVER_SET` from calculator code and not through SimConnect, and flips only when its preset gets 1, so `B()` takes a value of its own

The user's Cessna 172 profile watched `A:COVER ON:2` and wrote `K('COVER_SET', 2, value)`, and 31 Runs of it left the pitot cover where it was.
The cover's click runs `p0 if{ (A:COVER ON:2, Bool) ! 2 (>K:2:COVER_SET) }` (as the user read it in the sim, 2026-11-27), so the event takes the cover's index as parameter `[0]` and the new state as `[1]`, and the entry sends the same as `dwData0` and `dwData1` of SimConnect's `_EX1` call.
We expected the cover to move.

[p07-cover-set.mjs](../../../experiments/areas/profiles/p07-cover-set.mjs) sent the event both ways in the C172SP Classic, read `A:COVER ON:0` to `3` after each, and listened on `K:COVER_SET` (measured on MSFS 2024, 2026-11-27, results [at 16:25](../../../experiments/areas/profiles/results/p07-cover-set-2026-11-27-16-25-58.txt) and [at 16:54](../../../experiments/areas/profiles/results/p07-cover-set-2026-11-27-16-54-06.txt), UTC):

| Sent | `K:COVER_SET` heard | Cover 2 |
| --- | --- | --- |
| `_EX1`, `[2 0 0 0 0]`, as the core sends the entry | `[2 0 0 0 0]` | stayed at 1, at 16:25 |
| `_EX1`, `[2 1 0 0 0]` | `[2 1 0 0 0]` | stayed at 0, at 16:54 |
| `0 2 (>K:2:COVER_SET)`, through fsc-editor's link module | `[2 0 0 0 0]` | 1 to 0 |
| `1 (>B:UNKNOWN_COVER_PITOT_Set)` | `[2 1 0 0 0]` | 0 to 1 |
| `0 (>B:UNKNOWN_COVER_PITOT_Set)`, and the same with no value | nothing | unchanged |
| `(>B:UNKNOWN_COVER_PITOT_Toggle)` | nothing | unchanged |

The static port's cover, index 3, did the same: `_EX1` sent `[3 0 0 0 0]` and left `A:COVER ON:3` at 1, and `1 (>B:UNKNOWN_COVER_STATIC_PORT_Set)` flipped it to 0 and back.
The sim passed the event on with the same values both ways, and a cover moved only for the one from calculator code.
The user's other Runs named the event `2:COVER_SET`, and SimConnect refused each with exception 7, `NAME_UNRECOGNIZED`, since `2:` is calculator code's count of the values an event takes (measured on MSFS 2024, 2026-11-27, in the core's log).
`UNKNOWN_COVER_PITOT_Set` is the click's own preset: called with 1, it fired the event as `[2 1]`, and its input event read 0 throughout, so the cover's state is in `A:COVER ON:2` alone.
The C172's input events, as SimConnect enumerated them, also hold `UNKNOWN_COVER_ENGINE` and `UNKNOWN_CHOCKS`, which we haven't tried (measured on MSFS 2024, 2026-11-27).

A `toggle` fires its name with no value, and a `write` that's a name sends the entry's value, which is 0 when the cover comes off, so neither moves this cover, and only a write function that compares the reading and sends 1 could.
So the user decided that `B()` takes one value of its own, which it always sends, as `toggle: B('UNKNOWN_COVER_PITOT_Set', 1)` (user, 2026-11-27).
Sending 1 from every `toggle` of a `B()` instead would change what the 58P's 11 toggles of `_Toggle` presets send, and whether those presets ignore a value is untested.
The change stays at level 1, since CI holds a level's files only to release tags from 1.0.0 on ([01-format-and-delivery](01-format-and-delivery.md)'s note of stage 22c).

Whether other events lose values sent through `_EX1` is open: this is one event in one aircraft, and `K:KOHLSMAN_SET`'s index went through calculator code alone ([names](01-format-and-delivery.md#names)).
Sending other events that take an index through `_EX1` would settle it for those.

Changed: [stage 22l](../build/plan.md#22l-a-presets-own-value-in-b) builds `B()`'s own value, and [01-format-and-delivery](01-format-and-delivery.md) gains a note of it.

## 2026-11-27: A name call's numbers and `value` look as they do outside a call

Writing a profile with the sim running, the user saw `value` in `K('COVER_SET', 2, value)` take a name call's muted violet rather than the salmon it takes in a write function, and the `2` take it rather than a number's teal (user, 2026-11-27).
[Highlighting](03-the-extension.md#highlighting) gave every argument after a call's name one muted violet, with `K('KOHLSMAN_SET', 2, value)` as its example, and the grammar kept a script's `value` rule out of a name call.
The user decided that in a name call, on a YAML line or in a script, a number looks as one does in the YAML, and `state`, an entry's key after it, and `value` look as they do in a script (user, 2026-11-27).
A script's own variable in a call takes the text color, as it does outside one, so only a text among a name's other arguments, a unit or an instrument's path, keeps the muted violet, and the Sync log paints a write's name calls the same way.

The user also asked why a name call shows no hover.
The design gives a hover to a field's key, `state.<key>` in a script, and a variant ID, and inside a script TypeScript shows the declaration only on the call's letter, and nothing on its arguments.
We proposed a card on each call naming what each of its arguments is, in the order a write sends a `K:` event's values, and the user took only the colors (user, 2026-11-27).
[03-the-extension](03-the-extension.md) gains a note of the colors.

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

## 2026-11-26: A `WasmInstrument` display loads and ticks like any other, and its profile's author tests whether it syncs

The profile engine failed a load on a `displays` key whose identifier is `WasmInstrument`, and the display picker showed such a row as "Can't sync" and wouldn't tick it.
That rested on our FS Copilot fork's `pointer.js`, whose header says "It must never be enabled for WasmInstrument panels: the sim owns their hit-testing and discards synthetic coordinates while latching the press" (read in the FS Copilot fork, `FsCopilot.Bridge/PackageSources/HTML_UI/FsCopilot/pointer.js`).
That holds for the iniBuilds A350, where our fork measured it, and the header claims it of every WASM display, while nobody measured Dual Input's pointer sync on one.
What our fork measured differs by aircraft: the A380's WASM displays pressed at the position sent once told the mouse had entered them, and the A350's pressed under the receiving pilot's own cursor ([WASM instrument sync](../product/ideas.md#wasm-instrument-sync)).
v1's pointer sync fires `mousedown`, `mousemove`, `mouseup`, and `click`, and no mouse-enter event, and without one the A380's display pressed only while the receiving pilot's own cursor was on that display, or while their sim wasn't in front (measured on MSFS 2024, 2026-09-23, FS Copilot fork, `record/wasm-pointer/docs/log.md`, "2026-09-23 — The A380 presses where we say once the display is told the mouse entered it; the A350 does not").
An author's test of a WASM display then tells only with the receiving pilot's cursor on another display and their sim in front, and whether Dual Input's module behaves as the fork's did there is unverified.
So the user decided that whether a WASM instrument syncs depends on how its aircraft builds it, that Dual Input takes one in `displays` with no warning, and that a profile's author tests it in each aircraft (user, 2026-11-26).
The change stays at level 1, since CI holds a level's files only to release tags from 1.0.0 on, and nobody flies a release before it ([01-format-and-delivery](01-format-and-delivery.md)'s note of stage 22c).

Changed: the profile engine drops the error `displays-wasm`, and level 1's schemas drop the pattern that refused such a key; the display picker's rows drop `refused`, and with it the reason "Can't sync", the muted look, and the key cut to one line with the whole key in a tooltip, so a `WasmInstrument` row reads and ticks as any row does.
A lone WASM gauge's row writes its full key rather than the identifier, which would opt in every WASM gauge the aircraft has, panels the sim hasn't loaded among them (user, 2026-11-26, from the change's code review).
[01-format-and-delivery](01-format-and-delivery.md), [04-the-extension-in-the-sim](04-the-extension-in-the-sim.md), [03-v1-scope](../product/03-v1-scope.md), and [04-room-for-later](../product/04-room-for-later.md) gain a note of it, and [WASM instrument sync](../product/ideas.md#wasm-instrument-sync), the product plan's Later pick, and [stage 19](../build/plan.md#19-pointer-sync) say so.

## 2026-11-26: A profile for another aircraft shows no box for a name the sim refuses

The user saw "the loaded aircraft has no input event of this name" boxed at the end of a watch line in a profile whose variants don't cover the loaded aircraft, where a name only its own aircraft has is bound to fail (user, 2026-11-26).
`serve` leaves out each error box in a profile under `profiles/aircraft/` that doesn't cover the loaded aircraft, and keeps its values and every box of a module and of the profile that covers it.
The user's wider direction, errors as underlines rather than boxes, waits for a stage of its own.
[04-the-extension-in-the-sim](04-the-extension-in-the-sim.md) gains a note of it.

## 2026-11-26: The hint at the end of a `watch:` line goes, since an author who wants a verdict opens the Sync log

After using stage 22i's Sync log, the user judged the hint after each entry's first box, its latest step as `landed 84ms`, unnecessary: it repeats the log's verdicts on every watched line, beside the live values an author reads the line for, and an author who cares about a verdict opens the log (user, 2026-11-26).
A stopped entry still raises state sync's notification, and every word keeps its definition in the log.

Changed: `serve` sends the boxes alone, without a hint or the index of each entry's latest row that found it, and the extension draws the boxes alone, in one decoration type for each kind of box, which takes away the retry that kept the hint's types ordered after the box's.
[06-the-sync-log](06-the-sync-log.md) gains a note of it.

## 2026-11-26: In the sim, the lens and the island added the C172 G1000 Skis' preset to a profile whose `g1000` names its folder

We asked whether [adding an aircraft](07-adding-an-aircraft.md) works on a real load, out of any session, as the design's case in the sim has it.
In MSFS 2024, with the C172 G1000 Skis loaded and the tree's core and extension, the user reported each step as the design has it: the lens read "Add C172SP G1000 Passengers Skis", the island said `g1000` covers the aircraft through its folder, and adding its preset into a new variant, `skis`, wrote `skis: asobo_c172sp_g1000/presets/asobo/c172sp_avionics_passengers_skis`.
The case's second half, a session's profile loading on `skis`, wasn't run in the sim; the profile engine's tests cover a variant naming a preset beating one naming its folder.

## 2026-11-26: The 58P's profile load took 1,500µs, most of it state sync starting a JavaScript runtime and compiling 18 write functions, and it takes 950µs with both moved off the load

We asked why the `authoring` scenario's 58P case failed its handler budget twice in a row, with 2 inputs over 1ms where it allows 1.
We expected the profile's load, which the 2026-11-24 bench had already caught at 1,505µs.

A patch we didn't keep timed each handler of each input, in the 58P case's core on our development machine.
The load's input took about 1,500µs:

| Part | Time |
| --- | --- |
| state sync's `StateSync::load` | 860µs |
| … starting the sandbox's runtime, `Sandbox::new` | 200µs |
| … compiling the profile's 18 write functions | 350µs |
| … taking in its 183 state and 41 event entries | 165µs |
| sim variables, watching the engine's names | 240µs |
| the sim service | 180µs |
| the profile loader, most of it decoding the bundle | 140µs |

The other input near 1ms, at 810µs, was `authoring` taking in the open file's 230 names, 460µs of it in `Names::open`.
Checking for repeats with sets in place of lists left it at 457µs, so its time is spread over reading, formatting, and copying each name, and we kept the lists.

What changed:

- The sync engine compiles a write function at its first run, rather than at the load, which costs that run about 20µs.
  A function that doesn't compile stops its entry at its first write rather than at the load, and the builder refuses such a function, so only a bundle it didn't make holds one.
- State sync starts the runtime for the next profile in an input of its own: the core's first, and each profile's unload.
- State sync's load reads the loader's profile in place, rather than copying it.

Afterward the load's input took 949µs, with state sync's part at 271µs, and no input of the run took over 1ms; a second run's slowest took 940µs.
[01-plugins](../plugins/01-plugins.md) says the write functions compile at their first run, and [06-the-sync-log](06-the-sync-log.md) and [05-units](../sync/05-units.md) gain a note of it.

## 2026-11-26: Two bundles that cover one aircraft let a stale one win, in the local folder by file name and in the index by path

**Asked:** when two bundles cover a session's aircraft, which does the PF's loader pin, and does anything warn?

**Expected:** the author's latest bundle, or the profile's latest published one, since [the local folder](02-units.md#the-local-folder) holds one bundle for each profile, and CI refuses two profiles that cover one folder or preset.

**Found:** in two places a stale bundle could win, and nothing warned (read in our code, 2026-11-26):

- The local folder keeps a renamed profile's old bundle, since the profile extension names each bundle for its profile's file ([writing a bundle there](02-units.md#writing-a-bundle-there)) and deletes none.
  `Local::covering` and `Local::status_of`, in `src/platform/profile-loader/src/local.rs`, took the first bundle by file name that covered the aircraft, so at a session's start, a profile renamed from `asobo_c172sp.yaml` to `asobo_c172sp_g1000.yaml` would pin its old bundle, since `.` sorts before `_`.
  A save during a session pinned the right one, since `test_sessions.rs` pins the newest bundle that changed.
- `publish`, in `tools/profile-builder/src/publish.rs`, refuses two profiles in `profiles/aircraft/` that cover one folder, but `Index::add`, in `src/engines/profile-engine/src/index.rs`, never drops an entry, so a renamed or deleted profile's old path stayed in `index.json` and still covered its folders.
  The PF's loader, `Profiles::choice` in `src/platform/profile-loader/src/lib.rs`, takes the first entry in path order that covers the aircraft, so it could take the old path's bundle, and the EFB app's list of supported aircraft showed both.

The user turned down two other fixes for the local folder: the extension deleting a renamed profile's old bundle, which misses a rename made in git or Explorer, and refusing to pick between two bundles as new (user, 2026-11-26).

**Changed:** stage 10b ([build plan](../build/plan.md#10b-two-bundles-that-cover-one-aircraft)): of the local bundles that cover an aircraft, the one whose file changed last wins, and `publish` drops each profile whose file is gone, with two known limits the user took (user, 2026-11-26).

**Affects:** [02-units](02-units.md)' note of stage 10b.

## 2026-11-26: The sim's aircraft store lists an aircraft's variations with their folders, but names a preset's path for only 3 of 8 aircraft, so adding an aircraft takes its path from a load

We read the world map's store in the menu's document, `mainUi`, through the inspector with [p06-aircraft-store.mjs](../../../experiments/areas/profiles/p06-aircraft-store.mjs), changing nothing, to see whether a variant picker can list an aircraft's presets before the author loads each.
The sim reports a preset's path only when it loads one, since the core's aircraft changed at each load and never while the world map's selection did (measured on MSFS 2024, 2026-11-26, [the core's lines](../aircraft/results/2026-11-26-c172-and-pc-6-loads.txt)).
We expected each variation's name and its folder, since p08 found that an aircraft's entry names its folder in its thumbnail's path ([interface log](../interface/log.md#2026-10-05-code-in-the-menus-document-sets-the-world-maps-departure-stand-aircraft-and-livery-and-starts-the-flight)), and no preset's path.

We read the store four times, measured on MSFS 2024, 2026-11-26, the first two by p06's first version:

| Read | Where the sim was | Selected |
| --- | --- | --- |
| [At the world map](../../../experiments/areas/profiles/results/p06-aircraft-store-2026-11-26-12-04-17-first-version-at-the-world-map.json) | The world map, no cockpit open, on a page we didn't note | The Pilatus PC-6, "Classic / Wheels" |
| [In the PC-6](../../../experiments/areas/profiles/results/p06-aircraft-store-2026-11-26-12-10-45-first-version-in-flight.json) | A flight in it | The same |
| [In the C172](../../../experiments/areas/profiles/results/p06-aircraft-store-2026-11-26-12-12-35.txt) | A flight in the Cessna 172, "Basic", which loaded as `asobo_c172sp/presets/asobo/c172sp_classic_passengers` | "Basic" |
| [At the PC-6's configuration page](../../../experiments/areas/profiles/results/p06-aircraft-store-2026-11-26-12-31-07.txt) | The world map, on the PC-6's page of variations, which the user opened for it | The PC-6, "Classic / Wheels" |

Found:

- `game/aircraft/configurator/items` lists the selected aircraft's variations, each a `ConfiguratorItem` with an `id`, a `title`, an `imageUrl`, and a `directoryPath`, which was empty on every item: the PC-6's 4 at the world map and in its flight, and the C172's 19 in its flight.
- In a flight, the store still holds the loaded aircraft as `game/aircraft/currentAircraft`, and its configurator's items, with the loaded variation's `isSelected` true.
- The store holds the C172 as one aircraft, "Cessna 172 Skyhawk", whose 19 variations span both its folders.
  It titles them "Basic", "G1000 Skis", "IFD Amphibious", and so on, where `A:TITLE` reads "C172SP Classic Passengers".
- Each C172 item's `imageUrl` sits in its preset's own folder, as `coui://html_ui/VFS/SimObjects/Airplanes/asobo_c172sp_g1000/presets/asobo/c172sp_avionics_passengers_skis/thumbnail/thumbnail_variation.png` does, and the three C172 presets loaded that day reported exactly the paths their pictures name.
- The PC-6's pictures sit under its liveries, as `microsoft-pilatus-pc6/liveries/microsoft/gauge_wheels_01/thumbnail/thumbnail_variation.png` does for "Classic / Wheels", whose load reported `microsoft-pilatus-pc6/presets/microsoft/pc-6_gauge_wheels`.
  So the store gives the PC-6's folder and not its presets' paths.
  On its configuration page, the PC-6's 4 items read as they had before, pictures and all, so the page the pilot is on didn't change them.
- On the PC-6's configuration page, `game/aircraft/aircraftList` held 1 entry, the PC-6's, where it held 138 in the first read and in both flights; the menu script's Join asks for `game/aircraft/updateAircraftList` before it reads the list, and whether that brings back all 138 on this page is unverified.

The user then opened six more aircraft's configuration pages at the world map, one at a time, to see how far the pictures go:

| Aircraft | Built | Its variations' pictures | Read |
| --- | --- | --- | --- |
| Black Square Baron 58P Professional | Not modular, `isModular` false | 1 item, its livery "N513LW", at `bksq-aircraft-baronpropress/texture.N513LW/thumbnail.png`: the folder, which is all an aircraft built this way has | [p06](../../../experiments/areas/profiles/results/p06-aircraft-store-2026-11-26-12-34-53.txt) |
| iniBuilds A380-800 | Modular | 4, each in its preset's folder, as `inibuilds-a380/presets/inibuilds/a380-800_rr` for "A380-800 RR Cabin" | [p06](../../../experiments/areas/profiles/results/p06-aircraft-store-2026-11-26-12-37-32.txt) |
| iniBuilds A350-900 | Modular | 2, each in its preset's folder, `A350/presets/inibuilds/a350-900_default_cabin` and `a350-900_no_cabin`, the folders [01-format-and-delivery](01-format-and-delivery.md#the-aircraft-and-its-variants) read in inibuilds-aircraft-a350 1.2.6 | [p06](../../../experiments/areas/profiles/results/p06-aircraft-store-2026-11-26-12-39-21.txt) |
| Fenix A320 IAE WF | Modular | 1, "Standard", under its liveries, `FNX_32X/liveries/fnx/FNX_320_Fenix_IAE_WF/thumbnail/thumbnail.png`, where the folder holds 20 presets across fnx-aircraft-320 and fnx-aircraft-319-321 on disk | [p06](../../../experiments/areas/profiles/results/p06-aircraft-store-2026-11-26-12-40-09.txt) |
| PMDG 777-300ER | Modular | 1, under its liveries, `PMDG 777-300ER/liveries/pmdg/…`, where the folder holds one preset, `PMDG 777-300ER/presets/pmdg/PMDG 777-300ER` | [p06](../../../experiments/areas/profiles/results/p06-aircraft-store-2026-11-26-12-41-32.txt) |
| A2A Aerostar 600 | Modular | 1, "Default", under its liveries, `aerostar600/liveries/a2a/ni22pc/…`, where the folder holds one preset, `aerostar600/presets/a2a/Base` | [p06](../../../experiments/areas/profiles/results/p06-aircraft-store-2026-11-26-12-42-25.txt) |

The presets on disk are read in each package's `SimObjects\Airplanes\<folder>\presets\` folder.

So across the 8 aircraft, every picture named its aircraft's folder, and the pictures named presets' paths for the C172, the A380, and the A350 only, where their developers put each variation's picture in its preset's folder.
No picture named a wrong preset, and which aircraft's pictures name one turns on where each developer put a file, so the store is no source of a preset's path.

Changed: the variant picker this was for takes nothing from the store; [07-adding-an-aircraft](07-adding-an-aircraft.md) adds the loaded aircraft by the path the core matches, its folder or its preset, and an author adds each preset that needs a variant of its own by loading it (user, 2026-11-26).
Docs affected: 07-adding-an-aircraft.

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

## 2026-11-23: Stage 22g's session in the sim passed its 32 cases in the 58P, every budget held

**Asked:** do the [cases](04-the-extension-in-the-sim.md#cases) and [budgets](04-the-extension-in-the-sim.md#budgets) of live values, Run, and the display picker hold in the sim?
`tools/sim/authoring.ts` had a real core flying the Black Square Baron 58P Professional host, and a bench core on a stand-in join as the second pilot, and played the extension's `serve` with the tree's `bksq-baronpro.yaml` open.

**Expected:** each case passes, as on the bench.

**Found:** on MSFS 2024 on our development machine, 2026-11-23, the night's last run passed all 32 cases, with none skipped ([results](results/2026-11-23-authoring-in-the-sim.txt)).

| Budget | Measured | Against |
| --- | --- | --- |
| A box after the sim's change, at p95 | 24ms for the left mixture lever over 176 changes, 27ms for the beacon switch over 8 | 150ms |
| A Run, from the command to the panel's reading | 21ms to 60ms, over the 10 timed Runs on `L:`, `A:`, `K:`, `B:`, and `H:` entries | 100ms to its first action |
| The slice with every name open | 21,948 bytes | 65,536 bytes for a message |

A Run's time runs from the command to the panel's reading, a frame or more after the first action went out, and the panel's clock read from -17ms to 55ms off the PC's, so the slowest Run's first action went out within 77ms.
The slice's round with the 58P's profile open is a bench case, and the `authoring` scenario passed it in CI on 762d432f.

The rest of the run:
- All 225 names on the profile's watch lines got a value or firings within 30s, and a misspelled `L:` read 0.
- Three test buttons that spring back gave the revert notice, after 49ms to 83ms, and the transponder's code, which holds, gave none.
- The picker listed the 58P's 20 panels, outlined each row's instrument in its own panel, and cleared every outline as it closed.
- State sync's routes through `sim-variables` held: our module fired a burst of two `H:adf_SetRst`, the `h-events` module heard the pilot's SET RST, `instrument-reads` saw BFO change the KR87A's `bfoMode`, and the second pilot's battery switch moved the 58P's through its preset 84ms and 97ms after.
- The real core's loop was 1.57% busy in the last minute, its slowest input took 4,718µs in the first minute and 1,838µs in the last, and 3 to 11 inputs a minute went over 1ms, with the sim running on the same PC.
- The replay of the core's recording matched all 193 checkpoints.

The first runs that night stopped at the script's 20s wait for the second pilot's catch-up, which crawls because its stand-in takes none of the 58P's writes ([sync log](../sync/log.md#2026-11-23-a-catch-up-crawls-when-its-writes-never-land-since-each-toggle-stepping-write-or-write-function-waits-out-the-15s-check-of-the-write-before-it)).
In the next two, the script waited up to 90s, and the catch-up took 24.6s and 26.1s.
The first of those was stopped partway, and the second ran every case and failed five, each on how the script measured:
- The left mixture lever's box read 11,448ms behind the lever at p95, and the beacon's 2.7s behind its switch, the spacing of two flips, since the script paired each change of a box only with the panel's frames before it, and a box can show a value before the panel's frame reads it, so the script looks up to 100ms past the box's change.
- `adf_bfo`'s second Run, sent 126ms after its first, moved nothing, since a toggle decides from the core's last reading and `instrument()` reads every 250ms, so the script waits for the box to show the first Run's value.
- `annunciator_test` and `audio_marker_test` gave the notice after 32ms and 28ms, and the panel read no change, since the button sprang back within one of its frames, so the script skips a revert case whose notice comes within two of the panel's frames while the panel reads no change.
  In the last run the panel read both buttons back after 36ms and 34ms, so a later run may skip them.

**Changed:** the script, in e0f36bd8; nothing in the product.

**Affects:** [stage 22g](../build/plan.md#22g-the-extension-in-the-sim)'s exit.

## 2026-11-22: Building 22g found that moving state sync's routes to the platform moved their code but not their lifetimes, so sim-variables has one of its own

**Asked:** does [stage 22g](../build/plan.md#22g-the-extension-in-the-sim)'s design for the platform's routes by name, which moved state sync's watches, writes, routine, and two panel modules one tier down for every feature, hold against the code it changes ([reaching the sim by name](04-the-extension-in-the-sim.md#reaching-the-sim-by-name))?

**Expected:** a move of the same code, with each call made on the connection of the feature that asked.

**Found:** the agent building it stopped before changing a file, and the sync engine's single write showed a fourth gap; each was something state sync had supplied by owning the piece, which the move left behind (read in the tree at 490966f8):

- **Order.** `clients` answered every cockpit panel at the profile's load (`src/platform/clients/src/panels.rs`, `loaded`), which was right while state sync's rules read the loaded profile; with rules that ask what features watch, the answer came before state sync's watches arrived, so every panel would have been told `none` and closed.
- **Lifetime.** Only a profile's unload closes a feature's connection and ends its routines, and only for a feature marked to end with the profile (`src/platform/sim-service/src/connections.rs`, `unloaded`), so `NamedEvents`, moved into the platform, would have run on after every session.
- **Scope.** Failing an `instrument()` as "no panel holds" its key is true only while the extension keeps every panel, so in the platform it would have failed state sync's entries whenever a profile loaded before its panels said hello.
- **Role.** A sync engine loaded to run single writes still put back a PM's change to a PF-owned entry, which state sync already does, and the builder's way around it, telling that engine preflight never ended, used a flag for its side effect.

The user asked why, and what we'd missed: the design said where each piece lives and never walked when each starts, answers, and ends, through the code; the review round had walked authors' scenarios, not the core's load, reload, and teardown (user, 2026-11-22).
A second walk, of a reworked design through the core's start, a profile's load, a test session's reload, control passing, leaving the flight, a second flight in one run, a lost connection, and the sim closing, held once four rules were stated, and we read the code behind its claims: a watch reports only changes (`src/engines/sim-client/src/client.rs`, `watch_on`), the sim client can't take a watch back since its setup only grows, `clients` stops every module at an unload and answers no panel with no profile loaded, and two of state sync's entries listening to one `K:` event have the second listen overwrite the first's handle (`src/platform/sim-service/src/calls.rs`, `listen_for`).

**Changed:** the user took the reworked crate on 2026-11-22, named `sim-variables`, with state sync's `NamedEvents` renamed `HtmlAndInputEvents`: one connection and one lifetime of its own, a flight, closed through a new `close` in the sim service; watches shared by what SimConnect reads, with each one's last reading kept for a feature that starts watching later; its panel modules running while a feature watches what they serve, with `clients` answering the panels once every unit has handled the load; and its own types for watches and actions on the profile engine's `Name`. The no-panel check went to `authoring`, and the sync engine gained the mark of an engine that only runs the writes it's asked for.

**Affects:** [04-the-extension-in-the-sim](04-the-extension-in-the-sim.md), edited in place before its first commit, and the notes of stage 22g in [the code map](../architecture/02-code-map.md), [sync's units](../sync/05-units.md), [clients and the panel bridge](../core/02-clients-and-panel-bridge.md), and [the sim seam](../core/03-sim-seam-and-wasm-module.md).

## 2026-11-22: Stage 22d's language server answers inside a script within 73ms at p95 on the 58P, and the scenarios whose bundles changed pass

**Asked:** do [stage 22d](../build/plan.md#22d-the-profile-extension)'s budgets hold ([budgets](03-the-extension.md#budgets)), and do the bench's scenarios that load the 58P's bundle, whose bytes the stage changes by putting `seats` last, still pass?

**Expected:** requests inside a script near p04's 40ms in QuickJS-ng, and the scenarios passing as before.

**Found:** on our development machine, with a release build of `dualinput-profile-builder`, [p05](../../../experiments/areas/profiles/p05-language-server.mjs) drove `serve` over stdio as VS Code does, on the 58P's profile, with 30 runs of each request, each right after an edit, the PC otherwise idle ([results](../../../experiments/areas/profiles/results/p05-language-server-2026-11-22-14-16-43.txt)):

| Request | p50 | p95 | Budget |
| --- | --- | --- | --- |
| Completion after `state.` | 53.1ms | 72.9ms | 100ms at p95 |
| Signature help in `write(` | 46.4ms | 64.4ms | 100ms at p95 |
| A hover on a key of `state` | 44.8ms | 65.6ms | 100ms at p95 |
| The engine's checks on a keystroke, from `didChange` to the diagnostics, stdio included | 1.9ms | 2.2ms | 20ms |

- The server answered `initialize` 535ms after its process started, against 1s, and its first completion in a script 798ms after, which took 262.8ms itself, as TypeScript built its first program; an earlier run of the same probe gave 282ms and 539ms.
- In a QuickJS-ng runtime of its own, TypeScript's language service took 253ms to load, a list of completions with no edit before it 5.5ms, one item's details 2.5ms, and the details of all 183 of the 58P's keys at once 410ms, so the server fetches an item's details as the editor highlights it.
- `node tools/bench.ts state-sync clients-panels profiles test-sessions` passed 36 of 36 cases ([results](results/2026-11-22-stage-22d-bench.txt)), and `node tools/check.ts` passed its 19 checks, `format --check` on `profiles/` among them.
- The formatter changed the 58P's profile only by moving `seats` last and refilling six paragraphs of comment to 100 columns; its bundle's hash is `1cd007862a57eb56e1ff8c9c262dae14bb055b43d71d8039b5fd56266da8e3a6`, the same before and after the format, since a bundle holds no comments.

**Changed:** nothing; each budget holds.

**Affects:** [03-the-extension](03-the-extension.md)'s budgets.

## 2026-11-22: The profile extension's design finds what VS Code reads of a .vsix and a language, what vsce costs, and what Zed allows, and the format puts seats last and takes single quotes

**Asked:** what does [stage 22d](../build/plan.md#22d-the-profile-extension)'s profile extension lean on: how VS Code gives a file a language and installs a `.vsix` from disk, what Microsoft's packer, vsce, would cost us, where an installed Dual Input names its version, and what Zed lets an extension do, since the user weighs Zed as a base for the Dual Input IDE?

**Expected:** that a `.vsix` VS Code installs needs the manifest vsce writes.

**Found:** on our development machine:

- VS Code 1.140.0 turns each of an extension's `filenamePatterns` into a file pattern, matches a pattern that holds a `/` against the file's whole path, ignoring case, and takes a file name's match over a pattern's, and a pattern's over a file extension's (read in VS Code 1.140.0, `resources/app/out/vs/workbench/workbench.desktop.main.js`).
- Installing a `.vsix`, VS Code 1.140.0 reads the extension's manifest from `extension/package.json` in the zip, and no bundle of its code holds the string `.vsixmanifest` (read in `resources/app/out/vs/code/electron-utility/sharedProcess/sharedProcessMain.js`).
- vsce 1.0.0, published 2015-12-16, writes a `PackageManifest` of version 2.0.0, with `Microsoft.VisualStudio.Code` as its installation target and `extension/package.json` as its manifest asset, and `@vscode/vsce` 4.1.1, published 2026-11-16, writes the same, with optional properties added for the Marketplace: the engine, dependencies, the target platform, pre-release, and a sponsor (read in each npm package, `resources/extension.vsixmanifest` and `out/package.js`).
- `@vscode/vsce` 4.1.1 on its own installs 135 packages and 50.4 MB, in 11.6s from an empty cache and 6.5s through a warm `npm ci`, with install scripts off, where the root's lockfile holds 218 packages and its `node_modules` 301 MB; CI runs `npm ci` in its checks job, in its bench build, and in each scenario's job.
- An installed Dual Input names its version in `%LOCALAPPDATA%\DualInput\current\sq.version`, Velopack's nuspec, which holds `<version>0.1.1</version>` here.
- "On December 1, 2026, global Personal Access Tokens (PATs) in Azure DevOps are retired", and publishing from GitHub Actions takes the Marketplace's Trusted Publishing instead, `vsce publish --oidc`, which trades the job's GitHub OIDC token for a Marketplace credential by a policy on the publisher naming the repository and the workflow's file ([publishing extensions](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)); vsce 4.1.1 has `--oidc` (read in its npm package, `out/main.js`).
- As of 2026-11-22, Zed's extensions provide languages, with Tree-sitter grammars and queries, language servers, and default rules for semantic tokens, and themes, icon themes, snippets, debuggers, and MCP servers ([developing extensions](https://zed.dev/docs/extensions/developing-extensions), [languages](https://zed.dev/docs/extensions/languages)), and the docs describe no panel, status bar item, webview, or command of an extension's own.
  Zed takes semantic tokens, which are "disabled" by default ([semantic tokens](https://zed.dev/docs/semantic-tokens)), and an extension's `path_suffixes` "does not support glob patterns", which a user's `file_types` setting does ([languages](https://zed.dev/docs/extensions/languages)).
  Panels, status bar items, and webviews are proposals on Zed's GitHub, such as [RFC #53403](https://github.com/zed-industries/zed/discussions/53403) and [issue #21208](https://github.com/zed-industries/zed/issues/21208).
- The 58P's profile has 28 lines of comment, the longest 98 characters and 17 of them 90 to 99, and double quotes only in its comments (read in `profiles/aircraft/bksq-baronpro.yaml`).

**Changed** (user, 2026-11-21 and 2026-11-22): the extension's design, in [03-the-extension](03-the-extension.md), and five rules of the format:

- `seats` goes last among the top-level keys, after `events`, where [Layout](01-format-and-delivery.md#layout) put it before `state`, since an airliner's profile may hold hundreds of seats ([budgets](02-units.md#budgets)).
- Outside scripts, a profile takes single quotes only, and a double-quoted string there fails the build, while a script takes any string JavaScript takes.
- The formatter reflows each paragraph of a comment to 100 columns.
- A heading's rule runs on to column 100, as in `# ═══ ELECTRICAL ═══…`, as fsc-editor's ran on to 78.
- A script that declares `state`, `write`, `L`, `A`, `B`, `K`, or `H` fails the build, so the extension's grammar paints them as Dual Input's with no semantic tokens from its server; `value` stays free, since every write function names its parameter so.

**Affects:** [01-format-and-delivery](01-format-and-delivery.md), [02-units](02-units.md), [the build](../build/01-the-build.md), [the code map](../architecture/02-code-map.md), and the architecture's tentative decision on authoring tools.

## 2026-11-22: TypeScript's language service answers in about 40ms in QuickJS-ng on the 58P's write functions, against 3ms in Node, once QuickJS-ng has a stand-in for `Intl`

**Asked:** how fast does TypeScript 6.0.3's language service answer what the profile extension asks inside a write function, completion, signature help, a hover, and the file's diagnostics, in the QuickJS-ng the profile builder runs TypeScript in, against Node, on the 58P's own program?
The answer decides where [stage 22d](../build/plan.md#22d-the-profile-extension)'s language service runs: in the builder's language server, or in the extension's Node.

**Expected:** QuickJS-ng about ten times slower than Node, as p02's check of 300 write functions was slower there.

**Found:** on our development machine, with 30 runs of each request, each after an edit to the file, on `press.ts`, the program file for the 58P's one variant, of 303 lines, with 18 write functions and level 1's declarations of 143,541 bytes ([results](../../../experiments/areas/profiles/results/p04-language-service-2026-11-21-23-01-35.txt)):

| Request | QuickJS-ng, rquickjs 0.14.0 | Node 22.23.1 |
| --- | --- | --- |
| Loading `typescript.js` | 243.1ms | 146.0ms |
| The first completion, which builds the program | 249.6ms | 114.0ms |
| Completion after `state.` | median 42.5ms, p95 57.8ms | median 3.0ms, p95 8.4ms |
| Signature help after `write(` | median 35.9ms, p95 55.6ms | median 2.6ms, p95 9.7ms |
| A hover on `write` | median 34.8ms, p95 61.0ms | median 2.4ms, p95 8.1ms |
| The file's diagnostics | median 61.1ms, p95 68.3ms | median 8.0ms, p95 13.1ms |
| Memory | 43 MB | 23 MB of V8's heap |

- Both gave the same 183 completions after `state.`, the same 3 signatures for `write(`, and the same hover text.
- QuickJS-ng as rquickjs 0.14.0 builds it has no `Intl`, and the first completion failed with `Intl is not defined` in TypeScript's `createIntlCollatorStringComparer`, which sorts completions with `Intl.Collator`.
  The probe defines a stand-in that compares by code unit, and the run above used it.
- The diagnostics check the whole file, so they grow with its write functions, while completion, signature help, and a hover read the code around the caret (inference, from p02's check of 300 functions, which took 0.66s in QuickJS-ng).

**Changed:** the language service runs in the profile builder's language server, in two runtimes, one for requests and one for checks and builds (user, 2026-11-22; [TypeScript in two runtimes](03-the-extension.md#typescript-in-two-runtimes)).

**Affects:** [03-the-extension](03-the-extension.md).

## 2026-11-21: Stage 22b's test sessions pass their bench cases, and a reload's catch-up ended 1.5s after its load, against 4s of settling

**Asked:** do [stage 22b](../build/plan.md#22b-test-sessions)'s cases hold on its code: [the profiles' cases for the bench](02-units.md#cases-for-the-bench) that [test sessions](02-units.md#test-sessions) added, in the new `test-sessions` scenario and the changed case of `profiles`?

**Expected:** each case as designed, with a reload's catch-up ending within about 1.5s of the load, the time the new sync engine takes its first readings, since the aircraft settled long before.

**Found:** on our development machine, with the bench's profile `release-with-checks`, after the code review's fixes, `node tools/bench.ts test-sessions profiles traffic` passed 26 of 26 cases ([results](results/2026-11-21-stage-22b-bench.txt)):

- A new bundle in the PF's local folder moved the pin, both cores reloaded it, the following core's catch-up wrote the strobe the new bundle's entry covers, and the slice showed its short hash for both PCs, saved by the PF, with the banner's notice once on each.
- With settling at 4s, the following core's catch-up ended 1,494ms after its load of the new bundle, and 1,498ms in the run before the fixes.
- Through the reload, `Follow`'s slot went on being written on the connection it had before, so flight-model sync ran on.
- A file written again with the same bytes moved no pin.
- A new bundle in the following pilot's local folder reached the PF, which pinned it naming that pilot; the beacon, whose write function the sandbox had stopped, synced again under it; and the PF sent the first bundle once, as it was pinned, and never again.
- A pilot who joined after the save got the bundle from the PF as their link came up, fetched nothing, and kept it in their cache.
- In `profiles`, a member with no copy of the PF's local bundle got it from the PF and loaded it, and the match check showed no difference.
- In `traffic`, a pilot who left the flight had each copy removed once, on the connection that made it, by traffic's own removes, since a profile's unload no longer closes traffic's connection.

The build of the 200 KB profile took 2,016ms in the run before the fixes, 16ms past its 2s, while other work held the PC, and 1,718ms in the run after them, with no change to the builder.
CI's run on the stage's pull request is its whole bench.

The code review found five faults, which the stage fixed before the run above:

- From the second local pin on, the PF's core sent the previous bundle to the crew again, and a member that took control while that copy was on its way would pin it, taking the session back to the earlier save; the PF sends once the pin lands, and pins only a bundle marked as an offer.
- A member's offer that reached a core after control passed from it was dropped; that core passes it on to the PF.
- The PF's own pinned local bundle lived only in its local folder, so an author who deleted the file left a joiner loading for good; every core keeps each local bundle it sends or gets in its cache.
- A failed read of a local file made its next good read count as a new save, though its bytes hadn't changed; the folder's listing keeps each file's last good hash.
- Comments in traffic and the sim seam still said a profile's unload closes every feature's connection.

It also found that the old unload stopped rate and pause's and Go to's watches for the rest of a sim run once a profile first unloaded, since each makes its watch once and makes it again only when told its connection was lost, which a close for an unload never told it; with their connections open through an unload, the watches stay (read in `src/features/rate-and-pause/core/src/lib.rs`, `sim_changed`).
No case measured it before the change.

**Changed:** the design's known limit on a change lost during a reload covers a following machine's own gap too, while it waits for the bundle to arrive ([test sessions](02-units.md#test-sessions)).

**Affects:** [test sessions](02-units.md#test-sessions), and [the build plan](../build/plan.md)'s stage 22b.

**Evidence:** [results/2026-11-21-stage-22b-bench.txt](results/2026-11-21-stage-22b-bench.txt).

## 2026-11-21: The format's audit before level 1 freezes puts maps on their own lines, types instrument readings, and names one layout

**Asked:** what does an ordinary profile run into at level 1 that we'd change before v1's release freezes the level ([stage 22c](../build/plan.md#22c-the-formats-audit))?
And should CI's check that a released level's files match its release tag hold them to 0.1.0, the one release so far?

**Expected:** a few unclear errors, since the 58P's profile had built and flown since stage 14.

**Found:** reading the format's design docs, the profile engine, the builder, the 58P's profile, and fsc-editor's `docs/profile-format.md`, and building test profiles on our development machine:

- A map in YAML's bracketed form, `write: {toggle: K('ELECTRICAL_BUS_TO_BUS_CONNECTION_TOGGLE', 2, 6)}`, failed with "Each key in a profile is text", because YAML splits a bracketed map at its commas and the name's values became keys.
  [Writing](01-format-and-delivery.md#writing)'s example, `write: {toggle: K('TOGGLE_BEACON_LIGHTS')}`, and the ADF sketch in [01-plugins](../plugins/01-plugins.md#the-58ps-state-in-its-gauges) both use that form, and the 58P's profile wrote 32 of its toggles in it, and its 10 toggles with values on their own lines.
- A file that starts with a UTF-8 byte-order mark failed at its first key, which the parser read with the mark in front, so `maker` read as an unknown block and the profile as missing `maker`.
  Windows PowerShell 5.1's `Set-Content -Encoding utf8` wrote one into our first test file.
- A write function comparing an `instrument()` entry, `value > state.knob`, failed its type check with TS18046, since level 1's declarations type that entry `unknown`, and the 58P's profile wraps each such value in `Number()`.
- The aircraft picker shows one tile per profile and loads the first installed variant it covers (`src/platform/profile-loader/src/lib.rs`, `pick`).
  Each variant's own `aircraft.cfg` names it in `ui_type`: "Baron 58 Professional", "Baron 58TC Professional", and "Baron 58P Professional" (read in bksq-aircraft-baronpro 0.1.1, each variant's `SimObjects\Airplanes\<folder>\aircraft.cfg`).
- The format names no layout for a formatter to write, and the 58P's profile puts `displays` and `seats` before `state`, where a bundle puts them last.
  Its headings hold as written: `# ═══ TITLE` and `# ── Title` are comments to the parser, in fsc-editor's convention.
- Level 1's one schema, `schema.json`, required only a seat's fields, offered `aircraft`, `maker`, `only`, and `location` in a module, and let an event entry count, toggle, or step, each of which the checker refuses.
- The checker's rules live in the engine's code, which CI's frozen-level check doesn't compare, so a release that loosens one, letting a module use `only`, say, would publish a level-1 bundle that every core on an earlier release refuses.
  FS Copilot's fork did that with its `pointer:` key, which "bricks profile loading on older releases" (FS Copilot fork, `record/pointer-forwarding/docs/11-fsc-implementation-plan.md`, item 6).
- A profile with CRLF line ends built to the same bytes as with LF.

**Changed** (user, 2026-11-21):

- A map in a profile goes on its own lines: the reader refuses a bracketed map anywhere, with an error that shows the map written out, and a list keeps both forms.
- The reader skips a leading byte-order mark.
- `instrument(key, path)` reads a number and `instrument(key, path, 'string')` reads text, each typed to match in a write function, and the panel module reports a reading of the other kind as an error.
- The format names one layout, and a bundle's top-level keys come in its order ([layout](01-format-and-delivery.md#layout)).
- Each level has two schemas, `profile.json` and `module.json`, each with its required fields, and an event entry's fields only as the checker takes them; an editor picks one by the file's folder, as the builder takes a file in `profiles/aircraft/` as a profile and one it imports as a module.
- A release that lets a profile do what a level's checker refused raises the level, as a new field does.
- A profile's variants share its `name`, and once a profile has a second variant, the picker asks which one to load, naming each by its `ui_type`; v1's aircraft is the 58P alone, so nothing changes for v1.
- CI holds a level's files only to release tags from 1.0.0 on, since nobody flies a release before it, and publishing still counts every release's level as released, so 0.x releases get the tree's profiles (`tools/lib/levels.ts`).

**Affects:** [01-format-and-delivery](01-format-and-delivery.md), [02-units](02-units.md), [01-plugins](../plugins/01-plugins.md), the code map's [profiles in this repository](../architecture/02-code-map.md#profiles-in-this-repository), and the architecture's tentative decision that [one repository holds all of Dual Input](../architecture/decisions.md#one-repository-holds-dual-inputs-code-its-folders-by-tier-with-each-features-parts-in-one-folder).

## 2026-10-24: Stage 10's profiles pass the stage's bench cases, load a 221 KB bundle in one input under 730µs, and build one of 300 write functions in 1.7s

**Asked:** do [stage 10](../build/plan.md#10-profiles)'s cases and budgets hold on its code: [the profiles' cases for the bench](02-units.md#cases-for-the-bench), the builder's own, two of the session's, and the budgets for a build, a load, and a start with nothing new?

**Expected:** each case as designed, and each budget inside, with the load the closest, since it decodes the whole profile on the loop.

**Found:** on our development machine, with the bench's profile `release-with-checks`, the PC holding no game and a torrent client using about 1.5% of a core:

- All 13 cases of `tools/bench/scenarios/profiles.ts` passed, each ending in a replay of every core's recording that matched its run, the first case's replay logging the same load as the run.
  They covered the 11 cases, a bundle whose fetch failed at start fetched again at Host, which the code review added, the session's case of a wrong aircraft whose pin follows the aircraft, and its case of an aircraft with no profile, which shows "No profile for this aircraft" as an error.
- The whole bench ran 77 cases and failed 1, a clients case comparing a settings file it wrote with the core's write of it, which the bench's start of a core had written over (below); with that fixed, its scenario passed, and the 30 cases of the scenarios that start a core again on its data folder passed too.
  After the code review's fixes, `node tools/check.ts` passed, and the profiles' scenario, the one they reach, passed its 13 cases.
- **A load on the loop:** the 221,156-byte bundle of 300 write functions loaded in an input under 730µs, the run's slowest being the core's start, at 699µs to 730µs over three runs, against the code map's 1ms.
  Its first run took 1,055µs in that one input, which `resolve` spent in part copying every entry's JavaScript for this pilot's variant; it moves them instead.
- **A build:** the builder built that profile in 1,714ms to 1,782ms over four runs, its process's start and the compiler's 280ms load included, against 2s, inside the 128 MB QuickJS-ng holds the compiler to, on an 8 MB stack.
  TypeScript's type check took 642ms of it, as p02's 300 functions did; compiling each script in a call of its own took 1.2s more, until the builder compiled every script in one call.
- **A start with nothing new:** the second start of a core on its data folder fetched only `index.json`, answered with a 304 and no body.

The build changed or settled ten things the record didn't say:

- The builder program's `publish` takes `--released <level>`, the highest level a release supports, which stage 22's workflow reads from the release tags, `--pages <folder>`, and `--profiles <folder>`; and a `levels` command writes each level's files, which `tools/check.ts` runs and compares, as it does the messages' types.
- The local folder is listed at start, at each session, whenever the session's aircraft changes, and when its setting changes, where [the local folder](02-units.md#the-local-folder) lists it at each choice and lookup; a new local bundle takes effect when the design says it does.
- The pilot flying's choice waits for the cache's folder and the local folder to be listed, so a bundle already on disk isn't pinned as none first.
- A pin the session crate refuses is asked for again in a later input, not once ever.
- The match check's item reads "No profile for this aircraft", "Couldn't get the session's profile:" and the members' names, and "The pilots loaded different profiles", until the apps' stage words it; the session crate gains `clear_match`, so a member whose profile is loading shows no value.
- The profile engine depends on no crate of ours, where the code map allows it the message crate.
- The case of a job's result arriving after its member left the flight runs as a fetch the bench's site holds back, since the read of a cached bundle finishes too quickly to hold.
- The bench's site serves what the builder's `publish` lays out, from the tree's profiles at each bench run; a core the scenario gives no site fetches from a closed port on this PC, so no bench core reaches the internet; and the bench's start of a core merges into a settings file already in its data folder, where it replaced it.
- The clients' test unit keeps only its picks of instruments, and the clients' scenarios load the tree's 58P profile through a flight in the Baron; the session's scenarios fly the Baron too, so their cores load the profile and raise the clients crate's notification that no panel connected.
- A profile's file is named for its developer and aircraft, as `bksq-baronpro.yaml`, which reviews check by eye (user, 2026-10-24; [the repository](01-format-and-delivery.md#the-repository)).

The code review found the rest:

- A bundle whose fetch failed at start was never fetched again, so a pilot offline at sim start flew with "No profile for this aircraft" until the core restarted; a new session fetches it again, as [fetching](02-units.md#fetching) has it.
- `publish` took a bare folder in one profile and a preset in it in another for two aircraft; it refuses them, since a folder covers every preset in it.
- The index's ETag could go out with an index that never loaded; it goes out only with one, and is written once the index is.
- A bundle published again after a newer one at a higher level kept that level on the newer one; it replaces it.
- The registration through which a feature's module adds a block or a field of an entry comes with avatars' module in stage 17, its first user, so its shape fits a real block, where stage 10's lines had it here (user, 2026-10-24).
- TypeScript's type for a chain's pace passes paces the format refuses, so the sync engine fails a write whose chain's pace doesn't read as one (user, 2026-10-24; [pace](01-format-and-delivery.md#pace)).

**Changed:** nothing beyond the lists above.

**Affects:** [the profiles' units](02-units.md), [the format](01-format-and-delivery.md)'s pace and repository, and [the build plan](../build/plan.md)'s stages 10 and 17.

**Evidence:** [results/2026-10-24-stage-10-whole-bench.txt](results/2026-10-24-stage-10-whole-bench.txt).

## 2026-10-24: The sandbox's context runs QuickJS-ng's base objects, past ES2020, without JSON, Map, Set, Date, or Promise, and level 1 types write functions by exactly what it runs

**Asked:** what a write function can use in the sandbox, whose context holds QuickJS-ng's base objects and, of rquickjs's intrinsics, `Eval` and `RegExp` alone ([the sandbox](../plugins/01-plugins.md#the-sandbox)), so level 1's declarations, the scripts' whole world under `noLib`, can name exactly that.
Building stage 10, the declarations held only the ten global types TypeScript needs, as empty interfaces, so a write function couldn't type-check `Math.round` or an array's `map`.

**Expected:** ES2020's built-ins, less the intrinsics the context leaves out.

**Found:** p03 made a context that way, through rquickjs 0.14.0, deleted `Math.random` and `queueMicrotask` as the sandbox does, and listed every global with its own properties and its prototype's ([results](../../../experiments/areas/profiles/results/p03-sandbox-globals-2026-10-24-11-03-31.txt)):

- It defines `Object`, `Function`, `Array`, `String`, `Number`, `Boolean`, `Symbol`, `BigInt`, `Math`, `Reflect`, `RegExp`, `Iterator`, `DisposableStack`, `Error` and its kinds, and the global functions such as `parseInt`, `isNaN`, and `encodeURIComponent`.
- Their members run past ES2020: `Object.groupBy`, `Array.prototype.toSorted`, `String.prototype.isWellFormed`, the iterator helpers, and `Math.sumPrecise`.
- It lacks `JSON`, `Map`, `Set`, `WeakMap`, `Date`, `Promise`, `Proxy`, the typed arrays, and `WeakRef`.
- A regex literal, a generator, `for of`, and spread ran.

**Changed:** level 1's declarations open with every global the context defines, and only the members it defines, typed by TypeScript 6.0.3's own library declarations, so a write function gets the whole of the JavaScript the sandbox runs, and one that names what it lacks fails its type check (user, 2026-10-24).
`tools/javascript-types.ts` generates them from TypeScript's libraries and p03's list, which `src/engines/profile-engine/javascript/sandbox.json` keeps, dropping each member or type that names a missing global, as `Array.fromAsync` names `Promise`.
The file is 3,174 lines, and marks itself as a default library, so TypeScript allows its `intrinsic` types and skips checking it on each build.
Stage 12's sandbox gets a test that its context defines exactly that list.
After the JavaScript come the names, `write()`, and the chain, and neither `instrument()`, which a write function may not call, nor `aircraft`, which [the profiles' units](02-units.md#levels) listed but the format never defined (user, 2026-10-24).

**Affects:** [the profiles' units](02-units.md#levels), whose declarations held the ten global types; [the build plan](../build/plan.md)'s stages 10 and 12.

## 2026-10-16: TypeScript 6.0.3's compiler type-checks and compiles inside QuickJS-ng, as under Node, in 0.9s for 300 write functions, on a 1 MB stack

**Asked:** the profile builder type-checks a profile's write functions and its plugin against our declarations, and compiles the plugin to JavaScript ([01-format-and-delivery](01-format-and-delivery.md#levels)).
Can TypeScript's own compiler, `typescript.js`, do that inside the QuickJS-ng that rquickjs embeds, so the builder needs no Node and no second program, and how long, how much memory, and how much stack does it take?

**Expected:** that it runs, since it's plain JavaScript, but slower than under Node, whose V8 compiles it to machine code.

**Found:** p02 loaded TypeScript 6.0.3's `typescript.js` into one QuickJS-ng runtime through rquickjs 0.14.0, and ran each project 5 times on it, in memory, with `noLib` and a lib of our own in place of TypeScript's, at target `ES2020`.
It ran unmodified.

| Project | Load | Each check and emit | Memory | Under Node, same driver |
| --- | --- | --- | --- | --- |
| A plugin of two functions, one passing a string where `write()` takes a number | 241ms | 7.3ms to 7.8ms | 35.2 MB | 3.0ms to 51.7ms |
| 300 write functions, 51,172 bytes, one reading a key the state doesn't have | 242ms | 655ms to 678ms | 57.1 MB | 40.8ms to 120.1ms |

- Both reported the error each project holds, `TS2345` and `TS2339`, at its line and column, and QuickJS-ng's diagnostics and emitted files matched Node's byte for byte.
- The 300-function check passed on a thread of 1 MB, with QuickJS-ng's own stack limit at 512 KB, and on every larger one tried.
- With `noLib`, TypeScript still needs ten global types to exist, `Array`, `Boolean`, `CallableFunction`, `Function`, `IArguments`, `NewableFunction`, `Number`, `Object`, `RegExp`, and `String`, so our declarations declare them.
- `typescript.js` is 9,144,216 bytes, 1,641,628 under gzip -9, and 1,160,209 under zstd -19.

A research pass the same day measured the alternatives on the same machine, in a scratch folder whose raw output we didn't keep:

- tsgo 7.0.2's `tsc.exe` is 24,520,544 bytes, 7,669,581 under zstd -19, and checked a one-file project in 14ms to 26ms; TypeScript 7.0 "does not yet expose a stable programmatic API", and 7.1 is expected to ship a new, different one (documented, [Announcing TypeScript 7.0](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)), and npm lists no WebAssembly build of 7.0.2 among its packages for each platform (read with `npm view typescript@7.0.2 optionalDependencies`).
- oxc 0.146.0's parser, transformer, and code generator added 2.2 MB to a release build, and swc_ecma_transforms_typescript 56.0.0's stripping 6.2 MB; neither type-checks.
- Monaco 0.57.0, VS Code's editor, ships TypeScript 5.9's compiler as `typescriptServices.js`, 9,075,748 bytes (read in its npm package).

**Changed:** the profile builder type-checks and compiles with TypeScript 6.0.3 inside QuickJS-ng, and the core builds no bundle, so `typescript.js` never ships to pilots ([02-units](02-units.md#the-builder)).
A profile of 300 write functions takes about 0.66s once the compiler is loaded, which is CI's cost per profile and level after one load of 0.24s, and the IDE's on each save.
Pinned at 6.0.3 exactly, its output stays put, and as of Microsoft's post of 2025-12-02, TypeScript 6.0's patches are to be "infrequent, and only issued when absolutely necessary" (documented, [Progress on TypeScript 7](https://devblogs.microsoft.com/typescript/progress-on-typescript-7-december-2025/)).

**Affects:** [02-units](02-units.md); [01-format-and-delivery](01-format-and-delivery.md#testing-an-edit), whose core built a local bundle itself; [the code map](../architecture/02-code-map.md#engines), which gains an engine.

## 2026-10-16: GitHub Pages answers a repeat fetch of an unchanged file with a 304 and no body, and compresses what it sends when asked

**Asked:** the core fetches the profiles' `index.json` each time it starts, and [delivery](01-format-and-delivery.md#delivery) left unverified whether Pages answers a repeat fetch of an unchanged index with "not modified", sending almost nothing.

**Expected:** a 304 to `If-None-Match`, as a CDN in front of static files usually gives.

**Found:** p01 fetched two Pages sites, GitHub's own and an organization's, asking for gzip, then again with each validator it got:

| Site | First fetch, gzip asked | `If-None-Match` | `If-Modified-Since` | No gzip asked |
| --- | --- | --- | --- | --- |
| `pages.github.com` | 200, 3,844 bytes, `W/"689c7eef-386e"` | 304, 0 bytes | 304, 0 bytes | 200, 14,446 bytes |
| `jekyll.github.io/minima/` | 200, 3,319 bytes, `W/"68330611-25c7"` | 304, 0 bytes | 304, 0 bytes | 200, 9,671 bytes |

Every answer carried `Cache-Control: max-age=600`.
The ETag is weak on the compressed answer and strong on the plain one.
p01 fetched two unchanged HTML pages; that a JSON file on our own branch, served at our own domain, answers the same is unverified until that site exists.

**Changed:** the core fetches the index with the ETag it kept, so a start with nothing new published costs one answer of headers ([02-units](02-units.md#fetching)).
A cache may hold the old index for up to 10 minutes after Pages serves a new one, as `max-age=600` allows (inference), on top of the time Pages takes to serve a push.

**Affects:** [delivery](01-format-and-delivery.md#delivery), whose unverified line this settles.
