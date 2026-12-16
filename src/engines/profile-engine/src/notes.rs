//! The markup notes for pilots take, in a profile's `notes` block and an entry's `notes`:
//! paragraphs, a blank line apart; lists of `- ` items; lists of `1. ` items; `**bold**`; and
//! `_underline_` (record/areas/profiles/01-format-and-delivery.md's note of 2026-12-16).
//!
//! It's a little of Markdown, which authors know from Discord and GitHub, with underline where
//! Markdown has italic, since home draws the notes in a handwriting that has no italic. It also
//! reads what an author types out of habit, `*word*` and `__word__` for an underline and `* ` and
//! `+ ` for a list item, and the formatter writes each in the form above.
//!
//! The checker, the formatter, and the core all read notes through `blocks`, so what an author's
//! editor says of a text is what pilots see.

use serde::{Deserialize, Serialize};

/// A part of notes, as home lays one out below another.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum NoteBlock {
    Paragraph(Vec<NoteSpan>),
    Bullets(Vec<Vec<NoteSpan>>),
    /// Items numbered from `first`.
    Numbers {
        first: u32,
        items: Vec<Vec<NoteSpan>>,
    },
}

/// A run of text in one look.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct NoteSpan {
    pub text: String,
    pub bold: bool,
    pub underline: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Marker {
    None,
    Bullet,
    Number(u32),
}

impl Marker {
    fn same_list(self, other: Marker) -> bool {
        matches!(
            (self, other),
            (Marker::Bullet, Marker::Bullet) | (Marker::Number(_), Marker::Number(_))
        )
    }
}

/// A paragraph or a list item as typed, its lines joined with spaces.
#[derive(Debug)]
struct Part {
    marker: Marker,
    chars: Vec<char>,
    /// Where each of `chars` is in the whole text, in characters.
    at: Vec<usize>,
    /// Whether a blank line comes before it.
    apart: bool,
}

impl Part {
    /// Adds a character, a run of spaces as one, as a page shows it.
    fn push(&mut self, c: char, at: usize) {
        let c = if c.is_whitespace() { ' ' } else { c };
        if c != ' ' || self.chars.last().is_some_and(|last| *last != ' ') {
            self.chars.push(c);
            self.at.push(at);
        }
    }
}

/// Notes as pilots see them. Each line break inside a paragraph or an item reads as a space, so an
/// author breaks lines where the file reads best.
pub fn blocks(text: &str) -> Vec<NoteBlock> {
    let mut out: Vec<NoteBlock> = Vec::new();
    for part in parts(text) {
        let spans = spans(&part.chars).0;
        match (part.marker, out.last_mut()) {
            (Marker::None, _) => out.push(NoteBlock::Paragraph(spans)),
            (Marker::Bullet, Some(NoteBlock::Bullets(items))) => items.push(spans),
            (Marker::Bullet, _) => out.push(NoteBlock::Bullets(vec![spans])),
            (Marker::Number(_), Some(NoteBlock::Numbers { items, .. })) => items.push(spans),
            (Marker::Number(first), _) => out.push(NoteBlock::Numbers {
                first,
                items: vec![spans],
            }),
        }
    }
    out
}

/// Notes in the one form the formatter writes, each line filled to `width`: `- ` before a list's
/// items, a numbered list counted from its first number, `**bold**`, and `_underline_`. None for a
/// text that holds a line pilots see as typed, such as a table's, which a fill would join to the
/// next, and for one the form would change the meaning of.
pub fn written(text: &str, width: usize) -> Option<String> {
    if text.trim().is_empty() || !line_problems(text).is_empty() {
        return None;
    }
    let mut out: Vec<String> = Vec::new();
    let mut last = Marker::None;
    let mut number = 0;
    for (i, part) in parts(text).iter().enumerate() {
        let goes_on = part.marker.same_list(last);
        let lead = match part.marker {
            Marker::None => String::new(),
            Marker::Bullet => "- ".into(),
            Marker::Number(first) => {
                number = if goes_on { number + 1 } else { first };
                format!("{number}. ")
            }
        };
        if i > 0 && !goes_on && (part.marker == Marker::None || part.apart) {
            out.push(String::new());
        }
        fill(&lead, &respelled(&part.chars), width, &mut out);
        last = part.marker;
    }
    let out = out.join("\n");
    (blocks(&out) == blocks(text)).then_some(out)
}

