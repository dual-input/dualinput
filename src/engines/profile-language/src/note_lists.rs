//! Enter in a list of notes for pilots, in a `notes: |` block: after an item it starts the next,
//! with its `- ` or its number, and after one left empty it ends the list, as an author knows it
//! from Discord's and GitHub's boxes (record/areas/profiles/03-the-extension.md, its note of
//! 2026-12-16).

use profile_engine::next_note_item;

use crate::outline::{self, Block, Outline, indent_of, is_blank};
use crate::{Edit, Pos, Range};

/// What Enter does in a list.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ListEnter {
    /// The new line starts the next item, with this before its text: its indentation and marker.
    Next(String),
    /// The item above was left empty, so this takes its marker away, and the new line takes this
    /// many spaces, the block's own indentation.
    End(Edit, usize),
}

/// The `notes: |` block whose text holds the line `line`, from 0.
pub(crate) fn notes_block<'o>(o: &'o Outline, line: usize) -> Option<&'o Block> {
    o.block_at(line)
        .filter(|(item, b)| item.key().as_deref() == Some("notes") && b.header.starts_with('|'))
        .map(|(_, block)| block)
}

/// What Enter does when it has just started the line `line`, from 1, below an item of a list in
/// notes, or none where no list goes on.
pub fn list_enter(text: &str, line: usize) -> Option<ListEnter> {
    let o = outline::parse(text);
    let above = line.checked_sub(2)?;
    let block = notes_block(&o, above)?;
    // An item's text can go on below its first line, so the list is the item's that the line above
    // is part of.
    let (at, (marker, empty)) = (0..=above)
        .rev()
        .take_while(|&l| block.lines.contains(&l) && !is_blank(o.line(l)))
        .find_map(|l| Some((l, next_note_item(o.line(l))?)))?;
    if empty && at == above && is_blank(o.line(line - 1)) {
        let end = o.line(above).chars().count() + 1;
        return Some(ListEnter::End(
            Edit {
                range: Range::new(Pos::new(above + 1, 1), Pos::new(above + 1, end)),
                text: String::new(),
            },
            block.indent?,
        ));
    }
    let indent = " ".repeat(indent_of(o.line(at)));
    Some(ListEnter::Next(format!("{indent}{marker}")))
}

#[cfg(test)]
mod tests {
    use super::*;

    const HEAD: &str = "maker: M\nnotes: |\n  Then:\n";

    fn next(lines: &str) -> Option<ListEnter> {
        let text = format!("{HEAD}{lines}");
        list_enter(&text, text.matches('\n').count() + 1)
    }

    #[test]
    fn enter_after_an_item_starts_the_next() {
        let goes_on = |lead: &str| Some(ListEnter::Next(lead.into()));
        assert_eq!(next("  - one\n"), goes_on("  - "));
        assert_eq!(next("  - one\n  "), goes_on("  - "));
        assert_eq!(next("  * one\n"), goes_on("  - "));
        assert_eq!(next("  9. one\n"), goes_on("  10. "));
        assert_eq!(next("  1. one\n     goes on\n"), goes_on("  2. "));
        // Enter in an item's middle takes the rest of it along.
        assert_eq!(next("  - one\n  two"), goes_on("  - "));
    }

    #[test]
    fn enter_on_an_empty_item_ends_the_list() {
        let Some(ListEnter::End(edit, indent)) = next("  - one\n  - \n  ") else {
            panic!("the list ends");
        };
        assert_eq!(edit.range, Range::new(Pos::new(5, 1), Pos::new(5, 5)));
        assert_eq!((edit.text.as_str(), indent), ("", 2));
    }

    #[test]
    fn enter_elsewhere_starts_no_item() {
        assert_eq!(next(""), None, "after a paragraph");
        assert_eq!(
            next("  - one\n\n"),
            None,
            "after the blank line that ended a list"
        );
        for text in [
            "import:\n  - a\n",
            "state:\n  a:\n    write: |\n      - a\n",
            "notes: >\n  - a\n",
        ] {
            assert_eq!(
                list_enter(text, text.matches('\n').count() + 1),
                None,
                "{text}"
            );
        }
    }
}
