//! The Testing panel's list: each `@test` comment in the workspace's profiles and modules, with
//! whether it's checked (record/areas/profiles/03-the-extension.md, its note of 2026-11-29).
//!
//! An author checks a note off on a test flight, in VS Code's Testing panel or through the MCP
//! server's `check_test` tool, and VS Code and each AI tool run a `serve` of their own. So the
//! checks live in a file every `serve` on the PC reads, `test-checks.json` in the core's data
//! folder, and each `serve` looks at the file once a second for another's checks.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, SystemTime};

use profile_language::{Edit, Range, test_notes};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use super::convert::{Lines, path_of, uri_of};
use super::{Server, locate};

/// How often `serve` looks at the checks file for a check another `serve` wrote.
const LOOK_EVERY: Duration = Duration::from_secs(1);

/// The checks file's name in the core's data folder.
const CHECKS: &str = "test-checks.json";

/// The checks file: each file's checked notes, by their text, under the file's URI in lowercase,
/// since Windows reads a path alike in any case, and two clients can name one file in two.
#[derive(Clone, Default, Serialize, Deserialize)]
struct Checks {
    checked: BTreeMap<String, BTreeSet<String>>,
}

/// One note as the list gives it, where VS Code opens it, and what removing it takes out.
#[derive(Clone, Debug, PartialEq)]
struct Note {
    line: u32,
    character: u32,
    text: String,
    entry: Option<String>,
    field: Option<String>,
    remove: Range,
}

pub(super) struct TestNotes {
    /// Each file's notes, from its text as last read, leaving out a file with none.
    notes: BTreeMap<PathBuf, Vec<Note>>,
    /// The checks file as last read, and its last write then.
    checks: Checks,
    seen: Option<SystemTime>,
    look_at: Instant,
    /// The list last sent, so an unchanged one isn't sent again.
    sent: Value,
}

impl TestNotes {
    pub(super) fn new() -> TestNotes {
        TestNotes {
            notes: BTreeMap::new(),
            checks: Checks::default(),
            seen: None,
            look_at: Instant::now(),
            sent: Value::Null,
        }
    }

    /// When the checks file is next due a look: once a second while any file holds a note.
    pub(super) fn next_due(&self) -> Option<Instant> {
        (!self.notes.is_empty()).then_some(self.look_at)
    }
}

/// The key a file's checks go under.
fn key(file: &Path) -> String {
    uri_of(file).to_lowercase()
}

impl Server {
    /// Reads `file`'s notes again from its text, which a change to it may have changed, and
    /// sends the list if they did.
    pub(super) fn notes_changed(&mut self, file: &Path) {
        self.read_notes(file);
        self.send_tests();
    }

    /// Reads every file's notes, as after the workspace's files are read.
    pub(super) fn read_all_notes(&mut self) {
        let files: Vec<PathBuf> = self.known().into_iter().collect();
        self.tests.notes.clear();
        for file in files {
            self.read_notes(&file);
        }
        self.send_tests();
    }

    fn read_notes(&mut self, file: &Path) {
        let text = (self.open.contains_key(file) || self.disk.contains_key(file))
            .then(|| self.text_of(file))
            .flatten();
        let Some(text) = text else {
            self.tests.notes.remove(file);
            return;
        };
        let lines = Lines::new(&text);
        let notes: Vec<Note> = test_notes(&text)
            .into_iter()
            .map(|n| {
                let at = lines.lsp(n.at);
                Note {
                    line: at.line,
                    character: at.character,
                    text: n.text,
                    entry: n.entry,
                    field: n.field,
                    remove: n.remove,
                }
            })
            .collect();
        if notes.is_empty() {
            self.tests.notes.remove(file);
        } else {
            self.tests.notes.insert(file.to_path_buf(), notes);
        }
    }

    /// Every profile and module this `serve` holds, open or on disk.
    fn known(&self) -> BTreeSet<PathBuf> {
        self.disk
            .keys()
            .chain(self.open.keys())
            .filter(|p| locate(p).is_some())
            .cloned()
            .collect()
    }

    fn checks_file(&self) -> Result<PathBuf, String> {
        Ok(self.settings.data()?.join(CHECKS))
    }

    fn written(&self) -> Option<SystemTime> {
        let file = self.checks_file().ok()?;
        std::fs::metadata(file).ok()?.modified().ok()
    }

    /// Reads the checks file again, as when the settings name its folder. A file that's missing
    /// or doesn't read holds no checks.
    pub(super) fn reload_checks(&mut self) {
        self.tests.seen = self.written();
        self.tests.checks = self
            .checks_file()
            .ok()
            .and_then(|f| std::fs::read_to_string(f).ok())
            .and_then(|text| serde_json::from_str(&text).ok())
            .unwrap_or_default();
    }

    /// The notes of `only`, or of every file with none, with whether each is checked.
    fn tests_list(&self, only: Option<&Path>) -> Value {
        let checks = &self.tests.checks;
        let files: Vec<Value> = self
            .tests
            .notes
            .iter()
            .filter(|(file, _)| only.is_none_or(|o| o == file.as_path()))
            .map(|(file, notes)| {
                let checked = checks.checked.get(&key(file));
                let notes: Vec<Value> = notes
                    .iter()
                    .map(|n| {
                        json!({
                            "line": n.line,
                            "character": n.character,
                            "text": n.text,
                            "entry": n.entry,
                            "field": n.field,
                            "checked": checked.is_some_and(|c| c.contains(&n.text)),
                        })
                    })
                    .collect();
                json!({ "uri": uri_of(file), "path": file, "notes": notes })
            })
            .collect();
        json!({ "files": files })
    }