/// For a line that starts a list item, what starts the item after it, as `- ` or `3. `, and whether
/// the line holds nothing else, as an author leaves one when a list is done.
pub fn next_item(line: &str) -> Option<(String, bool)> {
    let (word, rest) = line.trim().split_once(' ').unwrap_or((line.trim(), ""));
    let next = match marker(word)? {
        Marker::Number(n) => format!("{}. ", n + 1),
        _ => "- ".to_string(),
    };
    Some((next, rest.trim().is_empty()))
}

/// What a text holds that the notes don't take, so pilots see it as it's typed: each with where it
/// is, in characters from the text's start, and what to write instead.
pub(crate) fn problems(text: &str) -> Vec<(usize, String)> {
    let mut out = line_problems(text);
    for part in parts(text) {
        for (i, message) in inline_problems(&part.chars) {
            out.push((part.at[i], message));
        }
    }
    out.sort();
    out
}

/// Each line pilots see as it's typed, as a whole, such as a heading's.
fn line_problems(text: &str) -> Vec<(usize, String)> {
    let mut out = Vec::new();
    let mut list = None;
    for line in lines(text) {
        if let Some(message) = line.problem(list) {
            out.push((line.start + line.indent, message));
        }
        match line.marker() {
            Some(_) if list.is_none() => list = Some(line.indent),
            None if !line.blank() && line.indent == 0 => list = None,
            _ => {}
        }
    }
    out
}

/// A line of a text: where it starts, in characters, its indentation, and its text after that.
struct Line<'t> {
    start: usize,
    indent: usize,
    text: &'t str,
}

fn lines(text: &str) -> impl Iterator<Item = Line<'_>> {
    let mut start = 0;
    text.split('\n').map(move |raw| {
        let line = Line {
            start,
            indent: raw.chars().take_while(|c| c.is_whitespace()).count(),
            text: raw.trim(),
        };
        start += raw.chars().count() + 1;
        line
    })
}

impl Line<'_> {
    fn blank(&self) -> bool {
        self.text.is_empty()
    }

    /// The marker the line starts with, if it starts a list item, and the characters it takes.
    fn marker(&self) -> Option<(Marker, usize)> {
        let (word, rest) = self.text.split_once(' ').unwrap_or((self.text, ""));
        let marker = marker(word)?;
        let gap = rest.chars().take_while(|c| *c == ' ').count();
        Some((marker, word.chars().count() + 1 + gap))
    }

    /// What's wrong with the line as a whole, with `list`, where the list above it starts its
    /// items, if one is above.
    fn problem(&self, list: Option<usize>) -> Option<String> {
        let shown = "so pilots see this line as it's typed";
        let t = self.text;
        let hashes = t.chars().take_while(|c| *c == '#').count();
        if (1..=6).contains(&hashes)
            && let Some(title) = t[hashes..].strip_prefix(' ')
        {
            return Some(format!(
                "Notes have no headings, {shown}. Write it bold on a line of its own instead, as `**{}**`",
                title.trim()
            ));
        }
        if t.starts_with("```") || t.starts_with("~~~") {
            return Some(format!("Notes have no code blocks, {shown}"));
        }
        if t.starts_with('|') && t.len() > 1 && t.ends_with('|') {
            return Some(format!(
                "Notes have no tables, {shown}. A `- ` list fits the slip, or an entry's own `notes`, which home lists beside its name"
            ));
        }
        if t.starts_with("> ") {
            return Some(format!("Notes have no quotes, {shown}"));
        }
        if rule(t) {
            return Some(format!(
                "Notes have no dividing lines, {shown}. A blank line sets two paragraphs apart"
            ));
        }
        if self.marker().is_some() && list.is_some_and(|l| self.indent >= l + 2) {
            return Some(
                "Notes have no lists inside lists, so pilots see this item level with the ones above it".into(),
            );
        }
        None
    }
}

/// Whether a line that holds `text` alone is one of Markdown's dividing lines, such as `---`.
fn rule(text: &str) -> bool {
    text.len() >= 3
        && ['-', '*', '_']
            .iter()
            .any(|c| text.chars().all(|x| x == *c))
}

