//! The Testing panel's list: each `@test` comment in the workspace's profiles and modules, with
//! whether it's checked (record/areas/profiles/03-the-extension.md, its note of 2026-11-29).
//!
//! An author checks a note off on a test flight, in VS Code's Testing panel or through the MCP
//! server's `check_test` tool, and VS Code and each AI tool run a `serve` of their own. So the
//! checks live in a file every `serve` on the PC reads, `CHECKS` in the core's data folder, and
//! each `serve` looks at the file once a second for another's checks.

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, SystemTime};

use profile_language::{Edit, Range, test_notes};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};

use super::convert::{Lines, path_of, uri_of};
use super::{Server, locate};

/// How often `serve` looks at the checks file for a check another `serve` wrote.
const LOOK_EVERY: Duration = Duration::from_secs(1);

/// The checks file's name in the core's data folder.
const CHECKS: &str = "test-checks-2.json";

/// The file an older release's `serve` keeps its checks in, each by its note's text alone. VS Code
/// runs that `serve` until it reloads, and it writes its file whole, dropping any field it doesn't
/// know, so the checks by note live in `CHECKS` instead, where it can't reach them. Until a `serve`
/// writes `CHECKS`, its checks start from this file's.
const CHECKS_BY_TEXT: &str = "test-checks.json";

/// The checks file, each file's checks under its URI in lowercase, since Windows reads a path alike
/// in any case, and two clients can name one file in two.
#[derive(Clone, Default, Serialize, Deserialize)]
struct Checks {
    /// Each file's checked notes.
    checked: BTreeMap<String, BTreeSet<Check>>,
    /// The checks carried over from `CHECKS_BY_TEXT`, by a note's text alone, until a `serve`
    /// holding the file's notes writes the checks and matches each to its note.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    by_text: BTreeMap<String, BTreeSet<String>>,
}

/// `CHECKS_BY_TEXT`, as an older release's `serve` writes it.
#[derive(Deserialize)]
struct ChecksByText {
    checked: BTreeMap<String, BTreeSet<String>>,
}

/// A note's check: its text, the entry and field it's about, and its order among the file's notes
/// with the same three, from 0, so two notes with the same words check apart. An edit above a note
/// leaves these four as they were. It moves the note's line, so a check kept by line would land on
/// another note. `TestKey` in src/apps/profile-extension/src/tests-panel.ts holds the same four, so
/// change both together.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
struct Check {
    text: String,
    entry: Option<String>,
    field: Option<String>,
    order: u32,
}

/// One note as the list gives it, where VS Code opens it, and what removing it takes out.
#[derive(Clone, Debug, PartialEq)]
struct Note {
    line: u32,
    character: u32,
    text: String,
    entry: Option<String>,
    field: Option<String>,
    order: u32,
    remove: Range,
}

impl Note {
    fn check(&self) -> Check {
        Check {
            text: self.text.clone(),
            entry: self.entry.clone(),
            field: self.field.clone(),
            order: self.order,
        }
    }

    /// Whether `other` says the same about the same entry and field, so the two share orders.
    fn says_the_same(&self, other: &Note) -> bool {
        self.text == other.text && self.entry == other.entry && self.field == other.field
    }
}

impl Checks {
    /// Whether `note`, one of `notes`, the notes of the file `file` keys, is checked: by its own
    /// check, or by one carried over by its text, where no other note in the file says the same.
    fn has(&self, file: &str, notes: &[Note], note: &Note) -> bool {
        self.checked
            .get(file)
            .is_some_and(|checked| checked.contains(&note.check()))
            || (self
                .by_text
                .get(file)
                .is_some_and(|texts| texts.contains(&note.text))
                && notes.iter().filter(|n| n.text == note.text).count() == 1)
    }

