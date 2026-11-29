//! The MCP server's launcher, the program an AI tool such as Claude Code runs. It runs the MCP
//! server of one release as its child and passes MCP's messages both ways, so when the core's
//! release changes, it can start that release's server in place of the old one while the AI
//! tool keeps its connection (record/areas/profiles/08-the-mcp-server.md, "Staying on the
//! core's release").
//!
//! It sits at the top of `%APPDATA%\DualInput\mcp\`, beside `release.txt` and a folder for each
//! release, and it changes only with the profile extension, so it reads nothing of MCP but each
//! message's ID and method.

mod fetch;
mod route;

use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::mpsc::{self, Sender};

use route::{Router, Step};

/// The line the server writes on its standard error, followed by a release, as it ends because
/// the core is of that release. `WANTS` in src/apps/mcp-server/src/serve.rs is the same line, so
/// change both together.
const WANTS: &str = "dualinput-mcp-server wants release ";

/// What reaches the launcher's one loop, each from a thread of its own, so the loop alone holds
/// the server, the requests waiting, and both outputs.
enum Event {
    /// A line from the AI tool.
    Client(String),
    /// The AI tool closed its side.
    ClientGone,
    /// A line from the server started `n`th.
    Server(u32, String),
    /// The release the server started `n`th asked for.
    Wants(u32, String),
    /// The server started `n`th ended.
    Ended(u32),
}

/// A server running, the `n`th started.
struct Running {
    n: u32,
    child: Child,
    input: ChildStdin,
}

fn main() {
    let Some(root) = std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(Path::to_path_buf))
    else {
        eprintln!("Dual Input's MCP launcher couldn't find its own folder");
        std::process::exit(1);
    };
    let release = release_of(&root);
    if let Some(release) = &release {
        clean(&root, release);
    }
    let (events, inbox) = mpsc::channel();
    let client = events.clone();
    std::thread::spawn(move || {
        for line in std::io::stdin().lock().lines().map_while(Result::ok) {
            if client.send(Event::Client(line)).is_err() {
                return;
            }
        }
        let _ = client.send(Event::ClientGone);
    });

    let mut router = Router::default();
    let mut release = release;
    let mut wanted: Option<String> = None;
    let mut running: Option<Running> = None;
    let mut started = 0u32;
    let out = std::io::stdout();
    for event in inbox {
        let steps = match event {
            Event::Client(line) => {
                let mut steps = Vec::new();
                let mut why = String::from(
                    "Dual Input's MCP server isn't set up; set it up from the Dual Input panel in VS Code",
                );
                if running.is_none() {
                    // No server runs, as at the start or after a failed download, so this
                    // message starts one, which first gets what a server that took over gets.
                    let want = wanted.clone().or_else(|| release.clone());
                    match want.map(|w| ready(&root, &w).map(|()| w)) {
                        Some(Ok(w)) => {
                            started += 1;
                            match start(&root, &w, started, &events) {
                                Ok(r) => {
                                    running = Some(r);
                                    write_release(&root, &w);
                                    release = Some(w);
                                    wanted = None;
                                    steps = router.swapped();
                                }
                                Err(error) => why = error,
                            }
                        }
                        Some(Err(error)) => why = error,
                        None => {}
                    }
                }
                steps.extend(router.client(&line));
                if running.is_none() {
                    eprintln!("{why}");
                    router.failed(&why)
                } else {
                    steps
                }
            }
            Event::ClientGone => {
                if let Some(mut r) = running.take() {
                    let _ = r.child.kill();
                }
                return;
            }
            Event::Server(n, line) if running.as_ref().is_some_and(|r| r.n == n) => {
                router.server(&line)
            }
            Event::Wants(n, w) if running.as_ref().is_some_and(|r| r.n == n) => {
                wanted = Some(w);
                Vec::new()
            }
            Event::Ended(n) if running.as_ref().is_some_and(|r| r.n == n) => {
                running = None;
                match wanted.clone() {
                    Some(w) => match ready(&root, &w) {
                        Ok(()) => {
                            write_release(&root, &w);
                            started += 1;
                            match start(&root, &w, started, &events) {
                                Ok(r) => {
                                    running = Some(r);
                                    release = Some(w);
                                    wanted = None;
                                    router.swapped()
                                }
                                Err(why) => router.failed(&why),
                            }
                        }
                        Err(why) => router.failed(&why),
                    },
                    None => router.failed("Dual Input's MCP server stopped"),
                }
            }
            // A line or an end from a server already replaced.
            _ => Vec::new(),
        };
        for step in steps {
            match step {
                Step::ToServer(line) => {
                    if let Some(r) = running.as_mut() {
                        let _ = writeln!(r.input, "{line}").and_then(|()| r.input.flush());
                    }
                }
                Step::ToClient(line) => {
                    let mut out = out.lock();
                    let _ = writeln!(out, "{line}").and_then(|()| out.flush());
                }
            }
        }
    }
}

