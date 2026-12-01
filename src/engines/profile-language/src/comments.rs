//! Comments: headings, dividers, and the reflow of a comment's paragraphs to 100 columns
//! (record/areas/profiles/03-the-extension.md, "Comments", and its note of 2026-11-29).
//!
//! A formatter can't tell a line break an author meant from one they didn't, so a line holding
//! only `#` ends a paragraph, and a line that looks laid out by hand keeps its line: a heading, a
//! line with more than one space after its `#` that doesn't go on with a list item, a line with
//! two spaces in a row, a line that starts with an entry's key or a field and a colon, an entry
//! set aside, a test note, `# @test …`, whose line is the note the Testing panel lists, and a
//! TODO, `# TODO …`, whose word the editor colors. A list item starts a line of its own, and the
//! lines under it indented to its first word go on with it. A paragraph's wrapped line never
//! opens with `todo` or `@test`, which would read as a TODO or a note on the next format.

use profile_engine::is_entry_key;

use crate::test_notes::note_text;
use crate::todos::opens_todo;

/// The column a comment's paragraphs fill to.
pub(crate) const WIDTH: usize = 100;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Level {
    /// `# ═══ TITLE ═══…`
    Section,
    /// `# ── Title ──…`
    Subsection,
}

/// A heading's level and title, from a comment's text after its `#`, in Layout's forms or
/// fsc-editor's: a run of 2 or more of `═` or `=` for a section, and of `─` or `-` for a
/// subsection, a space, the title, and a closing run, which the reader skips (fsc-editor,
/// `docs/profile-format.md`). A single `-` starts a list item, so it starts no heading.
pub(crate) fn heading(text: &str) -> Option<(Level, &str)> {
    let body = text.trim();
    let first = body.chars().next()?;
    let (level, family) = rule_family(first)?;
    let run = body.chars().take_while(|c| *c == first).count();
    let rest = &body[run * first.len_utf8()..];
    if run < 2 || !rest.starts_with(' ') {
        return None;
    }
    let mut title = rest.trim();
    if let Some(space) = title.rfind(' ') {
        let tail = &title[space + 1..];
        if tail.chars().all(|c| family.contains(&c)) {
            title = title[..space].trim_end();
        }
    } else if title.chars().all(|c| family.contains(&c)) {
        return None;
    }
    (!title.is_empty()).then_some((level, title))
}

/// A heading as Layout writes it, from its `#`, with its rule running on to `width` columns, as a
/// comment's paragraphs fill to, so a section stands out as a line across the file in any editor.
/// A title too long for that still gets two of the rule's characters.
pub(crate) fn heading_line(level: Level, title: &str, width: usize) -> String {
    let (rule, head) = match level {
        Level::Section => ("═", format!("# ═══ {title} ")),
        Level::Subsection => ("─", format!("# ── {title} ")),
    };
    let fill = width.saturating_sub(head.chars().count()).max(2);
    format!("{head}{}", rule.repeat(fill))
}

/// The level a rule's character draws, and the characters of its family.
fn rule_family(c: char) -> Option<(Level, &'static [char])> {
    match c {
        '═' | '=' => Some((Level::Section, &['═', '='])),
        '─' | '-' => Some((Level::Subsection, &['─', '-'])),
        _ => None,
    }
}

/// A divider's look, from a comment's text after its `#`: a heading with no title, as `═══`,
/// `──`, `===`, or `---`, 2 characters or more of one family with nothing else but spaces. The
/// outline leaves a divider out, so it ends no section. `divider` in the profile grammar,
/// src/apps/profile-extension/syntaxes/dualinput-profile.tmLanguage.json, reads one the same way
/// to give it a section's look, so change both together.
pub(crate) fn divider(text: &str) -> Option<Level> {
    let mut rule = text.chars().filter(|c| *c != ' ');
    let (level, family) = rule_family(rule.next()?)?;
    let mut count = 1;
    for c in rule {
        if !family.contains(&c) {
            return None;
        }
        count += 1;
    }
    (count >= 2).then_some(level)
}