    /// Matches each check carried over by text, in the files `notes` holds, to the one note with
    /// its text. One that several notes say goes, since nothing tells which of them was checked,
    /// and one that none says stays, for a `serve` that holds the note in text of its own, as
    /// VS Code's unsaved edits.
    fn match_by_text(&mut self, notes: &BTreeMap<PathBuf, Vec<Note>>) {
        for (path, notes) in notes {
            let file = key(path);
            let Some(texts) = self.by_text.remove(&file) else {
                continue;
            };
            let mut unmatched = BTreeSet::new();
            for text in texts {
                let saying: Vec<&Note> = notes.iter().filter(|n| n.text == text).collect();
                match saying.as_slice() {
                    [] => {
                        unmatched.insert(text);
                    }
                    [one] => {
                        self.checked
                            .entry(file.clone())
                            .or_default()
                            .insert(one.check());
                    }
                    _ => {}
                }
            }
            if !unmatched.is_empty() {
                self.by_text.insert(file, unmatched);
            }
        }
    }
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
        // How many notes so far say each text about each entry and field.
        let mut said: BTreeMap<(String, Option<String>, Option<String>), u32> = BTreeMap::new();
        let notes: Vec<Note> = test_notes(&text)
            .into_iter()
            .map(|n| {
                let at = lines.lsp(n.at);
                let count = said
                    .entry((n.text.clone(), n.entry.clone(), n.field.clone()))
                    .or_default();
                let order = *count;
                *count += 1;
                Note {
                    line: at.line,
                    character: at.character,
                    text: n.text,
                    entry: n.entry,
                    field: n.field,
                    order,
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

    /// The checks file's last write, or `CHECKS_BY_TEXT`'s while the checks file is missing, so a
    /// check an older `serve` makes shows here until a `serve` writes the checks file.
    fn written(&self) -> Option<SystemTime> {
        let data = self.settings.data().ok()?;
        let modified = |name: &str| std::fs::metadata(data.join(name)).ok()?.modified().ok();
        modified(CHECKS).or_else(|| modified(CHECKS_BY_TEXT))
    }

    /// Reads the checks file again, as when the settings name its folder. A missing file holds
    /// `CHECKS_BY_TEXT`'s checks, and a file that doesn't read holds none.
    pub(super) fn reload_checks(&mut self) {
        self.tests.seen = self.written();
        let Ok(data) = self.settings.data() else {
            self.tests.checks = Checks::default();
            return;
        };
        let checks = match std::fs::read_to_string(data.join(CHECKS)) {
            Ok(text) => serde_json::from_str(&text).unwrap_or_default(),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Checks {
                by_text: std::fs::read_to_string(data.join(CHECKS_BY_TEXT))
                    .ok()
                    .and_then(|text| serde_json::from_str::<ChecksByText>(&text).ok())
                    .map(|by_text| by_text.checked)
                    .unwrap_or_default(),
                ..Checks::default()
            },
            Err(_) => Checks::default(),
        };
        self.tests.checks = checks;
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
                let file_key = key(file);
                let listed: Vec<Value> = notes
                    .iter()
                    .map(|n| {
                        json!({
                            "line": n.line,
                            "character": n.character,
                            "text": n.text,
                            "entry": n.entry,
                            "field": n.field,
                            "order": n.order,
                            "checked": checks.has(&file_key, notes, n),
                        })
                    })
                    .collect();
                json!({ "uri": uri_of(file), "path": file, "notes": listed })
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
    /// `dualInput.tests` lists the file's notes; `.check` checks or unchecks one, by the note as
    /// `pick_note` takes it and whether it's checked; `.uncheckAll` unchecks them all; and
    /// `.deleteChecked` asks the editor to take the checked notes out of the file. Each answers
    /// with the file's notes.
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
                    checks.by_text.remove(&key(&file));
                })?;
                self.send_tests();
                Ok(self.tests_list(Some(&file)))
            }
            // An edit in the editor, rather than on disk, so the file shows changed until it's
            // saved, and one undo puts every note back.
            "dualInput.tests.deleteChecked" => {
                let file_key = key(&file);
                let checks = &self.tests.checks;
                let notes = self.tests.notes.get(&file).map_or(&[][..], Vec::as_slice);
                let deleted: Vec<&Note> = notes
                    .iter()
                    .filter(|n| checks.has(&file_key, notes, n))
                    .collect();
                // A note below a deleted one that says the same about the same entry and field
                // takes its order, and with it its check, so that check goes. Every other deleted
                // note's check stays, so undoing the delete brings the notes back checked.
                let passing: Vec<Check> = deleted
                    .iter()
                    .filter(|d| {
                        notes.iter().any(|n| {
                            n.says_the_same(d)
                                && n.order > d.order
                                && !checks.has(&file_key, notes, n)
                        })
                    })
                    .map(|d| d.check())
                    .collect();
                let edits: Vec<Edit> = deleted
                    .iter()
                    .map(|n| Edit {
                        range: n.remove,
                        text: String::new(),
                    })
                    .collect();
                if !edits.is_empty() {
                    let text = self.text_of(&file).unwrap_or_default();
                    self.apply_edit(&file, &text, edits, "Delete checked tests")?;
                }
                if !passing.is_empty() {
                    self.write_checks(|checks| {
                        if let Some(checked) = checks.checked.get_mut(&file_key) {
                            for check in &passing {
                                checked.remove(check);
                            }
                        }
                    })?;
                    self.send_tests();
                }
                Ok(self.tests_list(Some(&file)))
            }
            "dualInput.tests.check" => {
                let pick = args
                    .get(1)
                    .and_then(Value::as_object)
                    .ok_or("dualInput.tests.check takes a note after the file, with its text")?;
                let checked = args.get(2).and_then(Value::as_bool).unwrap_or(true);
                let check = self.pick_note(&file, pick)?.check();
                self.write_checks(|checks| {
                    let checked_here = checks.checked.entry(key(&file)).or_default();
                    if checked {
                        checked_here.insert(check);
                    } else {
                        checked_here.remove(&check);
                    }
                })?;
                self.send_tests();
                Ok(self.tests_list(Some(&file)))
            }
            other => Err(format!("{other} isn't a command this server runs")),
        }
    }

    /// The note of `file` that `pick` names: the one with its `text`, and with each of its
    /// `entry`, `field`, and `order` that `pick` gives, as the Testing panel sends a note, or its
    /// `line` from 0, as the MCP server does, since an AI tool reads the tests tool's lines.
    fn pick_note(&self, file: &Path, pick: &Map<String, Value>) -> Result<&Note, String> {
        let text = pick
            .get("text")
            .and_then(Value::as_str)
            .ok_or("a note to check takes its text")?
            .trim();
        let given = |field: &str, value: Value| pick.get(field).is_none_or(|v| *v == value);
        let picked: Vec<&Note> = self
            .tests
            .notes
            .get(file)
            .into_iter()
            .flatten()
            .filter(|n| {
                n.text == text
                    && given("entry", json!(n.entry))
                    && given("field", json!(n.field))
                    && given("order", json!(n.order))
                    && given("line", json!(n.line))
            })
            .collect();
        match picked.as_slice() {
            [one] => Ok(one),
            [] => {
                let on = pick
                    .get("line")
                    .and_then(Value::as_u64)
                    .map(|line| format!(" on line {}", line + 1))
                    .unwrap_or_default();
                Err(format!(
                    "{} has no test note `{text}`{on}; the tests tool lists each note",
                    file.display()
                ))
            }
            several => Err(format!(
                "{} test notes in {} say `{text}`; give the line of the one to check, as the tests tool lists it",
                several.len(),
                file.display()
            )),
        }
    }

    /// Changes the checks file, read afresh so another `serve`'s checks stay, and written whole,
    /// so no reader sees half of it. The checks carried over by text are matched to their notes
    /// first, so a change to a note checked by its text changes that note's own check.
    ///
    /// A check stays after its note goes, since two `serve`s can hold one file's text apart, as
    /// VS Code's unsaved edits and the disk the MCP server reads: pruning to the notes the
    /// writing `serve` holds dropped a check of a note only the other held. So undoing Delete
    /// checked brings its notes back checked, and a note written again in the same words, about
    /// the same entry and field, starts checked.
    fn write_checks(&mut self, change: impl FnOnce(&mut Checks)) -> Result<(), String> {
        let path = self.checks_file()?;
        self.reload_checks();
        let mut checks = self.tests.checks.clone();
        checks.match_by_text(&self.tests.notes);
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
