//! The merge that brings a profile's live version into an author's file when the profile changed
//! while they worked, and the buttons above each clash it leaves, which keep one version or both
//! (record/areas/profiles/09-getting-and-submitting.md, "When a profile changed while you worked").
//!
//! The extension asks for the merge with `dualInput/merge`, giving the version the author started
//! from, the live one, and theirs, and writes the text it gets back into their file. The merge
//! goes part by part: a part only the live version changed takes the live version's lines, a part
//! only the author changed keeps theirs, and a part both changed gets both, between conflict
//! markers. diffy's merge counts changes on neighboring lines, with no unchanged line between
//! them, as one clash, as git's does, and the formatter puts no blank line between entries, so an
//! entry one side adds right below an entry whose last line the other changed clashes with it.

use diffy::{ConflictStyle, IncompleteHunkStyle, MergeOptions};
use profile_engine::clashes;
use profile_language::{Edit, Pos, Range, format};
use serde::Deserialize;
use serde_json::{Value, json};

use super::Server;
use super::convert::{Lines, path_of, uri_of};

/// The command each clash's buttons run, with the file's URI, the line of the clash's `<<<<<<<`
/// from 0, and the version to keep: `yours`, `live`, or `both`. The server lists it among the
/// commands it runs, so VS Code sends it here.
pub(super) const KEEP: &str = "dualInput.keepClash";

/// Each button above a clash: its title, and the version it keeps. VS Code's own buttons for
/// conflict markers say "Current" and "Incoming", so these say what each keeps instead.
const BUTTONS: [(&str, &str); 3] = [
    ("Keep yours", "yours"),
    ("Keep the live version", "live"),
    ("Keep both", "both"),
];

/// The markers diffy writes around a clash, which name the two versions in its own words, and
/// which `merged` replaces with the words an author reads.
const DIFFY_OURS: &str = "<<<<<<< ours";
const DIFFY_THEIRS: &str = ">>>>>>> theirs";

/// `dualInput/merge`'s parameters: the version the author started from, the live one, the
/// author's own, and what the live version's marker calls it, as "Mia's fix", or nothing.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct Asked {
    base: String,
    live: String,
    mine: String,
    live_label: String,
}

/// `dualInput/merge`'s answer: the merged text, and how many clashes it holds.
pub(super) fn answer(asked: &Asked) -> Value {
    let (text, clashes) = merged(&asked.base, &asked.live, &asked.mine, &asked.live_label);
    json!({ "text": text, "clashes": clashes })
}

/// The three versions merged, with the author's as `mine`, and the count of clashes, each between
/// `<<<<<<< Yours` and `>>>>>>> Live version (<label>)`. The text takes the author's line ends.
pub(super) fn merged(base: &str, live: &str, mine: &str, label: &str) -> (String, usize) {
    let crlf = mine.contains("\r\n");
    let [base, live, mine] = [base, live, mine].map(laid_out);
    let mut options = MergeOptions::new();
    options
        .set_conflict_style(ConflictStyle::Merge)
        .set_incomplete_hunk_style(IncompleteHunkStyle::Git);
    let text = match options.merge(&base, &mine, &live) {
        Ok(text) | Err(text) => text,
    };
    let label = label.replace(['\r', '\n'], " ");
    let theirs = match label.trim() {
        "" => ">>>>>>> Live version".to_string(),
        label => format!(">>>>>>> Live version ({label})"),
    };
    let mut count = 0;
    let lines: Vec<String> = text
        .split('\n')
        .map(|line| match line {
            DIFFY_OURS => {
                count += 1;
                "<<<<<<< Yours".to_string()
            }
            DIFFY_THEIRS => theirs.clone(),
            other => other.to_string(),
        })
        .collect();
    let text = lines.join("\n");
    let text = if crlf {
        text.replace('\n', "\r\n")
    } else {
        text
    };
    (text, count)
}

