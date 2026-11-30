// The profiles' builds the language server reports, which "Remove local bundle" on a module offers its importers from,
// and the files the extension acts on. A build's result shows in the Dual Input panel's status island, which `serve`
// fills (record/areas/profiles/03-the-extension.md, "Building on save"). It imports nothing of VS Code's, so Node's
// test runner tests it alone.

/**
 * One profile's build, as the server's `dualInput/build` notification gives it. The server
 * sends one at its start for each profile whose bundle the local folder holds, with `trigger`
 * the profile itself and `builtAt` the bundle's last-modified time.
 */
export type Build = {
  /** The profile's file, as a URI. */
  profile: string
  /** The saved file that set the build off, as a URI: the profile, or a module it imports. */
  trigger: string
  /** The full hex hash of the profile's bundle in the local folder, or null when it holds none. */
  hash: string | null
  /** The build's count of errors. */
  errors: number
  /** When the bundle in the local folder was built, as an ISO time. */
  builtAt: string | null
  /** The bundle's path. */
  bundle: string | null
}

export type Kind = "profile" | "module"

/**
 * The files the extension acts on, as the globs its file watchers take. The manifest names the
 * same folders in `contributes.languages`' `filenamePatterns`, and the aircraft one in
 * `activationEvents`, `kindOf` below reads a path by them, and `locate` in
 * tools/profile-builder/src/serve.rs takes the same files for the language server, so change all
 * of them together.
 */
export const PATTERNS = ["**/profiles/aircraft/*.yaml", "**/profiles/modules/**/*.yaml"]

/**
 * A profile or a module, by the folder its path puts it in, as `PATTERNS` names them, or null for any other file: a
 * profile sits in `aircraft/` itself, and a module anywhere under `modules/`, as `modules/garmin/gns-430.yaml`.
 */
export function kindOf(path: string): Kind | null {
  const slashed = path.replaceAll("\\", "/")
  if (/\/profiles\/aircraft\/[^/]+\.yaml$/i.test(slashed)) return "profile"
  return /\/profiles\/modules\/(?:[^/]+\/)*[^/]+\.yaml$/i.test(slashed) ? "module" : null
}

/** A profile's name, its file's name without `.yaml`, from its URI. */
export function profileName(uri: string): string {
  return decodeURIComponent(uri.slice(uri.lastIndexOf("/") + 1)).replace(/\.yaml$/i, "")
}

/** The builds the server reported since the extension started, by URI. */
export class Builds {
  /** Each profile's latest build. */
  private readonly latest = new Map<string, Build>()

  record(build: Build): void {
    this.latest.set(build.profile, build)
  }

  /**
   * The latest build of each of `profiles` that has a bundle in the local folder, such as the
   * profiles importing a module, which the server's `dualInput.importers` names.
   */
  bundled(profiles: string[]): Build[] {
    return profiles.flatMap((profile) => {
      const build = this.latest.get(profile)
      return build?.hash ? [build] : []
    })
  }
}