/// A divider as Layout writes it, from its `#`: a rule of its level's character to `width`
/// columns.
pub(crate) fn divider_line(level: Level, width: usize) -> String {
    let rule = match level {
        Level::Section => "═",
        Level::Subsection => "─",
    };
    format!("# {}", rule.repeat(width.saturating_sub(2).max(2)))
}

/// One line of a comment as the formatter writes it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct Written {
    /// From its `#`.
    pub(crate) text: String,
    pub(crate) heading: bool,
}

/// What one line of a comment is.
enum Kind<'a> {
    Break,
    Heading(Level, &'a str),
    Divider(Level),
    Kept,
    /// A list item: its marker, as `- ` or `1. `, and its text.
    Item(&'a str, &'a str),
    /// A line that goes on with the list item above it.
    Continued(&'a str),
    Prose(&'a str),
}

/// A paragraph being gathered: a list item's marker, if it's one, and its words.
struct Paragraph<'a> {
    marker: Option<&'a str>,
    words: Vec<&'a str>,
}

/// The lines of one comment, each its text after its `#`, written as the formatter writes them
/// at `indent`.
pub(crate) fn reflow(texts: &[&str], indent: usize) -> Vec<Written> {
    let width = WIDTH.saturating_sub(indent);
    let mut out = Vec::new();
    let mut open: Option<Paragraph> = None;
    for text in texts {
        let text = text.trim_end();
        let item_width = open
            .as_ref()
            .and_then(|p| p.marker)
            .map(|m| m.chars().count());
        match kind(text, item_width) {
            Kind::Prose(words) => match &mut open {
                Some(p) if p.marker.is_none() => p.words.extend(words.split(' ')),
                _ => {
                    flush(&mut open, width, &mut out);
                    open = Some(Paragraph {
                        marker: None,
                        words: words.split(' ').collect(),
                    });
                }
            },
            Kind::Continued(words) => {
                if let Some(p) = &mut open {
                    p.words.extend(words.split(' '));
                }
            }
            Kind::Item(marker, words) => {
                flush(&mut open, width, &mut out);
                open = Some(Paragraph {
                    marker: Some(marker),
                    words: words.split(' ').filter(|w| !w.is_empty()).collect(),
                });
            }
            Kind::Break => {
                flush(&mut open, width, &mut out);
                out.push(Written {
                    text: "#".into(),
                    heading: false,
                });
            }
            Kind::Heading(level, title) => {
                flush(&mut open, width, &mut out);
                out.push(Written {
                    text: heading_line(level, title, width),
                    heading: true,
                });
            }
            Kind::Divider(level) => {
                flush(&mut open, width, &mut out);
                out.push(Written {
                    text: divider_line(level, width),
                    heading: false,
                });
            }
            Kind::Kept => {
                flush(&mut open, width, &mut out);
                out.push(Written {
                    text: format!("#{text}"),
                    heading: false,
                });
            }
        }
    }
    flush(&mut open, width, &mut out);
    out
}

/// What a comment's line is, from its text after its `#`. `item` is the width of the marker of a
/// list item it may go on with.
fn kind(text: &str, item: Option<usize>) -> Kind<'_> {
    if text.trim().is_empty() {
        return Kind::Break;
    }
    if let Some((level, title)) = heading(text) {
        return Kind::Heading(level, title);
    }
    if let Some(level) = divider(text) {
        return Kind::Divider(level);
    }
    if note_text(text).is_some() || todo(text) {
        return Kind::Kept;
    }
    let Some(line) = text.strip_prefix(' ') else {
        return Kind::Kept;
    };
    let content = line.trim_start();
    if line.len() > content.len() {
        let under_item = item == Some(line.len() - content.len());
        return if under_item && plain_prose(content) {
            Kind::Continued(content)
        } else {
            Kind::Kept
        };
    }
    if !plain_prose(line) {
        return Kind::Kept;
    }
    match marker(line) {
        Some(m) => Kind::Item(&line[..m], &line[m..]),
        None => Kind::Prose(line),
    }
}

