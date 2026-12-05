//! Hovers outside scripts (record/areas/profiles/03-the-extension.md, "Completion and hovers", and
//! its note of 2026-11-29): on a field, what it holds and whether it's required; on a variant ID,
//! the SimObjects folders or presets it covers, and in a `location` map, which variant's point an
//! aircraft that carries more than one takes; on a variant's path, what it covers, a `*` in it
//! included; on a pace, what it spaces and how long it is at 60 fps; on a tolerance, how far apart
//! it lets two readings be, in the read's unit; on an `O()`, what Dual Input checks of it; and on
//! an `instrument()`, what it reads where its path meets null or undefined. Inside a script, the
//! server asks TypeScript.

use profile_engine::{Covering, Fallback, Name, Pace, paths_overlap, read_name, variant_item};

use crate::calls::{self, Arg};
use crate::complete::{event_entry, field_at, parents, variant_ids, variant_list};
use crate::outline::{self, Head, Outline, flow_items, indent_of};
use crate::{Pos, Range};

/// What a hover at `at` shows, in Markdown, and the text it's on.
pub fn hover(text: &str, at: Pos) -> Option<(String, Range)> {
    let o = outline::parse(text);
    let l = at.line.checked_sub(1)?;
    let line = o.line(l);
    let indent = indent_of(line);
    let path = parents(&o, l, indent)?;
    let p: Vec<&str> = path.iter().map(String::as_str).collect();
    let column = at.column.checked_sub(1)?;
    let on = |token: &outline::Token| {
        column >= token.column && column <= token.column + token.raw.chars().count()
    };
    match outline::head(line, indent).0 {
        Head::Key { key, value } => {
            let name = key.text().unwrap_or_else(|| key.raw.clone());
            if on(&key) {
                let range = key.range(l);
                if let ["state", entry, "location"] = p.as_slice() {
                    let taken = taken_instead(&o, entry, &name);
                    return variant(&o, &name).map(|m| (format!("{m}{taken}"), range));
                }
                if matches!(p.as_slice(), ["aircraft", "variants"]) {
                    return variant(&o, &name).map(|m| (m, range));
                }
                let event = match name.as_str() {
                    "on" => true,
                    "read" => false,
                    _ => event_entry(&o, l),
                };
                let field = field_at(&p, &name, event)?;
                let required = if field.required {
                    "Required."
                } else {
                    "Optional."
                };
                return Some((format!("**{name}**: {}\n\n{required}", field.about), range));
            }
            let value = value.filter(|v| on(v))?;
            if matches!(p.as_slice(), ["aircraft", "variants"]) {
                return variant_path_in(&value, l, column);
            }
            match name.as_str() {
                _ if variant_list(&p, &name) => variant_in(&o, &value, l, column),
                "pace" => pace(&p, &value).map(|m| (m, value.range(l))),
                "tolerance" => tolerance(&o, &p, &value).map(|m| (m, value.range(l))),
                _ => name_call(&value).map(|m| (m, value.range(l))),
            }
        }
        Head::Dash { value: Some(value) }
            if p.split_last()
                .is_some_and(|(key, path)| variant_list(path, key))
                && on(&value) =>
        {
            variant_in(&o, &value, l, column)
        }
        Head::Dash { value: Some(value) }
            if matches!(p.as_slice(), ["aircraft", "variants", _]) && on(&value) =>
        {
            variant_path_in(&value, l, column)
        }
        _ => None,
    }
}

/// The hover on the variant path at `column` of a value, one path or a list of them in brackets.
fn variant_path_in(value: &outline::Token, l: usize, column: usize) -> Option<(String, Range)> {
    let Some(items) = flow_items(&value.raw) else {
        return variant_path(&value.text()?).map(|m| (m, value.range(l)));
    };
    let mut from = 0;
    for item in items {
        let offset = value.raw[from..].find(&item)? + from;
        from = offset + item.len();
        let start = value.column + value.raw[..offset].chars().count();
        let end = start + item.chars().count();
        if column >= start && column <= end {
            let range = Range::new(Pos::new(l + 1, start + 1), Pos::new(l + 1, end + 1));
            return variant_path(&outline::unquote(&item)?).map(|m| (m, range));
        }
    }
    None
}

/// What one of a variant's paths covers, in Markdown.
fn variant_path(path: &str) -> Option<String> {
    let path = path.trim();
    if path.is_empty() {
        return None;
    }
    Some(match Covering::of(path) {
        Covering::Folder => format!("Covers the folder `{path}` and every preset in it"),
        Covering::Preset => format!("Covers the preset `{path}`"),
        Covering::Pattern => format!(
            "Covers each preset whose path matches `{path}`, where a `*` stands for any text, none included, within its part of the path, and never a `/`"
        ),
    })
}

