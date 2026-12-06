//! Navigation across a profile, its modules, and the profiles that import a module
//! (record/areas/profiles/03-the-extension.md, "Navigation"): Go to Definition, Find All
//! References, and Rename of an entry's key, and Go to Symbol in Workspace.
//!
//! A script reads an entry as `state.<key>`, and since a script may declare no `state` of its
//! own, every `state.<key>` in a script's text is a read of the entry `<key>`, so the reads are
//! found by their text, with no TypeScript. A module's scripts run in the program of each profile
//! that imports it, so an entry's reads are those in every program that holds the entry's file.

use std::collections::BTreeMap;

use profile_engine::{is_entry_key, module_file};

use crate::complete::{inline_script, parents, variant_ids, variant_list};
use crate::outline::{self, Head, Outline, flow_items, indent_of};
use crate::{Edit, Pos, Range};

/// The profiles and modules an editor works across, each by its path from `profiles/`, as
/// `aircraft/bksq-baronpro.yaml` or `modules/kfc-150.yaml`, with its text.
#[derive(Default)]
pub struct Workspace<'a> {
    pub files: BTreeMap<&'a str, &'a str>,
}

/// A place in one of the workspace's files.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Location {
    pub path: String,
    pub range: Range,
}

/// An entry, as Go to Symbol in Workspace finds it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct EntrySymbol {
    pub path: String,
    pub key: String,
    /// Its `name:`, or its key when it has none.
    pub name: String,
    pub event: bool,
    pub range: Range,
}

/// The modules a file imports, each as its file's path from `profiles/`, with the import's text:
/// the item's, or the key's of an import written as a key, `- gns-430:`.
pub fn imports(text: &str) -> Vec<(String, Range)> {
    let o = outline::parse(text);
    let Some(item) = o.top("import") else {
        return Vec::new();
    };
    list_texts(item)
        .into_iter()
        .filter_map(|(t, range)| Some((module_file(t.trim())?, range)))
        .collect()
}

/// A key an import excludes.
pub(crate) struct Excluded {
    /// The module's file, as `imports` names it.
    pub(crate) module: String,
    /// The import's own range, as `imports` gives it, which tells two imports of one module
    /// apart.
    pub(crate) import: Range,
    pub(crate) key: String,
    pub(crate) range: Range,
}

/// Each key the imports of a file exclude, in the file's order.
pub(crate) fn excluded(text: &str) -> Vec<Excluded> {
    let o = outline::parse(text);
    let Some(import) = o.top("import") else {
        return Vec::new();
    };
    let mut out = Vec::new();
    for item in &import.children {
        let (Some(module), Some(token), Some(exclude)) = (
            item.key().and_then(|m| module_file(m.trim())),
            item.key_token(),
            item.child("exclude"),
        ) else {
            continue;
        };
        for (key, range) in list_texts(exclude) {
            out.push(Excluded {
                module: module.clone(),
                import: token.range(item.line),
                key,
                range,
            });
        }
    }
    out
}

/// Whether the program whose root is `root` keeps the entry `key` that `file` declares: the root's
/// own, or a module's that one of the root's imports reaching it doesn't exclude, as the checker
/// keeps it (`Brought::keeping` in src/engines/profile-engine/src/source.rs, so change both
/// together). A module checked on its own keeps every entry it reaches, since a module's import
/// can't exclude.
fn kept(ws: &Workspace, root: &str, file: &str, key: &str) -> bool {
    let Some(text) = ws.files.get(root) else {
        return false;
    };
    if file == root || !root.starts_with("aircraft/") {
        return true;
    }
    let left_out = excluded(text);
    imports(text).into_iter().any(|(module, import)| {
        closure(ws, &module).iter().any(|f| f == file)
            && !left_out.iter().any(|x| x.import == import && x.key == key)
    })
}

/// The entries `key` names in the program whose root is `root`: each declaration among its files
/// that it keeps.
fn named_in(ws: &Workspace, root: &str, key: &str) -> Vec<Location> {
    let mut found: Vec<Location> = closure(ws, root)
        .iter()
        .flat_map(|f| declarations(ws, f, key))
        .filter(|l| kept(ws, root, &l.path, key))
        .collect();
    found.sort();
    found
}