/// Whether a comment's text after its `#` starts with the word `TODO`, as `# TODO: find the
/// variable`. A TODO keeps its line, since the editor colors its word only at a comment's start,
/// and a reflow would join it into the line above. `todo` in the profile grammar,
/// src/apps/profile-extension/syntaxes/dualinput-profile.tmLanguage.json, reads one the same way to
/// color it, and todos.rs writes a comment's opening `todo` in any case as this reads it, so change
/// the three together.
fn todo(text: &str) -> bool {
    text.trim_start()
        .strip_prefix("TODO")
        .is_some_and(|rest| rest.is_empty() || rest.starts_with([' ', '\t', ':']))
}

/// Whether a line's text reads as prose: no two spaces in a row, as an aligned table has, and no
/// entry's key or field and a colon at its start, as an entry set aside has.
fn plain_prose(text: &str) -> bool {
    if text.contains("  ") {
        return false;
    }
    let set_aside = text
        .split_once(':')
        .is_some_and(|(key, rest)| is_entry_key(key) && (rest.is_empty() || rest.starts_with(' ')));
    !set_aside
}

/// The bytes of a list item's marker, as `- `, `* `, or `12. `, at a line's start.
fn marker(line: &str) -> Option<usize> {
    if line.starts_with("- ") || line.starts_with("* ") {
        return Some(2);
    }
    let digits = line.chars().take_while(char::is_ascii_digit).count();
    (digits > 0 && line[digits..].starts_with(". ")).then_some(digits + 2)
}

/// Writes the open paragraph, filled to `width`, a list item's lines under its first word.
fn flush(open: &mut Option<Paragraph>, width: usize, out: &mut Vec<Written>) {
    let Some(p) = open.take() else {
        return;
    };
    let marker = p.marker.unwrap_or("");
    let first = format!("# {marker}");
    let rest = format!("# {}", " ".repeat(marker.chars().count()));
    // Each word, but a line's first, takes a space before it, which this counts after each.
    let taken = |words: &[&str]| words.iter().map(|w| w.chars().count() + 1).sum::<usize>();
    let mut lines: Vec<Vec<&str>> = Vec::new();
    let mut line: Vec<&str> = Vec::new();
    for &word in p.words.iter().filter(|w| !w.is_empty()) {
        let fits = first.chars().count() + taken(&line) + word.chars().count() <= width;
        if !line.is_empty() && !fits {
            // A line that opens with `todo` or `@test` reads as a TODO or a test note on the next
            // format, which keeps it apart from its paragraph, so the word before it goes down too.
            let mut next = Vec::new();
            while line.len() > 1 && opens_kept(next.first().copied().unwrap_or(word)) {
                next.insert(0, line.pop().expect("a word"));
            }
            lines.push(std::mem::replace(&mut line, next));
        }
        line.push(word);
    }
    lines.push(line);
    for (n, words) in lines.iter().enumerate() {
        let lead = if n == 0 { &first } else { &rest };
        out.push(Written {
            text: format!("{lead}{}", words.join(" ")).trim_end().to_string(),
            heading: false,
        });
    }
}