/// The release `release.txt` names, or the newest release folder when it names none.
fn release_of(root: &Path) -> Option<String> {
    let named = std::fs::read_to_string(root.join("release.txt"))
        .ok()
        .map(|t| t.trim().to_string())
        .filter(|t| !t.is_empty());
    named.or_else(|| releases(root).max_by_key(|r| version_key(r)))
}

fn write_release(root: &Path, release: &str) {
    if let Err(error) = std::fs::write(root.join("release.txt"), release) {
        eprintln!("Dual Input's MCP launcher couldn't write release.txt: {error}");
    }
}

/// The folders of releases under `root`, by their names. A download's folder starts with `.`
/// until it's renamed into place, so it's none of them.
fn releases(root: &Path) -> impl Iterator<Item = String> {
    std::fs::read_dir(root)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.path().join(SERVER).is_file())
        .filter_map(|e| e.file_name().into_string().ok())
        .filter(|name| !name.starts_with('.'))
}

/// A release's numbers, so 0.10.0 sorts after 0.9.0.
fn version_key(release: &str) -> Vec<u64> {
    release.split('.').map(|p| p.parse().unwrap_or(0)).collect()
}

/// Deletes each release's folder but `keep`'s and the newest. The newest can be one an updated
/// extension's `serve` copied in for the release the core is about to run, which `release.txt`
/// doesn't name until a server asks for it. A folder whose server still runs, for another AI
/// session, can't be deleted, and stays until a later start.
fn clean(root: &Path, keep: &str) {
    let newest = releases(root).max_by_key(|r| version_key(r));
    for release in releases(root).filter(|r| r != keep && Some(r) != newest.as_ref()) {
        let _ = std::fs::remove_dir_all(root.join(release));
    }
}

/// The programs' file names in a release's folder. `SERVER` and `BUILDER` in
/// tools/profile-builder/src/serve/mcp.rs, which copies them there, name the same, so change both
/// together.
pub(crate) const SERVER: &str = "dualinput-mcp-server.exe";
pub(crate) const BUILDER: &str = "dualinput-profile-builder.exe";

/// Makes sure `release`'s folder holds its server and builder, downloading them when it doesn't.
fn ready(root: &Path, release: &str) -> Result<(), String> {
    if root.join(release).join(SERVER).is_file() {
        return Ok(());
    }
    // `REPOSITORY` in src/apps/desktop/src/jobs/updates.rs and tools/replay.ts names the same
    // repository, and `extensionVsix` in tools/lib/profile-extension.ts the same file, so change
    // them together.
    let url = format!(
        "https://github.com/dual-input/dualinput/releases/download/{release}/dualinput-profiles-{release}.vsix"
    );
    fetch::release(&url, root, release)
}

/// Starts `release`'s server as the `n`th, with a thread for each of its outputs, or says why it
/// didn't start, such as a program that blocks its file.
fn start(root: &Path, release: &str, n: u32, events: &Sender<Event>) -> Result<Running, String> {
    let folder: PathBuf = root.join(release);
    let mut child = Command::new(folder.join(SERVER))
        .current_dir(&folder)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Dual Input's MCP server {release} didn't start: {e}"))?;
    let (Some(input), Some(output), Some(errors)) =
        (child.stdin.take(), child.stdout.take(), child.stderr.take())
    else {
        let _ = child.kill();
        return Err(format!(
            "Dual Input's MCP server {release} started with no pipes"
        ));
    };
    let wants = events.clone();
    let errors = std::thread::spawn(move || {
        for line in BufReader::new(errors).lines().map_while(Result::ok) {
            match line.strip_prefix(WANTS) {
                Some(release) => {
                    let _ = wants.send(Event::Wants(n, release.trim().to_string()));
                }
                None => eprintln!("{line}"),
            }
        }
    });
    let lines = events.clone();
    std::thread::spawn(move || {
        for line in BufReader::new(output).lines().map_while(Result::ok) {
            if lines.send(Event::Server(n, line)).is_err() {
                return;
            }
        }
        // The server says the release it wants on its standard error just before it ends, so
        // its end waits for that output's end, or the loop would take the end for a crash.
        let _ = errors.join();
        let _ = lines.send(Event::Ended(n));
    });
    Ok(Running { n, child, input })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_start_keeps_the_named_release_and_the_newest_and_deletes_the_rest() {
        let root =
            std::env::temp_dir().join(format!("dualinput-launcher-clean-{}", std::process::id()));
        for release in ["0.9.0", "0.10.0", "0.2.0", ".0.11.0-1"] {
            std::fs::create_dir_all(root.join(release)).expect("a folder");
            std::fs::write(root.join(release).join(SERVER), "").expect("writes");
        }
        std::fs::write(root.join("release.txt"), "0.2.0").expect("writes");
        assert_eq!(release_of(&root).as_deref(), Some("0.2.0"));
        clean(&root, "0.2.0");
        let mut left: Vec<String> = releases(&root).collect();
        left.sort();
        assert_eq!(left, ["0.10.0", "0.2.0"], "0.10.0 sorts as the newest");
        assert!(
            root.join(".0.11.0-1").is_dir(),
            "a download in progress is left alone"
        );
        let _ = std::fs::remove_dir_all(&root);
    }
}