/// The marker a word is at the start of a line: `-`, or `*` or `+`, which Markdown takes too, or a
/// number and a period, or the `)` Markdown takes too. A number longer than 3 digits is prose, such
/// as a year that ends a sentence.
fn marker(word: &str) -> Option<Marker> {
    if matches!(word, "-" | "*" | "+") {
        return Some(Marker::Bullet);
    }
    let digits = word.strip_suffix(['.', ')'])?;
    if digits.is_empty() || digits.len() > 3 || !digits.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    digits.parse().ok().map(Marker::Number)
}

/// A text's paragraphs and list items. A line right below one goes on with it, as Markdown reads it,
/// and only a blank line or a list item's marker starts the next. Among a paragraph's lines, only
/// `1.` starts a numbered list, so a sentence broken before its `2.` stays whole.
fn parts(text: &str) -> Vec<Part> {
    let mut out: Vec<Part> = Vec::new();
    let mut open = false;
    let mut apart = false;
    for line in lines(text) {
        if line.blank() {
            open = false;
            apart = true;
            continue;
        }
        let in_paragraph = open && out.last().is_some_and(|p| p.marker == Marker::None);
        let marker = line
            .marker()
            .filter(|(m, _)| !in_paragraph || !matches!(m, Marker::Number(n) if *n != 1));
        let skip = marker.map_or(0, |(_, taken)| taken);
        let from = line.start + line.indent;
        if marker.is_some() || !open {
            out.push(Part {
                marker: marker.map_or(Marker::None, |(m, _)| m),
                chars: Vec::new(),
                at: Vec::new(),
                apart,
            });
        }
        let part = out.last_mut().expect("a part is open by here");
        if !part.chars.is_empty() {
            part.push(' ', from.saturating_sub(1));
        }
        for (i, c) in line.text.chars().enumerate().skip(skip) {
            part.push(c, from + i);
        }
        open = true;
        apart = false;
    }
    out
}

/// The marks around a run of text: where they open and close it, how many characters each is as
/// typed, and whether they make it bold, or else underline it.
#[derive(Clone, Copy, Debug)]
struct Marks {
    open: usize,
    close: usize,
    len: usize,
    bold: bool,
}

/// A paragraph's or an item's text in runs of one look, and the marks that gave them.
fn spans(chars: &[char]) -> (Vec<NoteSpan>, Vec<Marks>) {
    let mut marks = Vec::new();
    find(chars, 0, chars.len(), (false, false), &mut marks);
    let marked = |i: usize| {
        marks
            .iter()
            .any(|m| (i >= m.open && i < m.open + m.len) || (i >= m.close && i < m.close + m.len))
    };
    let inside = |i: usize, bold: bool| {
        marks
            .iter()
            .any(|m| m.bold == bold && i > m.open && i < m.close)
    };
    let mut out: Vec<NoteSpan> = Vec::new();
    for (i, c) in chars.iter().enumerate().filter(|(i, _)| !marked(*i)) {
        let (bold, underline) = (inside(i, true), inside(i, false));
        match out.last_mut() {
            Some(s) if (s.bold, s.underline) == (bold, underline) => s.text.push(*c),
            _ => out.push(NoteSpan {
                text: c.to_string(),
                bold,
                underline,
            }),
        }
    }
    (out, marks)
}

/// Finds the marks in `chars` from `from` up to `to`, inside a run that's already bold or
/// underlined as `within` says.
fn find(chars: &[char], from: usize, to: usize, within: (bool, bool), marks: &mut Vec<Marks>) {
    let mut i = from;
    while i < to {
        let c = chars[i];
        let run = run_of(chars, i, to);
        if !matches!(c, '*' | '_') {
            i += 1;
            continue;
        }
        // `**` is bold, a lone `*` or `_` underlines, and so does `__`, as Discord reads it.
        let (len, bold) = match (c, run) {
            ('*', 2..) => (2, true),
            ('*', _) => (1, false),
            (_, 2) => (2, false),
            _ => (1, false),
        };
        let taken = if bold { within.0 } else { within.1 };
        let close = (!taken && opens(chars, i, run, to, bold))
            .then(|| closes(chars, i + len, to, c, len, bold))
            .flatten();
        let Some(close) = close else {
            i += run;
            continue;
        };
        marks.push(Marks {
            open: i,
            close,
            len,
            bold,
        });
        let within = if bold {
            (true, within.1)
        } else {
            (within.0, true)
        };
        find(chars, i + len, close, within, marks);
        i = close + len;
    }
}

/// How many of the character at `i` follow each other from it.
fn run_of(chars: &[char], i: usize, to: usize) -> usize {
    chars[i..to].iter().take_while(|c| **c == chars[i]).count()
}

