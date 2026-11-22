# The pilots' batch: the brief every writer shared

Each writer's prompt named its page, its file, and its entry in [the pilots' outline](../pilots-outline.md), with a note for a page whose list the site generates, and then pointed it at this text.

## Read first

- .claude/rules/docs-writing.md, the docs' writing guide, and .claude/rules/writing.md, which it overrides where they differ.
- docs/glossary.yaml for `<Term>`, docs/ui.yaml for `<Ui>`, and docs/screenshots/README.md with the scenes beside it, for `<Shot>`.
- Where to look: record/areas/docs/results/2026-11-22-inventory-pilots.md lists what pilots meet in the apps and the record, with the code and documents behind each thing; your entry's map gives the items around your page. It lists every string the app shows and every number its sources hold. The app already shows its strings to the pilot, and most of the inventory isn't for your page: use it as a map of where to look, check what you keep against the code, and follow the code where the record differs. Don't read anything else in record/areas/docs/results/.

## The pilots' pages

They're being written alongside yours. A subject belongs to the page that owns it: where yours touches one, say what your reader needs in a line and link there, by its path.

- /pilots, What you need: what both pilots need to fly together.
- /pilots/supported-aircraft: which aircraft Dual Input supports, their badges, and what still works without a profile.
- /pilots/install-dual-input: installing, the welcome window, adding the firewall rule, and finding Dual Input in the sim's EFB.
- /pilots/start-a-flight-together: hosting, sending the invite code, joining, and getting into the pilot flying's flight.
- /pilots/preflight: why the aircraft is held still before the flight starts, Ready, Go without, and the differences between the pilots' setups.
- /pilots/handing-over-control: taking control with the button or a key, binding the key, what happens at a handover, control passing when the pilot flying leaves, and taking control while the connection is down.
- /pilots/what-syncs: what syncs and what doesn't, displays and their locks, pause, sim rate, time, weather, and "Couldn't sync".
- /pilots/crewmate-figures: figures, seats, hands, and the Figures tab.
- /pilots/sharing-ai-traffic: sharing traffic, what the receiving pilot sets up, and the counts that say something's missing.
- /pilots/sharing-atc-audio: sharing ATC, the ATC app, the volume, and the output device.
- /pilots/catching-up: how Dual Input gets a cockpit back in step after a dropped connection, a crash, or a late join.
- /pilots/direct-versus-relay-connections: what Direct and Relay mean, why a connection is relayed and the header's Fix for the firewall, and where our relays are.
- /pilots/what-dual-input-runs-on-your-pc: the tray app, Start with Windows and quitting, the Dual Input service, the Windows helper, our package in the Community folder and add-ons that replace `VCockpit.js`, and what Dual Input keeps on disk.
- /pilots/update-or-remove-dual-input: updates, why both pilots need the same version, uninstalling, and repairing.
- /pilots/fix-a-problem: problems that show no banner message, and the header's warnings.
- /pilots/notifications: the banner's messages that need explaining, and what to do about each.
- /pilots/send-a-bug-report: the recordings, sending a run's `log.txt`, and our Discord.
- /pilots/known-limits: Dual Input's limits, a line each, with a link to the page that explains it.

## Rules

- Write only that one file, and don't read the other files in docs/pilots/, which other writers are working on.
- Don't edit docs/glossary.yaml or docs/ui.yaml: if the page needs an entry either lacks, use the component anyway and give the entry in your report.
- Don't run the dev server or the site's build, don't commit, and don't start subagents. prose-lint runs on each edit by itself; fix what it reports, apart from links to pages not yet written.
- Never read `../dualinput-private` or anything from decompiled code.
- Search with Grep and Glob. Never run `find /` in Git Bash, which crashes this machine.

When you're done, report in under 150 words: the file's path; each glossary or ui.yaml entry the page needs; anything the sources didn't settle; and any place the record and the code disagree.
