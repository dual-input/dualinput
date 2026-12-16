---
name: release-notes
description: Writes a release's notes, for pilots and profile authors, from every commit since the last release. Use when a release needs its notes drafted or redrafted, for example "/release-notes 0.4.0..main".
argument-hint: <last release's tag>..<commit>
---

# Write a release's notes

Release notes tell the people who use Dual Input what changed for them.
They're read in a hurry, by someone deciding whether any of it concerns them.
So each reader should find what matters to them in seconds, and no line should be there that nobody needed.

## Who reads them

- **Pilots** fly MSFS 2024 with a crew.
  They know the sim well, and nothing about our code.
  They want to know what they can do that they couldn't, and whether the thing that went wrong on their last flight is fixed.
- **Profile authors** write profiles in VS Code with our extension.
  They want the same, and they also need to know when a profile they've written has to change.

Nobody else reads them, so a change neither of them would notice has no note: a refactor, a test, our record, or a server's internals.

## What earns a line

A line earns its place when its reader would do something differently for having read it, or is glad that something stopped going wrong.
A change that's true and visible but that nobody would miss hearing about, such as a tidier label or a wider text field, stays out, however much work it took.
Each one left in makes the lines that matter harder to find.

Aircraft profiles and the modules they import have their own repository and reach pilots without a release, so a new or changed one has no note here, even in a release from before they moved (user, 2026-12-15).
A change to what any profile can do, such as a new function, is a change in Dual Input, and has one.

## What a note does

**Every note says what changed in Dual Input**, because that's what its reader came to find out.
So write about Dual Input, or the part of it that changed, not about what the reader has to do.
Write "`only:` is now `variants:`", not "Rename `only:` to `variants:` in your profiles", which leaves them to work out what we changed.
How to use something new can follow, once the reader knows what it is.
A big change's bold opening can also name what the reader can do now, as "Get and submit profiles from VS Code" does below.

**A big change** opens with the change in bold, as one short sentence with no reason or example hung on it, then says what it was like before or how to start, whichever the reader needs, and links to the docs page if there is one.
It's a few short sentences, and most releases have one or two in all, not counting what the reader has to act on.
When the release brings something whole that nobody had before, such as an extension, one note covers it, and only the few parts worth trying on their own get a line.
Its other parts aren't changes, since no reader had an earlier version of them.

**A small change** is one line that says what it does for the reader, with a second sentence only for a warning, or for how it was before if they need that, and a link only where a docs page shows how to use it.