/// Whether a comment line opening with `word` keeps its line, as a TODO or a test note does.
fn opens_kept(word: &str) -> bool {
    opens_todo(word) || note_text(word).is_some()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn texts(lines: &[Written]) -> Vec<&str> {
        lines.iter().map(|l| l.text.as_str()).collect()
    }

    #[test]
    fn headings_in_fsc_editors_forms_read_as_layouts() {
        assert_eq!(
            heading(" ═══ ELECTRICAL ════════"),
            Some((Level::Section, "ELECTRICAL"))
        );
        assert_eq!(
            heading(" --- Hot Battery Bus ---"),
            Some((Level::Subsection, "Hot Battery Bus"))
        );
        assert_eq!(heading(" === TRIMS ==="), Some((Level::Section, "TRIMS")));
        assert_eq!(
            heading(" ── Breakers"),
            Some((Level::Subsection, "Breakers"))
        );
        assert_eq!(heading(" ════════"), None);
        assert_eq!(heading(" - a list item"), None);
        assert_eq!(heading(" --flag"), None);
        assert_eq!(heading(" -- Covers"), Some((Level::Subsection, "Covers")));
        assert_eq!(heading(" == TRIMS"), Some((Level::Section, "TRIMS")));
    }

    #[test]
    fn a_heading_with_no_title_is_a_divider_to_the_width() {
        for (text, level) in [
            (" ═══", Level::Section),
            (" ══ ══", Level::Section),
            (" ===", Level::Section),
            (" ──", Level::Subsection),
            (" --- ", Level::Subsection),
        ] {
            assert_eq!(divider(text), Some(level), "{text}");
        }
        for text in [" -", " ═─", " ═══ ELECTRICAL", " a"] {
            assert_eq!(divider(text), None, "{text}");
        }
        let lines = reflow(&[" ═══", " --"], 2);
        assert_eq!(lines[0].text, format!("# {}", "═".repeat(96)));
        assert_eq!(lines[1].text, format!("# {}", "─".repeat(96)));
        assert!(lines.iter().all(|l| !l.heading));
    }

    #[test]
    fn a_headings_rule_runs_on_to_the_width_at_its_indent() {
        let lines = reflow(&[" ═══ ELECTRICAL", " --- Breakers ---"], 2);
        assert_eq!(
            lines[0].text,
            format!("# ═══ ELECTRICAL {}", "═".repeat(81))
        );
        assert_eq!(lines[1].text, format!("# ── Breakers {}", "─".repeat(84)));
        assert!(lines.iter().all(|l| l.text.chars().count() == WIDTH - 2));
        let long = "T".repeat(120);
        assert_eq!(
            heading_line(Level::Section, &long, WIDTH),
            format!("# ═══ {long} ══")
        );
    }

    #[test]
    fn a_paragraph_fills_to_the_width_and_a_lone_hash_ends_it() {
        let long = " word".repeat(30);
        let lines = reflow(&[&long, " tail", "", " next"], 0);
        assert!(lines[0].text.chars().count() <= WIDTH);
        assert!(lines[1].text.ends_with("tail"));
        assert_eq!(texts(&lines[2..]), ["#", "# next"]);
    }

    #[test]
    fn a_list_item_reflows_under_its_first_word() {
        let lines = reflow(&[" - one", "   two", " 1. three", "    four"], 0);
        assert_eq!(texts(&lines), ["# - one two", "# 1. three four"]);
    }

    #[test]
    fn a_wrapped_line_never_opens_with_a_todo_or_a_notes_word() {
        // 19 words fill a line to the width, so the 20th would open the next.
        let filled = " word".repeat(19);
        for opener in ["todo", "Todo:", "TODO", "@test"] {
            let lines = reflow(&[format!("{filled} {opener} later").as_str()], 0);
            assert_eq!(
                texts(&lines),
                [
                    format!("#{}", " word".repeat(18)),
                    format!("# word {opener} later")
                ],
                "{opener}"
            );
        }
        let lines = reflow(&[format!("{filled} todos later").as_str()], 0);
        assert_eq!(texts(&lines)[1], "# todos later");
    }

    #[test]
    fn lines_laid_out_by_hand_keep_their_lines() {
        let lines = reflow(
            &[
                " prose",
                "   diagram",
                " a  table",
                " read: L('X')",
                " A known limit: as",
                " goes on",
                format!(" @test {}", "long ".repeat(25)).as_str(),
                " after it",
                " TODO: find the variable",
                " goes on",
                " TODOS reflow",
            ],
            0,
        );
        assert_eq!(
            texts(&lines),
            [
                "# prose",
                "#   diagram",
                "# a  table",
                "# read: L('X')",
                "# A known limit: as goes on",
                format!("# @test {}", "long ".repeat(25).trim_end()).as_str(),
                "# after it",
                "# TODO: find the variable",
                "# goes on TODOS reflow",
            ]
        );
    }
}