/// Whether a run of marks at `i` can open: text comes right after it, and for an underline, no
/// letter or digit right before it, so `fuel_pump_1` stays a name.
fn opens(chars: &[char], i: usize, run: usize, to: usize, bold: bool) -> bool {
    let after = chars[..to].get(i + run);
    let before = i.checked_sub(1).map(|b| chars[b]);
    after.is_some_and(|c| !c.is_whitespace())
        && (bold || !before.is_some_and(char::is_alphanumeric))
}

/// Where the marks `c`, `len` long, that opened before `from` close: at the end of a run of `c`
/// that text comes right before, and for an underline, no letter or digit right after. A `*` run
/// of 2 is bold's, and one of 3 closes both.
fn closes(
    chars: &[char],
    from: usize,
    to: usize,
    c: char,
    len: usize,
    bold: bool,
) -> Option<usize> {
    let mut i = from;
    while i < to {
        if chars[i] != c {
            i += 1;
            continue;
        }
        let run = run_of(chars, i, to);
        let end = i + run;
        let fits = match (c, len) {
            ('*', 2) => run >= 2,
            ('*', _) => run % 2 == 1,
            (_, len) => run == len,
        };
        let after = chars.get(end);
        if fits
            && i > from
            && !chars[i - 1].is_whitespace()
            && (bold || !after.is_some_and(|c| c.is_alphanumeric()))
        {
            return Some(end - len);
        }
        i = end;
    }
    None
}

/// The text with each of its marks in the form the formatter writes.
fn respelled(chars: &[char]) -> String {
    let marks = spans(chars).1;
    let mut out = String::new();
    let mut i = 0;
    while i < chars.len() {
        match marks.iter().find(|m| m.open == i || m.close == i) {
            Some(m) => {
                out.push_str(if m.bold { "**" } else { "_" });
                i += m.len;
            }
            None => {
                out.push(chars[i]);
                i += 1;
            }
        }
    }
    out
}

/// Writes a paragraph or an item, `lead` before its first line and the rest under its first word,
/// filled to `width`. No line but the first opens with a word that would read as the start of
/// something else, such as a `-` between two words, so the word before it goes down with it.
fn fill(lead: &str, text: &str, width: usize, out: &mut Vec<String>) {
    let rest = " ".repeat(lead.chars().count());
    let room = width.saturating_sub(rest.len());
    let length = |words: &[&str]| words.iter().map(|w| w.chars().count() + 1).sum::<usize>();
    let mut lines: Vec<Vec<&str>> = vec![Vec::new()];
    for word in text.split(' ').filter(|w| !w.is_empty()) {
        let line = lines
            .last_mut()
            .expect("the first line is there from the start");
        if !line.is_empty() && length(line) + word.chars().count() > room {
            let mut next = Vec::new();
            while line.len() > 1 && starts_something(next.first().copied().unwrap_or(word)) {
                next.insert(0, line.pop().expect("more than one word"));
            }
            next.push(word);
            lines.push(next);
        } else {
            line.push(word);
        }
    }
    for (n, words) in lines.iter().enumerate() {
        let lead = if n == 0 { lead } else { &rest };
        out.push(format!("{lead}{}", words.join(" ")).trim_end().to_string());
    }
}

/// Whether a line that opens with `word` reads as something other than a paragraph going on.
fn starts_something(word: &str) -> bool {
    marker(word).is_some()
        || rule(word)
        || word == ">"
        || word.starts_with('|')
        || word.starts_with("```")
        || word.starts_with("~~~")
        || (word.len() <= 6 && word.chars().all(|c| c == '#'))
}

