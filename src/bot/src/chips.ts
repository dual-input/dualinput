// Written by `node tools/bot.ts chips`: each profile status's badge, as a chip and as a square tile,
// at the address the bot's Worker serves it from src/bot/public/chips/.

export const CHIPS: Record<string, string> = {
  "flawless-tile": "https://bot.dualinput.app/chips/flawless-badge-a6bd18fe.png",
  "complete-tile": "https://bot.dualinput.app/chips/complete-badge-2ad65f78.png",
  "partial-tile": "https://bot.dualinput.app/chips/partial-badge-2577124c.png",
  "experimental-tile": "https://bot.dualinput.app/chips/experimental-badge-36e7c89c.png",
  "module-tile": "https://bot.dualinput.app/chips/module-badge-c3bbd36b.png",
  "new-tile": "https://bot.dualinput.app/chips/new-badge-5c3aea86.png",
  "ended-tile": "https://bot.dualinput.app/chips/ended-badge-cd74494b.png",
  "gap": "https://bot.dualinput.app/chips/widen-3c3eee4c.png"
}
