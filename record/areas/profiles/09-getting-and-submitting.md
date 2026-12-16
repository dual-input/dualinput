# Profiles: getting and submitting

```text
Purpose:     How an author gets Dual Input's profiles, and how a new profile or a change to one reaches every pilot, with no git.
Depends on:  01-format-and-delivery.md, 02-units.md, 03-the-extension.md, 04-the-extension-in-the-sim.md, ../network/02-units.md, ../architecture/decisions.md, ../../decisions/020-plugin-code-runs-only-in-core.md, ../../decisions/021-profiles-and-plugins-apart-from-releases.md
Decides:     Where the profiles live and under what license; how an author gets them and keeps them current; how a submission is made, talked over, approved, and published, and who may approve one; what happens to an author's file when its profile changes while they work; the Discord server's layout, and the bot's posts, cards, updates, and replies there; whom each profile credits, and how they sign it; the submission bot's parts and its three pages; and the known limits and cases.
```

> **Note**
> VS Code opens the walkthrough on install only where its walkthroughs already run, as when the Welcome page has shown, so the docs get the profiles through the Explorer's button in a new window, and the walkthrough stays for someone on a new VS Code ([profiles log](log.md#2026-12-09-vs-code-opens-an-extensions-walkthrough-on-install-only-where-its-walkthroughs-already-run); user, 2026-12-09).