/// What a paragraph or an item holds that notes don't take, by the character it starts at.
fn inline_problems(chars: &[char]) -> Vec<(usize, String)> {
    let mut out = Vec::new();
    let marks = spans(chars).1;
    let mut i = 0;
    while i < chars.len() {
        let mark = |m: &Marks| {
            (i >= m.open && i < m.open + m.len) || (i >= m.close && i < m.close + m.len)
        };
        let step = match chars[i] {
            _ if marks.iter().any(mark) => 1,
            '*' if run_of(chars, i, chars.len()) >= 2 => {
                let run = run_of(chars, i, chars.len());
                out.push((
                    i,
                    "This `**` has no other to pair with, so pilots see it as it's typed. Bold text has `**` right before it and right after, as `**failure rate**`".to_string(),
                ));
                run
            }
            '[' => match link(chars, i) {
                Some((start, end, words)) => {
                    out.push((
                        start,
                        format!(
                            "Notes have no links or pictures, since a pilot can't open one from the sim, so pilots see this as it's typed. Write what it says instead, such as `{words}`"
                        ),
                    ));
                    end - i
                }
                None => 1,
            },
            // A code block's fence, which its whole line's warning covers.
            '`' if run_of(chars, i, chars.len()) >= 3 => run_of(chars, i, chars.len()),
            '`' => match chars[i + 1..].iter().position(|c| *c == '`') {
                Some(len) => {
                    out.push((
                        i,
                        "Notes have no code, so pilots see these backticks as they're typed. Write it in quotes, or bold".to_string(),
                    ));
                    len + 2
                }
                None => 1,
            },
            _ => 1,
        };
        i += step;
    }
    out
}

