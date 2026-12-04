//! A name call on a YAML line, as the formatter writes it and as its check that the formatted file
//! reads as the same profile compares it (record/areas/profiles/03-the-extension.md's note of
//! 2026-11-29): its kind, then its values in brackets, with one space after each comma and none
//! inside the brackets, as `K('COVER_SET', 0, value)`, and a method after it the same way, as
//! `instrument('IFD', 'tab.title', 'string').fallback('')`.
//!
//! A string goes in single quotes, and any other value is JavaScript, which dprint lays out on one
//! line, so a value that's an expression of `value` takes the layout a script's code does, as
//! `Math.round(value * 16)`. A call whose values don't read, such as one whose string ends with no
//! quote while it's being typed, reads as none and keeps its text, and the engine's checks say
//! what's wrong with it.

use profile_engine::{Call, js_quoted};

use crate::script::canonical_script;

/// One of a call's values.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) enum Arg {
    /// A string's text, its escapes read.
    Text(String),
    /// Any other value, as dprint lays it out on one line.
    Code(String),
}

/// A name call as a line writes it: its kind, its values, and the method after it, if any, with
/// the method's values.
pub(crate) type Written<'t> = (&'t str, Vec<Arg>, Option<(&'t str, Vec<Arg>)>);

/// A call's kind and its values, and the method after it, or none for a text that isn't one whole
/// name call, or one with a value that doesn't read. The engine says which methods a call takes.
pub(crate) fn read(text: &str) -> Option<Written<'_>> {
    let (kind, args, after) = call(text.trim())?;
    if !Call::ALL.iter().any(|c| c.word() == kind) {
        return None;
    }
    let after = after.trim_start();
    let then = match after.strip_prefix('.') {
        None if after.is_empty() => None,
        None => return None,
        Some(method) => {
            let (method, values, rest) = call(method.trim_start())?;
            if method.is_empty() || !rest.trim().is_empty() {
                return None;
            }
            Some((method, values))
        }
    };
    Some((kind, args, then))
}

/// A call's word, its values, and the text after the bracket that closes it.
fn call(text: &str) -> Option<(&str, Vec<Arg>, &str)> {
    let word_end = text
        .find(|c: char| !(c.is_ascii_alphanumeric() || c == '_'))
        .unwrap_or(text.len());
    let inner = text[word_end..].trim_start().strip_prefix('(')?;
    let (values, after) = split(inner)?;
    let args = if values.len() == 1 && values[0].trim().is_empty() {
        Vec::new()
    } else {
        values
            .iter()
            .map(|v| arg(v.trim()))
            .collect::<Option<Vec<_>>>()?
    };
    Some((&text[..word_end], args, after))
}

/// The call written in its layout, or none for a text `read` reads as none.
pub(crate) fn layout(text: &str) -> Option<String> {
    let (kind, args, then) = read(text)?;
    let mut out = format!("{kind}({})", values(&args));
    if let Some((method, args)) = then {
        out.push_str(&format!(".{method}({})", values(&args)));
    }
    Some(out)
}

/// A call's values in its layout, joined with `, `.
fn values(args: &[Arg]) -> String {
    let values: Vec<String> = args
        .iter()
        .map(|a| match a {
            Arg::Text(t) => js_quoted(t),
            Arg::Code(c) => c.clone(),
        })
        .collect();
    values.join(", ")
}

/// The values inside a call's brackets, split at their commas, and the text after the bracket
/// that closes it, past brackets, braces, and strings inside it.
fn split(inner: &str) -> Option<(Vec<&str>, &str)> {
    let mut values = Vec::new();
    let mut depth = 0usize;
    let mut quote: Option<char> = None;
    let mut escaped = false;
    let mut start = 0;
    for (i, c) in inner.char_indices() {
        if let Some(q) = quote {
            if escaped {
                escaped = false;
            } else if c == '\\' {
                escaped = true;
            } else if c == q {
                quote = None;
            }
            continue;
        }
        match c {
            '\'' | '"' | '`' => quote = Some(c),
            '(' | '[' | '{' => depth += 1,
            ')' if depth == 0 => {
                values.push(&inner[start..i]);
                return Some((values, &inner[i + 1..]));
            }
            ')' | ']' | '}' => depth = depth.checked_sub(1)?,
            ',' if depth == 0 => {
                values.push(&inner[start..i]);
                start = i + 1;
            }
            _ => {}
        }
    }
    None
}

/// A value: a string in quotes, read as the engine reads a name's strings, where `\` goes only
/// before `\`, `'`, or `"`, or any other JavaScript.
fn arg(value: &str) -> Option<Arg> {
    if value.is_empty() {
        return None;
    }
    let first = value.chars().next()?;
    if matches!(first, '\'' | '"') {
        let mut text = String::new();
        let mut chars = value[1..].chars();
        while let Some(c) = chars.next() {
            match c {
                '\\' => match chars.next()? {
                    e @ ('\\' | '\'' | '"') => text.push(e),
                    _ => return None,
                },
                c if c == first => {
                    return chars.as_str().is_empty().then_some(Arg::Text(text));
                }
                c => text.push(c),
            }
        }
        return None;
    }
    Some(Arg::Code(code(value)?))
}

/// A value of JavaScript on one line, as dprint lays it out. A number or a name, as `0` or
/// `value`, is already laid out, which spares a value the formatter's commonest run of dprint.
fn code(value: &str) -> Option<String> {
    let bare = value.strip_prefix('-').unwrap_or(value);
    let laid_out = !bare.is_empty()
        && bare
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '.' | '$'));
    if laid_out {
        return Some(value.to_string());
    }
    canonical_script(value).filter(|c| !c.contains('\n'))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_call_takes_one_space_after_each_comma_and_none_inside_its_brackets() {
        for (typed, written) in [
            ("K('COVER_SET',  0, value)", "K('COVER_SET', 0, value)"),
            ("K( 'X' )", "K('X')"),
            ("K ('X')", "K('X')"),
            ("A(\"NAV OBS:1\",'Degrees')", "A('NAV OBS:1', 'Degrees')"),
            ("L('it\\'s')", "L(\"it's\")"),
            ("L(\"it's\")", "L(\"it's\")"),
            ("H()", "H()"),
            ("K('X', -1)", "K('X', -1)"),
            (
                "K('X', Math.round(value*16),0)",
                "K('X', Math.round(value * 16), 0)",
            ),
            (
                "instrument('IFD','tab.title' , 'string') . fallback( \"\" )",
                "instrument('IFD', 'tab.title', 'string').fallback('')",
            ),
            (
                "instrument('KNS81', 'index').fallback(-1)",
                "instrument('KNS81', 'index').fallback(-1)",
            ),
        ] {
            assert_eq!(layout(typed).as_deref(), Some(written), "{typed}");
        }
    }

    #[test]
    fn a_call_that_doesnt_read_keeps_its_text() {
        for typed in [
            "K('X'",
            "K('X', )",
            "K('X') + 1",
            "instrument('G', 'a').",
            "instrument('G', 'a').fallback(",
            "instrument('G', 'a').fallback('').fallback('')",
            "Q('X')",
            "L('a\\nb')",
            "(value) => write(L('X'), value)",
        ] {
            assert_eq!(layout(typed), None, "{typed}");
        }
    }

    #[test]
    fn a_strings_text_compares_however_it_was_quoted() {
        assert_eq!(read("L(\"X\")"), read("L( 'X' )"));
        assert_ne!(read("L('X')"), read("L('Y')"));
        assert_ne!(
            read("instrument('G', 'a', 'string').fallback('')"),
            read("instrument('G', 'a', 'string').fallback('-')"),
        );
    }
}
