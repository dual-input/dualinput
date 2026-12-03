//! The MCP server's setup: the MCP server's launcher, the server, and this builder, copied from
//! the folder this program runs from, the extension's `bin\`, into `mcp\` in the core's data
//! folder, where an AI tool's config names the launcher (record/areas/profiles/
//! 08-the-mcp-server.md, "Setting it up").
//!
//! The folder holds the launcher at its top, `release.txt`, and a folder for each release with
//! its server and builder. It's in the data folder rather than Velopack's, since Velopack's
//! Update.exe force-stops every program running from under its own folder at each update.

use std::path::{Path, PathBuf};

/// The programs' file names. src/apps/mcp-launcher/src/main.rs names the server and the builder
/// the same, src/apps/mcp-server/src/main.rs the builder, tools/lib/profile-extension.ts packs all
/// three under these names, and tools/bench/mcp.ts and tools/lib/dev-build.ts lay them out under
/// them, so change them together.
pub(crate) const LAUNCHER: &str = "dualinput-mcp-launcher.exe";
const SERVER: &str = "dualinput-mcp-server.exe";
const BUILDER: &str = "dualinput-profile-builder.exe";

/// `mcp\` in the core's data folder `data`. `switchIn` in tools/build.ts names the same folder, so
/// change both together.
pub(crate) fn root(data: &Path) -> PathBuf {
    data.join("mcp")
}

/// The launcher, once it's set up.
pub(crate) fn launcher(data: &Path) -> Option<PathBuf> {
    Some(root(data).join(LAUNCHER)).filter(|l| l.is_file())
}

/// Sets it up: this release's programs, the launcher, and `release.txt` naming this release, so
/// the launcher starts this release's server. It gives the launcher's path.
pub(crate) fn set_up(data: &Path) -> Result<PathBuf, String> {
    set_up_from(data, &bin()?)
}

fn set_up_from(data: &Path, bin: &Path) -> Result<PathBuf, String> {
    let root = root(data);
    copy(&root, bin)?;
    std::fs::write(root.join("release.txt"), messages::VERSION)
        .map_err(at(&root.join("release.txt")))?;
    Ok(root.join(LAUNCHER))
}

/// At `serve`'s start, once it's set up: this release's programs, when its folder isn't there
/// yet, and the launcher, when it differs, so the launcher of a newer extension finds its
/// release there. `release.txt` stays as the launcher last left it. Only the extension's `serve`
/// copies, from a `bin\` that holds the launcher; the MCP server's own runs from a release's
/// folder, which holds none.
pub(crate) fn refresh(data: &Path) {
    let root = root(data);
    let Ok(bin) = bin() else {
        return;
    };
    if !root.join(LAUNCHER).is_file() || !bin.join(LAUNCHER).is_file() {
        return;
    }
    if let Err(error) = copy(&root, &bin) {
        eprintln!("Dual Input couldn't copy its MCP server's programs: {error}");
    }
}

/// The folder this program runs from, the extension's `bin\`, which holds the other two.
fn bin() -> Result<PathBuf, String> {
    std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(Path::to_path_buf))
        .ok_or_else(|| "The profile builder couldn't find its own folder.".into())
}

/// An error at `path`, as the file or folder and the error, such as
/// `C:\...\mcp: Access is denied. (os error 5)`, which the island shows under its own words for a
/// failed setup.
fn at(path: &Path) -> impl Fn(std::io::Error) -> String + '_ {
    move |e| format!("{}: {e}", path.display())
}

