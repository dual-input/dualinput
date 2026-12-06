# Profiles: getting and submitting

```text
Purpose:     How an author gets Dual Input's profiles, and how a new profile or a change to one reaches every pilot, with no git.
Depends on:  01-format-and-delivery.md, 02-units.md, 03-the-extension.md, 04-the-extension-in-the-sim.md, ../network/02-units.md, ../architecture/decisions.md, ../../decisions/020-plugin-code-runs-only-in-core.md, ../../decisions/021-profiles-and-plugins-apart-from-releases.md
Decides:     Where the profiles live and under what license; how an author gets them and keeps them current; how a submission is made, talked over, approved, and published, and who may approve one; what happens to an author's file when its profile changes while they work; the Discord server's layout; the submission bot's parts; and the known limits and cases.
```

An author gets every profile with one button in the profile extension, edits them in VS Code, and selects "Submit", and never touches git.
The submission bot, Dual Input's Discord bot, opens the pull request in the profiles' own repository, posts a card for it in the profile's post on our Discord server, and merges it once someone allowed to approve it does, and CI then publishes the profile as it does today.
A profile has at most one submission waiting at a time, and only its submitter changes it.
Profiles belong to the community: nobody owns one, nobody's no is a veto, and the profiles' license, MIT, lets nobody take one back.