/// The entries a `state.<key>` in `file` reads, in each program that holds `file` and has an entry
/// under the key, since in one that has none the read fails TypeScript's check whatever a rename
/// does. They differ where one program excludes a module's entry and defines its own under the
/// key and another keeps the module's, or where two profiles that import one module each define
/// an entry the module reads.
fn read_by_program(ws: &Workspace, file: &str, key: &str) -> Vec<Vec<Location>> {
    programs(ws, file)
        .iter()
        .map(|root| named_in(ws, root, key))
        .filter(|named| !named.is_empty())
        .collect()
}

/// The texts a list holds, each with its range: one on its key's line, each item of `[a, b]`, or a
/// line to an item, where an item written as a key, `- gns-430:`, takes its key's.
fn list_texts(item: &outline::Item) -> Vec<(String, Range)> {
    let mut out = Vec::new();
    let mut push = |raw: &str, range: Range| {
        if let Some(text) = outline::unquote(raw) {
            out.push((text, range));
        }
    };
    match item.value() {
        Some(v) => match flow_items(&v.raw) {
            // Each item of `[a, b]` takes its own text, so Go to Definition on `b` goes to `b`.
            Some(items) => {
                let mut from = 0;
                for i in items {
                    let Some(start) = v.raw[from..].find(&i).map(|s| s + from) else {
                        continue;
                    };
                    from = start + i.len();
                    let column = v.column + 1 + v.raw[..start].chars().count();
                    let line = item.line + 1;
                    let end = Pos::new(line, column + i.chars().count());
                    push(&i, Range::new(Pos::new(line, column), end));
                }
            }
            None => push(&v.raw, v.range(item.line)),
        },
        None => {
            for c in &item.children {
                if let Some(t) = c.key_token().or_else(|| c.value()) {
                    push(&t.raw, t.range(c.line));
                }
            }
        }
    }
    out
}

/// The entries an import of `module`, a module's file, brings: its own and those of the modules it
/// imports, each with the file that declares it.
pub(crate) fn brought(ws: &Workspace, module: &str) -> Vec<(String, EntrySymbol)> {
    closure(ws, module)
        .into_iter()
        .filter_map(|f| Some((ws.files.get(f.as_str())?, f)))
        .flat_map(|(text, f)| entries(text).into_iter().map(move |e| (f.clone(), e)))
        .collect()
}

/// Where Go to Definition goes from `at`: from `state.<key>` in a script to its entry, from a key
/// an import excludes to the module's entry, from an import to its module's file, and from a
/// variant ID to its line under `variants`.
pub fn definition(ws: &Workspace, path: &str, at: Pos) -> Vec<Location> {
    let Some(text) = ws.files.get(path) else {
        return Vec::new();
    };
    if let Some(read) = reads(text).into_iter().find(|r| r.span.contains(at)) {
        let mut found: Vec<Location> = read_by_program(ws, path, &read.key).concat();
        found.sort();
        found.dedup();
        return found;
    }
    if let Some(x) = excluded(text).into_iter().find(|x| x.range.contains(at)) {
        return brought(ws, &x.module)
            .into_iter()
            .filter(|(_, e)| e.key == x.key)
            .map(|(path, e)| Location {
                path,
                range: e.range,
            })
            .collect();
    }
    if let Some((file, _)) = imports(text).into_iter().find(|(_, r)| r.contains(at)) {
        let start = Range::new(Pos::new(1, 1), Pos::new(1, 1));
        return if ws.files.contains_key(file.as_str()) {
            vec![Location {
                path: file,
                range: start,
            }]
        } else {
            Vec::new()
        };
    }
    variant_at(text, at)
        .and_then(|id| variant_key(text, &id))
        .map(|range| {
            vec![Location {
                path: path.to_string(),
                range,
            }]
        })
        .unwrap_or_default()
}

