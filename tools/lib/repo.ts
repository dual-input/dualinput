import path from "node:path"
import { fileURLToPath } from "node:url"

/** The repository's root, two folders above this file. */
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")

/**
 * The profiles the bench, the tools in the sim, and the tests read: copies of the Baron, the C172,
 * and its modules, laid out as dual-input/profiles is, which change only when a test needs them,
 * since a test that read the live profiles would fail on a community fix
 * (record/areas/profiles/09-getting-and-submitting.md, "The profiles' repository").
 */
export const TEST_PROFILES = path.join(ROOT, "tools", "test-profiles")

/** A path from the root with `/` between folders, such as `tools/check.ts`, as the record writes paths. */
export function fromRoot(file: string, root = ROOT): string {
  return path.relative(root, file).split(path.sep).join("/")
}
