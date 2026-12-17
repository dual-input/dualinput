# 070: Our own bot checks our services, and shows their status on Discord and the web

A bot of our own checks each service every 3 minutes, shows what works in one message on Dual Input's Discord and at `status.dualinput.app`, and DMs the user when something breaks.
It's a program of its own, in the public repository `dual-input/status-bot`, under the MIT license.
Decided by the user on 2026-12-17.

## Context

Dual Input was about to go to its first users, the profile developers, and nobody outside could see whether a service was down, while the user heard of a failure only by meeting it.
The user set the limits: it has to be free, since Dual Input is a hobby project; it has to reach them when something breaks; and on Discord, it shows the status and never posts news of it.

What a pilot or an author loses when each service is down:

| Service | Runs on | What stops |
| --- | --- | --- |
| The backend | Cloudflare | Nobody can host or join, and running sessions go on ([02-units](../areas/network/02-units.md#the-backend)) |
| The relay | DigitalOcean | Nobody can join, since a core dials its crew through the relays, and crews connected through it are cut off ([02-units](../areas/network/02-units.md#its-commands)) |
| The profiles' site | GitHub Pages | No new or changed profile reaches anyone, and each core uses its cache |
| Dual Input's releases | GitHub | Nobody can install or update Dual Input |
| The docs | Cloudflare | Nobody can read them |
| The submission bot | Cloudflare | Nobody can submit or approve a profile |

Before this, only the core checked any of them, for its own pilot: it asks the backend and the relays every 60s ([what the pilot sees](../areas/network/02-units.md#what-the-pilot-sees-and-settings)).

## Options

1. **A hosted status service**, such as Better Stack, Instatus, HetrixTools, or UptimeRobot, on its free plan.
   It would notice Cloudflare being down, where our own services and Discord are too, and brings a web page.
   Our bot would still have to copy its page into Discord for a message of our own.
2. **A checker on a server of ours**, such as Gatus.
   It costs about what the relay's server does, $4 a month, and is one more server to keep running.
3. **GitHub Actions on a schedule.**
   It's free, but it starts too rarely: the hourly job in `dual-input/profiles` started 20 times in its first 11 days, of about 255 due (read from GitHub's list of its runs, 2026-12-17).
4. **A bot of ours on Cloudflare Workers.**
   It's free, and says nothing while Cloudflare is down.

## Decision

Option 4.
Cloudflare is rarely down, and while it is, there's nothing we could do about it (user, 2026-12-17).

- **It's apart from the submission bot**, since it checks that bot, and one broken deploy of a shared program would stop both with nobody told.
- **It has a Discord account of its own**, so it can DM the user, where a channel's webhook could only post in a channel (user, 2026-12-17).
- **On Discord it shows check marks alone**, since a graph makes sense to developers and not to most pilots, and its web page adds each service's last 90 days and its uptime, for someone who came to look (user, 2026-12-17).
- **The bot serves the page itself**, since what it last found is all the page needs, so the page goes down with Cloudflare as the bot does.
- **Its words state what isn't possible**, as in "Joining is currently not possible", never "you can't join", since most people who read them weren't about to (user, 2026-12-17).
- **It's in its own repository**, built for what we need and published as it is, with no support, as `coherent-checks` is (user, 2026-12-17).

## What it commits us to

- The bot's README holds its setup and what it can't notice, and its `config.ts` holds what it checks and the words Discord shows.
- The backend answers `GET /v1/health` from its database, and a change to that request, or to the submission bot's `GET /v1/waiting`, changes the bot's `config.ts` too.
- A new service of ours, or one that moves, gets a line in `config.ts`.
- It takes one of the 5 Cron Triggers the Workers Free plan allows our account, beside the backend's and the submission bot's.
- The app doesn't point to the page, and an app screen that says our servers are out of reach could.
- It takes GitHub's "too many requests" as no news, since GitHub answers so to a Worker, whose addresses are shared, while downloads work (measured, 2026-12-17), so an outage of GitHub's that answers that way would go unseen.
