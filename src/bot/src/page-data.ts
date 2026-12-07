// What the Worker hands each of its two pages, which src/bot/pages/ draws: written into the page's
// HTML when the Worker answers its address, and sent again as the page's requests are answered.
// The Worker's code and the pages' both read these types, so they live in a file with no React.

/**
 * Where a linking stands, on the page Discord's sign-in returns to. `pick` holds the Discord
 * username the author signed in with, the name the field holds, the one the bot last refused as
 * someone else's, and one that broke the rules. `join` is for an account that isn't in Dual Input's
 * server, since only members can submit. `done` has handed the browser the `vscode://` link, which
 * VS Code finishes the linking from.
 */
export type NameStep =
  | { at: "pick"; discord: string; name: string; taken?: string; broken?: string; saving?: boolean }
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

/**
 * A page's data. The name page carries its linking's ID, which its requests send back, and the
 * server's invite; either page carries the `vscode://` link once there's one to hand VS Code, and
 * the "Open in VS Code" page the submission's post.
 */
export type PageData = { page: "name"; linking: string; step: NameStep; invite: string; link?: string } | { page: "open"; step: OpenStep; link?: string; post?: string }

/** What a request of the name page's answers: the page's next step, and the `vscode://` link once it has one. */
export type NameAnswer = { step: NameStep; link?: string }