    /// Sends the extension the list as `dualInput/tests`, when it differs from the last one sent.
    /// The list waits for the settings, which name the data folder the checks are in.
    pub(super) fn send_tests(&mut self) {
        if !self.configured {
            return;
        }
        let list = self.tests_list(None);
        if list != self.tests.sent {
            self.tests.sent = list.clone();
            self.notify("dualInput/tests", list);
        }
    }

    /// Looks at the checks file once its second has passed, and sends the list when another
    /// `serve` wrote it.
    pub(super) fn look_at_checks(&mut self) {
        let now = Instant::now();
        if self.tests.next_due().is_none_or(|at| now < at) {
            return;
        }
        self.tests.look_at = now + LOOK_EVERY;
        if self.written() != self.tests.seen {
            self.reload_checks();
            self.send_tests();
        }
    }

    /// The Testing panel's and the MCP server's commands, each on one file, by its URI first, since
    /// the panel shows the file in the editor and every profile's notes would bury it:
    /// `dualInput.tests` lists the file's notes; `.check` checks or unchecks one, by its text and
    /// whether it's checked; `.uncheckAll` unchecks them all; and `.deleteChecked` asks the editor
    /// to take the checked notes out of the file. Each answers with the file's notes.
    pub(super) fn tests_command(&mut self, command: &str, args: &[Value]) -> Result<Value, String> {
        let file = args
            .first()
            .and_then(Value::as_str)
            .and_then(path_of)
            .ok_or_else(|| format!("{command} takes a file's URI"))?;
        if locate(&file).is_none() {
            return Err(format!(
                "{} isn't a profile or a module, under a profiles folder's aircraft or modules",
                file.display()
            ));
        }
        match command {
            // The MCP server asks between its looks, and another `serve` may have checked a note
            // since.
            "dualInput.tests" => {
                self.reload_checks();
                Ok(self.tests_list(Some(&file)))
            }
            "dualInput.tests.uncheckAll" => {
                self.write_checks(|checks| {
                    checks.checked.remove(&key(&file));
                })?;
                self.send_tests();
                Ok(self.tests_list(Some(&file)))
            }
            // An edit in the editor, rather than on disk, so the file shows changed until it's
            // saved, and one undo puts every note back.
            "dualInput.tests.deleteChecked" => {
                let checked = self.tests.checks.checked.get(&key(&file));
                let edits: Vec<Edit> = self
                    .tests
                    .notes
                    .get(&file)
                    .into_iter()
                    .flatten()
                    .filter(|n| checked.is_some_and(|c| c.contains(&n.text)))
                    .map(|n| Edit {
                        range: n.remove,
                        text: String::new(),
                    })
                    .collect();
                if !edits.is_empty() {
                    let text = self.text_of(&file).unwrap_or_default();
                    self.apply_edit(&file, &text, edits, "Delete checked tests")?;
                }
                Ok(self.tests_list(Some(&file)))
            }
            "dualInput.tests.check" => {
                let text = args
                    .get(1)
                    .and_then(Value::as_str)
                    .ok_or("dualInput.tests.check takes a note's text after the file")?
                    .trim()
                    .to_string();
                let checked = args.get(2).and_then(Value::as_bool).unwrap_or(true);
                let has = self
                    .tests
                    .notes
                    .get(&file)
                    .is_some_and(|notes| notes.iter().any(|n| n.text == text));
                if !has {
                    return Err(format!(
                        "{} has no test note `{text}`; the tests tool lists each note's text",
                        file.display()
                    ));
                }
                self.write_checks(|checks| {
                    let checked_here = checks.checked.entry(key(&file)).or_default();
                    if checked {
                        checked_here.insert(text);
                    } else {
                        checked_here.remove(&text);
                    }
                })?;
                self.send_tests();
                Ok(self.tests_list(Some(&file)))
            }
            other => Err(format!("{other} isn't a command this server runs")),
        }
    }

    /// Changes the checks file, read afresh so another `serve`'s checks stay, and written whole,
    /// so no reader sees half of it.
    ///
    /// A check stays after its note goes, since two `serve`s can hold one file's text apart, as
    /// VS Code's unsaved edits and the disk the MCP server reads: pruning to the notes the
    /// writing `serve` holds dropped a check of a note only the other held. So undoing Delete
    /// checked brings its notes back checked, and a note written again in the same words starts
    /// checked.
    fn write_checks(&mut self, change: impl FnOnce(&mut Checks)) -> Result<(), String> {
        let path = self.checks_file()?;
        self.reload_checks();
        let mut checks = self.tests.checks.clone();
        change(&mut checks);
        checks.checked.retain(|_, checked| !checked.is_empty());
        let text = serde_json::to_string_pretty(&checks).map_err(|e| e.to_string())?;
        if let Some(folder) = path.parent() {
            std::fs::create_dir_all(folder)
                .map_err(|e| format!("couldn't make {}: {e}", folder.display()))?;
        }
        crate::write_whole(&path, text.as_bytes())?;
        self.tests.checks = checks;
        // Another `serve` can write between this write and a look at its time, so the file
        // counts as unseen, and the next look reads it again, with whatever that one wrote.
        self.tests.seen = None;
        Ok(())
    }
}
