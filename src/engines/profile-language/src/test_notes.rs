//! Test notes: the `@test` comments an author leaves in a profile to say what to check on a test
//! flight, which the extension's Testing panel lists for checking off
//! (record/areas/profiles/03-the-extension.md, its note of 2026-11-29).
//!
//! A note is one line: a comment, `# @test the key holds START`, on its own line or after a value,
//! or a write function's, `// @test …`. The formatter keeps a note's line as written, neither
//! joined to the lines around it nor broken, so the note's text is its line's.
//!
//! An author can leave out the comment's `#` or `//`: YAML reserves `@`, so a line that starts with
//! `@test` doesn't parse, and the formatter, and Enter on the line, write the comment's marker
//! before it (03-the-extension.md, its note of 2026-11-30).

use std::collections::{BTreeMap, BTreeSet};

use profile_engine::tree::note_start;

use crate::outline::{self, Item, Outline, is_open};
use crate::place::expand_tabs;
use crate::{Edit, Pos, Range};

/// One `@test` comment.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TestNote {
    /// Where its `@test` starts.
    pub at: Pos,
    /// What it says to check: its text after `@test`, which may be empty.
    pub text: String,
    /// The key of the entry it's about, or none for a note that touches no entry.
    pub entry: Option<String>,
    /// The field of the entry it's about, by its keys from the entry, as `read` or `write.inc`,
    /// or none for a note about the entry itself or about none.
    pub field: Option<String>,
    /// What removing it takes out of the file: its whole line, for a comment on a line of its
    /// own, or the comment and the space before it, for one after a value or a script's code.
    pub remove: Range,
}

/// What a comment's text after its `#` or `//` says to check, when it's a test note.
pub(crate) fn note_text(comment: &str) -> Option<&str> {
    let at = note_start(comment)?;
    Some(comment[at + "@test".len()..].trim())
}

/// The lines of a text's blocks: a write function's `|` block's, which take `//` comments, and
/// every other block's, such as a description's, which take none. A folded block, `>`, joins its
/// lines with spaces, so a `//` in one would end its script at that line.
pub(crate) fn blocks(o: &Outline) -> (BTreeSet<usize>, BTreeSet<usize>) {
    let mut script = BTreeSet::new();
    let mut text = BTreeSet::new();
    for (_, item) in o.walk() {
        if let Some(block) = &item.block {
            let lines = block.lines.iter().copied();
            if item.key().as_deref() == Some("write") && block.header.starts_with('|') {
                script.extend(lines);
            } else {
                text.extend(lines);
            }
        }
    }
    (script, text)
}

/// Each bare note in a text, a line that's `@test` and what it says with no `#` or `//` before
/// it, by its line from 0, with the marker its comment takes: `//` in a write function's `|` block,
/// and `#` among YAML's lines. Any other block's text, such as a description's, takes no comments,
/// and YAML reads a line that goes on with a value as part of the value, so neither holds one.
pub(crate) fn bare_notes(text: &str) -> Vec<(usize, &'static str)> {
    // YAML refuses a tab in a line's indent, which the formatter's placing counts as 2 spaces, so
    // the outline reads the blocks as placing will.
    let expanded: Vec<String> = text.split('\n').map(expand_tabs).collect();
    let expanded = expanded.join("\n");
    let o = outline::parse(&expanded);
    let (script, mut not_comments) = blocks(&o);
    for (_, item) in o.walk() {
        // YAML reads the lines below a value as part of it only where the value goes on: a plain
        // one with no comment after it, or a quote or a bracket its line leaves open. A line the
        // outline reads as an item though it's no key, as a note without its marker is, holds the
        // lines below it too, which wait for the next pass of `notes_as_comments`.
        let goes_on = item
            .value()
            .is_none_or(|v| is_open(&v.raw) || (!v.quoted() && item.comment.is_none()));
        if goes_on {
            not_comments.extend(item.more.iter().copied());
        }
    }
    o.lines
        .iter()
        .enumerate()
        .filter(|(n, line)| note_start(line).is_some() && !not_comments.contains(n))
        .map(|(n, _)| (n, if script.contains(&n) { "//" } else { "#" }))
        .collect()
}

/// The text with each bare note written as a comment, its marker and a space before its `@test`.
/// A pass may leave a note among the lines another holds, so passes run until one finds none, and
/// each writes at least one marker.
pub(crate) fn notes_as_comments(text: &str) -> String {
    let mut text = text.to_string();
    loop {
        let bare: BTreeMap<usize, &str> = bare_notes(&text).into_iter().collect();
        if bare.is_empty() {
            return text;
        }
        let lines: Vec<String> = text
            .split('\n')
            .enumerate()
            .map(|(n, line)| match bare.get(&n) {
                Some(marker) => {
                    let at = line.len() - line.trim_start().len();
                    format!("{}{marker} {}", &line[..at], &line[at..])
                }
                None => line.to_string(),
            })
            .collect();
        text = lines.join("\n");
    }
}

