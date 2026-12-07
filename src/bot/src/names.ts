// What a display name may hold, the name an author picks at linking and changes with
// `/profiles name`, which the docs' credits and the profiles' commits show: 2 to 32 characters of
// letters and digits in any language, spaces between words, and . - _ '
// (record/areas/profiles/09-getting-and-submitting.md, "The bot's pages"). The name page and the
// Worker both check it here, so the page refuses what the Worker would.

/** The shortest and longest a name may be, in characters once trimmed. */
export const NAME_LENGTH = { min: 2, max: 32 }

/** Letters and their marks, as an accented letter typed in two parts has, digits, and the few signs a name uses. */
const ALLOWED = /^[\p{L}\p{M}\p{N} ._\-']+$/u

/**
 * The name as the bot stores it, trimmed, with each run of spaces made one, in Unicode's composed
 * form, or null when it breaks the rules.
 */
export function displayName(typed: string): string | null {
  const name = typed.normalize("NFC").trim().replace(/ {2,}/g, " ")
  const length = [...name].length
  if (length < NAME_LENGTH.min || length > NAME_LENGTH.max || !ALLOWED.test(name)) return null
  return name
}

/**
 * What two names are compared by, so one name typed two ways is taken once: NFKC folds
 * compatibility forms, such as a full-width "ｍ", into their plain letters, and the case goes.
 */
export function nameKey(name: string): string {
  return name.normalize("NFKC").toLowerCase()
}
