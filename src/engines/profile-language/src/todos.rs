//! TODOs: comments whose text starts with the word `TODO`, which the editor shows in bold yellow
//! (record/areas/profiles/03-the-extension.md, its note of 2026-11-30).
//!
//! The editor colors the word only in capitals, so an author's `todo` or `Todo` would read as any
//! other comment. The formatter, and Enter at the end of the line, write a comment's opening `todo`
//! in any case as `TODO`, and put a colon right after it when the text after it starts with a
//! letter, a digit, a quote, or a backtick, as `# todo find it` becomes `# TODO: find it`. Text
//! that starts with anything else, such as `- find it`, may be a separator or a tag of the
//! author's, so it stays as typed (03-the-extension.md, its note of 2026-12-01).
//!
//! `todo` in comments.rs and `todo` in the profile grammar,
//! src/apps/profile-extension/syntaxes/dualinput-profile.tmLanguage.json, match the word as this
//! writes it, followed by the same space, tab, colon, or line's end, so change the three together.

use std::collections::BTreeMap;

use crate::test_notes::comments;
use crate::{Edit, Pos, Range};

/// A TODO's word on line `line`, from 0, typed as the bytes `start..end` hold it, to be written
/// as `written`.
#[derive(Debug, PartialEq, Eq)]
struct Word {
    line: usize,
    start: usize,
    end: usize,
    written: &'static str,
}

/// The bytes a TODO's word takes at the start of a comment's text after its `#` or `//`: `todo` in
/// any case, followed by a space, a tab, a colon, or the text's end.
fn word_at(comment: &str) -> Option<(usize, usize)> {
    let start = comment.len() - comment.trim_start_matches([' ', '\t']).len();
    let end = start + "todo".len();
    let typed = comment.get(start..end)?;
    let ends = comment[end..]
        .chars()
        .next()
        .is_none_or(|c| matches!(c, ' ' | '\t' | ':'));
    (typed.eq_ignore_ascii_case("todo") && ends).then_some((start, end))
}

/// Whether a comment's text after its `#` or `//` starts with a TODO's word, in any case.
pub(crate) fn opens_todo(comment: &str) -> bool {
    word_at(comment).is_some()
}

/// How a comment's text after its `#` or `//` writes its TODO's word: where the word starts and
/// ends in the text, and its written form, or none when the text starts with no TODO, or one
/// already written so.
fn todo_word(comment: &str) -> Option<(usize, usize, &'static str)> {
    let (start, end) = word_at(comment)?;
    let rest = &comment[end..];
    let after = rest.trim_start_matches([' ', '\t']);
    let colon = rest.starts_with([' ', '\t'])
        && after.starts_with(|c: char| c.is_alphanumeric() || matches!(c, '\'' | '"' | '`'));
    let written = if colon { "TODO:" } else { "TODO" };
    (&comment[start..end] != written).then_some((start, end, written))
}

/// Each TODO's word in a text to write anew, in each comment `comments` finds, so a `# todo` in a
/// block that takes no comments, such as a description's, stays.
fn words(text: &str) -> Vec<Word> {
    let lines: Vec<&str> = text
        .split('\n')
        .map(|l| l.strip_suffix('\r').unwrap_or(l))
        .collect();
    comments(text)
        .into_iter()
        .filter_map(|c| {
            let (start, end, written) = todo_word(&lines[c.line][c.text..])?;
            Some(Word {
                line: c.line,
                start: c.text + start,
                end: c.text + end,
                written,
            })
        })
        .collect()
}

/// The text with each TODO's word written as the editor colors it.
pub(crate) fn todos_written(text: &str) -> String {
    let words: BTreeMap<usize, Word> = words(text).into_iter().map(|w| (w.line, w)).collect();
    if words.is_empty() {
        return text.to_string();
    }
    let lines: Vec<String> = text
        .split('\n')
        .enumerate()
        .map(|(n, line)| match words.get(&n) {
            Some(w) => format!("{}{}{}", &line[..w.start], w.written, &line[w.end..]),
            None => line.to_string(),
        })
        .collect();
    lines.join("\n")
}

/// The edit that writes the TODO's word on line `line`, from 1, as the editor colors it, which
/// Enter at the line's end makes, so the TODO an author just typed shows as one at once.
pub fn todo_written(text: &str, line: usize) -> Option<Edit> {
    let at = line.checked_sub(1)?;
    let word = words(text).into_iter().find(|w| w.line == at)?;
    let typed = text.split('\n').nth(at)?;
    let column = |byte: usize| typed[..byte].chars().count() + 1;
    Some(Edit {
        range: Range::new(
            Pos::new(line, column(word.start)),
            Pos::new(line, column(word.end)),
        ),
        text: word.written.into(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn todo_in_any_case_as_a_comments_first_word_is_written_in_capitals() {
        for (typed, written) in [
            (" todo find the variable", " TODO: find the variable"),
            (" TODO find the variable", " TODO: find the variable"),
            (" Todo: find the variable", " TODO: find the variable"),
            (" ToDo\tfind it", " TODO:\tfind it"),
            (" todo  'L:X' isn't found", " TODO:  'L:X' isn't found"),
            (" todo `L:X` isn't found", " TODO: `L:X` isn't found"),
            (" todo 2 left", " TODO: 2 left"),
            (" todo", " TODO"),
            ("todo", "TODO"),
            (" todo   ", " TODO   "),
            (" todo - find it", " TODO - find it"),
        ] {
            let (start, end, word) = todo_word(typed).unwrap_or_else(|| panic!("{typed:?}"));
            let out = format!("{}{word}{}", &typed[..start], &typed[end..]);
            assert_eq!(out, written, "{typed:?}");
        }
        for kept in [
            " TODO",
            " TODO: find it",
            " TODO - find it",
            " todos",
            " todolist",
            " todo-list",
            " the todo list",
            " @test todo",
            "",
        ] {
            assert_eq!(todo_word(kept), None, "{kept:?}");
        }
    }

    #[test]
    fn a_todo_is_written_in_comments_and_left_in_a_text() {
        let text = "\
# todo the profile
state:
  clock:
    name: Clock # todo the name
    description: |
      # todo part of the description
    read: L('X')
    write: |
      (value) => {
        // todo the mode steps
        write(L('X'), value) // todo and wraps
        const url = 'a // todo b'
      }
\t# todo tabbed\r
";
        assert_eq!(
            todos_written(text),
            text.replace("# todo the", "# TODO: the")
                .replace("// todo", "// TODO:")
                .replace("# todo tabbed", "# TODO: tabbed")
                .replace("'a // TODO: b'", "'a // todo b'")
        );
        assert_eq!(
            todo_written(text, 4),
            Some(Edit {
                range: Range::new(Pos::new(4, 19), Pos::new(4, 23)),
                text: "TODO:".into(),
            })
        );
        assert_eq!(
            todo_written(text, 11).map(|e| e.range),
            Some(Range::new(Pos::new(11, 33), Pos::new(11, 37)))
        );
        for line in [0, 2, 6, 12, 99] {
            assert_eq!(todo_written(text, line), None, "line {line}");
        }
    }
}