fn copy(root: &Path, bin: &Path) -> Result<(), String> {
    std::fs::create_dir_all(root).map_err(at(root))?;
    let release = root.join(messages::VERSION);
    if !release.join(SERVER).is_file() {
        // The programs go into a folder of this process's own, renamed into place, as the
        // launcher's downloads do, so a launcher never starts a server half copied.
        let temp = root.join(format!(".{}-{}", messages::VERSION, std::process::id()));
        let copied = (|| {
            std::fs::create_dir_all(&temp).map_err(at(&temp))?;
            for name in [SERVER, BUILDER] {
                std::fs::copy(bin.join(name), temp.join(name)).map_err(at(&bin.join(name)))?;
            }
            std::fs::rename(&temp, &release).or_else(|e| {
                if release.join(SERVER).is_file() {
                    Ok(())
                } else {
                    Err(at(&release)(e))
                }
            })
        })();
        let _ = std::fs::remove_dir_all(&temp);
        copied?;
    }
    let new = std::fs::read(bin.join(LAUNCHER)).map_err(at(&bin.join(LAUNCHER)))?;
    let launcher = root.join(LAUNCHER);
    if std::fs::read(&launcher).ok().as_deref() != Some(&new[..]) {
        // Windows won't overwrite a running program, but lets its file be renamed, so a
        // launcher an AI tool runs moves aside and keeps running until the tool starts it again.
        if launcher.exists() {
            let aside = root.join(format!("{LAUNCHER}.{}.old", std::process::id()));
            let _ = std::fs::rename(&launcher, aside);
        }
        std::fs::write(&launcher, new).map_err(at(&launcher))?;
    }
    // A launcher moved aside is deleted once nothing runs it.
    for entry in std::fs::read_dir(root).into_iter().flatten().flatten() {
        if entry.file_name().to_string_lossy().ends_with(".old") {
            let _ = std::fs::remove_file(entry.path());
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::format::tests::Scratch;

    /// A `bin\` holding the three programs, each its name and `launcher`'s bytes.
    fn bin(scratch: &Scratch, launcher: &str) -> PathBuf {
        let bin = scratch.0.join("bin");
        std::fs::create_dir_all(&bin).expect("a folder");
        for name in [SERVER, BUILDER] {
            std::fs::write(bin.join(name), name).expect("writes");
        }
        std::fs::write(bin.join(LAUNCHER), launcher).expect("writes");
        bin
    }

    #[test]
    fn setting_up_copies_this_releases_programs_and_the_launcher_and_names_the_release() {
        let scratch = Scratch::new("mcp-set-up");
        let data = scratch.0.join("data");
        let launcher = set_up_from(&data, &bin(&scratch, "v1")).expect("it sets up");
        assert_eq!(launcher, data.join("mcp").join(LAUNCHER));
        let release = data.join("mcp").join(messages::VERSION);
        for name in [SERVER, BUILDER] {
            assert_eq!(
                std::fs::read_to_string(release.join(name)).expect("copied"),
                name
            );
        }
        assert_eq!(std::fs::read_to_string(&launcher).expect("copied"), "v1");
        assert_eq!(
            std::fs::read_to_string(data.join("mcp").join("release.txt")).expect("written"),
            messages::VERSION
        );
    }

    #[test]
    fn a_start_copies_a_missing_release_and_a_launcher_that_differs_and_keeps_release_txt() {
        let scratch = Scratch::new("mcp-refresh");
        let data = scratch.0.join("data");
        set_up_from(&data, &bin(&scratch, "v1")).expect("it sets up");
        std::fs::write(root(&data).join("release.txt"), "0.0.1").expect("writes");
        std::fs::remove_dir_all(root(&data).join(messages::VERSION)).expect("removes");
        copy(&root(&data), &bin(&scratch, "v2")).expect("it copies");
        assert!(
            root(&data).join(messages::VERSION).join(SERVER).is_file(),
            "the release's folder is back"
        );
        assert_eq!(
            std::fs::read_to_string(root(&data).join(LAUNCHER)).expect("copied"),
            "v2"
        );
        assert_eq!(
            std::fs::read_to_string(root(&data).join("release.txt")).expect("kept"),
            "0.0.1",
            "a start leaves the release the launcher last ran"
        );
    }
}
