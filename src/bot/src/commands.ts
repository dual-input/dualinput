// The bot's commands, as `node tools/bot.ts commands` registers them in Dual Input's server: `/profiles`
// for everyone, holding each command of the submissions, so another bot's commands never share
// their names, and the user's own `/block` and `/unblock`, which Discord shows to the server's
// admins alone (record/areas/profiles/09-getting-and-submitting.md, "Discord").

import { ApplicationCommandOptionType, type RESTPutAPIApplicationGuildCommandsJSONBody } from "discord-api-types/v10"

import { NAME_LENGTH } from "./names.ts"

/** A permission set of none, which shows a command to the server's admins alone. */
const ADMINS_ONLY = "0"

export const COMMANDS: RESTPutAPIApplicationGuildCommandsJSONBody = [
  {
    name: "profiles",
    description: "Dual Input's profiles",
    options: [
      {
        type: ApplicationCommandOptionType.Subcommand,
        name: "name",
        description: "Change the name your profiles credit you by",
        options: [{ type: ApplicationCommandOptionType.String, name: "name", description: "Your new name", required: true, min_length: NAME_LENGTH.min, max_length: NAME_LENGTH.max }],
      },
      {
        type: ApplicationCommandOptionType.Subcommand,
        name: "signature",
        description: "Change how you sign the profiles you contribute to",
      },
    ],
  },
  {
    name: "block",
    description: "Stop someone submitting and approving profiles, and close their waiting submissions",
    default_member_permissions: ADMINS_ONLY,
    options: [{ type: ApplicationCommandOptionType.User, name: "user", description: "Who to block", required: true }],
  },
  {
    name: "unblock",
    description: "Let someone submit and approve profiles again",
    default_member_permissions: ADMINS_ONLY,
    options: [{ type: ApplicationCommandOptionType.User, name: "user", description: "Who to unblock", required: true }],
  },
]