/// A version as the formatter writes it, so a change of layout between the versions, such as one
/// the core team makes to every profile, doesn't make a clash of every line it moved. A version
/// that doesn't format, as an author's half-typed one, goes as it is, its line ends as `\n`.
fn laid_out(text: &str) -> String {
    let text = text
        .strip_prefix('\u{FEFF}')
        .unwrap_or(text)
        .replace("\r\n", "\n");
    format(&text).unwrap_or(text)
}

impl Server {
    /// The three buttons above each clash in a file, on its `<<<<<<<` line.
    pub(super) fn clash_lenses(&self, uri: &str) -> Vec<Value> {
        let Some(file) = path_of(uri) else {
            return Vec::new();
        };
        let Some(text) = self.text_of(&file) else {
            return Vec::new();
        };
        let lines = Lines::new(&text);
        let uri = uri_of(&file);
        let mut out = Vec::new();
        for clash in clashes(&text) {
            let range = lines.range(Range::new(
                Pos::new(clash.start, 1),
                Pos::new(clash.start, 8),
            ));
            for (title, keeps) in BUTTONS {
                out.push(json!({
                    "range": range,
                    "command": { "title": title, "command": KEEP, "arguments": [uri, clash.start - 1, keeps] },
                }));
            }
        }
        out
    }

