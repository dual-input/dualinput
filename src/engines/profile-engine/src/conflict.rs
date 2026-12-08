//! A clash's conflict markers, which the merge of an author's file with its profile's live version
//! writes where both changed the same lines, so the author picks a version before they submit
//! (record/areas/profiles/09-getting-and-submitting.md, "When a profile changed while you worked").
//!
//! A file that holds one fails with `conflict` at its first marker, since YAML's own error there
//! says nothing of a clash. The language server reads the same clashes to put the buttons that
//! pick a version above each.

/// One clash, by its marker lines, each from 1: `<<<<<<<` above the author's lines, git's
/// `|||||||` above the lines both started from where the clash holds them, `=======` above the
/// other version's lines, and `>>>>>>>` below them.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Clash {
    pub start: usize,
    pub base: Option<usize>,
    pub middle: usize,
    pub end: usize,
}

impl Clash {
    /// The author's lines, each from 1, as a range.
    pub fn yours(&self) -> std::ops::Range<usize> {
        self.start + 1..self.base.unwrap_or(self.middle)
    }

    /// The other version's lines, each from 1, as a range.
    pub fn theirs(&self) -> std::ops::Range<usize> {
        self.middle + 1..self.end
    }
}

/// Each clash in `text`, in order: a line that starts `<<<<<<<`, then one of `=======`, then one
/// that starts `>>>>>>>`, each marker at its line's start, as git and the merge write them. A
/// `<<<<<<<` with no `>>>>>>>` after its `=======` is no clash, and YAML reports its line.
pub fn clashes(text: &str) -> Vec<Clash> {
    let mut found = Vec::new();
    // The open clash's `<<<<<<<`, `|||||||`, and `=======` lines, as far as it has them.
    let mut open: Option<(usize, Option<usize>, Option<usize>)> = None;
    for (n, line) in text.split('\n').enumerate() {
        let at = n + 1;
        if marker(line, '<') {
            open = Some((at, None, None));
            continue;
        }
        let Some((start, base, middle)) = open else {
            continue;
        };
        match middle {
            None if base.is_none() && marker(line, '|') => open = Some((start, Some(at), None)),
            None if marker(line, '=') => open = Some((start, base, Some(at))),
            Some(middle) if marker(line, '>') => {
                found.push(Clash {
                    start,
                    base,
                    middle,
                    end: at,
                });
                open = None;
            }
            _ => {}
        }
    }
    found
}

/// Whether `line` is a marker of `sign`: 7 of it at the line's start, then a space and a label,
/// or nothing.
fn marker(line: &str, sign: char) -> bool {
    let line = line.strip_suffix('\r').unwrap_or(line);
    let rest = line.trim_start_matches(sign);
    line.len() - rest.len() == 7 && (rest.is_empty() || rest.starts_with(' '))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_clash_is_its_three_markers_in_order_and_git_may_add_a_fourth() {
        let text =
            "a: 1\n<<<<<<< Yours\nb: 2\n=======\nb: 3\n>>>>>>> Live version (Mia's fix)\nc: 4\n";
        assert_eq!(
            clashes(text),
            [Clash {
                start: 2,
                base: None,
                middle: 4,
                end: 6
            }]
        );
        let clash = clashes(text)[0];
        assert_eq!((clash.yours(), clash.theirs()), (3..4, 5..6));
        let git =
            "<<<<<<< HEAD\r\nb: 2\r\n||||||| base\r\nb: 1\r\n=======\r\nb: 3\r\n>>>>>>> main\r\n";
        let clash = clashes(git)[0];
        assert_eq!(
            (clash.base, clash.yours(), clash.theirs()),
            (Some(3), 2..3, 6..7)
        );
    }

    #[test]
    fn markers_out_of_order_indented_or_of_another_length_are_no_clash() {
        for text in [
            "<<<<<<< Yours\nb: 2\n=======\nb: 3\n",
            "=======\n<<<<<<< Yours\n>>>>>>> Live version\n",
            "  <<<<<<< Yours\n  =======\n  >>>>>>> Live version\n",
            "<<<<<<<< Yours\n=======\n>>>>>>> Live version\n",
            "<<<<<<<Yours\n=======\n>>>>>>> Live version\n",
        ] {
            assert_eq!(clashes(text), [], "{text:?}");
        }
    }
}
