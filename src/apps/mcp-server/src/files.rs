//! The AI's working copy is the profile's files on disk, which it edits with its own tools, and
//! `serve` reads an open file's text from its client rather than from disk. So before each tool,
//! the server tells `serve` what changed on disk since the tool before, and needs no watcher on
//! the files (record/areas/profiles/08-the-mcp-server.md, "The files and the workspace").

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use serde_json::json;

use crate::serve::Serve;

#[derive(Default)]
pub(crate) struct Files {
    /// Each workspace `serve` has been told of: a folder that holds `profiles/aircraft/`.
    workspaces: BTreeSet<PathBuf>,
    /// Each file opened in `serve`, with the text it was last given and its version.
    open: BTreeMap<PathBuf, (String, i32)>,
    /// Each other file under a workspace's `profiles/`, with its last write as last seen.
    seen: BTreeMap<PathBuf, SystemTime>,
}

/// The workspace a file is in: the nearest folder above it that holds `profiles/aircraft/`.
pub(crate) fn workspace_of(file: &Path) -> Option<PathBuf> {
    file.ancestors()
        .skip(1)
        .find(|a| a.join("profiles").join("aircraft").is_dir())
        .map(Path::to_path_buf)
}

impl Files {
    /// Brings `serve` up to date before a tool: `file`'s workspace and `file` opened, if a tool
    /// names one, then each open file's text from disk, and each other file's change. Gives
    /// whether `file`'s text reached `serve` anew, opened or changed.
    pub(crate) fn sync(&mut self, serve: &Serve, file: Option<&Path>) -> Result<bool, String> {
        let mut fresh = false;
        if let Some(file) = file {
            let workspace = workspace_of(file).ok_or_else(|| {
                format!(
                    "{} isn't in a folder that holds profiles/aircraft/",
                    file.display()
                )
            })?;
            if self.workspaces.insert(workspace.clone()) {
                serve.notify(
                    "workspace/didChangeWorkspaceFolders",
                    json!({ "event": { "added": [{ "uri": uri_of(&workspace), "name": "workspace" }], "removed": [] } }),
                );
                self.look(&workspace);
            }
            if !self.open.contains_key(file) {
                let text = std::fs::read_to_string(file)
                    .map_err(|e| format!("{} doesn't read: {e}", file.display()))?;
                serve.notify(
                    "textDocument/didOpen",
                    json!({ "textDocument": { "uri": uri_of(file), "languageId": "dualinput-profile", "version": 1, "text": text } }),
                );
                self.open.insert(file.to_path_buf(), (text, 1));
                self.seen.remove(file);
                fresh = true;
            }
        }
        for (path, (sent, version)) in &mut self.open {
            let Ok(text) = std::fs::read_to_string(path) else {
                continue;
            };
            if text != *sent {
                *version += 1;
                serve.notify(
                    "textDocument/didChange",
                    json!({ "textDocument": { "uri": uri_of(path), "version": *version }, "contentChanges": [{ "text": text }] }),
                );
                *sent = text;
                fresh |= Some(path.as_path()) == file;
            }
        }
        let mut changes = Vec::new();
        for workspace in self.workspaces.clone() {
            for (path, written) in files_under(&workspace.join("profiles")) {
                if self.open.contains_key(&path) {
                    continue;
                }
                let kind = match self.seen.insert(path.clone(), written) {
                    None => 1,
                    Some(was) if was != written => 2,
                    Some(_) => continue,
                };
                changes.push(json!({ "uri": uri_of(&path), "type": kind }));
            }
        }
        let gone: Vec<PathBuf> = self.seen.keys().filter(|p| !p.is_file()).cloned().collect();
        for path in gone {
            self.seen.remove(&path);
            changes.push(json!({ "uri": uri_of(&path), "type": 3 }));
        }
        if !changes.is_empty() {
            serve.notify(
                "workspace/didChangeWatchedFiles",
                json!({ "changes": changes }),
            );
        }
        Ok(fresh)
    }

    /// Notes each file under a workspace `serve` reads as it's told of it, so only later changes go.
    fn look(&mut self, workspace: &Path) {
        for (path, written) in files_under(&workspace.join("profiles")) {
            self.seen.insert(path, written);
        }
    }
}

/// Each `.yaml` file under `root`, with its last write.
fn files_under(root: &Path) -> Vec<(PathBuf, SystemTime)> {
    let mut found = Vec::new();
    let mut folders = vec![root.to_path_buf()];
    while let Some(folder) = folders.pop() {
        for entry in std::fs::read_dir(&folder).into_iter().flatten().flatten() {
            let path = entry.path();
            if path.is_dir() {
                folders.push(path);
            } else if path.extension().is_some_and(|e| e == "yaml")
                && let Ok(written) = entry.metadata().and_then(|m| m.modified())
            {
                found.push((path, written));
            }
        }
    }
    found
}

/// A file's `file:` URI as VS Code writes one and `serve` reads it: its drive letter in
/// lowercase, and every byte but a letter, a digit, `-`, `.`, `_`, `~`, and `/` percent-encoded.
/// `uri_of` in tools/profile-builder/src/serve/convert.rs writes the same, so change both together.
pub(crate) fn uri_of(path: &Path) -> String {
    let mut text = path.to_string_lossy().replace('\\', "/");
    if text.as_bytes().get(1) == Some(&b':') {
        text.replace_range(..1, &text[..1].to_ascii_lowercase());
    }
    let mut out = String::from("file://");
    let rest = match text.as_bytes().get(1) {
        Some(b':') => {
            out.push('/');
            out.push_str(&text[..1]);
            out.push_str("%3A");
            &text[2..]
        }
        _ => text.as_str(),
    };
    for b in rest.bytes() {
        if b.is_ascii_alphanumeric() || b"-._~/".contains(&b) {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_files_uri_is_the_one_serve_reads() {
        assert_eq!(
            uri_of(Path::new("C:\\Profiles Repo\\profiles\\aircraft\\a.yaml")),
            "file:///c%3A/Profiles%20Repo/profiles/aircraft/a.yaml"
        );
    }

    #[test]
    fn a_files_workspace_is_the_folder_above_it_that_holds_profiles_aircraft() {
        let root = std::env::temp_dir().join(format!("dualinput-mcp-files-{}", std::process::id()));
        let aircraft = root.join("profiles").join("aircraft");
        std::fs::create_dir_all(&aircraft).expect("folders");
        assert_eq!(workspace_of(&aircraft.join("a.yaml")), Some(root.clone()));
        assert_eq!(
            workspace_of(Path::new("C:\\no-such-dualinput-folder\\a.yaml")),
            None
        );
        let _ = std::fs::remove_dir_all(&root);
    }
}