/// What a hover on an import at `at` shows, in Markdown: the module's file, how many entries of
/// each kind it holds, and its authors, as "`profiles/modules/radio.yaml`, with 2 state entries
/// and 1 event entry, by Ann"; and on a key the import excludes, the entry's name, its kind, and
/// its file. None on a module or a key the workspace doesn't hold, whose import shows the
/// `module-missing` or the `exclude-missing` error.
pub fn hover_import(ws: &Workspace, path: &str, at: Pos) -> Option<(String, Range)> {
    let text = ws.files.get(path)?;
    if let Some(x) = excluded(text).into_iter().find(|x| x.range.contains(at)) {
        let (file, e) = brought(ws, &x.module)
            .into_iter()
            .find(|(_, e)| e.key == x.key)?;
        let kind = if e.event { "an event" } else { "a state" };
        return Some((
            format!("**{}**, {kind} entry in `profiles/{file}`", e.name),
            x.range,
        ));
    }
    let (file, range) = imports(text).into_iter().find(|(_, r)| r.contains(at))?;
    let module = ws.files.get(file.as_str())?;
    let found = entries(module);
    let counted = |n: usize, kind: &str| match n {
        1 => format!("1 {kind} entry"),
        n => format!("{n} {kind} entries"),
    };
    let events = found.iter().filter(|e| e.event).count();
    let mut value = format!(
        "`profiles/{file}`, with {} and {}",
        counted(found.len() - events, "state"),
        counted(events, "event")
    );
    let o = outline::parse(module);
    if let Some(authors) = o.top("authors").and_then(|a| a.value()?.text()) {
        value.push_str(&format!(", by {authors}"));
    }
    Some((value, range))
}

/// Every script's read of the entry at `at`, an entry's key, a `state.<key>`, or a key an import
/// excludes, across every program that holds the entry, with each import's exclusion of it, so a
/// rename keeps the profile that excludes it loading, and the entry's key itself when
/// `declaration`. A read in a module whose profiles read different entries under its key is a
/// read of each.
pub fn references(ws: &Workspace, path: &str, at: Pos, declaration: bool) -> Vec<Location> {
    let Some(target) = target(ws, path, at) else {
        return Vec::new();
    };
    let (mut out, split) = reaching(ws, &target);
    out.extend(split);
    if declaration {
        out.extend(target.declared);
    }
    out.sort();
    out.dedup();
    out
}

/// An entry, as navigation finds it at a place: its key, and its declarations, more than one
/// where a profile declares the key twice.
struct Target {
    key: String,
    declared: Vec<Location>,
    /// Whether the place is a read that reaches different entries in different programs.
    split: bool,
    /// The file it was found in, whose programs a read of a key no entry has searches.
    from: String,
}

/// The entry at `at`: on a `state.<key>`, those it reads in each program that holds its file; on
/// an entry's key, that one with any other its programs keep under the key; and on a key an
/// import excludes, the module's.
fn target(ws: &Workspace, path: &str, at: Pos) -> Option<Target> {
    let text = ws.files.get(path)?;
    let sorted = |mut found: Vec<Location>| {
        found.sort();
        found.dedup();
        found
    };
    if let Some(read) = reads(text).into_iter().find(|r| r.span.contains(at)) {
        let by = read_by_program(ws, path, &read.key);
        return Some(Target {
            split: by.windows(2).any(|w| w[0] != w[1]),
            declared: sorted(by.concat()),
            key: read.key,
            from: path.to_string(),
        });
    }
    if let Some(e) = entries(text).into_iter().find(|e| e.range.contains(at)) {
        let mut declared: Vec<Location> = programs(ws, path)
            .iter()
            .filter(|root| kept(ws, root, path, &e.key))
            .flat_map(|root| named_in(ws, root, &e.key))
            .collect();
        declared.push(Location {
            path: path.to_string(),
            range: e.range,
        });
        return Some(Target {
            key: e.key,
            declared: sorted(declared),
            split: false,
            from: path.to_string(),
        });
    }
    let x = excluded(text).into_iter().find(|x| x.range.contains(at))?;
    let declared: Vec<Location> = closure(ws, &x.module)
        .iter()
        .flat_map(|f| declarations(ws, f, &x.key))
        .collect();
    Some(Target {
        key: x.key,
        declared: sorted(declared),
        split: false,
        from: path.to_string(),
    })
}

