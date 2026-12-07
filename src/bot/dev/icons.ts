// The bot's own emoji: icons from Lucide, the apps' icon set, or drawn here. `node tools/bot.ts
// preview` draws each one and uploads it to the Discord app, which shows it wherever its messages
// are, and writes their IDs into src/bot/src/emojis.ts, which the Worker reads.
//
// An emoji keeps its colors in both of Discord's themes, so a color chosen for the dark theme
// can vanish on the light one's white: the dark theme's text color measured 1.35:1 there. Each
// color here is a mid-tone that keeps about 3:1 or more against both the light theme's white card
// and the dark theme's card, #393a41 and darker (record/areas/profiles/log.md, 2026-12-07).

/** One gray for every icon that isn't a status color: beside a word, on the More button, and for a state that waits or has ended. */
const GRAY = "#8b8b93"

/**
 * Three dots, one over the next, for the More button: each about 2.3px across and 4.7px from
 * the next at a button icon's 16px, so they weigh what the 1.3px lines of Discord's own link
 * icon beside them do.
 */
const DOTS = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${GRAY}">
<circle cx="12" cy="5" r="1.75"/><circle cx="12" cy="12" r="1.75"/><circle cx="12" cy="19" r="1.75"/></svg>`

/**
 * A Lucide icon, drawn in its color, filled with it too when `filled`, and turning when `spins`,
 * for a state still in progress; or a drawing of our own. Each keeps a margin from the text
 * beside it, except one for a button it's alone in, drawn at Discord's own button icons' size.
 */
export type Icon = ({ icon: string; color: string; filled?: boolean; spins?: boolean } | { svg: string }) & { button?: boolean }

/** The More button's, the updates', then one for each state a submission's card shows. */
export const ICONS = {
  more: { svg: DOTS, button: true },
  added: { icon: "Plus", color: GRAY },
  comment: { icon: "MessageSquare", color: GRAY },
  working: { icon: "LoaderCircle", color: GRAY, spins: true },
  waiting: { icon: "Hourglass", color: GRAY },
  // An amber, since its submitter has to act.
  stale: { icon: "CircleAlert", color: "#c98a12" },
  failed: { icon: "X", color: "#e5534b" },
  live: { icon: "Check", color: "#28a05a" },
  ended: { icon: "CircleX", color: GRAY },
} as const satisfies Record<string, Icon>
