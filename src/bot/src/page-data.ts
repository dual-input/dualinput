// What the Worker hands each of its three pages, which src/bot/pages/ draws: written into the page's
// HTML when the Worker answers its address, and sent again as the page's requests are answered.
// The Worker's code and the pages' both read these types, so they live in a file with no React.

import type { Hand } from "@dualinput/signature/hand"

/**
 * Where a linking stands, on the page Discord's sign-in returns to. `pick` holds the Discord
 * username the author signed in with, the name the field holds, the one the bot last refused as
 * someone else's, and one that broke the rules. `sign` follows a new account's name, with the
 * signature its ID rolls. `join` is for an account that isn't in Dual Input's
 * server, since only members can submit. `done` has handed the browser the `vscode://` link, which
 * VS Code finishes the linking from.
 */
export type NameStep =
  | { at: "pick"; discord: string; name: string; taken?: string; broken?: string; saving?: boolean }
  | { at: "sign"; name: string; hand: Hand; saving?: boolean }
  | { at: "join" }
  | { at: "done" }
  | { at: "canceled" }
  | { at: "error" }

/** What the "Open in VS Code" page shows of a submission, as its post and card name it: a profile's name and maker, or a module's name. */
export type Submission = { name: string; maker?: string; submitter: string; adds?: boolean; description: string }

/**
 * Where an opening stands. `opening` has handed the browser the submission's link. A card shows
 * "Open in VS Code" only while its submission waits, so `live`, `withdrawn`, and `closed` are for a
 * page opened from an older tab or a copied link, after the submission moved on.
 */
export type OpenStep = { at: "opening"; submission: Submission } | { at: "live" } | { at: "withdrawn" } | { at: "closed" } | { at: "error" }

/** Where a signature made from `/profiles signature`'s link stands. `over` is for a link older than its 30 minutes. */
export type SignStep = { at: "pick"; name: string; hand: Hand; saving?: boolean } | { at: "saved" } | { at: "over" } | { at: "error" }

/**
 * A page's data. The name page carries its linking's ID, which its requests send back, and the
 * server's invite; it and the "Open in VS Code" page carry the `vscode://` link once there's one to
 * hand VS Code; the "Open in VS Code" page carries the submission's post; and the signature page
 * carries its link's secret, which its Save sends back.
 */
export type PageData =
  | { page: "name"; linking: string; step: NameStep; invite: string; link?: string }
  | { page: "open"; step: OpenStep; link?: string; post?: string }
  | { page: "sign"; signing: string; step: SignStep }

/** What a request of the name page's answers: the page's next step, and the `vscode://` link once it has one. */
export type NameAnswer = { step: NameStep; link?: string }

/** What the signature page's Save answers. */
export type SignAnswer = { step: SignStep }