/// What reaches `target`'s entry across the files of every program that holds one of its
/// declarations: each `state.<key>` that reads it in every program holding the read's file, and
/// each import's exclusion of it; then, apart, each read that reads it in some of those programs
/// and another entry in others, which no rename fits. For a key no entry has, every read of it
/// in the programs that hold the file it was found in reaches it.
fn reaching(ws: &Workspace, target: &Target) -> (Vec<Location>, Vec<Location>) {
    let undeclared = target.declared.is_empty();
    let ours = |found: &[Location]| found.iter().any(|l| target.declared.contains(l));
    let (mut found, mut split) = (Vec::new(), Vec::new());
    for file in searched(ws, target) {
        let Some(text) = ws.files.get(file.as_str()) else {
            continue;
        };
        let read: Vec<Read> = reads(text)
            .into_iter()
            .filter(|r| r.key == target.key)
            .collect();
        if !read.is_empty() {
            let by = read_by_program(ws, &file, &target.key);
            let hits = by.iter().filter(|named| ours(named)).count();
            let to = match hits {
                _ if undeclared => Some(&mut found),
                0 => None,
                n if n == by.len() => Some(&mut found),
                _ => Some(&mut split),
            };
            if let Some(to) = to {
                to.extend(read.iter().map(|r| Location {
                    path: file.clone(),
                    range: r.range,
                }));
            }
        }
        for x in excluded(text) {
            let module = closure(ws, &x.module);
            if x.key == target.key && target.declared.iter().any(|d| module.contains(&d.path)) {
                found.push(Location {
                    path: file.clone(),
                    range: x.range,
                });
            }
        }
    }
    (found, split)
}

/// The files of every program that holds one of `target`'s declarations, or for a key no entry
/// has, of the programs that hold the file it was found in.
fn searched(ws: &Workspace, target: &Target) -> Vec<String> {
    let mut files: Vec<String> = if target.declared.is_empty() {
        scope(ws, &target.from)
    } else {
        target
            .declared
            .iter()
            .flat_map(|d| scope(ws, &d.path))
            .collect()
    };
    files.sort();
    files.dedup();
    files
}

/// Why no rename fits a read in `file` that reads different entries in different profiles.
fn split_read(key: &str, file: &str) -> String {
    format!(
        "A `state.{key}` in {file} reads this entry in some profiles and another `{key}` in others, so no rename fits them all"
    )
}

/// The range Rename renames at `at`: an entry's key, the key of a `state.<key>`, or a key an
/// import excludes.
pub fn prepare_rename(text: &str, at: Pos) -> Option<Range> {
    reads(text)
        .into_iter()
        .find(|r| r.span.contains(at))
        .map(|r| r.range)
        .or_else(|| {
            entries(text)
                .into_iter()
                .map(|e| e.range)
                .chain(excluded(text).into_iter().map(|x| x.range))
                .find(|r| r.contains(at))
        })
}

/// The edits that rename the entry at `at` to `new`, its key, every `state.<key>` that reads it,
/// and each import's exclusion of it, by file. Where a profile excludes a module's entry and
/// defines its own under its key, each is a different entry, so renaming one leaves the other,
/// and a read in the module that reads each in a different profile refuses the rename.
pub fn rename(
    ws: &Workspace,
    path: &str,
    at: Pos,
    new: &str,
) -> Result<Vec<(String, Vec<Edit>)>, String> {
    if !is_entry_key(new) {
        return Err(format!(
            "`{new}` isn't an entry's key, which is lowercase snake_case starting with a letter, as `battery_1`"
        ));
    }
    let target = target(ws, path, at).ok_or("There's no entry's key here to rename")?;
    if target.split {
        return Err(split_read(&target.key, path));
    }
    let (found, split) = reaching(ws, &target);
    if let Some(read) = split.first() {
        return Err(split_read(&target.key, &read.path));
    }
    let taken = searched(ws, &target)
        .iter()
        .any(|f| !declarations(ws, f, new).is_empty());
    if taken {
        return Err(format!("`{new}` is already an entry's key there"));
    }
    let mut renamed: Vec<Location> = found.into_iter().chain(target.declared).collect();
    renamed.sort();
    renamed.dedup();
    let mut edits: BTreeMap<String, Vec<Edit>> = BTreeMap::new();
    for l in renamed {
        edits.entry(l.path).or_default().push(Edit {
            range: l.range,
            text: new.to_string(),
        });
    }
    Ok(edits.into_iter().collect())
}

