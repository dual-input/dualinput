//! Test notes: the `@test` comments an author leaves in a profile to say what to check on a test
//! flight, which the extension's Testing panel lists for checking off
//! (record/areas/profiles/03-the-extension.md, its note of 2026-11-29).
//!
//! A note is one line: a comment, `# @test the key holds START`, on its own line or after a value,
//! or a write function's, `// @test …`. The formatter keeps a note's line as written, neither
//! joined to the lines around it nor broken, so the note's text is its line's.

use std::collections::BTreeSet;

use crate::outline::{self, Item};
use crate::{Pos, Range};

/// One `@test` comment.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TestNote {
    /// Where its `@test` starts.
    pub at: Pos,
    /// What it says to check: its text after `@test`, which may be empty.
    pub text: String,
    /// The key of the entry it's about: the one it sits in, or the one below the comment it's
    /// part of, or none outside `entries:`.
    pub entry: Option<String>,
    /// What removing it takes out of the file: its whole line, for a comment on a line of its
    /// own, or the comment and the space before it, for one after a value or a script's code.
    pub remove: Range,
}

/// What a comment's text after its `#` or `//` says to check, when it's a test note.
pub(crate) fn note_text(comment: &str) -> Option<&str> {
    let rest = comment.trim_start().strip_prefix("@test")?;
    (rest.is_empty() || rest.starts_with(char::is_whitespace)).then(|| rest.trim())
}

/// Every test note in a profile's or a module's text, in the order of their lines.
pub fn test_notes(text: &str) -> Vec<TestNote> {
    let o = outline::parse(text);
    // A block's lines are its text, not the file's comments: a write function's, which takes `//`
    // comments, or another's, such as a description's, which takes none.
    let mut script = BTreeSet::new();
    let mut not_comments = BTreeSet::new();
    let mut after_values = Vec::new();
    for (_, item) in o.walk() {
        if let Some(block) = &item.block {
            let lines = block.lines.iter().copied();
            if item.key().as_deref() == Some("write") {
                script.extend(lines);
            } else {
                not_comments.extend(lines);
            }
        }
        not_comments.extend(item.more.iter().copied());
        if let Some(comment) = &item.comment {
            after_values.push((item.line, comment.text.clone()));
        }
    }
    let entries: &[Item] = o.top("entries").map_or(&[], |e| &e.children);
    let entry_of = |line: usize| {
        entries
            .iter()
            .find(|e| e.holds(line) || e.above.contains(&line))
            .and_then(Item::key)
    };
    let last = o.lines.len() - 1;
    let chars = |text: &str| text.chars().count();
    let mut notes = Vec::new();
    let mut note = |line: usize, comment_at: usize, comment: &str| {
        let Some(said) = note_text(comment) else {
            return;
        };
        let text = o.line(line);
        let Some(at) = text[comment_at..].find("@test") else {
            return;
        };
        let before = &text[..comment_at];
        let remove = if !before.trim().is_empty() {
            Range::new(
                Pos::new(line + 1, chars(before.trim_end()) + 1),
                Pos::new(line + 1, chars(text) + 1),
            )
        } else if line < last {
            Range::new(Pos::new(line + 1, 1), Pos::new(line + 2, 1))
        } else {
            // The file's last line, with no line break after it, loses its text alone and leaves
            // the break before it, which the formatter writes at a file's end anyway. Taking the
            // break too would overlap the removal of a note on the line above, which an editor
            // refuses.
            Range::new(Pos::new(line + 1, 1), Pos::new(line + 1, chars(text) + 1))
        };
        notes.push(TestNote {
            at: Pos::new(line + 1, chars(&text[..comment_at + at]) + 1),
            text: said.to_string(),
            entry: entry_of(line),
            remove,
        });
    };
    for (line, text) in o.lines.iter().enumerate() {
        if script.contains(&line) {
            if let Some(at) = script_comment(text) {
                note(line, at, &text[at + 2..]);
            }
        } else if !not_comments.contains(&line) && outline::is_comment(text) {
            let at = text.len() - text.trim_start().len();
            note(line, at, outline::comment_text(text));
        }
    }
    for (line, comment) in after_values {
        // The outline reads a comment after a value from the line with its trailing whitespace
        // cut, so the comment ends where the cut line does. Measured from the whole line, a note
        // with spaces after it would start past its `#`, inside a character for a line with one
        // of more than a byte.
        let text = o.line(line);
        let at = text.trim_end().len() - comment.len();
        note(line, at, comment.strip_prefix('#').unwrap_or(&comment));
    }
    notes.sort_by_key(|n| n.at);
    notes
}