The aim is the community's best work in one profile per aircraft, which every pilot gets by default (user, 2026-12-06).
FS Copilot's profiles end up owned by their first author, with no way for a later author to improve one or offer a better one, so the best work doesn't reach the profile most pilots use ([ideas](../product/ideas.md#profile-registry)).
Git keeps authors who aren't developers from sending a fix, and a fix nobody sends stays on one PC.
The user designed this with us on 2026-12-06, step by step from an author's first download to a change going live, and the reasons below are the ones that decided each step.

## The profiles' repository

- The profiles live in a public repository of their own, `dual-input/profiles`, which holds `aircraft/`, `modules/`, `LICENSE`, and their CI, and serves the Pages site at `profiles.dualinput.app` (user, 2026-12-06).
- They get a repository of their own because the bot merges, so it holds write access to the repository it merges in.
  In Dual Input's repository, write access reaches every secret the repository holds ([architecture's tentative decisions](../architecture/decisions.md#one-repository-holds-dual-inputs-code-its-folders-by-tier-with-each-features-parts-in-one-folder)) and the code every release ships to pilots' PCs, so a leaked key of the bot's could put anything in a release.
  In the profiles' repository it can change profiles, whose scripts reach neither the pilot's files nor the network ([decision 020](../../decisions/020-plugin-code-runs-only-in-core.md)), and git keeps every version to restore.
- Its `pages` branch takes over the one in Dual Input's repository, every bundle in it, so every published hash stays fetchable at the same address ([publishing](02-units.md#publishing)).
- The files' history moves with them, so every version stays there to restore.
  A profile's contributors come from the bot's records rather than the history ([linking Discord](#linking-discord)), and the work from before the bot is entered there once, as xip's (user, 2026-12-06).
- CI there checks each pull request and each push to `main` with the profile builder of Dual Input's newest release, taken from that release's `.vsix`, so it builds what released cores load.
  A profile that needs a field no release reads fails its check until the release that brings the field ships, where [publishing](02-units.md#publishing) lets such a profile merge and holds back only its publish, since the builder of a release that lacks the field refuses it.
  Dual Input's CI keeps its check that a released level's schemas and declarations match its tag, since that check guards the engine, not the profiles.
- On each push to `main` that changes a profile or a module, CI publishes as [publishing](02-units.md#publishing) has it, and publishes each source file too ([where the files come from](#where-the-files-come-from)).
- CI also checks each hour for a Dual Input release newer than the builder it last published with, which `builder.txt` on the `pages` branch names, and publishes again with the new builder when there is one, so the profiles' repository needs no token from Dual Input's (user, 2026-12-06).
  Until 1.0 a release can change how a bundle is written, and a newer core may refuse a bundle an older builder wrote, so without the check a profile nobody edits after a release would keep that bundle until the next merge.
  From 1.0, levels only add, an older bundle stays readable, and the check can go.
- The license is MIT, "Copyright (c) the Dual Input profile authors", which lets anyone use and change what was published, us included, with no way to take it back (user, 2026-12-06).
  It also lets another app use the profiles, which the user accepts, since they work only in Dual Input's format.
- A change to every profile at once, such as a new layout or a field the format drops, is the core team's, made in the repository with git, since a submission is one author's change to a few files.
- Dual Input's repository keeps copies of the profiles its tests, the bench, and the tools in the sim read, in `tools/test-profiles/`, which change only when a test needs them, since a test that read the live C172 would fail on a community fix (user, 2026-12-06).
- Dual Input's docs site lists the supported aircraft from the published `index.json`, which it fetches as it builds, and it builds each day as well as on each push, so a newly published profile shows within a day (user, 2026-12-06).

## Getting the profiles

1. An author installs VS Code and the profile extension ([installing it](03-the-extension.md#installing-it)).
2. On install, the extension opens its walkthrough, VS Code's first-run tour for an extension, whose first step is "Get Dual Input's profiles".
   Until the author has the profiles, the same button shows in the Explorer of any window with no folder open, beside "Open Folder", and the command palette has it too.
3. The author picks where the profiles go, `Documents\Dual Input\` unless they choose another, and the extension makes `Profiles\` there (user, 2026-12-06).
   It downloads every profile and module into `aircraft\` and `modules\` inside it, and opens `Profiles\`.
4. From then on, "Dual Input: Open the profiles" opens it, as does VS Code's list of recent folders, and the Explorer's button no longer shows.

- The folder is always named `Profiles`, since the extension knows a profile by `profiles/aircraft/` in its path, matched ignoring case ([the language](03-the-extension.md#the-language)), so the language, building on save, and the MCP server work in it unchanged.
- The extension downloads every profile and module, whichever aircraft the author flies, since an author learns by reading other profiles and a profile needs the modules it imports (user, 2026-12-06).
- No account is needed until "Submit".
- The Explorer's button shows only in a window with no folder open, and only until `dualInput.profilesFolder`, the setting the download writes, names a folder, so a developer who also writes profiles doesn't see it in every empty window (user, 2026-12-06).

### Where the files come from

- CI publishes each profile's and module's file on the Pages site under its SHA-256, as `sources/<hash>.yaml`, kept for good as bundles are, and `sources.json`, which maps each file's path to the hash of its newest version.
- The extension fetches `sources.json` with the ETag of its last answer, so a check that finds nothing new costs one answer with no body, as the core's fetch of the index does ([profiles log](log.md#2026-10-16-github-pages-answers-a-repeat-fetch-of-an-unchanged-file-with-a-304-and-no-body-and-compresses-what-it-sends-when-asked)).
- It never asks GitHub's API, which allows an address with no account 60 requests an hour ([decision 021](../../decisions/021-profiles-and-plugins-apart-from-releases.md)).

### Staying current

- The extension keeps the version each file started from, a copy and its hash, in a `.dualinput\` folder inside the profiles folder.
  That copy is how the extension knows what the author changed, and where a merge starts ([when a profile changed while you worked](#when-a-profile-changed-while-you-worked)).
  The folder moves with the profiles folder, and the extension hides it from the Explorer.
- Each time VS Code starts in the folder and each time its window comes back into focus, the extension checks `sources.json`:
  - A file the author hasn't changed moves to its newest version.
  - A newly published profile or module appears, and one taken out of the repository goes.
  - A file the author changed stays as they left it, and the Dual Input panel says, in a line, that its live version moved on, so they learn before spending an hour on a bug someone else just fixed (user, 2026-12-06).
- The Dual Input panel lists the files the author changed, each with "Submit", and with a way back to its live version, which asks first, since the change can't be recovered afterward.

### A checkout of a repository

In a git checkout of the profiles' repository, the extension checks and builds as it does today, and shows no "Submit" and makes no update, since git does those there.
Dual Input's own checkout holds only the tests' copies, in `tools/test-profiles/`, whose path has no `profiles/aircraft/`, so the extension leaves them alone, which suits files that change only with a test.
Outside changes to every profile, the core team submits through the extension from a profiles folder of its own, as every author does, so there's one way of working to build and document, and the core team meets what every author meets (user, 2026-12-06).

## Linking Discord

An author links their Discord account once, at their first "Submit":

1. The extension opens Discord's sign-in in the browser, through the bot, asking only for the account's identity.
2. The bot checks that the account is a member of Dual Input's server, and if it isn't, the extension says so and links the server's invite.
3. On the bot's page after Discord's sign-in, the author picks a display name, filled in with their Discord username, so most authors select "Continue" (user, 2026-12-06).
4. The extension shows what linking means, and the author agrees to it:

   > Your profiles join Dual Input's profiles under the MIT license.
   > Everyone can fly them, fix them, and build on them, and that stays true even if you move on.
   > Your display name shows on each profile you contribute to.

   Its words are a draft the user polishes (user, 2026-12-06).
5. The bot gives the extension a token, which VS Code's secret storage keeps.

- Each person is an account in the bot, with an ID of ours that holds their linked Discord account and their display name, so a rename changes one field, and a move to another Discord account keeps their contributions (user, 2026-12-06).
- An author changes their display name with `/profiles name` in Discord, which needs no sign-in, since Discord says who typed it, where a web page would need a sign-in of its own (user, 2026-12-06).
- Display names are unique, ignoring case, so nobody shows as someone else (user, 2026-12-06).
- A profile's contributors are the people whose submissions to it merged, most first, by their current display names, from the bot's records, which the docs' list of supported aircraft reads (user, 2026-12-06).
  Git's own way of renaming a commit's author, `.mailmap`, is keyed by the commit's email, which would put the core team's addresses in a public file, and it has no notion of a linked account (user, 2026-12-06).
  Each of the bot's commits carries the display name its submitter had at the time.
- Nobody needs a GitHub account, since the bot opens every pull request (user, 2026-12-06).
- The browser hands the sign-in back through a `vscode://dual-input.dualinput-profiles/` link, which VS Code passes to the extension that registered for it (documented, [`window.registerUriHandler`](https://code.visualstudio.com/api/references/vscode-api#window.registerUriHandler)).
  The link carries a one-time code, which the extension trades for the token, so the token never sits in the browser's history.

## Submitting

Four rules carry a submission (user, 2026-12-06):

1. A profile has at most one submission waiting at a time.
2. Only its submitter changes it, and a change after it's approved waits for approval again.
3. Anyone can submit, and a submission goes live once it's approved.
4. When the profile changed while the author worked on it, the extension adds those changes to their file before they submit.

So what goes live is what its submitter sent and an approver saw, with nobody else's version slipped in before the merge.
Someone who wants to change a waiting submission shares their file or their lines in the profile's post, and the submitter takes them in, or withdraws so the other can submit (user, 2026-12-06).

### What Submit does

1. In the Dual Input panel's list, the author selects "Submit" on a changed file, or on several, such as a profile and a module it imports.
2. If a profile among them changed while they worked, the extension offers "Load the changes" first ([when a profile changed while you worked](#when-a-profile-changed-while-you-worked)).
3. If a file among them already has a submission waiting, the extension says whose, with a link to its card, and sends nothing.
4. The extension asks one thing, what they changed, as a line, and takes a link to a report in the profile's post if there is one.
   The line titles the card, the feed's line, and the commit.
5. The extension sends the files, the hash each started from, the line, and the link to the bot.
6. The bot pushes a branch with one commit, whose author is the submitter's display name, and opens the pull request.
   It posts a card in the profile's post, or opens the post for a new profile, adds a line to the feed channel, and mentions the submitter in the post.
   With a report's link, it replies to that message, which tells the person who reported it.

- The bot refuses a file whose starting hash isn't its newest version, so a submission never goes in on top of a version its author didn't see, whatever the extension checked.
- A submission that changes several files waits on all of them, and an approver has to be allowed for each.
- Changing a submission is "Submit" again, by its submitter: the bot replaces the branch's one commit with the new version, and the card says what changed.
- The card has "Withdraw" for its submitter, and "Close" for reviewers, for one that waits too long, so no profile stays blocked behind a submission.
- The card's "Open in VS Code" downloads the submission's newest version into the author's folder, for a submitter on another PC and for a reviewer who wants to fly it before approving.
  Anyone else may edit what it downloads, and "Submit" then tells them that only its submitter can change it, and to share their file in the post.
  Discord showed a `dualinput://` link as plain text, even written as a Markdown link (tested in Discord, 2026-10-02, [ideas](../product/ideas.md#one-click-invite)), and we expect the same of `vscode://` (unverified, the stage confirms), so the button opens a page at the bot's address that hands the browser the `vscode://` link.

### A new profile

- An author starts one in a new file in `aircraft\`, with the new profile snippet ([snippets](03-the-extension.md#snippets)), as the docs show, and the extension adds no command for it (user, 2026-12-06).
- A variant whose path another profile covers is an error on its line as the author types, which names that profile and links it, by the rule `publish` applies to the whole folder ([publishing](02-units.md#publishing)).
  The same error names a waiting submission that covers the path, with a link to its card, from the list of their paths the bot gives the extension, so an author doesn't build a whole profile before learning one waits.
- Two files may cover different aircraft of one package, such as a profile for each Baron, since variants that differ enough may want files of their own (user, 2026-12-06).
- The bot opens the profile's post at its first submission, and its card is the post's first message, which the bot keeps current.
  A post in Profile requests that led to the profile gets a link to the new post from whoever posts one, and people move over (user, 2026-12-06).

## Approving

| Submission | Who can approve it | Who can approve their own |
| --- | --- | --- |
| A new profile or module | Reviewers | Reviewers |
| A change to a profile or module | Reviewers, and anyone with a change merged into it | Reviewers, and its first submitter |

- **Reviewers** hold a Discord role the user gives to people they trust, the user among them, with no title above it (user, 2026-12-06).
  Reviewer is the plainest word for what they do, and the card still says "Waiting for approval", so submitting doesn't read as an exam.
- **Anyone with a change merged into a profile** can approve changes to it, and any one approval is enough, so no profile has an owner whose no is a veto: a disagreement is talked out in the post, and a reviewer settles it (user, 2026-12-06).
- **The first submitter** approves their own changes, since only flying a profile shows whether it syncs, and only its author flies it, so another's approval would add little (user, 2026-12-06).
  Anyone else with a merged change waits for another's approval, so a person who once fixed a typo can't delete half a profile and approve it themselves.
- Only the card's "Approve" counts, and an approval on GitHub counts for nothing, so approving needs no GitHub account (user, 2026-12-06).
  The user, as the repository's admin, can still merge on GitHub, and the bot follows a merge however it came.
- "Approve" shows to everyone, since a message's buttons look the same to everyone who sees it.
  Pressing it answers with a message only the presser sees: for someone who may approve, a confirmation, such as "Publish Mia's changes to every pilot?", and for anyone else, who may approve it.
  The card says who may, so few press it for nothing.
- An approval is for one version, so a version the submitter sends after it waits for approval again.

## Going live

1. With an approval, the card says "Approved", and the bot merges the pull request by rebasing, so `main` gets the branch's one commit, with the submitter as its author.
2. CI publishes, and the card says "Live", with a line that pilots get it the next time they start the sim, since the core fetches the index at each start ([fetching](02-units.md#fetching)).
   A publish that queues behind another cancels any still waiting, and publishes `main`'s newest commit, so the bot counts a merge live once any publish of a later commit succeeds.
3. The submitter becomes one of the profile's contributors, and at their first merge the bot gives them the Profile developer role.

- Rebasing keeps `main` a line, one commit for each submission; that a rebase merge keeps the commit's author is the stage's to confirm.
- The card names its submitter and not its approver, and its words and layout are the stage's, settled with the user (user, 2026-12-06).

## When a profile changed while you worked

One submission at a time rules out most of two people editing one profile at once, but an author editing on their own PC while someone else's fix goes live is left with a file that starts from the old version.
Without help, they'd redo their work on top of the new one.

1. At "Submit", the extension asks before it touches the file:

   > **The C172 changed since you started working on it.**
   > Mia's fix went live while you were editing. Load her changes into your file before you submit?
   >
   > [Load the changes] [Cancel]

   "Cancel" submits nothing (user, 2026-12-06).
2. "Load the changes" merges three versions, the one the author started from, the live one, and theirs, part by part:
   - a part only the live version changed takes the live version's lines;
   - a part only the author changed keeps theirs;
   - a part both changed gets both, for the author to pick.
3. It submits nothing, and says "Mia's fix is in your file. Check it, then select Submit again.", or, when parts clashed, "Mia's fix is in your file, but you both changed 2 places. Pick a version in each, then select Submit again.", with a link to the docs page, since the author should fly what they send.

- Before it merges, the language server, `serve`, formats all three versions with the current formatter, so a layout change between them, such as the core team's, doesn't turn every line into a clash.
  An entry is a run of lines, so two authors who changed different entries don't clash, unless the merge counts changes on neighboring lines as one clash, as git's does, which the stage checks with the crate it picks.
- A clash shows both versions in place, between conflict markers labeled "Yours" and "Live version (Mia's fix)", with three buttons above it: "Keep yours", "Keep the live version", and "Keep both".
  VS Code has such buttons of its own, which say "Current" and "Incoming", so the extension's say what each means instead.
- A file with a conflict marker fails the build with the error `conflict`, "Two versions of these lines: pick one", rather than YAML's error at the marker, so "Submit" stays off until each clash is picked.
- A waiting submission goes stale only when a change comes from outside the submissions, such as the core team's change to every profile, since its file can have no other submission.
  Its card and its submitter's panel line say so, and their next "Submit" loads the changes as above.
- The docs page "When a profile changes while you work on it" shows both cases, and the dialog and the error link it (user, 2026-12-06).

## Discord

| Place | What it holds | Who writes |
| --- | --- | --- |
| Profile requests, a forum | A post for each aircraft someone asks for, where research starts | Everyone |
| Profiles, a forum | A post for each profile and module, which the bot opens at its first submission and tags Module for a module, holding reports, talk, and each submission's card | Everyone |
| A feed channel | A line for each submission, linking its card, for reviewers and anyone following every change | The bot |

- A post belongs to a profile, not an aircraft, and every submission to a profile is a card in its one post, so its reports and its fixes meet in one place (user, 2026-12-06).
- Everyone can write in a profile's post, and a role gates only approving (user, 2026-12-06).
- A comment on the pull request on GitHub comes into the post with the lines it's on, and a reply in Discord stays in Discord (user, 2026-12-06).
- Roles: "Reviewer", which the user gives, and "Profile developer", which the bot gives at a first merge, with a color of its own (user, 2026-12-06).
- The bot's commands for everyone go under `/profiles`, so another bot's commands never share their names, and the user's own, `/block` and `/unblock`, are top-level commands Discord shows to the user alone (user, 2026-12-06).
  Discord sets who sees a command for the command as a whole and not for each of its subcommands (unverified, the stage confirms), so the user's commands can't sit under `/profiles`, and the bot checks that it's the user too.

## When someone acts in bad faith

- A troll's waiting submission reaches nobody, so anyone may submit, first-timers included (user, 2026-12-06).
- A change to a live profile needs an approver allowed for it, so a friend who never worked on the profile can't wave one through.
- When someone with rights publishes damage, such as a first submitter who deletes their profiles in anger, the user restores the files with git, in a commit of their own, and `/block` stops that person submitting and approving and closes their waiting submissions (user, 2026-12-06).
  Approval rights come from the bot's records of merged submissions, so removing a role doesn't take them away, and `/block` does.
- A card shows the change's size, as GitHub does, such as "+12 −240", so a deletion stands out in the feed, and no rule acts on it, since one that counted lines would be beaten by commenting the lines out (user, 2026-12-06).

## How it works

| Part | Where | What it adds |
| --- | --- | --- |
| The profiles' repository | `dual-input/profiles` | The profiles and modules, `LICENSE`, and CI's check and publish with the newest release's builder, sources included |
| The submission bot | `src/bot/`, a Worker of its own | Discord sign-in, the extension's requests, Discord's interactions, GitHub's webhooks, and the tables below |
| `serve` | `tools/profile-builder` | The variant error from the folder's other profiles and the waiting list, the merge, its three buttons, and `conflict` in a build |
| The extension | `src/apps/profile-extension` | The walkthrough, the Explorer's button, getting and updating the profiles, the panel's list and line, "Submit", signing in, the `vscode://` links, and the dialogs |
| The profile engine | `src/engines/profile-engine` | The `conflict` error |
| Dual Input's repository | | `profiles/` goes, the tests that read profiles keep copies of them in `tools/test-profiles/`, CI's profiles job goes, and the docs site reads the published index, and each profile's contributors from the bot |

- The bot is Dual Input's one Discord bot, named "Dual Input", since Discord tags a bot as an app beside its name and the bot speaks for the project, in a Cloudflare Worker of its own, with its own D1 database, deploy, and address, so the backend that every core talks to holds none of its keys (user, 2026-12-06).
  It answers requests and holds no connection, as the backend does ([its framework and storage](../network/02-units.md#its-framework-and-storage)).
- It builds its messages with discord.js's `@discordjs/builders` and takes Discord's types from `discord-api-types`, and its own code checks each request's signature, routes each command, button, and modal to its handler, answers within Discord's time, and registers the commands (user, 2026-12-06).
  discord.js is the most used Discord library, kept up by a large team, while the frameworks built for a bot that only answers requests are small projects, and discord.js's own client needs a connection to Discord that stays open, which a Worker doesn't keep.
  The user chose this over a research pass, since the bot is small and rebuilding it on another base would be small too.
- A later feature of the bot's, such as links to the docs or managing the server, gets a folder in `src/bot/` and a command group of its own, as submissions get `/profiles`, and on the server it's still one member with one set of permissions (user, 2026-12-06).
  A feature that has to watch every message as it's posted needs a connection to Discord that stays open, which a Worker doesn't keep (unverified), so that feature would run somewhere else.
- Discord sends it the card's buttons and the commands over HTTPS to an address of ours, GitHub sends its webhooks there, and the bot calls both services' APIs.
  Discord delivers interactions to an address over HTTPS, with no connection held open, and signs each with the app's Ed25519 key: it saved `https://bot.dualinput.app/discord/interactions` as the app's address once the Worker answered its ping and refused a badly signed request (measured, 2026-12-06, [profiles log](log.md#2026-12-06-discord-saved-the-bots-address-once-its-worker-answered-a-signed-ping-and-refused-a-bad-signature)).
- It checks Discord's signature on each interaction with Ed25519 through `crypto.subtle`, as the backend checks a member's requests ([its requests](../network/02-units.md#its-requests)).
- Its GitHub App is installed on the profiles' repository alone.
- Discord's bot token, the Discord app's public key and secret, and the GitHub App's key are the Worker's secrets, set by hand.

### The bot's tables

| Table | Holds |
| --- | --- |
| Accounts | Each person's ID of ours, their linked Discord account's ID, their display name, their token's hash, and whether they're blocked |
| Posts | Each profile's and module's file, its post, and its card's message |
| Submissions | Each submission's files, submitter, state, branch, pull request, card, and its newest version's starting hashes |
| Contributions | Each merged submission's files and submitter, which say who may approve a change, who submitted a file first, and each file's contributors |

### The bot's requests

| Request | From | Does |
| --- | --- | --- |
| Sign-in and Discord's return | The browser | Discord's sign-in, the check that the account is in the server, and the one-time code for the extension |
| Token | The extension | Trades the one-time code for a token |
| Waiting | The extension | Each waiting submission's files, the paths its variants cover, its submitter, and its card |
| Submit | The extension | Opens a submission, or sends a new version of the author's own |
| Version | The extension | A submission's newest files, for "Open in VS Code" |
| Withdraw | The extension or the card | Withdraws the author's own submission |
| Open | The browser | Hands back a submission's `vscode://` link |
| Contributors | Dual Input's docs site, as it builds | Each profile's and module's contributors, by display name, most first |
| Interactions | Discord | The card's buttons and the commands |
| Webhooks | GitHub | CI's results, comments on a pull request, merges, and pushes to `main` |

- A request from the extension carries its token, and the paths carry the bot's version, as the backend's requests do ([its requests](../network/02-units.md#its-requests)).
- The bot closes a pull request that changes `aircraft/` or `modules/` and comes from neither the bot nor the core team, with a comment that points to the extension, and leaves any other open, such as a fix to the README (user, 2026-12-06).

### The merge

The server merges, after formatting the three versions with `profile-language`'s formatter, and the extension asks for it with an LSP command, as it asks for a build.
A Rust crate whose three-way merge writes conflict markers itself, such as `diffy`, spares us writing one, and the stage picks the crate and confirms its markers.

## Known limits

- Approving doesn't test a profile, so a change that reads well and doesn't sync goes live, until someone flies it and reports it.
- Two people with merged changes to one profile can approve each other's damage, until the user restores it and blocks them.
- A blocked person can come back with another Discord account.
- While Discord or GitHub is down, nobody can submit, and while Cloudflare is, the bot is down too, though published profiles still reach pilots from Pages.
- An author whose extension is older than the newest release builds with an older builder than CI does, until VS Code updates the extension, which it does as soon as a release is out ([known limits](03-the-extension.md#known-limits)).
- An author who knows git still submits through the extension, since the bot closes other pull requests that change profiles.
- Someone who wants to change a waiting submission can't, and shares their change in the post instead.
- A profile that needs a new field merges only once the release that brings the field is out, and a release that changes the format before 1.0 needs every profile changed as soon as it's out, a change the core team prepares beforehand.
- A change in Dual Input that breaks a live profile by accident, through something the copies in `tools/test-profiles/` don't use, shows only after the release, and a publish holds every profile back when one fails, so until someone fixes that profile, no profile publishes with the new builder and every submission's check fails, while the old bundles stay published, which the new release's cores may refuse (user, 2026-12-06).
- GitHub turns off a public repository's scheduled workflow after 60 days with no activity in the repository (documented, [Disabling and enabling a workflow](https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-workflow-runs/disabling-and-enabling-a-workflow)), so a release after 60 quiet days isn't published with until someone turns the hourly check back on or pushes a change.

## Cases

- The bot's own tests, against a local D1 and stand-ins for Discord's and GitHub's APIs:
  - a new profile's submission opens a post, a card, a feed line, a branch, and a pull request;
  - a second submission for a waiting file, and a new profile whose paths a waiting one covers, are refused;
  - a version whose starting hash isn't the newest is refused;
  - each row of the approval table, with a presser who may not approve getting the message only they see;
  - a version sent after an approval waits for approval again;
  - a merge marks the card Live after CI's publish and records the contribution, and a first merge gives the role;
  - a display name another account holds, in any case, is refused at linking and by `/profiles name`, and a new name shows in the contributors at once;
  - "Withdraw" and "Close";
  - `/block` stops submitting and approving and closes the blocked person's submissions;
  - a pull request from outside that changes a profile is closed, and one that changes none isn't;
  - a GitHub comment comes into the post with its lines.
- `serve`'s and the extension's own tests:
  - the merge's three cases, with the versions formatted first;
  - `conflict` and the three buttons;
  - the variant error from a profile in the folder, and from the waiting list;
  - staying current: an unchanged file moves, a changed one stays and the panel's line shows, a new profile appears, and a removed one goes.
- By hand, in Dual Input's own Discord server and `dual-input/profiles` before profile developers join, since neither has users yet (user, 2026-12-06): an author with no folder gets the profiles, links Discord, and submits a fix, a reviewer approves it on their phone, and it goes live; a second author's file loads it; and a clash shows both versions and the three buttons.

## What this changes elsewhere

- [01-format-and-delivery](01-format-and-delivery.md#the-repository) gains a note on its repository: the profiles' own repository, the bot's merges in place of the core team's review of every pull request, and the extension in place of a sparse clone or GitHub's editor.
- [02-units](02-units.md#publishing) gains a note on publishing: CI in the profiles' repository with the newest release's builder, so a profile that needs a field no release reads no longer merges and waits, the `pages` branch it takes over, and the sources.
- [03-the-extension](03-the-extension.md#installing-it) gains a note: installing it ends with getting the profiles, not opening a checkout, and its new parts.
- The code map's [profiles in this repository](../architecture/02-code-map.md#profiles-in-this-repository) and the architecture's tentative decision that one repository holds the profiles change, since the profiles leave, and the code map gains `src/bot/`, beside `src/backend/`.
- The idea of a [profile registry](../product/ideas.md#profile-registry) becomes this design, and the product plan's Later pick moves into the build.
- The build plan gains the stages that build this; stage 26's page on sending a pull request becomes pages on getting the profiles, submitting, and a profile that changes while you work, and stage 27's license narrows to Dual Input's code.
