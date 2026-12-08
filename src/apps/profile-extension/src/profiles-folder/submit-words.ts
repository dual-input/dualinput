// The words of VS Code's own dialogs and notifications that submitting profiles shows, written once here: the extension
// shows them through `showInformationMessage` and `showWarningMessage`, and the bench draws them in its window
// (record/areas/profiles/09-getting-and-submitting.md, "What Submit does" and "When a profile changed while you
// worked"). Each says what happened or what's asked in a sentence, since the panel's pages say the rest. It imports
// nothing of VS Code's, so the bench bundles it.

/** A modal dialog: VS Code adds its own Cancel after `button`. */
export type Dialog = { icon: "info" | "warning"; message: string; detail: string; button: string }

/** A notification in the window's corner, with at most one button. */
export type Notice = { icon: "info" | "warning"; message: string; button: string | null }

/**
 * Whose changes went live, as "Mia's changes" or "Mia's and Kai's changes", or null when they came from outside the
 * submissions, whose author the extension can't name. A submission is a set of changes, so one person's are plural too.
 * Names are display names, which say nothing of anyone's pronouns, so the words never need one.
 */
export function whose(by: string[]): string | null {
  if (by.length === 0) return null
  const names = by.map((name) => `${name}'s`)
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
  return `${list} changes`
}

/** After "Bring in": that the live version's changes are in the file, and how many clashes they left, which its button goes to. */
export function appliedNotice(by: string[], clashes: number): Notice {
  const message = `${whose(by) ?? "The changes"} are applied`
  if (clashes === 0) return { icon: "info", message: `${message}.`, button: null }
  return { icon: "warning", message: `${message}, with ${clashes === 1 ? "1 clash" : `${clashes} clashes`} to resolve.`, button: "Resolve clashes" }
}

/** At "Discard changes", since the author's changes can't be recovered afterward. */
export function discardDialog(title: string): Dialog {
  return { icon: "warning", message: `Discard your changes to the ${title}?`, detail: "You can't undo this.", button: "Discard changes" }
}

/**
 * At a card's "Open in VS Code", for a file the author changed, since the submission's version takes the place of their
 * changes, which can't be recovered afterward. `submitter` is whose submission it is, or null for the author's own.
 */
export function openDialog(title: string, submitter: string | null): Dialog {
  const which = submitter === null ? "your submission" : `${submitter}'s submission`
  return { icon: "warning", message: `Replace your changes to the ${title} with ${which}?`, detail: "You can't undo this.", button: "Replace" }
}