/// The byte where a script line's `//` comment starts: at the line's start, or after a space, so
/// a `//` inside a text such as a URL's starts none.
fn script_comment(line: &str) -> Option<usize> {
    line.match_indices("//")
        .map(|(at, _)| at)
        .find(|&at| line[..at].trim().is_empty() || line[..at].ends_with(char::is_whitespace))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A note on a line of its own, which its removal takes out whole.
    fn note(line: usize, column: usize, text: &str, entry: Option<&str>) -> TestNote {
        TestNote {
            at: Pos::new(line, column),
            text: text.into(),
            entry: entry.map(Into::into),
            remove: Range::new(Pos::new(line, 1), Pos::new(line + 1, 1)),
        }
    }

    /// A note after a value or code, which its removal takes out from column `from` to `to`.
    fn after(
        line: usize,
        column: usize,
        text: &str,
        entry: Option<&str>,
        from: usize,
        to: usize,
    ) -> TestNote {
        TestNote {
            remove: Range::new(Pos::new(line, from), Pos::new(line, to)),
            ..note(line, column, text, entry)
        }
    }

    #[test]
    fn a_comment_starting_at_test_is_a_note_about_the_entry_below_it_or_around_it() {
        let text = "\
# @test the profile loads
entries:
  # @test the key holds START
  magneto:
    name: Magneto
    read: A('RECIP ENG LEFT MAGNETO:1', 'Bool') # @test both magnetos follow
    # @test starts on the first try
  battery:
    name: Battery
";
        assert_eq!(
            test_notes(text),
            [
                note(1, 3, "the profile loads", None),
                note(3, 5, "the key holds START", Some("magneto")),
                after(6, 51, "both magnetos follow", Some("magneto"), 48, 77),
                note(7, 7, "starts on the first try", Some("magneto")),
            ]
        );
    }

    #[test]
    fn a_write_functions_note_is_a_slash_comment_and_a_description_holds_none() {
        let text = "\
entries:
  clock:
    name: Clock
    description: |
      # @test not a comment here
    write: |
      (value) => {
        // @test the clock's mode steps through all four
        write(L('X'), value) // @test and wraps
        const url = 'https://dualinput.app/@test'
        const path = 'a//@test b'
      }
";
        let clock = Some("clock");
        assert_eq!(
            test_notes(text),
            [
                note(8, 12, "the clock's mode steps through all four", clock),
                after(9, 33, "and wraps", clock, 29, 48),
            ]
        );
    }

    #[test]
    fn a_note_on_the_files_last_line_leaves_the_line_break_before_it_to_the_note_above() {
        let notes = test_notes("a: 1\n# @test one\n# @test two");
        assert_eq!(notes[0].remove, Range::new(Pos::new(2, 1), Pos::new(3, 1)));
        assert_eq!(notes[1].remove, Range::new(Pos::new(3, 1), Pos::new(3, 12)));
    }

    #[test]
    fn a_note_with_spaces_after_it_starts_at_its_at_test_and_takes_them_with_it() {
        let notes = test_notes("x:\n  read: L('Y') # @test çalışıyor         \n");
        assert_eq!(notes, [after(2, 18, "çalışıyor", None, 15, 42)]);
    }

    #[test]
    fn only_at_test_as_a_word_starts_a_note() {
        assert_eq!(note_text(" @test"), Some(""));
        assert_eq!(note_text(" @test  two spaces"), Some("two spaces"));
        assert_eq!(note_text(" @tested"), None);
        assert_eq!(note_text(" a @test"), None);
        assert!(test_notes("# @testing\n# write to @test\n").is_empty());
    }
}