> **Note**
> The bot refuses only a second submission for a file with one waiting, and the extension and CI refuse a new profile whose aircraft a waiting one covers, which the cases below give the bot ([profiles log](log.md#2026-12-07-the-bot-leaves-the-check-that-two-profiles-cover-one-aircraft-to-the-extension-and-ci)).

> **Note**
> From stage 25f's designs, settled on the panel's bench ([profiles log](log.md#2026-12-08-the-panels-changed-files-became-a-tile-that-opens-pages-where-bring-in-replaces-the-dialog-at-submit-on-the-panels-bench); user, 2026-12-08):
> - The Dual Input panel's list is a one-line tile above its islands, saying "Your changes" and the one thing most worth knowing, such as "1 needs you".
>   The tile opens pages in the islands' place: an overview that lists submissions before edits not yet sent, and a page for each file with its status, the one thing in its way (such as a newer live version, a clash, or failed checks), the field where the author writes what they changed, with Submit under it, and its submission's steps.
> - A file whose live version moved on shows "A newer version is live" on its page in place of the field and Submit, with "Bring in Mia's changes", which merges as [when a profile changed while you worked](#when-a-profile-changed-while-you-worked) has it.
>   A notification then says the changes are applied, with any clashes to resolve, and the field and Submit show once the file is ready, so Submit never asks.
> - A file with someone else's submission waiting says so on its page, in place of the field and Submit.
> - Linking stands on a file's page in place of the field, until it's done, and its line on the MIT license is the agreement, so no dialog follows Discord's sign-in.
> - The words of VS Code's own messages are in `src/apps/profile-extension/src/profiles-folder/submit-words.ts`, in place of the dialogs' words below.
> - The notification after "Bring in" and the `conflict` error link the docs page on a profile that changes while you work only from [stage 26](../build/plan.md#26-the-profile-authors-docs), which gives the page its address (user, 2026-12-08).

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
- The branch also holds an `index.html`, which sends a browser that opens the site's root to the docs' [supported aircraft](https://docs.dualinput.app/pilots/supported-aircraft), so there's no second list to keep.
  It's committed there by hand, as `CNAME` is, since a publish never deletes a file it didn't write.
- The files' history moves with them, so every version stays there to restore.
  It also says who wrote each profile ([credit](#credit)), so the commits from before the bot give the user's account, xip, as their author, as the bot's records do for the work from before it (user, 2026-12-06 and 2026-12-16).
- CI there checks each pull request and each push to `main` with the profile builder of Dual Input's newest release, taken from that release's `.vsix`, so it builds what released cores load.
  A profile that needs a field no release reads fails its check until the release that brings the field ships, where [publishing](02-units.md#publishing) lets such a profile merge and holds back only its publish, since the builder of a release that lacks the field refuses it.
  Dual Input's CI keeps its check that a released level's schemas and declarations match its tag, since that check guards the engine, not the profiles.
  The checkout takes `main`'s whole history, since the builder counts who wrote each line and refuses one that holds only the newest commits ([credit](#credit)).
  The check of the files' layout covers `aircraft/` and `modules/` alone, since the bot writes `people.yaml` in a layout of its own.
- On each push to `main`, the bot's of `people.yaml` included, CI publishes as [publishing](02-units.md#publishing) has it, so a new name or signature reaches the index, and publishes each source file too ([where the files come from](#where-the-files-come-from)).
- CI also checks each hour for a Dual Input release newer than the builder it last published with, which `builder.txt` on the `pages` branch names, and publishes again with the new builder when there is one, so the profiles' repository needs no token from Dual Input's (user, 2026-12-06).
  Until 1.0 a release can change how a bundle is written, and a newer core may refuse a bundle an older builder wrote, so without the check a profile nobody edits after a release would keep that bundle until the next merge.
  From 1.0, levels only add, an older bundle stays readable, and the check can go.
- The license is MIT, "Copyright (c) the Dual Input profile authors", which lets anyone use and change what was published, us included, with no way to take it back (user, 2026-12-06).
  It also lets another app use the profiles, which the user accepts, since they work only in Dual Input's format.
- A change to every profile at once, such as a new layout or a field the format drops, is the core team's, made in the repository with git, since a submission is one author's change to a few files.
- A ruleset, "Submission branches, the bot's alone", lets only the Dual Input App create or push `submission/*` branches (user, 2026-12-08).
  A push from anyone else, such as GitHub's "Commit suggestion" or "Update branch", left the card showing its checks running, since CI's result named a commit the bot didn't know, failed "Approve", whose merge names the bot's commit, and was dropped when `main` next moved and the bot rebuilt the branch.
  So a fix to a waiting submission goes in its post, for its submitter to send, and the core team pushes a fix to `main` once it's live.
- A rename of a live profile's or module's file in `main` keeps what the bot holds for it: its post, its followers' role, who may approve changes to it, and its submissions move to the new path, and its summary links the file there (user, 2026-12-08).
  A push's event lists a rename as one file removed and one added, so the bot asks GitHub to compare the push's two commits, which marks renames, and without that its followers would hear the profile was taken out, and the people with merged changes to it couldn't approve changes at the new path.
  A submission waiting on the old path closes, saying where the file went, since its branch changes a file `main` no longer has.
- Dual Input's repository keeps copies of the profiles its tests, the bench, and the tools in the sim read, in `tools/test-profiles/`, which change only when a test needs them, since a test that read the live C172 would fail on a community fix (user, 2026-12-06).
- Dual Input's docs site lists the supported aircraft from the published `index.json`, which it fetches as it builds, and it builds each day as well as on each push, so a newly published profile, with who wrote it, shows within a day (user, 2026-12-06).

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
2. The bot checks that the account is a member of Dual Input's server, and if it isn't, the bot's page says so, links the server's invite, and checks again when the author selects "Continue" (user, 2026-12-07).
3. On the bot's page after Discord's sign-in, the author picks a display name, filled in with their Discord username, so most authors select "Continue" (user, 2026-12-06).
   The page calls it a contributor name (user, 2026-12-07).
4. A new account then makes its signature, filled in with the one its ID rolls, so most authors select "Continue" here too ([signatures](#signatures)) (user, 2026-12-16).
5. The extension shows what linking means, and the author agrees to it:

   > Your profiles join Dual Input's profiles under the MIT license.
   > Everyone can fly them, fix them, and build on them, and that stays true even if you move on.
   > Your display name shows on each profile you contribute to.

   Its words are a draft the user polishes (user, 2026-12-06).
6. The bot gives the extension a token, which VS Code's secret storage keeps.

- Each person is an account in the bot, with an ID of ours that holds their linked Discord account and their display name, so a rename keeps their contributions, as a move to another Discord account does (user, 2026-12-06).
- An author changes their display name with `/profiles name` in Discord, which needs no sign-in, since Discord says who typed it, where a web page would need a sign-in of its own (user, 2026-12-06).
- Display names are unique, ignoring case, so nobody shows as someone else (user, 2026-12-06).
- Each profile credits its contributors by their current display names ([credit](#credit)).
- Nobody needs a GitHub account, since the bot opens every pull request (user, 2026-12-06).
- Each Submit asks Discord whether its author is still in the server, as linking does, and refuses with "Rejoin Dual Input's Discord to submit." when they aren't, so a ban or a kick stops someone submitting with the token they hold, with no `/block` besides (user, 2026-12-08).
- The browser hands the sign-in back through a `vscode://dual-input.dualinput-profiles/` link, which VS Code passes to the extension that registered for it (documented, [`window.registerUriHandler`](https://code.visualstudio.com/api/references/vscode-api#window.registerUriHandler)).
  The link carries a one-time code, which the extension trades for the token, so the token never sits in the browser's history.
- The browser that starts a linking keeps a cookie that ties the linking to it, and every later step of the linking needs that cookie.
  A linking's ID travels in Discord's sign-in address, so without the cookie, someone could start a linking, send its sign-in to someone else, and once they signed in, take the code for their account from the bot's requests (found in the stage's code review, 2026-12-08).
- The extension that starts a linking keeps a nonce, sends it with the one-time code, and trades a code only within the 30 minutes of a linking it started, and the bot trades a code only for the nonce whose hash its linking holds.
  Without it, someone could link their own account, keep the code, and send an author a `vscode://` link that swaps the author's token for theirs, so the author's next Submit would be theirs (found in stage 25f's code review, 2026-12-08).
- A file's page says under Submit which account it sends under, as "Submitting as Mia", with "Switch account", which starts a linking again (user, 2026-12-08).
  The bot gives the display name with the token, and again at each of the extension's checks, so a rename with `/profiles name` shows there.

## Submitting

Four rules carry a submission (user, 2026-12-06):

1. A profile has at most one submission waiting at a time.
2. Only its submitter changes it, and a change after it's approved waits for approval again.
3. Anyone can submit, and a submission goes live once it's approved.
4. When the profile changed while the author worked on it, the extension adds those changes to their file before they submit.

So what goes live is what its submitter sent and an approver saw, with nobody else's version slipped in before the merge.
Someone who wants to change a waiting submission shares their file or their lines in the profile's post, and the submitter takes them in, or withdraws so the other can submit (user, 2026-12-06).

### What Submit does

1. In the Dual Input panel's list, the author selects "Submit" on a changed file.
2. If the profile changed while they worked, the extension offers "Load the changes" first ([when a profile changed while you worked](#when-a-profile-changed-while-you-worked)).
3. If the file already has a submission waiting, the extension says whose, with a link to its card, and sends nothing.
4. The extension asks one thing, what they changed, in a line or a few, which becomes the card's body and the commit's message.
5. The extension sends the file, the hash it started from, and their words to the bot.
6. The bot pushes a branch with one commit, whose author is the submitter, by their display name and their account's ID ([credit](#credit)), and opens the pull request, whose description reads "Submitted by **Mia** on Dual Input's Discord, where it's talked over and approved:" with a link to the card, then quotes their words, so someone who finds the pull request on GitHub sees whose change it is and talks in the post (user, 2026-12-07; the credit, user, 2026-12-08).
   GitHub notifies the account an "@name" in a description names, so the bot puts a zero-width space after each "@" in their words, and a submitter's thanks to "@Kai" on Discord pings no stranger on GitHub.
   It posts a card in the profile's post, or opens the post for a new profile ([a profile's post](#a-profiles-post)).

- A submission changes one file, a profile or a module, so each module gets its own post, card, and approvers, as something built to be shared across aircraft (user, 2026-12-07).
  An author building a profile and the modules it needs sends each as a submission of its own, all at once.
- A profile that imports a module waiting as a submission of its own waits for it: its card says "Waiting for modules" and links their posts, and its checks run once they're live, since until then the builder fails the import (read in `src/engines/profile-engine/src/source.rs`: "There's no module `{name}`, since profiles/{path} doesn't exist") (user, 2026-12-07).
  So whenever a change goes live, the bot rebases each waiting submission onto `main`'s newest commit and runs its checks again.
  No two waiting submissions change one file, so a rebase clashes only after a change from outside the submissions, and that submission goes outdated ([when a profile changed while you worked](#when-a-profile-changed-while-you-worked)).
  A profile can't go live before a module it imports.
- The bot refuses a file whose starting hash isn't its newest version, so a submission never goes in on top of a version its author didn't see, whatever the extension checked.
- Changing a submission is "Submit" again, by its submitter: the bot replaces the branch's one commit with the new version, edits the card in place, posts an update with their words in the post ([the bot's updates](#the-bots-updates)), and quotes the new words in the pull request's description.
- A Submit takes the bot seconds, so from the press until the bot answers, the button shows a spinner and "Submitting…" and stays off, as do the field and "Switch account", and the extension sends no second Submit of the file (user, 2026-12-08).
  With nothing on screen, the user pressed again, and the second press sent the bot a second version.
  "Bring in" shows "Bringing in…" in the same way while it downloads and merges the live version.
- The card's ⋯ holds "Withdraw" for its submitter and "Close" for reviewers and the user ([a submission's card](#a-submissions-card)).
- The card's "Open in VS Code" downloads the submission's newest version into the author's folder, for a submitter on another PC and for a reviewer who wants to fly it before approving.
  Anyone else may edit what it downloads, and "Submit" then tells them that only its submitter can change it, and to share their file in the post.
  Discord shows a `vscode://` link in the bot's message as plain text, even written as a Markdown link, and refuses one on a link button, which takes only `http`, `https`, and `discord` links (measured in Discord, 2026-12-07, [profiles log](log.md#2026-12-07-discord-shows-a-bots-vscode-link-as-plain-text-and-refuses-one-on-a-link-button)), so the button opens a page at the bot's address that hands the browser the `vscode://` link.

### A new profile

- An author starts one in a new file in `aircraft\`, with the new profile snippet ([snippets](03-the-extension.md#snippets)), as the docs show, and the extension adds no command for it (user, 2026-12-06).
- A variant whose path another profile covers is an error on its line as the author types, which names that profile and links it, by the rule `publish` applies to the whole folder ([publishing](02-units.md#publishing)).
  The same error names a waiting submission that covers the path, with a link to its card, from the list of their paths the bot gives the extension, so an author doesn't build a whole profile before learning one waits.
- Two files may cover different aircraft of one package, such as a profile for each Baron, since variants that differ enough may want files of their own (user, 2026-12-06).
- The bot opens the profile's post at its first submission, whose first message is the profile's card, which the bot keeps current, and the submission's card follows it ([a profile's post](#a-profiles-post)).
  A post in Requests that led to the profile gets a link to the new post from whoever posts one, and people move over (user, 2026-12-06).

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
  A close on GitHub ends a waiting submission as a reviewer's "Close" does, with "Closed on GitHub by octocat." as its reason, since its closer has no Discord account the card can name (user, 2026-12-08).
- "Approve" shows to everyone, since a message's buttons look the same to everyone who sees it.
  Pressing it answers with a message only the presser sees: for someone who may approve, "Publish this submission to every pilot?", and for anyone else, who may, such as "Only a reviewer or one of this profile's contributors can approve it." (user, 2026-12-07).
  The card says who may, so few press it for nothing.
- An approval is for one version, so a version the submitter sends after it waits for approval again.

## Going live

1. With an approval, the card says "Approved", and the bot merges the pull request by rebasing, so `main` gets the branch's one commit, with the submitter as its author.
2. CI publishes, and the card says "Live", with a line that pilots get it the next time they start the sim, since the core fetches the index at each start ([fetching](02-units.md#fetching)), and an update in the post pings the profile's followers ([following a profile](#following-a-profile)).
   A publish that queues behind another cancels any still waiting, and publishes `main`'s newest commit, so the bot counts a merge live once a publish of its commit or a later one succeeds.
   A publish that fails leaves the card at "Publishing failed" until one succeeds (user, 2026-12-07).
3. The bot records the merge, which lets the submitter approve later changes to the profile ([approving](#approving)), and at their first merge gives them the Profile developer role, with no message about it (user, 2026-12-07).

- Rebasing keeps `main` a line, one commit for each submission, and the rebase merge keeps the commit's author, the submitter's display name, with the bot as its committer (measured, 2026-12-08, `9454b341` in `dual-input/profiles`, whose committer has been xip since [the history's rewrite](log.md#2026-12-17-every-commit-in-the-profiles-history-became-xips-with-the-same-files-dates-and-messages), [profiles log](log.md#2026-12-08-a-submission-went-from-its-card-to-live-through-the-live-bot-once-the-bots-webhook-secret-matched-the-github-apps)).

## Credit

Everyone who wrote a line of a profile or a module is credited for it, most lines first: under the profile's notes in the EFB app, in the docs' list of supported aircraft, and in its post on Discord (user, 2026-12-16).
The profiles' own history says who wrote what, and each publish counts it into the index:

1. Each commit the bot makes gives its author's account ID as its address, `<account ID>@profiles.dualinput.app`, which no inbox reads, and the display name they had at the time.
2. `publish` walks `main`'s whole history and adds up the lines each person wrote of each file.
3. The index lists each profile's and module's contributors with their lines, and each person once, by their account's ID, with the name they go by and the signature they made ([the index](02-units.md#the-index)).
4. The core, the docs' build, and the bot's posts each read the published index.

- **The bot only takes changes in and writes them to the profiles' repository, and everyone reads the published files** (user, 2026-12-16).
  So nothing that shows a credit asks the bot for one, except the docs' build until the index first names people ([the bot's requests](#the-bots-requests)), and a new place to show it needs no request of its own.
- **A line counts when the file holds more copies of it than it ever has**, with each run of spaces read as one and blank lines left out.
  So a changed line counts as one written, a line that's moved or indented again, or that a revert or a restored file brings back, counts for nobody, and nobody loses a line that someone changes or takes out later (user, 2026-12-16).
- A commit whose message ends with `Credit: none` counts for nobody, for a change the core team makes to every profile at once.
- A commit at any other address, such as one the core team made under their own, still publishes, credits nobody, and fails a check on `main` that names it (user, 2026-12-16).
  The check runs after the push, since a pull request's checkout ends in a merge commit of GitHub's own.
- Nothing someone submits can read as a commit of someone else's: the builder parts the history's commits with a zero byte at the start of a line, which neither a commit's message nor a line of a patch can give it, and the bot takes every control character but line breaks out of a submission's words.
  Without both, words sent with a submission could have renamed another person and given them its lines (found in the code review, 2026-12-16).
- `people.yaml`, in the profiles' repository, holds what people picked since their commits, by their accounts' IDs: a name changed with `/profiles name`, a signature, or both (user, 2026-12-16).
  Everyone else goes by the name on their newest commit, so the file grows only with changes.
  The bot writes it, starting again from `main`'s newest commit when another lands under it, and writes nobody into it before a change of theirs is live, so the public history names only people it credits.
  The repository holds the file from the start, if only its comment, and the bot never makes it, since a new one in place of one GitHub failed to find would drop everyone in it.
  A file that doesn't read holds back no profile: the publish goes on with the names on people's commits, and the check on `main` fails.
- An imported module's contributors are listed on the module alone, so they don't sign the profiles that import it (user, 2026-12-16).
- The index gives each person's lines, which anyone can read, and nothing of ours shows them as numbers (user, 2026-12-16).
- Who may approve a change comes from the bot's records of merged submissions, not from these lines, so someone whose change only took lines out may approve and isn't credited ([approving](#approving)).
- The commits show no avatar, since GitHub draws one only for an email a GitHub account holds, and an account of the bot's own would show its login in place of the submitter's name (user, 2026-12-08).

## Signatures

Everyone credited for a profile signs its notes in the EFB app ([the slip](../interface/decisions.md#the-authors-notes-are-a-handwritten-slip-on-home-before-a-session)), the same way on every profile (user, 2026-12-16).

- A signature is the person's name in one of 8 handwritings, in one thin pen, black or blue, with or without a stroke under it, and its letters' slant, tilt, spacing, and width bent as they like.
  `src/packages/signature/` holds the handwritings and draws every signature, in the app and on the page that makes one.
- A person's account ID rolls their signature until they make one, so everyone signs from their first line and nothing is stored for it.
  A roll keeps to what looks good in each handwriting, and gives no one a handwriting that misreads their name ([interface log](../interface/log.md#2026-12-16-a-reviewer-who-saw-both-kept-51-of-90-new-rolls-of-a-signature-against-23-of-90-old-ones)).
- A person makes theirs right after their contributor name, as they [link Discord](#linking-discord), and changes it with `/profiles signature` in Discord.
  The bot answers that with a link only they see, which works for 30 minutes and needs no sign-in, since Discord says who typed the command.
- A signature a program doesn't know, such as one in a handwriting a later release adds, shows as the one its person's ID rolls.
- Only the EFB app shows signatures: the docs give names as plain text, for clarity and tidiness, and a post on Discord mentions each person (user, 2026-12-16).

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
  Its card says "Outdated" and turns "Approve" off, its submitter's panel line says so, and their next "Submit" loads the changes as above.
  The bot pings nobody about it, so the post doesn't get a message that matters to one person (user, 2026-12-07).
- The docs page "When a profile changes while you work on it" shows both cases, and the dialog and the error link it (user, 2026-12-06).

## Discord

The three forums sit in a Profiles category (user, 2026-12-07):

| Forum | What it holds | Who opens a post |
| --- | --- | --- |
| Requests | A post for each aircraft someone asks for, where research starts | Everyone |
| Aircraft | A post for each profile, which the bot opens at its first submission, holding its card, reports, talk, and each submission's card | The bot |
| Modules | A post for each module, as Aircraft holds each profile's | The bot |

- Modules have a forum of their own, so Aircraft lists aircraft alone when it opens, where a tag on one forum would only filter the list once someone thought to click it ([profiles log](log.md#2026-12-07-modules-get-a-forum-of-their-own-so-the-aircraft-list-holds-only-aircraft)) (user, 2026-12-07).
- In Aircraft and Modules, everyone writes in a post and only the bot opens one, since a post opened by hand would sit outside the bot's records: Create Posts is off for everyone and on for the bot's role (user, 2026-12-07).
- A post belongs to a profile, not an aircraft, and every submission to a profile is a card in its one post, so its reports and its fixes meet in one place (user, 2026-12-06).
- Everyone can write in a profile's post, and a role gates only approving (user, 2026-12-06).
- Roles: "Reviewer", which the user gives, "Profile developer", which the bot gives at a first merge, with a color of its own, and one for each profile's and module's followers, which the bot makes ([following a profile](#following-a-profile)) (user, 2026-12-07).
- Aircraft and Modules each have a forum tag, "Closed", which the user made, and which marks an ended post ([a profile's post](#a-profiles-post)) (user, 2026-12-07).
- The bot shows people as mentions, which ping nobody, except a new card's, which reach its approvers silently, and the updates that ping a profile's followers' role.
  The display name a person picks at linking shows in the EFB app, on the docs site, in commits, and in a pull request's description.
- The bot's commands for everyone go under `/profiles`, so another bot's commands never share their names, and the user's own, `/block` and `/unblock`, are top-level commands Discord shows to the user alone (user, 2026-12-06).
  Discord sets who sees a command for the command as a whole and not for each of its subcommands (unverified, the stage confirms), so the user's commands can't sit under `/profiles`, and the bot checks that it's the user too.
- The user settled every message's words and layout by eye in Dual Input's server, through `node tools/bot.ts preview`, which posts each one with made-up data and edits it as its code changes (user, 2026-12-07).
  The words below are the ones that decided something, and the code holds the rest: `src/bot/src/profiles/` for the cards and updates, and `src/bot/dev/messages.ts` for every message, the replies included.
  They're designed around what Discord allows, as the preview found it ([profiles log](log.md#2026-12-07-what-discords-cards-forums-and-emoji-allow-the-bot-as-its-preview-found)).
- The Dual Input panel opens a card in Discord's app where Windows registers the app for `discord://` links, as `discord://-/channels/<server>/<channel>/<message>`, and in the browser otherwise (user, 2026-12-08).
  That the app opens this form at the message is unverified, and opening a card from the panel with Discord installed settles it.

### A profile's post

1. The post's title is the profile's name and maker, "Cessna 172 Skyhawk · Asobo", since the forum's list shows only the title and the badge, and two makers' aircraft can share a name.
   A module's title is its name and maker too, "GNS 530 · Asobo", since two makers can build the same instrument, and a module of the sim's own systems, such as fuel, whose `maker` is `none`, goes by its name alone ([01-format-and-delivery](01-format-and-delivery.md)'s note of 2026-12-08; user, 2026-12-06 and 2026-12-08).
2. Its first message is the profile's card, which the bot keeps current, so the forum's list reads as a catalog: Discord shows a post's first picture there as its thumbnail, beside its title and its reaction counts.
   The card holds the name, the maker under it, the contributors as the published index credits them ([credit](#credit)), a badge beside them, and "View source", which links the live file on GitHub.
3. Under the card, a line says "React with 🔔 to get pinged when a change goes live." ([following a profile](#following-a-profile)).
4. Submissions' cards, the bot's updates, and people's messages follow.

- The badge is a square drawing of the EFB app's chip for the profile's status, its icon over its label, at the size Discord crops a card's picture to.
  A module's badge says "Module" with a puzzle piece, since a module has no status.
  Its card lists the posts of the profiles that import it, under "Used by", as Discord's own links to them (user, 2026-12-07).
- While nothing of it is live, a faint badge stands in for the status, so the list shows no status for a profile pilots can't fly:
  - while its first submission waits: an hourglass, with "Not live yet. Its first submission is waiting for approval.";
  - once that submission is withdrawn or closed: a crossed circle, with "Never went live. Its first submission was withdrawn." or "…was closed.", and no "View source" or bell, since the submission's branch went with it and nothing will go live;
  - once the core team takes the profile out of the repository, in a commit: the same circle, with "No longer live. It was taken out of the profiles.", its contributors, and "View last version", which links the file as it was before that commit (user, 2026-12-07).
- A post is ended when nothing of it is live and nothing waits: its first submission was withdrawn or closed, or the core team took it out.
  An ended post gets the Closed tag, and the bot closes it, which lists it under "Older Posts" at the end of the forum's list, with its title dimmed (user, 2026-12-07).
  It isn't locked, so a submitter can object to a reviewer's Close in the post itself, since writing in a closed post that isn't locked reopens it (documented, [Threads](https://discord.com/developers/docs/topics/threads)), and Discord closes it again once it's quiet.
  Submitting the profile again reopens the same post, takes the tag off, and puts the card back to "Not live yet", and the new submission's card follows the old one.
- Discord also closes a post after a time with no messages, at most a week (documented, [Thread metadata](https://discord.com/developers/docs/resources/channel#thread-metadata-object)), so each day the bot reopens every live or waiting profile's post that Discord closed, and the open posts are the profiles pilots can fly or that wait (user, 2026-12-07).

### Following a profile

- Anyone follows a profile by reacting to its card with Discord's bell emoji, which the bot adds first, so following is a tap, and which shows each person whether they follow, as a button can't (user, 2026-12-06).
  Discord's own "Follow" would ping them for every message in the post (user, 2026-12-06).
- Each profile and module has a role of its followers, so the update that a change went live mentions one role, not a list of people (user, 2026-12-07).
  The bot hears no reaction as it's made, since it holds no connection to Discord, so when a change goes live, it reads who reacted, gives the role to anyone new, takes it from anyone who took their reaction back, and only then mentions the role.
- A server holds at most 250 roles (unverified, the stage confirms), enough for a long time, and near that limit, the bot deletes the roles of the profiles that have gone longest without a change, which stops their followers' pings (user, 2026-12-07).
- A module going live pings its own followers, not those of the profiles that import it, since pilots follow profiles and needn't know what a module is (user, 2026-12-07).
- The bot takes its own bell off an ended post, and people's bells stay, so they're pinged if it goes live later.

### A submission's card

The card is titled "New submission by @mia", or "New profile by @mia" for the first of a profile or module, and its body is what the submitter wrote.
Under it, a line says where the submission stands, then the buttons: "Approve", "Changes", which opens the pull request's changes, "Open in VS Code", and ⋯.
The post already names the profile, and "Changes" shows what changed, so the card shows neither, nor any time (user, 2026-12-07).

| Where it stands | What the line under it says |
| --- | --- |
| Waiting for modules | Which modules, linked, and who can approve it once they're live |
| Running automated checks | Who can approve it once they pass |
| Automated checks failed | A link to what failed |
| Waiting for approval | Who can approve it, the Reviewer role first |
| Outdated | That its submitter needs to send it again |
| Approved by @reviewer | Publishing… |
| Publishing failed | Who approved it, and that it goes live as soon as a publish succeeds |
| Live | That pilots get it the next time they start the sim |
| Withdrawn by @mia | |
| Closed by @reviewer | Their reason |

- "Approve" stays off until the checks pass, and on a card that's outdated or waiting for modules.
- The bot posts a card with Discord's flag for a silent message, so the approvers it mentions see the mention without a sound or a push (documented, [message flags](https://discord.com/developers/docs/resources/message#message-object-message-flags)).
- A card that's finished keeps only "Changes".
- ⋯ answers with a message only the presser sees, "Other options": "Withdraw" for the submitter, with no confirmation, since "Submit" again undoes it, and "Close" for reviewers and the user, which opens one of Discord's forms asking why, and the card shows the reason (user, 2026-12-07).
  Anyone else gets "No other options available."
  Discord's own ⋯ menu would hold these on the card, but it refused a bot's message as of 2026-12-07.

### The bot's updates

| When | The update | Pings |
| --- | --- | --- |
| A new version | "@mia added changes", with their words | Nobody |
| A submission goes live | "Submission is live. Restart the sim to get it." | The profile's followers' role |
| The profile is taken out | "Profile taken out. Pilots lose it the next time they start the sim." | The profile's followers' role |
| A comment on GitHub | "💬 **octocat** on aircraft/baron.yaml, lines 12–14", the lines as a colored diff, then the comment, or "💬 **octocat** commented on GitHub" for a comment on no lines | Nobody |
| A review on GitHub with words of its own | "💬 **octocat** asked for changes on GitHub", or "commented on GitHub" for any other review, then its words, while its comments on lines come as comments of their own | Nobody |

- Each update is a small card of its own, so it stands apart from what people write in the post (user, 2026-12-07).
- The post gets one only for news everyone following it wants, so a submission going outdated, being closed, or failing to publish shows on its card alone (user, 2026-12-07).
- A comment's update has no link back to GitHub, since the talk happens in the post, and GitHub only adds the lines a comment is on (user, 2026-12-07).

## When someone acts in bad faith

- A troll's waiting submission reaches nobody, so anyone may submit, first-timers included (user, 2026-12-06).
- A change to a live profile needs an approver allowed for it, so a friend who never worked on the profile can't wave one through.
- When someone with rights publishes damage, such as a first submitter who deletes their profiles in anger, the user restores the files with git, in a commit of their own, and `/block` stops that person submitting and approving and closes their waiting submissions (user, 2026-12-06).
  It stops them changing their name and signature too, which every pilot sees (user, 2026-12-16).
  Approval rights come from the bot's records of merged submissions, so removing a role doesn't take them away, and `/block` does.
- No rule acts on a change's size, since one that counted lines would be beaten by commenting the lines out, and the card doesn't show it either, so a deletion shows only in "Changes" (user, 2026-12-07).

## How it works

| Part | Where | What it adds |
| --- | --- | --- |
| The profiles' repository | `dual-input/profiles` | The profiles and modules, `LICENSE`, and CI's check and publish with the newest release's builder, sources included |
| The submission bot | `src/bot/`, a Worker of its own | Discord sign-in, the extension's requests, Discord's interactions, GitHub's webhooks, and the tables below |
| `serve` | `tools/profile-builder` | The variant error from the folder's other profiles and the waiting list, the merge, its three buttons, and `conflict` in a build |
| The extension | `src/apps/profile-extension` | The walkthrough, the Explorer's button, getting and updating the profiles, the panel's list and line, "Submit", signing in, the `vscode://` links, and the dialogs |
| The profile engine | `src/engines/profile-engine` | The `conflict` error |
| Dual Input's repository | | `profiles/` goes, the tests that read profiles keep copies of them in `tools/test-profiles/`, CI's profiles job goes, and the docs site reads the published index, each profile's contributors included |
| The signatures | `src/packages/signature` | The handwritings, the rolls, and the drawing of a signature, for the EFB app and the bot's page ([signatures](#signatures)) |
| The preview | `tools/bot.ts` | Posts every message the bot shows in Dual Input's server and edits it as its code changes, draws the cards' badges, and uploads the bot's own emoji |
| The pages' bench | `src/bot/pages/dev/`, served by `node tools/dev.ts bot` | Shows each state of [the bot's pages](#the-bots-pages), in either palette |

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

### The bot's pages

The bot serves three pages, drawn with React and the kit, as the desktop app's and the extension's pages are, in `src/bot/pages/`, and settled with the user on their bench (user, 2026-12-07).
Each takes the kit's dark or light palette, as the author's system asks.

Picking a name, after Discord's sign-in, shows:

- the Discord account signed in, the name filled in with its username, and where the name shows;
- a name someone else holds, and a name that breaks the rules below;
- joining the server first;
- making a signature, for a new account, as the page below does;
- the hand-back to VS Code;
- a sign-in that was canceled, or that failed on Dual Input's side.

Making a signature, from the link `/profiles signature` answers with, shows:

- the name as it's signed, on the notes' paper and on a light and a dark page, as each change is made;
- the 8 handwritings as swatches, four sliders that go both ways from the handwriting's own shape, the strokes, and the two colors;
- "Surprise me", which rolls another signature in a handwriting other than the one on screen;
- that it's saved, and that pilots see it the next time they start Dual Input;
- a link that's over, and a save that failed on Dual Input's side, which "Try again" takes back to the signature as it was left.

"Open in VS Code" shows:

- the submission it opens, as its post and card name it, with a button for a browser whose prompt was dismissed, and a link to setting up the extension;
- for a page opened after its submission moved on, that it's live, withdrawn, or closed, with "Open on Discord";
- a failure on Dual Input's side.

An outcome shows an icon over its heading: a check for a live submission, and a crossed circle for a withdrawn or closed one or a canceled sign-in, as the bot's cards do, and a warning triangle for a failure on Dual Input's side.
A hand-off to VS Code shows none, since on the bench an icon there pulled the eye from the button to press (user, 2026-12-07).

- A build bundles the pages into a script and a stylesheet before each deploy, as the desktop app's window is built, and the Worker serves them as static files; it answers a page's address with a few lines of HTML that load them and carry that page's data, such as the Discord username to suggest, and React draws the page in the browser (user, 2026-12-07).
  Next.js would draw each page on the server and route it by its file, which pays for a site of many pages that search engines read, and here it would bring an adapter to run on Cloudflare, a build of its own beside the kit's stylesheet, and the bot's API into its routing, for pages that already have their data when the Worker answers.
- The pages keep React, whose 187 KB is most of the pages' 208 KB script, 65 KB gzipped (measured with esbuild, 2026-12-07), since Preact would put a second renderer under a kit that runs only on React 19, and plain HTML would copy the kit's markup by hand, to save under a tenth of a second on pages an author sees at linking and when opening a submission (user, 2026-12-07).
- A display name is 2 to 32 characters once trimmed, of letters and digits in any language, spaces between words, and `. - _ '`, since it's plain text in a credit line and a commit's author, where an emoji or a `<` has no place (user, 2026-12-07).
  The bot compares names in Unicode's NFKC form, ignoring case, so one name typed two ways is taken once.

### The bot's tables

| Table | Holds |
| --- | --- |
| Accounts | Each person's ID of ours, their linked Discord account's ID, their display name and whether they changed it, the signature they made, and whether they're blocked |
| Tokens | The hash of each token an extension holds, and its account, so an author who links a second PC stays signed in on the first |
| Linkings | Each linking under way, from Discord's sign-in to the extension's token: its Discord account, the hash of its browser's cookie, the hash of the extension's nonce, and the hash of the one-time code |
| Signings | The hash of each link `/profiles signature` answered with, and the account whose signature it changes |
| Posts | Each profile's and module's file, its post, its followers' role, the members who hold that role, whether the post ended, and the modules a live profile imports, as `main` names them, which its modules' "Used by" lists |
| Submissions | Each submission's file, submitter, state, branch, pull request, card, and its newest version's starting hash |
| Contributions | Each merged submission's file and submitter, which say who may approve a change and who submitted a file first |

### The bot's requests

| Request | From | Does |
| --- | --- | --- |
| Sign-in and Discord's return | The browser | Discord's sign-in, the check that the account is in the server, the page that picks a display name and makes a signature, and the one-time code for the extension |
| Token | The extension | Trades the one-time code for a token, and gives the account's display name |
| Me | The extension | The display name of the account a token belongs to, at each check, so a rename shows under Submit |
| Waiting | The extension | Each waiting submission's file, the paths its variants cover, its submitter, its card, its stage as the card says it, its pull request, and, for a request with an author's token, whether it's theirs |
| Changes | The extension | Whose submissions went live on a file after the version an author started from, for "Bring in Mia's changes", found from that version's hash, since each submission keeps the newest version it started from |
| Submit | The extension | Opens a submission, or sends a new version of the author's own |
| Version | The extension | A submission's newest file, for "Open in VS Code" |
| Withdraw | The extension or the card | Withdraws the author's own submission |
| Open | The browser | The "Open in VS Code" page: the submission, as its post and card name it, and its `vscode://` link, or that it's live, withdrawn, or closed |
| Signature | The browser | The page `/profiles signature` links, and its Save |
| Contributors | Dual Input's docs site, as it builds, until a release that counts credits has published the index | Whose submissions to each profile and module merged, by display name, most first |
| Interactions | Discord | The card's buttons and the commands |
| Webhooks | GitHub | CI's results, comments and reviews on a pull request, merges and closes, and pushes to `main` |
| The daily check | Cloudflare's cron | Sends a post step for each live profile and module, and for each post that hasn't ended, and a person step for each person who picked a name or a signature ([the bot's steps](#the-bots-steps)) |

- A request from the extension carries its token, and the paths carry the bot's version, as the backend's requests do ([its requests](../network/02-units.md#its-requests)).
- The bot closes a pull request that changes `aircraft/` or `modules/` and comes from neither the bot nor the core team, with a comment that points to the extension, and leaves any other open, such as a fix to the README (user, 2026-12-06).

### The bot's steps

Cloudflare's Workers Free plan lets one run of a Worker make 50 calls to other sites, GitHub and Discord among them, and the 51st fails (measured, 2026-12-08, [profiles log](log.md#2026-12-08-each-run-of-a-queues-consumer-gets-50-calls-of-its-own)).
So a run that would act on each of many posts, submissions, or people sends each one to a Cloudflare Queue as a step, and the bot takes the steps back one a run, each with 50 calls of its own, on the Free plan rather than Workers Paid (user, 2026-12-08).

| Step | Sent by, one for each | Does |
| --- | --- | --- |
| A post | The daily check: live profile or module, and post that hasn't ended | Makes a live file's post if it has none, recording a file from before the bot as the user's submission, opens the post if Discord closed it, and draws a live file's summary again |
| A rebase | A push to `main`: waiting submission | Marks the submission outdated if `main` changed its file, and otherwise moves it onto the new `main`, which runs its checks again |
| A publish | CI's publish: merged submission not live yet | Takes the submission live if the published commit holds its merge, or marks it unpublished if the publish failed |
| A card | A module going live: submission waiting for it | Draws the card again |
| A removal | A push to `main`: profile or module it took out | Says so in the post's summary |
| A rename | A push to `main`: profile or module whose file it renamed | Closes a submission waiting on the old path, moves the post, its followers' role, contributions, and submissions to the new path, and draws the summary from it |
| A ping | A change going live, and a removal | Gives the post's role to up to about 20 people who reacted and takes it from those who took their reaction back, sends itself again while any are left, then mentions the role in the update, and after a removal ends the post ([following a profile](#following-a-profile)) |
| A closing | `/block`: the person's waiting submission | Closes the submission |
| A person | A new name, a saved signature, and a change going live: its person; the daily check: each person who picked either, in case their own step failed | Writes what they picked into `people.yaml`, if a change of theirs is live and the file doesn't say so already ([credit](#credit)) |

- Steps run in no set order, so each reads the submission or post it acts on when it runs, and does nothing if that has moved on, such as a rebase of a submission withdrawn since.
- A step that fails runs again a minute later, up to 3 more times, and then the queue drops it; each failure's error is in the Worker's logs in Cloudflare's dashboard, which `observability` in `src/bot/wrangler.jsonc` keeps.

### The merge

The server merges, after formatting the three versions with `profile-language`'s formatter, and the extension asks for it with an LSP command, as it asks for a build.
A Rust crate whose three-way merge writes conflict markers itself, such as `diffy`, spares us writing one, and the stage picks the crate and confirms its markers.

## Known limits

- Approving doesn't test a profile, so a change that reads well and doesn't sync goes live, until someone flies it and reports it.
- Two people with merged changes to one profile can approve each other's damage, until the user restores it and blocks them.
- A blocked person can come back with another Discord account.
- Letters of two scripts that look alike, such as Cyrillic "а" for Latin "a", let someone pick a display name that looks like a held one, until someone does it and the bot gains a check for mixed scripts (user, 2026-12-07).
- Lines count by file, so moving entries from a profile into a module credits whoever moved them with writing them there, and a file replaced by one at a new path with little of the same text starts its count again.
- A commit that gives a foreign address shows it in the public history for good, since the check that names it runs once it's pushed.
- A profile with no notes shows its contributors nowhere in the EFB app, since they sign the notes (user, 2026-12-16).
- A letter a handwriting doesn't have is drawn in Kalam, the notes' own, and one Kalam lacks too, such as a Cyrillic letter, in the app's font, which its person sees as they make their signature (user, 2026-12-16).
- While Discord or GitHub is down, nobody can submit, and while Cloudflare is, the bot is down too, though published profiles still reach pilots from Pages.
- An author whose extension is older than the newest release builds with an older builder than CI does, until VS Code updates the extension, which it does as soon as a release is out ([known limits](03-the-extension.md#known-limits)).
- An author who knows git still submits through the extension, since the bot closes other pull requests that change profiles.
- Someone who wants to change a waiting submission can't, and shares their change in the post instead, the core team included, since only the bot may push its branch.
- An author with unsent edits to a file the core team renames keeps them at the old path, and moves them to the new file by hand.
- A GitHub comment edited or deleted after it came into the post stays in the post as it first read.
- A post or card that the server's owner deletes by mistake stays gone, and a deleted post stops its file's submissions until the owner removes the bot's record of it, as [the bot's setup](bot-setup.md#a-deleted-post-or-card) says (user, 2026-12-08).
- A profile that needs a new field merges only once the release that brings the field is out, and a release that changes the format before 1.0 needs every profile changed as soon as it's out, a change the core team prepares beforehand.
- A change in Dual Input that breaks a live profile by accident, through something the copies in `tools/test-profiles/` don't use, shows only after the release, and a publish holds every profile back when one fails, so until someone fixes that profile, no profile publishes with the new builder and every submission's check fails, while the old bundles stay published, which the new release's cores may refuse (user, 2026-12-06).
- A submitter learns that their submission went outdated or was closed only from its card and from the Dual Input panel, since the bot pings nobody about either (user, 2026-12-07).
- A publish that fails shows only on its card, since GitHub tells only whoever started a run, which is the bot (unverified, from GitHub's notification settings), and the user accepts that until a failure goes unnoticed (user, 2026-12-07).
- A profile's followers hear nothing when a module it imports changes, since the module's update pings the module's followers alone (user, 2026-12-07).
- An author who builds a profile with new modules waits for each module's approval before the profile can be approved.
- Discord's link to a post cuts its title at about 30 characters, so a module's "Used by" can show a long profile's title cut.
- An emoji or a picture keeps its colors in both of Discord's themes, so the bot's icons are mid-tones that read on both, and are dimmer in the dark theme than its text (measured in Discord, 2026-12-07, [profiles log](log.md#2026-12-07-discords-light-theme-lost-the-bots-icons-drawn-for-its-dark-one-and-mid-tones-read-in-both)).
  The badge tiles are opaque and flat, so they show as dark chips in the light theme, and on a dark theme's gray their fill alone tells them from the post around them (user, 2026-12-07).
- The Free plan's queues take 10,000 operations a day, and a step takes 3 (documented, [Queues pricing](https://developers.cloudflare.com/queues/platform/pricing/) and [Queues on the Free plan](https://developers.cloudflare.com/changelog/post/2026-02-04-queues-free-plan/)), so past about 3,000 profiles and modules the daily check's steps alone run out a day's operations, and the rest wait for the next day.
- A GitHub or Discord error partway through a webhook's work, or through a step after it moved its submission on, leaves the rest of that work undone, such as a card that keeps showing its checks running, since GitHub doesn't send a webhook again once the bot answered it, and the step's retry finds its submission moved on and does nothing (found in the stage's code review; user, 2026-12-08).
- Someone who reacts with the bell sees only their reaction until the profile's next change goes live, when the bot gives them the role and pings it, since Discord sends reactions only over its Gateway, a connection a Worker can't hold ([Gateway events](https://docs.discord.com/developers/events/gateway-events)), so the bot can't see a reaction when it's added.
  The user tried it and unclicked the bell for want of a role, and kept the bell over a Follow button, which would answer at once but show no count in the forum's list (user, 2026-12-08).
- A ping step reads everyone who reacted, 100 to a call, each time it runs, out of the 20 calls it plans for reading and changing roles (`PING_CALLS` in `src/bot/src/followers.ts`), so past about 2,000 followers each step changes one person's role, and near 5,000 its reads alone pass the run's 50 calls and the ping never finishes.
  The 20 leave room for Discord answering that a call came too soon, each of which takes another call, and how soon it answers so for role changes is unmeasured.
- "Bring in" clashes changes to two neighboring entries, the last line of one and the first of the next, since the merge counts changes on neighboring lines as one clash, as git's does, and the format puts no blank line between entries ([profiles log](log.md#2026-12-08-the-merge-clashes-changes-on-neighboring-lines-as-gits-does-so-two-entries-next-to-each-other-can-clash)).
- GitHub turns off a public repository's scheduled workflow after 60 days with no activity in the repository (documented, [Disabling and enabling a workflow](https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-workflow-runs/disabling-and-enabling-a-workflow)), so a release after 60 quiet days isn't published with until someone turns the hourly check back on or pushes a change.

## Cases

- The bot's own tests, against a local D1 and stand-ins for Discord's and GitHub's APIs:
  - a new profile's submission opens a post with the profile's card, the submission's card, a branch, and a pull request;
  - a second submission for a waiting file, and a new profile whose paths a waiting one covers, are refused;
  - a version whose starting hash isn't the newest is refused;
  - a profile that imports a waiting module waits for it, and its checks run once the module is live;
  - a change going live moves the other waiting submissions onto it, and one the core team's change touched goes outdated;
  - each row of the approval table holds, and a presser who may not approve gets the message only they see;
  - a version sent after an approval waits for approval again;
  - a merge marks the card Live after CI's publish and records the contribution, a failed publish marks it so until one succeeds, and a first merge gives the role;
  - going live, with more people reacting with the bell than one ping step can give the role to, one of whom left the server, gives it to each of the rest, takes it from those who took theirs back, and mentions the role once;
  - a linking carried on from another browser than the one that started it shows the error and gives no code;
  - a module's "Used by" lists a profile from before the bot that imports it;
  - a first submission withdrawn or closed closes its post with the Closed tag, and submitting again reopens it;
  - the daily check reopens a live profile's post that Discord closed;
  - a display name another account holds, in any case, is refused at linking and by `/profiles name`;
  - a new account makes its signature after its name, and one that linked before skips both;
  - `/profiles signature`'s link opens the signature its person has, saves another for 30 minutes, and is over after that;
  - a new name and a signature reach `people.yaml` once their person's first change is live, and not before, and one that another commit lands under keeps both and writes what its person picked last;
  - the daily check writes a pick whose own step failed;
  - a submission's words reach its commit with no control character but a line break;
  - a post credits whoever the published index does, most lines first, and whoever submitted the file while the index credits nobody;
  - a push of `people.yaml` alone leaves the waiting submissions as they are, and one that rewrote `main`'s history tells followers nothing;
  - "Withdraw" ends a submission, and "Close" ends one with its reason on its card;
  - a pull request merged on GitHub counts as approved, and one closed there ends its submission as "Close" does;
  - `/block` stops submitting, approving, and changing a name or a signature, and closes the blocked person's submissions;
  - a pull request from outside that changes a profile is closed, and one that changes none isn't;
  - a GitHub comment comes into the post with its lines, and a review's own words come in, while a review with none brings nothing;
  - a live profile renamed on GitHub keeps its post, followers, and contributors, and a submission waiting on its old path closes saying where it went;
  - someone no longer in the server can't submit with the token they hold.
- The builder's own tests, on small repositories: a moved line, a line indented again, a revert, a renamed file, and `Credit: none` count for nobody, a foreign address is named and credits nobody, words and lines made to look like a commit stay their author's, a `people.yaml` that doesn't read leaves everyone credited, and a checkout without its history, or one Git can't read, is refused.
- `serve`'s and the extension's own tests:
  - the merge's three cases, with the versions formatted first;
  - `conflict` and the three buttons;
  - the variant error from a profile in the folder, and from the waiting list;
  - staying current: an unchanged file moves, a changed one stays and the panel's line shows, a new profile appears, and a removed one goes.
- By hand, in Dual Input's own Discord server and `dual-input/profiles` before profile developers join, since neither has users yet (user, 2026-12-06): an author with no folder gets the profiles, links Discord, and submits a fix, a reviewer approves it on their phone, and it goes live; a second author's file loads it; and a clash shows both versions and the three buttons.

## What this changes elsewhere

- [01-format-and-delivery](01-format-and-delivery.md#the-repository) gains a note on its repository: the profiles' own repository, the bot's merges in place of the core team's review of every pull request, and the extension in place of a sparse clone or GitHub's editor.
  It gains one on modules too: each holds `maker` and `name`, which title its post.
- [02-units](02-units.md#publishing) gains a note on publishing: CI in the profiles' repository with the newest release's builder, so a profile that needs a field no release reads no longer merges and waits, the `pages` branch it takes over, and the sources.
- [03-the-extension](03-the-extension.md#installing-it) gains a note: installing it ends with getting the profiles, not opening a checkout, and its new parts.
- The code map's [profiles in this repository](../architecture/02-code-map.md#profiles-in-this-repository) and the architecture's tentative decision that one repository holds the profiles change, since the profiles leave, and the code map gains `src/bot/`, beside `src/backend/`.
- The idea of a [profile registry](../product/ideas.md#profile-registry) becomes this design, and the product plan's Later pick moves into the build.
- The build plan gains the stages that build this; stage 26's page on sending a pull request becomes pages on getting the profiles, submitting, and a profile that changes while you work, and stage 27's license narrows to Dual Input's code.
