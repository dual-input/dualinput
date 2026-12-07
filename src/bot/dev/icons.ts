// The bot's own emoji: icons from Lucide, the apps' icon set, or drawn here, in the colors of
// the apps' dark palette, src/packages/ui/palette/palette.ts's `colors`, and Discord's text,
// since Discord's dark theme is the one most of its users run. `node tools/bot.ts preview`
// draws each one and uploads it to the Discord app, which shows it wherever its messages are,
// and writes their IDs into src/bot/src/emojis.ts, which the Worker reads.

/** Discord's dark theme's text, which an icon beside a word matches. */
const TEXT = "#dbdee1"

/** The palette's muted text, for a state that waits on something or has ended. */
const MUTED = "#a1a1a1"

/**
 * Three dots, one over the next, for the More button: each about 2.3px across and 4.7px from
 * the next at a button icon's 16px, so they weigh what the 1.3px lines of Discord's own link
 * icon beside them do.
 */
const DOTS = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${TEXT}">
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
  added: { icon: "Plus", color: TEXT },
  comment: { icon: "MessageSquare", color: TEXT },
  working: { icon: "LoaderCircle", color: MUTED, spins: true },
  waiting: { icon: "Hourglass", color: MUTED },
  // The palette's warning color, since its submitter has to act.
  stale: { icon: "CircleAlert", color: "#f1be4d" },
  failed: { icon: "X", color: "#ea7977" },
  live: { icon: "Check", color: "#6fd58d" },
  ended: { icon: "CircleX", color: MUTED },
} as const satisfies Record<string, Icon>