/// The edit that writes the line `line`, from 1, as a comment if it's a bare note, which Enter at
/// its end makes, so the note an author just typed reads as one at once.
pub fn note_comment(text: &str, line: usize) -> Option<Edit> {
    let at = line.checked_sub(1)?;
    let (_, marker) = bare_notes(text).into_iter().find(|(n, _)| *n == at)?;
    let typed = text.split('\n').nth(at)?;
    let indent = typed.chars().count() - typed.trim_start().chars().count();
    let start = Pos::new(line, indent + 1);
    Some(Edit {
        range: Range::new(start, start),
        text: format!("{marker} "),
    })
}

/// Where a comment is in a text: its line from 0, and the bytes its `#` or `//`, and its text after
/// that, start at, in the line without a `\r` at its end.
pub(crate) struct CommentPlace {
    pub(crate) line: usize,
    pub(crate) marker: usize,
    pub(crate) text: usize,
}

/// Every comment in a text, in the order of their lines: a YAML comment, on a line of its own or
/// after a value, and a write function's `//` comment. A block's lines, such as a description's,
/// are its text, which holds none. Test notes and TODOs are comments these find.
pub(crate) fn comments(text: &str) -> Vec<CommentPlace> {
    // YAML refuses a tab in a line's indent, which the formatter's placing counts as 2 spaces, so
    // the outline reads the blocks as placing will. Expanding a line's indent leaves the rest of it
    // as typed, so a comment measured from the line's end, or from its first text, holds in either.
    let expanded: Vec<String> = text.split('\n').map(expand_tabs).collect();
    let expanded = expanded.join("\n");
    let o = outline::parse(&expanded);
    let (script, text_blocks) = blocks(&o);
    let lines: Vec<&str> = text
        .split('\n')
        .map(|l| l.strip_suffix('\r').unwrap_or(l))
        .collect();
    // Each comment's line, with the byte its marker starts at and the marker's length.
    let mut found: BTreeMap<usize, (usize, usize)> = BTreeMap::new();
    for (_, item) in o.walk() {
        if let Some(comment) = &item.comment {
            // The outline reads a comment after a value from the line with its trailing
            // whitespace cut, so the comment ends where the cut line does. Measured from the whole
            // line, a note with spaces after it would start past its `#`, inside a character for a
            // line with one of more than a byte.
            let at = lines[item.line].trim_end().len() - comment.text.len();
            found.insert(item.line, (at, 1));
        }
    }
    for (n, line) in lines.iter().enumerate() {
        if script.contains(&n) {
            if let Some(at) = script_comment(line) {
                found.insert(n, (at, 2));
            }
        } else if !text_blocks.contains(&n) && outline::is_comment(line) {
            found.insert(n, (line.len() - line.trim_start().len(), 1));
        }
    }
    found
        .into_iter()
        .map(|(line, (marker, length))| CommentPlace {
            line,
            marker,
            text: marker + length,
        })
        .collect()
}

/// Every test note in a profile's or a module's text, in the order of their lines.
pub fn test_notes(text: &str) -> Vec<TestNote> {
    let o = outline::parse(text);
    // What each line's note would be about, an entry and a field of it, by what the note touches:
    // the item its line is the head of, or whose script it's in, or the item right below a comment
    // with no blank line between them. A note anywhere else, before a blank line, after an entry's
    // last field, or outside `state:`, is about none, since the item nearest it may be one it
    // has nothing to do with.
    let mut places: BTreeMap<usize, Place> = BTreeMap::new();
    for (path, item) in o.walk() {
        if let Some(block) = &item.block
            && let Some(place) = place_of(&path, item)
        {
            places.extend(block.lines.iter().map(|&l| (l, place.clone())));
        }
        let Some(place) = place_of(&path, item) else {
            continue;
        };
        places.insert(item.line, place.clone());
        for &line in &item.above {
            let touching = (line..item.line).all(|l| outline::is_comment(o.line(l)));
            if touching {
                places.insert(line, place.clone());
            }
        }
    }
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
        let (entry, field) = places.get(&line).cloned().unzip();
        notes.push(TestNote {
            at: Pos::new(line + 1, chars(&text[..comment_at + at]) + 1),
            text: said.to_string(),
            entry,
            field: field.flatten(),
            remove,
        });
    };
    for c in comments(text) {
        note(c.line, c.marker, &o.line(c.line)[c.text..]);
    }
    notes
}

/// An entry's key, and the keys from it down to one of its fields, joined by `.`, or none for the
/// entry itself.
type Place = (String, Option<String>);

/// What an item under `state:` is, by `path`, the keys above it: an entry, or one of an entry's
/// fields, a list's item taking its list's. None for an item outside `state:`.
fn place_of(path: &[String], item: &Item) -> Option<Place> {
    if path.first().map(String::as_str) != Some("state") {
        return None;
    }
    let Some(entry) = path.get(1) else {
        return item.key().map(|key| (key, None));
    };
    let mut keys = path[2..].to_vec();
    keys.extend(item.key());
    Some((entry.clone(), (!keys.is_empty()).then(|| keys.join("."))))
}