/// A Markdown link or picture whose `[` is at `i`, `[words](place)`: where it starts, its `!` with
/// it, where it ends, and its words.
fn link(chars: &[char], i: usize) -> Option<(usize, usize, String)> {
    let close = i + chars[i..].iter().position(|c| *c == ']')?;
    if chars.get(close + 1) != Some(&'(') {
        return None;
    }
    let end = close + chars[close..].iter().position(|c| *c == ')')? + 1;
    let start = if i > 0 && chars[i - 1] == '!' {
        i - 1
    } else {
        i
    };
    Some((start, end, chars[i + 1..close].iter().collect()))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A block as a line of text, each run with its look: `<b>`, `<u>`, or both.
    fn shown(text: &str) -> Vec<String> {
        let runs = |spans: &[NoteSpan]| {
            spans
                .iter()
                .map(|s| match (s.bold, s.underline) {
                    (false, false) => s.text.clone(),
                    (true, false) => format!("<b>{}</b>", s.text),
                    (false, true) => format!("<u>{}</u>", s.text),
                    (true, true) => format!("<bu>{}</bu>", s.text),
                })
                .collect::<String>()
        };
        let mut out = Vec::new();
        for block in blocks(text) {
            match block {
                NoteBlock::Paragraph(s) => out.push(runs(&s)),
                NoteBlock::Bullets(items) => {
                    out.extend(items.iter().map(|s| format!("• {}", runs(s))));
                }
                NoteBlock::Numbers { first, items } => out.extend(
                    items
                        .iter()
                        .zip(first..)
                        .map(|(s, n)| format!("{n}) {}", runs(s))),
                ),
            }
        }
        out
    }

    #[test]
    fn paragraphs_and_lists_read_as_markdown_reads_them() {
        assert_eq!(
            shown("One line\ngoes on.\n\nNext:\n- a\n  goes on\n* b\n\n+ c\n\n3. d\n3. e\n\nEnd\n"),
            [
                "One line goes on.",
                "Next:",
                "• a goes on",
                "• b",
                "• c",
                "3) d",
                "4) e",
                "End"
            ]
        );
        assert_eq!(
            shown("It left in\n2019. Then\n2. more\n1. a list"),
            ["It left in 2019. Then 2. more", "1) a list"]
        );
        assert!(blocks(" \n\n").is_empty());
    }

    #[test]
    fn marks_give_bold_and_underline_and_a_name_keeps_its_underscores() {
        for (typed, seen) in [
            ("Set **failure rate** to 0", "Set <b>failure rate</b> to 0"),
            ("Turn it _slowly_.", "Turn it <u>slowly</u>."),
            (
                "Turn it *slowly*, __now__",
                "Turn it <u>slowly</u>, <u>now</u>",
            ),
            ("***both***", "<bu>both</bu>"),
            ("**a _b_ c**", "<b>a </b><bu>b</bu><b> c</b>"),
            ("_a **b**_", "<u>a </u><bu>b</bu>"),
            ("*a **b***", "<u>a </u><bu>b</bu>"),
            (
                "read fuel_pump_1 and _fuel_pump_",
                "read fuel_pump_1 and <u>fuel_pump</u>",
            ),
            ("5 * 3 * 2 and 5*3*2", "5 * 3 * 2 and 5*3*2"),
            ("**open and _open", "**open and _open"),
            ("a ** b ** c", "a ** b ** c"),
            ("____ and ** **", "____ and ** **"),
        ] {
            assert_eq!(shown(typed), [seen], "{typed}");
        }
    }

    #[test]
    fn marks_pair_across_a_line_break_but_not_across_items() {
        assert_eq!(shown("a **b\nc** d"), ["a <b>b c</b> d"]);
        assert_eq!(shown("- a **b\n- c** d"), ["• a **b", "• c** d"]);
    }

    #[test]
    fn the_written_form_has_one_spelling_and_fills_its_lines() {
        for (typed, out) in [
            ("*slowly* and __now__", "_slowly_ and _now_"),
            ("***both***", "**_both_**"),
            ("* a\n+ b\n\n- c", "- a\n- b\n- c"),
            ("1) a\n1) b\n7. c", "1. a\n2. b\n3. c"),
            ("a\n\n\n\nb  c", "a\n\nb c"),
            (
                "Then:\n- a\n\nThen:\n\n- b\nand on",
                "Then:\n- a\n\nThen:\n\n- b and on",
            ),
        ] {
            assert_eq!(written(typed, 100).as_deref(), Some(out), "{typed:?}");
        }
        for (typed, out) in [
            ("one two three four", "one two three\nfour"),
            ("- one two three four", "- one two\n  three four"),
            // A `-` or a number that would open a line takes the word before it down with it.
            ("one two three - four", "one two\nthree - four"),
            ("one two three 1. four", "one two\nthree 1. four"),
            ("one two three ---", "one two\nthree ---"),
        ] {
            assert_eq!(written(typed, 14).as_deref(), Some(out), "{typed:?}");
        }
    }
    #[test]
    fn the_written_form_is_its_own_and_says_the_same() {
        for typed in [
            "Set the tablet's **failure rate to 0** on every PC before you fly, since each sim rolls its own failures.\n\n*Then*:\n1) Let the pilot flying run the engine start - all of it.\n1) Wait for __both__ engines.\n\n* The KNS-81's 10 waypoints\n* Runway # 3 | and > 4, at 12. of them\n",
            "***a** b* c",
            "*__x__* **y",
            "a_b_c *d*e* f",
        ] {
            for width in [10, 24, 100] {
                let Some(once) = written(typed, width) else {
                    continue;
                };
                assert_eq!(blocks(&once), blocks(typed), "{typed:?}");
                assert_eq!(written(&once, width).as_deref(), Some(once.as_str()));
            }
        }
    }

    #[test]
    fn a_text_with_lines_pilots_see_as_typed_keeps_its_lines() {
        for typed in [
            "# Title\n*a*",
            "| a | b |\n| c | d |",
            "```\nx\n```",
            "- a\n  - b",
            "> a",
            "a\n\n---\n\nb",
            "",
        ] {
            assert_eq!(written(typed, 100), None, "{typed:?}");
        }
    }

    #[test]
    fn each_thing_notes_dont_take_is_found_at_its_place() {
        for (text, found) in [
            ("a\n# Title\n", vec![(2, "headings")]),
            ("## Before you fly", vec![(0, "**Before you fly**")]),
            ("| a | b |", vec![(0, "tables")]),
            ("```\nx\n```", vec![(0, "code blocks"), (6, "code blocks")]),
            ("- a\n  - b\n- c", vec![(6, "inside lists")]),
            ("1. a\n   - b", vec![(8, "inside lists")]),
            ("> a", vec![(0, "quotes")]),
            ("a\n\n---\n\nb", vec![(3, "dividing")]),
            ("see [the docs](https://x.y) now", vec![(4, "`the docs`")]),
            ("see ![it](a.png)", vec![(4, "pictures")]),
            ("- press `A`", vec![(8, "backticks")]),
            ("go **now", vec![(3, "pair")]),
            ("a\nb **c\nd", vec![(4, "pair")]),
            // What a pilot sees as meant: a name, a sum, a runway, a list with room above it.
            ("a_b 5 * 3 #1 [GPS] | - c\n\n - d\n - e", vec![]),
            ("**a** _b_ *c* __d__ - e", vec![]),
        ] {
            let got = problems(text);
            assert_eq!(got.len(), found.len(), "{text:?}: {got:?}");
            for ((at, message), (place, words)) in got.iter().zip(found) {
                assert_eq!(*at, place, "{text:?}: {message}");
                assert!(message.contains(words), "{text:?}: {message}");
            }
        }
    }
}
