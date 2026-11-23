# Flying together: what each pass did

The five Flying together pages went through a writer, a cutter, and a checker each, from [the briefs](2026-11-23-flying-together-brief.md), and then replaced the batch's drafts in `docs/pilots/` (0e10acb2).
Each pass is its own commit, so `git log -p -- record/areas/docs/results/2026-11-23-flying-together/<page>.mdx` shows the writer's draft, the cut, and the check in turn.
The user hasn't read them yet; the count of fixes per page that reading needs, against about 13 on Getting started, is the test ([log](../log.md#2026-11-23-two-thirds-of-the-users-fixes-to-getting-started-could-move-ahead-of-the-users-reading)).

| Page | Batch's draft | Written | Cut | Checked | Checker's fixes |
| --- | --- | --- | --- | --- | --- |
| Handing over control | 993 | 883 | 681 | 688 | 2 |
| What syncs | 1,144 | 800 | 718 | 725 | 2 |
| Crewmate figures | 910 | 771 | 540 | 543 | 4 |
| Sharing AI traffic | 1,004 | 836 | 643 | 643 | 0 |
| Sharing ATC audio | 721 | 674 | 604 | 604 | 0 |

Words, front matter included.

- The writers came in 10% to 30% under the batch's drafts, and the cutters took 10% to 30% more, mostly what the app's own button, cards, tabs, and display messages already say.
  Each cutter listed its cuts and the sentences it nearly cut and kept.
- One cutter misread a color: it cut Sharing AI traffic's green plane in the header as gray, from the crew row's chip; the header's plane is green (`PhaseIcon` in `phase.tsx`), and the cut stood, since the plane is the tab's own icon.
- The checkers' 8 fixes each name the code that shows them: a key typed into a text box takes control only on Press, the Xbox controller limit was measured over USB, "Couldn't sync" has a second wording for several controls, a floating head shows hands, a gray figure slumps wherever it is, the Figures tab's note covers only your own PC, and Your figure is a group of two switches.
- "Couldn't sync"'s second wording is the fourth trap the guide gained the same day, described from part of the code, so the guide's line didn't stop it and the checker caught it.
- What syncs' checker reworded a reason the outline settled: the pilot tells the profile's author after "Couldn't sync" "since the profile may need a fix even when the control matches", where the outline has "since it can be a false alarm" (user, 2026-11-22). A failed entry stops syncing for the rest of the load even once the control matches (`stop` in `src/engines/sync-engine/src/state.rs`). The user hasn't ruled on it.
- What syncs' checker also put back one of the cut's sentences, the second wording, because leaving it out made the page wrong about the card.
- Sharing ATC audio's writer saw a few lines of the batch's draft through the site's built copies in `src/docs-site/out` and `.next` while searching `src/`; the later agents' briefs skipped those folders, and a writer's brief should say so too.
- The writers' reports of record and code disagreeing went to a session of their own, which added notes to the design docs and pushed them to main.
  Two mismatches inside the app became issues: [#17](https://github.com/dual-input/dualinput/issues/17), a figure in no seat, and [#18](https://github.com/dual-input/dualinput/issues/18), the ATC capture's dot.