/// Every entry across the workspace whose name or key holds `query`'s characters in order,
/// ignoring case.
pub fn workspace_symbols(ws: &Workspace, query: &str) -> Vec<EntrySymbol> {
    let query: Vec<char> = query.to_lowercase().chars().collect();
    let matches = |text: &str| {
        let mut want = query.iter().peekable();
        for c in text.to_lowercase().chars() {
            if want.peek() == Some(&&c) {
                want.next();
            }
        }
        want.peek().is_none()
    };
    ws.files
        .iter()
        .flat_map(|(path, text)| {
            entries(text).into_iter().map(move |mut e| {
                e.path = path.to_string();
                e
            })
        })
        .filter(|e| matches(&e.name) || matches(&e.key))
        .collect()
}

/// A script's `state.<key>`.
struct Read {
    key: String,
    /// The key's own text, which a rename replaces.
    range: Range,
    /// From `state` to the key's end, where Go to Definition and Find All References answer.
    span: Range,
}

/// Each `state.<key>` in a file's scripts.
fn reads(text: &str) -> Vec<Read> {
    let o = outline::parse(text);
    let mut out = Vec::new();
    for (_, item) in o.walk() {
        if item.key().as_deref() != Some("write") {
            continue;
        }
        if let Some(block) = &item.block {
            for &l in &block.lines {
                scan(o.line(l), l, 0, &mut out);
            }
        } else if let Some(v) = item.value()
            && inline_script(&v.raw)
        {
            scan(o.line(item.line), item.line, v.column, &mut out);
        }
    }
    out
}

fn ident(c: char) -> bool {
    c.is_ascii_alphanumeric() || c == '_' || c == '$'
}

/// Each `state.<key>` on line `l`, from 0, from its character `from`.
fn scan(line: &str, l: usize, from: usize, out: &mut Vec<Read>) {
    let chars: Vec<char> = line.chars().collect();
    let word: Vec<char> = "state".chars().collect();
    let mut i = from;
    while i + word.len() <= chars.len() {
        let starts = chars[i..i + word.len()] == word[..]
            && (i == 0 || !(ident(chars[i - 1]) || chars[i - 1] == '.'));
        if !starts {
            i += 1;
            continue;
        }
        let mut j = i + word.len();
        let skip = |j: &mut usize| {
            while chars.get(*j) == Some(&' ') {
                *j += 1;
            }
        };
        skip(&mut j);
        if chars.get(j) != Some(&'.') {
            i += 1;
            continue;
        }
        j += 1;
        skip(&mut j);
        let start = j;
        while j < chars.len() && ident(chars[j]) {
            j += 1;
        }
        if j > start && !chars[start].is_ascii_digit() {
            let at = |c: usize| Pos::new(l + 1, c + 1);
            out.push(Read {
                key: chars[start..j].iter().collect(),
                range: Range::new(at(start), at(j)),
                span: Range::new(at(i), at(j)),
            });
        }
        i = j.max(i + 1);
    }
}