/// The byte where a script line's `//` comment starts: the first `//` outside the line's strings
/// and its `/* */` comments, so a `//` inside a text such as a URL's starts none. The formatter
/// writes a TODO's word in the comment this finds, so a `//` it took inside a string would change
/// what the script does. Every character it looks for is ASCII, which no byte of a longer
/// character in UTF-8 can be, so it reads the line's bytes.
pub(crate) fn script_comment(line: &str) -> Option<usize> {
    let bytes = line.as_bytes();
    let mut quote = None;
    let mut at = 0;
    while at < bytes.len() {
        match (quote, bytes[at]) {
            (Some(_), b'\\') => at += 1,
            (Some(q), c) if c == q => quote = None,
            (Some(_), _) => {}
            (None, q @ (b'\'' | b'"' | b'`')) => quote = Some(q),
            (None, b'/') if bytes.get(at + 1) == Some(&b'/') => return Some(at),
            // A `/* */` comment that runs past the line's end holds the rest of it.
            (None, b'/') if bytes.get(at + 1) == Some(&b'*') => {
                at += 2 + line[at + 2..].find("*/")? + 1;
            }
            (None, _) => {}
        }
        at += 1;
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    /// What a note is about: an entry, and a field of it.
    type About<'a> = (Option<&'a str>, Option<&'a str>);

    const NOTHING: About = (None, None);

    /// A note on a line of its own, which its removal takes out whole.
    fn note(line: usize, column: usize, text: &str, (entry, field): About) -> TestNote {
        TestNote {
            at: Pos::new(line, column),
            text: text.into(),
            entry: entry.map(Into::into),
            field: field.map(Into::into),
            remove: Range::new(Pos::new(line, 1), Pos::new(line + 1, 1)),
        }
    }

    /// A note after a value or code, which its removal takes out from column `from` to `to`.
    fn after(
        line: usize,
        column: usize,
        text: &str,
        about: About,
        from: usize,
        to: usize,
    ) -> TestNote {
        TestNote {
            remove: Range::new(Pos::new(line, from), Pos::new(line, to)),
            ..note(line, column, text, about)
        }
    }

    #[test]
    fn a_note_is_about_the_entry_or_field_it_touches_and_about_none_where_it_touches_none() {
        let text = "\
# @test the profile loads
state:
  # @test the key holds START
  magneto:
    name: Magneto
    # @test reads both magnetos
    # each one's own switch
    read: A('RECIP ENG LEFT MAGNETO:1', 'Bool') # @test both magnetos follow
    # @test starts on the first try
  # @test somewhere between entries

  com:
    name: COM
    write:
      # @test steps one channel
      inc: K('COM_RADIO_WHOLE_INC')
";
        assert_eq!(
            test_notes(text),
            [
                note(1, 3, "the profile loads", NOTHING),
                note(3, 5, "the key holds START", (Some("magneto"), None)),
                note(6, 7, "reads both magnetos", (Some("magneto"), Some("read"))),
                after(
                    8,
                    51,
                    "both magnetos follow",
                    (Some("magneto"), Some("read")),
                    48,
                    77
                ),
                note(9, 7, "starts on the first try", NOTHING),
                note(10, 5, "somewhere between entries", NOTHING),
                note(15, 9, "steps one channel", (Some("com"), Some("write.inc"))),
            ]
        );
    }

    #[test]
    fn a_write_functions_note_is_a_slash_comment_and_a_description_holds_none() {
        let text = "\
state:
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
        const said = \"it's // @test\" + 'a // @test'
        /* don't */ write(L('Y'), 1) // @test after one
      }
";
        let clock = (Some("clock"), Some("write"));
        assert_eq!(
            test_notes(text),
            [
                note(8, 12, "the clock's mode steps through all four", clock),
                after(9, 33, "and wraps", clock, 29, 48),
                after(13, 41, "after one", clock, 37, 56),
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
        assert_eq!(notes, [after(2, 18, "çalışıyor", NOTHING, 15, 42)]);
    }

    #[test]
    fn a_bare_note_takes_the_marker_its_place_takes_and_none_in_a_text_or_a_value() {
        let text = "\
@test the profile loads
state:
  clock:
    name: Clock @test part of the name
    description: |
      @test part of the description
    @test reads the clock
    read: L('X')
    write: |
      (value) => {
        @test the mode steps
        write(L('X'), value)
      }
  folded:
    write: >
      @test a folded script's text
    @tested
";
        assert_eq!(bare_notes(text), [(0, "#"), (6, "#"), (10, "//")]);
        let inserted = |line: usize, column: usize, marker: &str| Edit {
            range: Range::new(Pos::new(line, column), Pos::new(line, column)),
            text: marker.into(),
        };
        assert_eq!(note_comment(text, 7), Some(inserted(7, 5, "# ")));
        assert_eq!(note_comment(text, 11), Some(inserted(11, 9, "// ")));
        for line in [0, 4, 6, 8, 16, 17, 99] {
            assert_eq!(note_comment(text, line), None, "line {line}");
        }
        assert_eq!(
            notes_as_comments("a:\r\n  b: 1\r\n  @test  two  spaces\r\n@test"),
            "a:\r\n  b: 1\r\n  # @test  two  spaces\r\n# @test"
        );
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