**A fix** is one line that starts with "Fixed", and names the moment it happened and what went wrong.
Someone who hit the problem should recognize it, and someone who didn't should be able to skip it.
The cause stays out, since it's news only to us.
A problem we found by reading the code or in a review, with no sign that anyone met it, has no note, and goes on [the user's list](#handing-it-back).

**A change the reader has to act on**, such as a field renamed in every profile, goes first in its section, in bold, and says what happens to a profile that isn't updated: "Profiles that still use the old names won't load."
What to do is usually plain from that, and needs a sentence only when it isn't.
If a profile would go on loading but do something else, say that on its own, since nothing else will tell its author.

Each note holds one change.
A second one tacked onto the end gets missed, so it takes a line of its own or stays out.
Two that the reader takes in as one, such as two fields renamed the same way, can share a note.

A name from a profile, such as a new function, means nothing yet to the person reading about it, so say in the same sentence what it lets them do.

Pilots come first, then profile authors, each under a heading, and a section with nothing in it goes.
In each section what the reader has to act on comes first, then the biggest change, then the small ones, then the fixes.
Order the fixes by how much the problem spoiled a flight, so a session that got stuck comes before an icon that went blank, and the rest by how many people would meet them.

## The one to match

The user approved these for 0.4.0.
They came from 81 commits.

```markdown
## Pilots

**Join puts you exactly where the pilot flying is.** Before, you could start on a runway with your engines running while they were parked at a stand, then watch your aircraft slide over to them.

- Fixed being unable to walk around the aircraft during preflight.
- Fixed a crew member on a walkaround sliding along with the aircraft as you took off.
- Fixed your figure standing in front of your camera after a walkaround in some aircraft.

## Profile authors

**Get and submit profiles from VS Code.** Click **Get Dual Input's profiles** in an empty window to download them all. Change one, then click **Submit** in the Dual Input panel, and it goes live once it's approved. You need a Discord account, but not Git or GitHub. [How to submit](https://docs.dualinput.app/profile-authors/submit-your-profile)

- `exclude` leaves out entries from a module you import, so you can drop them or write your own.
- Fixed checking off a test note also checking off another with the same words.
```

The newest releases' notes show what the user changes in a draft, since they edit each one before it goes out.
If your prompt doesn't hold them, read them with `gh release view <version>`, from 0.2.0 on.

## What went wrong before

These come from earlier drafts of the notes for 0.3.0 to 0.5.0.

- **The notes gave orders instead of news.**
  In one draft, nine of the notes for profile authors opened with a command, such as "Cover many presets with one variant by putting a `*` in its path" and "Hold a button down for a moment before releasing it, by putting `wait()` between the two writes".
  "A variant's path can now hold a `*`, so one variant covers many presets" says what changed, and the reader sees what to do with it.
- **The headline was missing.**
  57 of the 81 commits built getting and submitting profiles, and the draft gave them one bullet near the end.
  Look at what the whole release was about before writing any line of it.
- **A bold opening carried its whole note.**
  "A profile or module can list what pilots do before the flight in `checklist:`, such as setting a display's page" has to be read to its end to learn what's new.
  "Profiles and modules can have a preflight checklist" says it, and the next sentence has room for the rest.
- **A fix didn't say when it happened.**
  "Crew members no longer slide along with the aircraft or show up in the wrong place" blurs two problems, and a reader can't tell whether either was theirs.
- **A fix read like a feature.**
  "You can walk around during preflight" hides that pilots were stuck.
- **A change had no before.**
  "Joining puts you exactly where the pilot flying is" leaves the reader wondering where it put them until then.
- **A note gave the exact rule instead of what the reader meets.**
  "Back in the aircraft from a walkaround, with a profile that gives no seats, your figure is a head at your camera rather than a figure standing in front of you or off the wing" is correct, and takes three readings.
  "In some aircraft" is enough when the reader can't tell, or doesn't care, which ones.
- **A note was shorter but no quicker to read.**
  Cutting words from a hard sentence leaves a vague one, so start again from what the reader met.

## Traps in the commits

- A release commit, `chore(release): <version>`, changes nothing but the version, and an old one's body holds notes a script joined, so skip it.
- Some commits from before 2026-12-15 end in `Release-Note:` lines, each written with one commit in view, which is how the notes went wrong, so ignore them.
- A commit describes its own change, and a later commit can rename it, fix it, or take it out.
  Write what's true at the end of the release, and leave out a fix for a problem the same release brought in, since no reader ever had it.
- A commit can say something is unverified that was checked later.
  Look in the later commits and in the area's log in `record/areas/` before you doubt it or leave it out.
- A commit's title names the part of the code, and its body usually says what the user met.
  When the body doesn't, read the code.
- A feature's body can hold a fix its title doesn't mention, so read the bodies, not the titles alone.
- A `!` in a commit's title, or a `BREAKING CHANGE:` line in its body, marks a break, and the body says what breaks.
  If no earlier release had the thing that breaks, or gave a reader a way to make one, write no note, and put the break on the user's list.

## The words

Write as [docs-writing.md](../../rules/docs-writing.md#what-we-like) likes a page written: as a person would say it aloud, with no idioms, and each label in bold, spelled as the app shows it.
The docs pages have the words our readers know for each thing, and `docs/screenshots/` the labels.
Three of writing.md's rules don't hold here:

- "Before", "now", and "no longer" are fine, because notes are about what changed.
- Each note stays on one line, however many sentences it has, because GitHub shows a line break in a description as one.
- "In some aircraft" is fine where the reader can't tell, or doesn't care, which ones.

Say "click", not "select", unless the reader chooses from a list or a menu.
"You" is the one person reading, and the whole crew is "everyone": "everyone had to tune their own radios", not "each of you had to tune the radios yourself", which talks to a group that isn't there.

## Adding to notes already written

A release's notes are drafted once, then added to as more commits reach `main`, and the user edits them in between.
So treat every word already there as the user's:

- Add what the new commits change, each note in its place by the order above.
  When they change nothing a reader would notice, hand the notes back as they are.
- Change or take out a line only when a new commit makes it wrong, and tell the user which and why.
- Don't bring back something the notes leave out from the earlier commits, since the user may have cut it.

## Handing it back

Read each line as a pilot or a profile author who has seen nothing else, and rewrite any you'd have to read twice.
Then give two things:

1. **The notes,** in Markdown, with no title and no opening line, or nothing when nothing changed that either reader would notice.
   They're published as you hand them back, so what you'd say about them goes in the user's list: a draft for 0.5.0 came back as remarks on the notes, with no notes.
2. **The user's list,** for the user alone, a line each, with why in a few words:
   - each change you left out that someone could miss, each fix with no sign anyone met the problem, and each break nobody could have met
   - anything you couldn't confirm
   - each line already written that you changed

   Leave the tests, the docs, and the refactors off it.