/// Which variants' points an aircraft that carries `id` takes in place of its point in `entry`'s
/// `location`, in Markdown: each the map gives a point that's more specific and covers some of
/// `id`'s aircraft, as `ifd`'s pattern covers some of `basic`'s folder. Nothing when none does.
fn taken_instead(o: &Outline, entry: &str, id: &str) -> String {
    let Some(map) = o
        .top("state")
        .and_then(|s| s.child(entry))
        .and_then(|e| e.child("location"))
    else {
        return String::new();
    };
    let mine = paths_of(o, id);
    // Path by path, since one variant can name a folder and a preset, as `basic` naming its
    // folder and a G1000 preset is a folder on the IFD's presets.
    let instead: Vec<String> = map
        .children
        .iter()
        .filter_map(|c| c.key())
        .filter(|other| other.as_str() != id)
        .filter(|other| {
            paths_of(o, other).iter().any(|t| {
                mine.iter()
                    .any(|m| Covering::of(t) < Covering::of(m) && paths_overlap(m, t))
            })
        })
        .map(|other| format!("`{other}`"))
        .collect();
    if instead.is_empty() {
        return String::new();
    }
    format!(
        "\n\nAn aircraft that also carries {} takes that variant's point here instead, since its path is more specific: a preset's beats a pattern's, and a pattern's beats a folder's",
        or_list(&instead)
    )
}

/// `a`, `a or b`, or `a, b, or c`.
fn or_list(items: &[String]) -> String {
    match items {
        [] => String::new(),
        [one] => one.clone(),
        [a, b] => format!("{a} or {b}"),
        [rest @ .., last] => format!("{}, or {last}", rest.join(", ")),
    }
}

/// What a pace at `path` spaces, and how long it is at 60 fps, in Markdown, if it reads as one.
fn pace(path: &[&str], value: &outline::Token) -> Option<String> {
    let pace = Pace::parse(&value.text()?)?;
    let (spaces, unless) = match path {
        ["aircraft"] => (
            "every stepping write's steps and every chain's actions",
            ", unless a write's `pace` or a chain's `.every()` sets its own",
        ),
        ["state", _, "write"] => ("this write's steps", ""),
        _ => return None,
    };
    Some(format!(
        "Spaces {spaces} **{pace}** apart, {}{unless}.",
        at_60_fps(pace)
    ))
}

/// How far apart a state entry's `tolerance` lets two of its readings be and still count as the
/// same, in the unit its `read:` gives, as `Readings closer than **0.1 Degrees** count as the
/// same` for `A('GYRO DRIFT ERROR:0', 'Degrees')`, if the value is a number. A read that names no
/// unit, as `L('X')` or an `instrument()`, is in its own units.
fn tolerance(o: &Outline, path: &[&str], value: &outline::Token) -> Option<String> {
    let ["state", key] = path else {
        return None;
    };
    let shown = value.text()?;
    shown.trim().parse::<f64>().ok()?;
    let read = o.top("state")?.child(key)?.child("read")?.value()?.text()?;
    let unit = match calls::read(&read) {
        Some(("A" | "L" | "Z" | "O", args, _)) => match args.get(1) {
            Some(Arg::Text(unit)) => Some(unit.clone()),
            _ => None,
        },
        _ => None,
    };
    let amount = match unit {
        Some(unit) => format!("**{shown} {unit}**"),
        None => format!("**{shown}**, in the read's own units,"),
    };
    Some(format!(
        "Readings closer than {amount} count as the same, so a change smaller than that can go unseen on the other cockpit."
    ))
}

/// The hover on a name call on a line outside a script, for the calls whose text leaves out
/// something an author needs: an `O()` and an `instrument()`. It reads the call as the engine
/// does, so a call the engine refuses gets no hover, and its error shows instead.
fn name_call(value: &outline::Token) -> Option<String> {
    match read_name(&value.text()?)? {
        Name::O { .. } => component_variable(),
        Name::Instrument { text, fallback, .. } => Some(instrument(text, fallback.as_ref())),
        _ => None,
    }
}

