# Writing

Write for someone capable who wasn't here.
How you do that is up to you.
This page holds only what you couldn't know.

## Who reads it

| What you write | Who reads it |
| --- | --- |
| The docs, in `docs/` | Pilots, people who write aircraft profiles, and developers |
| The project memory | Developers and AI agents, in the middle of a task. Other people follow along too, technical or not: some are new to Dual Input, and some fly with it and look in to see how it's coming along |
| A comment in code | Whoever changes that code next, who hasn't read the memory |
| A commit message | Developers, and whoever writes the release notes, which come from the commits alone |

## Our words

- The product is **Dual Input**. Where a space can't go, it's `dualinput` in lowercase names, `DUALINPUT` in names the sim shares, and `DualInput` in types and Windows folders. GitHub's organization is `dual-input`.
- The people in a shared flight are a crew, and each is a **crew member**, never a crewmate. The one flying is the **pilot flying**.
- Our **users** are pilots, and the people who write aircraft profiles.
- FS Copilot is another developer's app. What we worked on was our fork of it.
- Dual Input was called Crosscheck until 2026-10-19, and `experiments/` keeps that name where it records what ran.
- We write American English.

## How we know something

A wrong claim about the sim or an aircraft fails in a flight weeks later, far from the sentence that made it.
So say how we know each one:

- **Measured:** the sim's version, the day, the aircraft, and where the results are.
- **Read in files:** the package, its version, and the file.
- **Documented:** a link to the page.
- **Unverified:** what would settle it.

## What stays out

Everything here is public, and so is its whole history.

- Nobody's name, account, or email address, no PC's name, and no path to a home folder, in files, pictures, or commit messages.
- Nothing from our private record.

## Commit messages

`type(scope): summary`, where the scope is the area, such as `sync`. The next version is read from the types since the last release:

| Type | For | Raises |
| --- | --- | --- |
| `feat` | Something users couldn't do, and now can | The minor version |
| `fix`, `perf` | Something that went wrong, or is faster now | The patch |
| `refactor`, `test`, `docs`, `build`, `ci`, `chore` | Everything else | Nothing |

- A `!` after the scope marks a change that an older release, a profile, or a plugin can't take.
- When users would notice the change, the body says what they met before. The release notes can't say it otherwise.
- `chore(release): <version>` belongs to the release's own pull request.