/// A file's entries, in `state`.
fn entries(text: &str) -> Vec<EntrySymbol> {
    let o = outline::parse(text);
    let mut out = Vec::new();
    let Some(item) = o.top("state") else {
        return out;
    };
    for e in &item.children {
        let (Some(key), Some(token)) = (e.key(), e.key_token()) else {
            continue;
        };
        out.push(EntrySymbol {
            path: String::new(),
            name: e.child_text("name").unwrap_or_else(|| key.clone()),
            key,
            event: e.is_event(),
            range: token.range(e.line),
        });
    }
    out
}

/// The key of the entry `key` in `file`, if it's there.
fn declarations(ws: &Workspace, file: &str, key: &str) -> Vec<Location> {
    let Some(text) = ws.files.get(file) else {
        return Vec::new();
    };
    entries(text)
        .into_iter()
        .filter(|e| e.key == key)
        .map(|e| Location {
            path: file.to_string(),
            range: e.range,
        })
        .collect()
}

/// A file and every module it imports, through the modules it imports too, of those the
/// workspace holds.
pub fn closure(ws: &Workspace, path: &str) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    let mut stack = vec![path.to_string()];
    while let Some(file) = stack.pop() {
        if out.contains(&file) {
            continue;
        }
        let Some(text) = ws.files.get(file.as_str()) else {
            continue;
        };
        stack.extend(imports(text).into_iter().rev().map(|(m, _)| m));
        out.push(file);
    }
    out
}

/// The roots of the programs that hold `path`: each profile whose imports reach it, or the
/// module itself when none does, which is checked against its own entries.
pub fn programs(ws: &Workspace, path: &str) -> Vec<String> {
    let holding: Vec<String> = ws
        .files
        .keys()
        .filter(|p| p.starts_with("aircraft/"))
        .filter(|p| closure(ws, p).iter().any(|f| f == path))
        .map(|p| p.to_string())
        .collect();
    if holding.is_empty() {
        vec![path.to_string()]
    } else {
        holding
    }
}

/// Every file of every program that holds `path`.
fn scope(ws: &Workspace, path: &str) -> Vec<String> {
    let mut out: Vec<String> = programs(ws, path)
        .iter()
        .flat_map(|p| closure(ws, p))
        .collect();
    out.sort();
    out.dedup();
    out
}

/// The variant ID at `at`, in a `variants` list, with or without its `-`, or as a `location:`
/// map's key.
fn variant_at(text: &str, at: Pos) -> Option<String> {
    let o: Outline = outline::parse(text);
    let l = at.line.checked_sub(1)?;
    let line = o.line(l);
    let indent = indent_of(line);
    let path = parents(&o, l, indent)?;
    let p: Vec<&str> = path.iter().map(String::as_str).collect();
    let column = at.column.checked_sub(1)?;
    let on = |t: &outline::Token| column >= t.column && column <= t.column + t.raw.chars().count();
    let id = match outline::head(line, indent).0 {
        Head::Key { key, .. }
            if on(&key) && path.last().map(String::as_str) == Some("location") =>
        {
            key.text()
        }
        Head::Key {
            key,
            value: Some(v),
        } if key.text().is_some_and(|k| variant_list(&p, &k)) && on(&v) => match flow_items(&v.raw)
        {
            Some(items) => {
                let offset = column - v.column;
                let mut from = 0;
                items.into_iter().find_map(|item| {
                    let start = v.raw[from..].find(&item)? + from;
                    from = start + item.len();
                    let s = v.raw[..start].chars().count();
                    let e = s + item.chars().count();
                    (offset >= s && offset <= e)
                        .then(|| outline::unquote(&item))
                        .flatten()
                })
            }
            None => v.text(),
        },
        Head::Dash { value: Some(v) }
            if p.split_last()
                .is_some_and(|(key, path)| variant_list(path, key))
                && on(&v) =>
        {
            v.text()
        }
        _ => None,
    }?;
    let id = profile_engine::variant_item(&id).0.to_string();
    variant_ids(&o).contains(&id).then_some(id)
}

/// The range of a variant's key under `variants`.
fn variant_key(text: &str, id: &str) -> Option<Range> {
    let o = outline::parse(text);
    let item = o.top("aircraft")?.child("variants")?.child(id)?;
    Some(item.key_token()?.range(item.line))
}