/// What an `instrument()` reads, and what it reads where its path meets null or undefined: its
/// fallback, or an error, with the `.fallback()` that would read a value there, since a gauge can
/// leave a field `undefined` on a page that doesn't show it, and the error leaves the entry with
/// no reading (record/areas/plugins/01-plugins.md, "Its values").
fn instrument(text: bool, fallback: Option<&Fallback>) -> String {
    let reads = if text { "text" } else { "a number" };
    let there = match fallback {
        Some(value) => format!(
            "it reads `{value}`, its fallback. A field that doesn't exist is still an error."
        ),
        None => {
            let example = if text {
                "`.fallback('')`"
            } else {
                "`.fallback(-1)`, or another number the field never holds,"
            };
            format!(
                "it reads an error, which leaves the entry with no reading. If the gauge leaves the field null or undefined on purpose, as where it has nothing to show, end the call in {example} to read that value there instead."
            )
        }
    };
    format!(
        "**instrument()** reads {reads} from the instrument's JavaScript. Where its path meets null or undefined, {there}"
    )
}

/// What an `O()` on a line outside a script names, and what Dual Input can and can't check of it,
/// as a write function's hover on `O()` shows it: level 1's doc comment on its first declaration,
/// in src/engines/profile-engine/src/levels.rs, which this reads so the words live in one place.
fn component_variable() -> Option<String> {
    let declarations = profile_engine::declarations(profile_engine::LEVEL);
    let end = declarations.find("*/\ndeclare function O(")?;
    let start = declarations[..end].rfind("/**")? + "/**".len();
    let doc: Vec<&str> = declarations[start..end]
        .lines()
        .map(|line| line.trim().trim_start_matches('*').trim())
        .collect();
    Some(format!("**O()**: {}", doc.join("\n").trim()))
}

/// How long a pace is at 60 fps, in the other unit from the one it's written in, as `about 33ms
/// at 60 fps` for `2 frames` and `2.4 frames at 60 fps` for `40ms`.
pub(crate) fn at_60_fps(pace: Pace) -> String {
    let (n, unit, places) = match pace {
        Pace::Frames(f) => (f64::from(f) * 1000.0 / 60.0, "ms", 1.0),
        Pace::Ms(ms) => (f64::from(ms) * 0.06, " frames", 10.0),
    };
    let shown = (n * places).round() / places;
    let about = if (shown - n).abs() > 1e-9 {
        "about "
    } else {
        ""
    };
    let unit = if shown == 1.0 && unit == " frames" {
        " frame"
    } else {
        unit
    };
    format!("{about}{shown}{unit} at 60 fps")
}

/// The hover on the variant ID at `column` of a value, one ID or a list of them in brackets, each
/// with or without the `-` that leaves it out.
fn variant_in(
    o: &Outline,
    value: &outline::Token,
    l: usize,
    column: usize,
) -> Option<(String, Range)> {
    let Some(items) = flow_items(&value.raw) else {
        let id = value.text()?;
        return variant(o, variant_item(&id).0).map(|m| (m, value.range(l)));
    };
    // Each item's place in the value, found in its order.
    let mut from = 0;
    for item in items {
        let offset = value.raw[from..].find(&item)? + from;
        from = offset + item.len();
        let start = value.column + value.raw[..offset].chars().count();
        let end = start + item.chars().count();
        if column >= start && column <= end {
            let id = outline::unquote(&item)?;
            let range = Range::new(Pos::new(l + 1, start + 1), Pos::new(l + 1, end + 1));
            return variant(o, variant_item(&id).0).map(|m| (m, range));
        }
    }
    None
}

/// What a variant covers, in Markdown, if the profile has it.
fn variant(o: &Outline, id: &str) -> Option<String> {
    if !variant_ids(o).iter().any(|v| v == id) {
        return None;
    }
    let paths = paths_of(o, id);
    let listed: Vec<String> = paths.iter().map(|p| format!("`{p}`")).collect();
    let star = if paths.iter().any(|p| p.contains('*')) {
        ", where a `*` stands for any text within its part of the path"
    } else {
        ""
    };
    Some(format!("**{id}** covers {}{star}", listed.join(", ")))
}

/// The paths a variant names under `aircraft`'s `variants`, as written.
fn paths_of(o: &Outline, id: &str) -> Vec<String> {
    let Some(item) = o
        .top("aircraft")
        .and_then(|a| a.child("variants"))
        .and_then(|v| v.child(id))
    else {
        return Vec::new();
    };
    match item.value() {
        Some(v) => flow_items(&v.raw)
            .map(|items| items.iter().filter_map(|i| outline::unquote(i)).collect())
            .or_else(|| v.text().map(|t| vec![t]))
            .unwrap_or_default(),
        None => item
            .children
            .iter()
            .filter_map(|c| c.value()?.text())
            .collect(),
    }
}
