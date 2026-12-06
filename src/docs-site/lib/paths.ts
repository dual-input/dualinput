// Where the site finds what it builds from, from its own folder, src/docs-site/, which is where
// `npm run build` and `npm run dev` run.
import path from "node:path"

/** The repository's root. */
export const ROOT = path.resolve(process.cwd(), "..", "..")
/** The pages, which docs-writing.md governs. */
export const DOCS = path.join(ROOT, "docs")
/** The pictures and layout files tools/screenshots.ts writes from made-up sessions. */
export const SCREENSHOTS = path.join(DOCS, "screenshots")
/**
 * Pictures from inside the sim, which <Photo> shows, since the screenshot tool can't draw the sim, each cropped from a
 * screenshot and stored at twice the size it shows at on a page.
 */
export const PHOTOS = path.join(DOCS, "photos")
/** Every definition <Term> shows, and the glossary page lists. */
export const GLOSSARY = path.join(DOCS, "glossary.yaml")
/** Every place in our apps that <Ui> names. */
export const UI = path.join(DOCS, "ui.yaml")
/**
 * The profiles' site, whose index the Supported aircraft page lists. `SITE_URL` in src/platform/profile-loader/src/lib.rs
 * names the same site, so change both together.
 */
export const PROFILES_SITE = "https://profiles.dualinput.app"
/**
 * The submission bot, whose contributors request credits each profile on the Supported aircraft page. `BOT_ADDRESS` in
 * src/bot/wrangler.jsonc and `BOT` in src/apps/profile-extension/src/profiles-folder/bot.ts name the same address, so
 * change all three together.
 */
export const BOT = "https://bot.dualinput.app"
/** The source the EFB app's tabs are listed in, whose icons <Ui> shows. */
export const EFB_TABS = [path.join(ROOT, "src", "platform", "efb-shell", "src"), path.join(ROOT, "src", "features")]
/** What prepare.ts writes for the build to read, which git ignores. */
export const GENERATED = path.resolve(process.cwd(), "generated")
/** What prepare.ts writes for the site to serve, which the export copies to the site's /generated/, and git ignores. */
export const PUBLIC_OUT = path.resolve(process.cwd(), "public", "generated")
/** The crops prepare.ts writes. */
export const SHOTS_OUT = path.join(PUBLIC_OUT, "shots")
/** The sim's pictures, which prepare.ts copies there from docs/photos/. */
export const PHOTOS_OUT = path.join(PUBLIC_OUT, "photos")
/** The app's icon as tools/icons.ts draws it for Windows, which the site serves as its favicon. */
export const APP_ICON = path.join(ROOT, "src", "apps", "desktop", "icons", "icon.ico")