    /// `dualInput.keepClash`: asks the editor to put one version of a clash, or both, the author's
    /// first, in the place of its lines and markers, as one edit, which one undo takes back.
    pub(super) fn keep_clash(&mut self, args: &[Value]) -> Result<(), String> {
        let usage = "dualInput.keepClash takes a file's URI, the line of a clash's `<<<<<<<` from 0, and `yours`, `live`, or `both`";
        let file = args
            .first()
            .and_then(Value::as_str)
            .and_then(path_of)
            .ok_or(usage)?;
        let line = args.get(1).and_then(Value::as_u64).ok_or(usage)? as usize + 1;
        let keeps = args.get(2).and_then(Value::as_str).ok_or(usage)?;
        let text = self
            .text_of(&file)
            .ok_or_else(|| format!("couldn't read {}", file.display()))?;
        let clash = clashes(&text)
            .into_iter()
            .find(|c| c.start == line)
            .ok_or_else(|| format!("line {line} of {} starts no clash", file.display()))?;
        // The edit takes its button's title, which the editor's undo names.
        let (label, _) = BUTTONS.iter().find(|(_, k)| *k == keeps).ok_or(usage)?;
        let all: Vec<&str> = text.split_inclusive('\n').collect();
        let take = |lines: std::ops::Range<usize>| all[lines.start - 1..lines.end - 1].concat();
        let kept = match keeps {
            "yours" => take(clash.yours()),
            "live" => take(clash.theirs()),
            _ => take(clash.yours()) + &take(clash.theirs()),
        };
        // The edit ends where the line after `>>>>>>>` starts, or at the file's end when the
        // marker's line is its last and has no line break.
        let last = all[clash.end - 1];
        let end = if last.ends_with('\n') {
            Pos::new(clash.end + 1, 1)
        } else {
            Pos::new(clash.end, last.chars().count() + 1)
        };
        let edit = Edit {
            range: Range::new(Pos::new(clash.start, 1), end),
            text: kept,
        };
        self.apply_edit(&file, &text, vec![edit], label)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A profile as the formatter writes it, whose two entries an author and a live version each
    /// change.
    const BASE: &str = "maker: M
name: Test
status: experimental

aircraft:
  variants:
    a: test-aircraft

state:
  battery:
    name: Battery
    read: L('BATTERY')
    write: L('BATTERY')
  pump:
    name: Fuel pump
    read: L('PUMP')
    write: L('PUMP')
";

    #[test]
    fn a_part_only_one_side_changed_takes_that_sides_lines_and_both_go_in() {
        let mine = BASE.replace("name: Battery", "name: Main battery");
        let live = BASE.replace("read: L('PUMP')", "read: L('FUEL_PUMP')");
        let (text, clashes) = merged(BASE, &live, &mine, "Mia's fix");
        assert_eq!(clashes, 0);
        assert_eq!(
            text,
            BASE.replace("name: Battery", "name: Main battery")
                .replace("read: L('PUMP')", "read: L('FUEL_PUMP')")
        );
        let (unchanged, _) = merged(BASE, BASE, &mine, "");
        assert_eq!(
            unchanged, mine,
            "a live version that didn't move keeps the author's"
        );
    }

    #[test]
    fn the_versions_are_formatted_first_so_a_new_layout_clashes_nowhere() {
        // The versions the author started from and the live one are laid out as an older
        // formatter wrote them, with an entry's fields out of their order and a blank line
        // between the entries, and the author's as the formatter they have.
        let old = BASE
            .replace(
                "    read: L('BATTERY')\n    write: L('BATTERY')\n",
                "    write: L('BATTERY')\n    read: L('BATTERY')\n",
            )
            .replace("\n  pump:", "\n\n  pump:");
        let live = old.replace("name: Battery", "name: Main battery");
        let mine = BASE.replace("write: L('BATTERY')", "write: L('BATTERY_MASTER')");
        assert!(
            diffy::merge(&old, &mine, &live).is_err(),
            "unformatted, the moved lines clash with the live version's name"
        );
        let (text, clashes) = merged(&old, &live, &mine, "Mia's fix");
        assert_eq!(clashes, 0, "{text}");
        assert_eq!(text, mine.replace("name: Battery", "name: Main battery"));
    }

    #[test]
    fn a_part_both_changed_gets_both_between_markers_labeled_for_the_author() {
        let mine = BASE.replace("name: Battery", "name: Main battery");
        let live = BASE.replace("name: Battery", "name: Battery 1");
        let (text, clashes) = merged(BASE, &live, &mine, "Mia's fix");
        assert_eq!(clashes, 1);
        assert!(
            text.contains(
                "  battery:\n<<<<<<< Yours\n    name: Main battery\n=======\n    name: Battery 1\n>>>>>>> Live version (Mia's fix)\n    read: L('BATTERY')\n"
            ),
            "{text}"
        );
        let (unlabeled, _) = merged(BASE, &live, &mine, " ");
        assert!(
            unlabeled.contains("\n>>>>>>> Live version\n"),
            "{unlabeled}"
        );
        // The text keeps the author's line ends, the markers' included.
        let (windows, _) = merged(BASE, &live, &mine.replace('\n', "\r\n"), "Mia's fix");
        assert_eq!(windows, text.replace('\n', "\r\n"));
    }

    /// diffy, as git, takes changes on neighboring lines for one clash, and changes with one
    /// unchanged line between them for two parts that merge.
    #[test]
    fn changes_on_neighboring_lines_clash_and_one_line_apart_merge() {
        let mine = BASE.replace("    write: L('BATTERY')\n", "    write: L('BATTERY_1')\n");
        let neighbor = BASE.replace("    read: L('BATTERY')\n", "    read: L('BATTERY_1')\n");
        let (text, clashes) = merged(BASE, &neighbor, &mine, "");
        assert_eq!(clashes, 1, "{text}");
        let apart = BASE.replace("name: Battery", "name: Battery 1");
        let (text, clashes) = merged(BASE, &apart, &mine, "");
        assert_eq!(clashes, 0, "{text}");
        // An entry added right below the one whose last line the other side changed.
        let added = BASE.replace(
            "    write: L('BATTERY')\n",
            "    write: L('BATTERY')\n  beacon:\n    name: Beacon\n    read: L('BEACON')\n    write: L('BEACON')\n",
        );
        let (text, clashes) = merged(BASE, &added, &mine, "");
        assert_eq!(clashes, 1, "{text}");
    }
}
