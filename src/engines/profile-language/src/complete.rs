//! Completion outside scripts, by place, from the profile engine's own tables, so an editor offers
//! exactly what the build takes, and the snippets, each only where it fits
//! (record/areas/profiles/03-the-extension.md, "Completion and hovers" and "Snippets", and its note
//! of 2026-11-29). Inside a script, `in_script` says so, and the server asks TypeScript instead,
//! with the paces `every_completions` gives inside `.every('')` and `wait('')` beside TypeScript's
//! own. After an `instrument()` call's `.`, the one method it takes, `.fallback()`, completes.

use profile_engine::{
    Call, Field, LEVEL, Name, Pace, Table, fields, in_expression, module_file, read_name, units,
};

use crate::hover::at_60_fps;
use crate::navigate::{Workspace, brought, excluded, imports};
use crate::outline::{self, Head, Outline, indent_of, is_blank, is_comment};
use crate::{Pos, Range};

/// What a completion needs to know beyond the file's own text.
pub struct Context<'a> {
    /// Whether the file is a module, in `profiles/modules/`, rather than a profile.
    pub module: bool,
    /// The modules a file may import, each as an import names it, its path from
    /// `profiles/modules/` without `.yaml`, as `kfc-150` or `bendix-king/kfc-150`.
    pub modules: &'a [String],
    /// The profiles and modules beside the file, whose entries an import's `exclude` offers.
    pub workspace: &'a Workspace<'a>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CompletionKind {
    Field,
    /// One of the few words a field takes, as `pilot_flying`.
    Word,
    Name,
    /// A variable's unit, as `Feet` in `A('PLANE ALTITUDE', 'Feet')`.
    Unit,
    Variant,
    Module,
    /// An entry's key, as an import's `exclude` takes it.
    StateEntry,
    EventEntry,
    Snippet,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Completion {
    pub label: String,
    pub kind: CompletionKind,
    /// Its one-line description.
    pub detail: Option<String>,
    /// What it writes, in the snippet syntax of the Language Server Protocol, where `$1` is the
    /// first blank and Tab moves to the next; a line after the first is indented from the
    /// cursor's line, which an editor adds.
    pub insert: String,
    /// The text it replaces, from where its place starts to the cursor.
    pub replace: Range,
    /// The text an editor sorts the list by, which keeps the tables' order.
    pub sort: String,
    /// The text an editor matches what's typed against, where that isn't the label, as `# section`
    /// for a heading offered on a line holding `#`.
    pub filter: Option<String>,
    /// Whether an editor should offer completion again once it's in, for the value it takes.
    pub again: bool,
}

/// Whether `at` is inside a script: a `write:` block's text, a function written on its `write:`
/// line, or an expression in a name call on that line, as `Math.round(value * 16)` in
/// `write: K('KOHLSMAN_SET', Math.round(value * 16), 0)`, where TypeScript completes, explains,
/// and checks.
pub fn in_script(text: &str, at: Pos) -> bool {
    let o = outline::parse(text);
    let Some(l) = at.line.checked_sub(1) else {
        return false;
    };
    if let Some((item, _)) = o.block_at(l) {
        return item.key().as_deref() == Some("write");
    }
    let path = o.path(l);
    path.last().is_some_and(|item| {
        item.line == l
            && item.key().as_deref() == Some("write")
            && item.value().is_some_and(|v| {
                // `at`'s column counts from 1 and the value's from 0, so the caret sits
                // `at.column - 1 - v.column` characters into the value.
                at.column > v.column
                    && (inline_script(&v.raw) || in_expression(&v.raw, at.column - 1 - v.column))
            })
    })
}

/// Whether a `write:` value written on its line is a function rather than a name, `none`, a map,
/// or a block's header.
pub(crate) fn inline_script(raw: &str) -> bool {
    let raw = raw.trim();
    !raw.is_empty()
        && raw != "none"
        && !raw.starts_with(['[', '{', '|', '>', '\'', '"'])
        && !Call::ALL.iter().any(|c| {
            raw.strip_prefix(c.word())
                .is_some_and(|rest| rest.trim_start().starts_with('('))
        })
}

/// The completions at `at`, outside a script.
pub fn complete(text: &str, at: Pos, cx: &Context) -> Vec<Completion> {
    let o = outline::parse(text);
    let Some(l) = at.line.checked_sub(1) else {
        return Vec::new();
    };
    // A block's text, such as a `notes:` block's, is its author's own words.
    if in_script(text, at) || o.block_at(l).is_some() {
        return Vec::new();
    }
    let before: String = o
        .line(l)
        .chars()
        .take(at.column.saturating_sub(1))
        .collect();
    let indent = indent_of(&before);
    let typed = &before[indent..];
    let from = |column: usize| Range::new(Pos::new(at.line, column + 1), at);
    // A module the file imports on another line, or another item of the line's own list, isn't
    // offered again.
    let taken: Vec<String> = imports(text)
        .into_iter()
        .filter(|(_, r)| !r.contains(at))
        .map(|(file, _)| file)
        .collect();
    let modules: Vec<String> = cx
        .modules
        .iter()
        .filter(|m| module_file(m).is_none_or(|f| !taken.contains(&f)))
        .cloned()
        .collect();
    let cx = &Context {
        module: cx.module,
        modules: &modules,
        workspace: cx.workspace,
    };
    // A key the `exclude` of the import the caret is in, the last that starts above it, lists on
    // another line, or as another item of the line's own list, isn't offered again.
    let import = imports(text)
        .into_iter()
        .filter(|(_, r)| r.start.line <= at.line)
        .map(|(_, r)| r)
        .next_back();
    let left_out: Vec<String> = excluded(text)
        .into_iter()
        .filter(|x| import.as_ref() == Some(&x.import) && !x.range.contains(at))
        .map(|x| x.key)
        .collect();
    let mut out = if typed.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') {
        if alone(&o, l) {
            let snippet = if cx.module { &NEW_MODULE } else { &NEW_PROFILE };
            return vec![snippet.completion(from(indent), 0)];
        }
        parents(&o, l, indent)
            .map(|path| keys(&o, l, indent, &path, cx, &left_out, from(indent)))
            .unwrap_or_default()
    } else {
        values(&o, l, indent, typed, cx, &left_out, at).unwrap_or_default()
    };
    out.extend(headings(&o, l));
    out
}

/// A section's and a subsection's headings, on a blank line in `state:` whatever the caret's
/// column, or on a line holding only `#` or `# `, each written over the whole line at the entries'
/// indent, where the outline reads it. Among the top-level keys, which the formatter puts in their
/// order, a heading would end up wherever its key went, so none is offered there.
fn headings(o: &Outline, l: usize) -> Vec<Completion> {
    let line = o.line(l);
    let hash = line.trim() == "#";
    if !(is_blank(line) || hash) || !in_entries(o, l) {
        return Vec::new();
    }
    let pad = o
        .top("state")
        .and_then(|e| e.children.first())
        .map_or(2, |c| c.indent);
    let replace = Range::new(
        Pos::new(l + 1, 1),
        Pos::new(l + 1, line.chars().count() + 1),
    );
    [&SECTION, &SUBSECTION]
        .iter()
        .enumerate()
        .map(|(n, s)| Completion {
            insert: format!("{}{}", " ".repeat(pad), s.body),
            sort: format!("3{n:02}"),
            filter: Some(format!("# {}", s.label)),
            ..s.completion(replace, n)
        })
        .collect()
}

/// Whether line `l`, from 0, sits between `state:` and the top-level key after it.
fn in_entries(o: &Outline, l: usize) -> bool {
    let Some(at) = o
        .items
        .iter()
        .position(|i| i.key().as_deref() == Some("state"))
    else {
        return false;
    };
    let next = o.items.get(at + 1).map_or(usize::MAX, |i| i.line);
    l > o.items[at].line && l < next
}

/// Whether every line but `l` is blank or a comment, as in a new file.
fn alone(o: &Outline, l: usize) -> bool {
    (0..o.lines.len()).all(|k| k == l || is_blank(o.line(k)) || is_comment(o.line(k)))
}

/// The keys of the items that hold a line at `indent` below line `l`, from 0, the top-level one
/// first, by indentation alone, since the line may be half typed; none where the line would go
/// on with a value or a block's text.
pub(crate) fn parents(o: &Outline, l: usize, indent: usize) -> Option<Vec<String>> {
    let mut path = Vec::new();
    let mut need = indent;
    for k in (0..l).rev() {
        if need == 0 {
            break;
        }
        let text = o.line(k);
        if is_blank(text) || is_comment(text) || indent_of(text) >= need {
            continue;
        }
        let at = indent_of(text);
        match outline::head(text, at).0 {
            // A list item that's a key holds its fields as an entry's key does, so a line under
            // `- gns-430:` takes the fields of an import written as a key.
            Head::Key { key, value: None } | Head::Item { key, value: None } => {
                path.push(key.text().unwrap_or(key.raw));
            }
            Head::Dash { value: None } => path.push("-".into()),
            _ => return None,
        }
        need = at;
    }
    path.reverse();
    Some(path)
}

/// The keys and values of the lines at `indent` beside line `l`, under the same item, with each
/// one's line.
pub(crate) fn siblings(
    o: &Outline,
    l: usize,
    indent: usize,
) -> Vec<(String, Option<String>, usize)> {
    let mut lines = Vec::new();
    let mut scan = |range: &mut dyn Iterator<Item = usize>| {
        for k in range {
            let text = o.line(k);
            if is_blank(text) || is_comment(text) {
                continue;
            }
            let at = indent_of(text);
            if at < indent {
                break;
            }
            if at == indent && k != l {
                lines.push(k);
            }
        }
    };
    scan(&mut (0..l).rev());
    scan(&mut (l + 1..o.lines.len()));
    lines.sort();
    lines
        .into_iter()
        .filter_map(|k| match outline::head(o.line(k), indent).0 {
            Head::Key { key, value } => {
                Some((key.text().unwrap_or(key.raw), value.map(|v| v.raw), k))
            }
            _ => None,
        })
        .collect()
}

/// The table whose fields an item at `path` holds, where `event` says whether the entry it's in
/// is an event entry, since `state` holds both kinds.
pub(crate) fn table_of<'p>(path: &[&'p str], event: bool) -> Option<Table<'p>> {
    Some(match path {
        [] => Table::Top,
        ["aircraft"] => Table::Aircraft,
        ["state", _] if event => Table::EventEntry,
        ["state", _] => Table::StateEntry,
        ["state", _, "write"] if !event => Table::Steps,
        ["state", _, "read"] => Table::Count,
        [block, _] if !fields(Table::Item(block)).is_empty() => Table::Item(block),
        [block, _] if !fields(Table::Listed(block)).is_empty() => Table::Listed(block),
        _ => return None,
    })
}

/// The field `key` names at `path`, a write map's `toggle` among them.
pub(crate) fn field_at(path: &[&str], key: &str, event: bool) -> Option<Field> {
    let table = table_of(path, event)?;
    let mut found = fields(table);
    if table == Table::Steps {
        found.extend(fields(Table::Toggle));
    }
    found.into_iter().find(|f| f.key == key)
}

/// Whether the entry that holds line `l`, from 0, is an event entry, as `outline::is_event` tells
/// one. The entry is the last under `state:` that starts at or above `l`, so a blank line after
/// its fields is its own, and line `l` itself is left out, since it may be half typed: a new
/// entry with neither `read:` nor `on:` is a state entry until its author types `on`.
pub(crate) fn event_entry(o: &Outline, l: usize) -> bool {
    o.top("state")
        .and_then(|entries| entries.children.iter().rev().find(|e| e.line <= l))
        .is_some_and(|entry| outline::is_event(&entry.children, Some(l)))
}

/// Whether `key`, under the keys `path`, is a list of variant IDs: `variants` on an entry, a
/// seat, a checklist item, an import, or a display, and not `aircraft`'s map of the variants themselves.
pub(crate) fn variant_list(path: &[&str], key: &str) -> bool {
    key == "variants" && path != ["aircraft"]
}

/// The profile's variants' IDs, in its file's order.
pub(crate) fn variant_ids(o: &Outline) -> Vec<String> {
    o.top("aircraft")
        .and_then(|a| a.child("variants"))
        .map(|v| v.children.iter().filter_map(|c| c.key()).collect())
        .unwrap_or_default()
}

/// The entries the import of `module`, as an import names it, brings and its `exclude` doesn't
/// list yet, as `left_out` gives the keys it lists, each a completion that writes `before` and the
/// entry's key, and shows the entry's name.
fn excludable(
    module: &str,
    cx: &Context,
    left_out: &[String],
    before: &str,
    replace: Range,
) -> Vec<Completion> {
    let Some(file) = module_file(module) else {
        return Vec::new();
    };
    brought(cx.workspace, &file)
        .into_iter()
        .filter(|(_, e)| !left_out.contains(&e.key))
        .enumerate()
        .map(|(n, (_, e))| Completion {
            insert: format!("{before}{}", e.key),
            label: e.key,
            kind: if e.event {
                CompletionKind::EventEntry
            } else {
                CompletionKind::StateEntry
            },
            detail: Some(e.name),
            replace,
            sort: format!("0{n:04}"),
            filter: None,
            again: false,
        })
        .collect()
}

fn keys(
    o: &Outline,
    l: usize,
    indent: usize,
    path: &[String],
    cx: &Context,
    left_out: &[String],
    replace: Range,
) -> Vec<Completion> {
    let present: Vec<String> = siblings(o, l, indent)
        .into_iter()
        .map(|(k, _, _)| k)
        .collect();
    let has = |key: &str| present.iter().any(|p| p == key);
    let p: Vec<&str> = path.iter().map(String::as_str).collect();
    let event = event_entry(o, l);
    let mut out = Vec::new();
    let snippets = |list: &[&Snippet], out: &mut Vec<Completion>| {
        for (n, s) in list.iter().enumerate() {
            out.push(s.completion(replace, n));
        }
    };
    match p.as_slice() {
        ["aircraft", "variants"] => snippets(&[&VARIANT], &mut out),
        // A new line under `import:`, where Enter puts the caret at the list's indent, takes the
        // next item, its dash with it.
        ["import"] => {
            for (n, m) in cx.modules.iter().enumerate() {
                out.push(Completion {
                    label: m.clone(),
                    kind: CompletionKind::Module,
                    detail: None,
                    insert: format!("- {m}"),
                    replace,
                    sort: format!("0{n:02}"),
                    filter: None,
                    again: false,
                });
            }
        }
        // As under `import:`, a new line under an import's `exclude:` takes the next item.
        ["import", module, "exclude"] => out = excludable(module, cx, left_out, "- ", replace),
        ["state"] => snippets(
            &[&STATE_ENTRY, &READ_ONLY, &COUNTED, &EVENT_ENTRY],
            &mut out,
        ),
        // An event entry's write takes no map, since an event has no value of the cockpit's to
        // compare or step from.
        ["state", _, "write"] if event => {}
        ["state", _, "write"] => {
            let counted = counted_entry(o, l, indent);
            if present.is_empty() {
                out.push(field(&fields(Table::Toggle)[0], 0, replace, Table::Toggle));
                let steps = if counted { &COUNTED_STEPS } else { &STEPS };
                out.push(steps.completion(replace, 1));
            } else if !has("toggle") {
                for (n, f) in fields(Table::Steps).iter().enumerate() {
                    let refused = counted && matches!(f.key, "wrap" | "range");
                    if !has(f.key) && !refused {
                        out.push(field(f, n, replace, Table::Steps));
                    }
                }
            }
        }
        ["state", _, "location"] => {
            for (n, id) in variant_ids(o).into_iter().enumerate() {
                if !has(&id) {
                    out.push(Completion {
                        label: id.clone(),
                        kind: CompletionKind::Variant,
                        detail: Some("A variant's point".into()),
                        insert: format!("{id}: [${{1:0}}, ${{2:0}}, ${{3:0}}]"),
                        replace,
                        sort: format!("0{n:02}"),
                        filter: None,
                        again: false,
                    });
                }
            }
        }
        ["checklist"] => snippets(&[&CHECKLIST_ITEM], &mut out),
        ["seats"] => snippets(&[&SEAT], &mut out),
        _ => {
            let Some(table) = table_of(&p, event) else {
                return out;
            };
            let mut offered = fields(table);
            // A new entry, with neither `read` nor `on` yet, may be either kind, so it's offered
            // `on` beside `read`.
            if table == Table::StateEntry && !has("read") {
                let at = offered
                    .iter()
                    .position(|f| f.key == "read")
                    .map_or(offered.len(), |i| i + 1);
                let on = fields(Table::EventEntry)
                    .into_iter()
                    .filter(|f| f.key == "on");
                offered.splice(at..at, on);
            }
            for (n, f) in offered.iter().enumerate() {
                let refused = f.level > LEVEL || (cx.module && f.profile_only);
                if !has(f.key) && !refused {
                    out.push(field(f, n, replace, table));
                }
            }
        }
    }
    out
}

/// Whether the entry a write map at `indent` below line `l` belongs to counts events into a
/// shadow value, so its write steps by the count's `wrap` and `range`.
fn counted_entry(o: &Outline, l: usize, indent: usize) -> bool {
    let write = (0..l)
        .rev()
        .find(|&k| !is_blank(o.line(k)) && indent_of(o.line(k)) < indent);
    write.is_some_and(|w| counts(o, w, indent_of(o.line(w))))
}

/// Whether the field on line `l` holds a map or a block on the lines below it: the next line with
/// text is indented past the field's.
fn holds_lines_below(o: &Outline, l: usize) -> bool {
    let indent = indent_of(o.line(l));
    (l + 1..o.lines.len())
        .find(|&k| !is_blank(o.line(k)))
        .is_some_and(|k| indent_of(o.line(k)) > indent)
}

/// Whether the entry whose field is on line `l`, at `indent`, counts events into a shadow value:
/// its `read:` is a map, on the lines below it.
fn counts(o: &Outline, l: usize, indent: usize) -> bool {
    siblings(o, l, indent)
        .iter()
        .any(|(k, v, _)| k == "read" && v.is_none())
}

/// A field's completion, which writes its key and offers its value next. `table` holds the field,
/// since `variants` is a map under `aircraft` and a list of IDs anywhere else.
fn field(f: &Field, n: usize, replace: Range, table: Table) -> Completion {
    let key = f.key;
    let list = key == "variants" && table != Table::Aircraft;
    let insert = match key {
        "aircraft" => "aircraft:\n  variants:\n    $0".to_string(),
        "state" | "seats" | "checklist" => format!("{key}:\n  $0"),
        // The profile's notes run to paragraphs, and an entry's to a sentence or two.
        "notes" if table == Table::Top => "notes: |\n  $0".to_string(),
        "variants" if !list => format!("{key}:\n  $0"),
        // The formatter writes an `exclude` a line to a key, so its first key goes below it.
        "exclude" => format!("{key}:\n  - $0"),
        "location" | "hip" => format!("{key}: [${{1:0}}, ${{2:0}}, ${{3:0}}]"),
        "knees" | "feet" | "eye" => format!("{key}: [${{1:0}}, ${{2:0}}]"),
        "range" => "range: [${1:0}, ${2:359}]".to_string(),
        _ => format!("{key}: $0"),
    };
    let again =
        f.names.is_some() || !f.words.is_empty() || list || matches!(key, "import" | "exclude");
    Completion {
        label: key.to_string(),
        kind: CompletionKind::Field,
        detail: Some(f.about.to_string()),
        insert,
        replace,
        sort: format!("0{n:02}"),
        filter: None,
        again,
    }
}

/// The completions for a value, after `key: `, `- `, or a dash alone on the line typed so far.
fn values(
    o: &Outline,
    l: usize,
    indent: usize,
    typed: &str,
    cx: &Context,
    left_out: &[String],
    at: Pos,
) -> Option<Vec<Completion>> {
    let path = parents(o, l, indent)?;
    let typed_chars = typed.chars().count();
    let (key, path, mut start, space) = if typed == "-" || typed.starts_with("- ") {
        let (key, path) = path.split_last()?;
        let rest = &typed[1..];
        let lead = rest.len() - rest.trim_start().len();
        // A dash with no space after it takes one before the item.
        let space = if rest.is_empty() { " " } else { "" };
        (key.clone(), path.to_vec(), indent + 1 + lead, space)
    } else {
        let Head::Key { key, value } = outline::head(typed, 0).0 else {
            return None;
        };
        let start = value.as_ref().map_or(typed_chars, |v| v.column);
        let space = if typed.ends_with(':') { " " } else { "" };
        (key.text().unwrap_or(key.raw), path, indent + start, space)
    };
    let line: Vec<char> = o.line(l).chars().collect();
    let cursor = at.column - 1;
    if line.get(start) == Some(&'[') && start < cursor {
        start += item_start(&line[start..cursor]);
        while line.get(start) == Some(&' ') && start < cursor {
            start += 1;
        }
    }
    let p: Vec<&str> = path.iter().map(String::as_str).collect();
    // An item that leaves a variant out keeps its `-`, and the ID goes after it.
    if variant_list(&p, &key) && line.get(start) == Some(&'-') && start < cursor {
        start += 1;
    }
    let replace = Range::new(Pos::new(at.line, start + 1), at);
    let mut out = Vec::new();
    let mut push = |label: String, kind, detail: Option<String>, insert: String, sort: String| {
        out.push(Completion {
            label,
            kind,
            detail,
            insert: format!("{space}{insert}"),
            replace,
            sort,
            filter: None,
            again: false,
        });
    };
    if key == "pace" && matches!(p.as_slice(), ["aircraft"] | ["state", _, "write"]) {
        let paces = PACES.iter().enumerate();
        return Some(
            paces
                .map(|(n, p)| pace(n, *p, space, replace, true))
                .collect(),
        );
    }
    if variant_list(&p, &key) {
        for (n, id) in variant_ids(o).into_iter().enumerate() {
            push(
                id.clone(),
                CompletionKind::Variant,
                None,
                id,
                format!("0{n:02}"),
            );
        }
        return Some(out);
    }
    if key == "import" && p.is_empty() {
        for (n, m) in cx.modules.iter().enumerate() {
            push(
                m.clone(),
                CompletionKind::Module,
                None,
                m.clone(),
                format!("0{n:02}"),
            );
        }
        return Some(out);
    }
    if let ("exclude", ["import", module]) = (key.as_str(), p.as_slice()) {
        return Some(excludable(module, cx, left_out, space, replace));
    }
    // The key being valued decides the entry's kind where it's `read` or `on`, since the entry's
    // other lines may not say yet.
    let event = match (p.as_slice(), key.as_str()) {
        (["state", _], "on") => true,
        (["state", _], "read") => false,
        _ => event_entry(o, l),
    };
    let f = field_at(&p, &key, event)?;
    // Inside a name's call, only a variable's unit completes: the call's other texts are names
    // that wait for a database of the sim's names.
    if f.names.is_some() && start <= cursor {
        let value: String = line[start..cursor].iter().collect();
        if let Some((typed, text)) = after_instrument(&value) {
            let from = Pos::new(at.line, at.column - typed);
            return Some(vec![fallback(Range::new(from, at), text)]);
        }
        match in_call(&value) {
            InCall::Unit(typed) => {
                let from = Pos::new(at.line, at.column - typed);
                return Some(unit_completions(Range::new(from, at)));
            }
            InCall::Elsewhere => return Some(Vec::new()),
            InCall::Outside => {}
        }
    }
    for (n, word) in f.words.iter().enumerate() {
        let w = word.to_string();
        push(w.clone(), CompletionKind::Word, None, w, format!("0{n:02}"));
    }
    if let Some(allowed) = f.names {
        // An event entry's write is most often the name it's on.
        if key == "write" && event && matches!(p.as_slice(), ["state", _]) {
            let on = siblings(o, l, indent)
                .into_iter()
                .find(|(k, _, _)| k == "on")
                .and_then(|(_, v, _)| read_name(&outline::unquote(&v?)?));
            if let Some(name) = on {
                let name = name.to_string();
                let detail = Some("The event the entry is on".to_string());
                push(
                    name.clone(),
                    CompletionKind::Name,
                    detail,
                    name,
                    "00".into(),
                );
            }
        }
        for (n, call) in allowed.calls().iter().enumerate() {
            let detail = Some(about(*call).to_string());
            push(
                call.blank().into(),
                CompletionKind::Name,
                detail,
                blanks(*call),
                format!("1{n:02}"),
            );
        }
    }
    // The forms a write takes besides a name and `none` come after the names, on `write:` itself,
    // which an author reaches by typing it or by picking the field. An event entry's write takes
    // no map, since an event has no value of the cockpit's to compare or step from. A write that
    // already holds a map or a block on the lines below gets none, since a form would add a second.
    if key == "write" && !holds_lines_below(o, l) {
        let forms: &[&Snippet] = match p.as_slice() {
            ["state", _] if event => &[&FUNCTION],
            ["state", _] if counts(o, l, indent) => &[&TOGGLE, &COUNTED_STEPPING, &FUNCTION],
            ["state", _] => &[&TOGGLE, &STEPPING, &FUNCTION],
            _ => &[],
        };
        for (n, s) in forms.iter().enumerate() {
            // A map starts on the line below, so it takes no space after the colon.
            let lead = if s.body.starts_with('\n') { "" } else { space };
            out.push(Completion {
                insert: format!("{lead}{}", s.body),
                sort: format!("2{n:02}"),
                ..s.completion(replace, n)
            });
        }
    }
    Some(out)
}

/// Where the item the caret is in starts in `list`, a bracketed list's text from its `[` up to
/// the caret: after the bracket, or after the last comma between items. A comma inside a call's
/// parentheses or quotes is the call's, so in `[A('X', '` the item is `A('X', '`, and its unit
/// completes rather than a call replacing the quote.
fn item_start(list: &[char]) -> usize {
    let mut start = 1;
    let mut depth = 0usize;
    let mut quote = None;
    for (i, &c) in list.iter().enumerate().skip(1) {
        match quote {
            Some(q) if c == q => quote = None,
            Some(_) => {}
            None => match c {
                '\'' | '"' => quote = Some(c),
                '(' => depth += 1,
                ')' => depth = depth.saturating_sub(1),
                ',' if depth == 0 => start = i + 1,
                _ => {}
            },
        }
    }
    start
}

/// Where the caret is in a value that starts with a name's call.
#[derive(Debug, PartialEq, Eq)]
enum InCall {
    /// In the text after an `A()`, `L()`, `Z()`, or `O()` call's name, its unit, with this many
    /// characters typed of it.
    Unit(usize),
    /// Anywhere else inside the call's parentheses.
    Elsewhere,
    /// Not inside a call.
    Outside,
}

/// Where the caret is in `value`, the value's text up to the caret, as `A('PLANE ALTITUDE', 'Fe`.
fn in_call(value: &str) -> InCall {
    let Some(open) = value.find('(') else {
        return InCall::Outside;
    };
    let word = value[..open].trim();
    if !Call::ALL.iter().any(|c| c.word() == word) {
        return InCall::Outside;
    }
    // The call's texts and the commas between them, up to the caret.
    let mut texts = 0;
    let mut quote: Option<char> = None;
    let mut typed = 0;
    for c in value[open + 1..].chars() {
        match quote {
            Some(q) if c == q => {
                quote = None;
                texts += 1;
            }
            Some(_) => typed += 1,
            None if c == ')' => return InCall::Outside,
            None if matches!(c, '\'' | '"') => {
                quote = Some(c);
                typed = 0;
            }
            None => {}
        }
    }
    let takes_unit = matches!(word, "A" | "L" | "Z" | "O");
    if takes_unit && quote.is_some() && texts == 1 {
        InCall::Unit(typed)
    } else {
        InCall::Elsewhere
    }
}

/// Where the caret is after an `instrument()` call and the `.` after it, as in
/// `instrument('G', 'a').fa`: how many characters of the method are typed, and whether the call
/// reads text, which decides the fallback's kind. It reads the call as the engine does, so a call
/// the engine refuses, or one that already has its fallback, completes nothing.
fn after_instrument(value: &str) -> Option<(usize, bool)> {
    let dot = value.rfind('.')?;
    let typed = &value[dot + 1..];
    if !typed.chars().all(|c| c.is_ascii_alphabetic()) {
        return None;
    }
    let Name::Instrument {
        text,
        fallback: None,
        ..
    } = read_name(&value[..dot])?
    else {
        return None;
    };
    Some((typed.chars().count(), text))
}

/// `.fallback()`, the one method `instrument()` takes, with the caret inside its quotes for a read
/// of text, and `-1` selected to type over for a number.
fn fallback(replace: Range, text: bool) -> Completion {
    Completion {
        label: "fallback".to_string(),
        kind: CompletionKind::Name,
        detail: Some("What it reads where its path meets null or undefined".to_string()),
        insert: if text {
            "fallback('$1')".to_string()
        } else {
            "fallback(${1:-1})".to_string()
        },
        replace,
        sort: "000".to_string(),
        filter: None,
        again: false,
    }
}

/// Each unit the SDK lists, written in place of `replace`, inside the unit's quotes: the dozen
/// profiles use most first, then the rest by their spelling, each found by any of its names, so
/// `ft` finds `Feet`.
fn unit_completions(replace: Range) -> Vec<Completion> {
    let first = units::first();
    let mut out: Vec<Completion> = units::units()
        .iter()
        .map(|u| {
            let sort = match first.iter().position(|f| *f == u.spelling) {
                Some(n) => format!("0{n:02}"),
                None => format!("1{}", u.spelling.to_lowercase()),
            };
            let detail = if u.names.is_empty() {
                u.group.to_string()
            } else {
                format!("{}, also {}", u.group, u.names.join(", "))
            };
            Completion {
                label: u.spelling.to_string(),
                kind: CompletionKind::Unit,
                detail: Some(detail),
                insert: u.spelling.to_string(),
                replace,
                sort,
                filter: Some(u.every_name().collect::<Vec<_>>().join(" ")),
                again: false,
            }
        })
        .collect();
    out.sort_by(|a, b| a.sort.cmp(&b.sort));
    out
}

/// A call with a blank in each of its quotes, as `A('$1', '$2')`.
fn blanks(call: Call) -> String {
    let mut out = String::new();
    for (n, part) in call.blank().split("''").enumerate() {
        if n > 0 {
            out.push_str(&format!("'${n}'"));
        }
        out.push_str(part);
    }
    out
}

fn about(call: Call) -> &'static str {
    match call {
        Call::L => "An L: variable, in its unit, Number unless given",
        Call::Z => {
            "A Z: variable, also called L:1:, one for each instance of an aircraft, in its unit, Number unless given"
        }
        Call::O => {
            "An O: variable, a cockpit component's own, by the component's path from Dev Mode's behaviors debugger, `:`, and the variable's name"
        }
        Call::A => "An A: variable, in its unit",
        Call::B => "An input event",
        Call::K => "A K: event",
        Call::H => "An H: event",
        Call::Instrument => "A value in a gauge's JavaScript, by the instrument's key and a path",
    }
}

/// The paces completion offers, each with what it puts in: the commonest as they are, then each
/// form with its number selected to type over.
const PACES: [(&str, &str); 7] = [
    ("1 frame", "1 frame"),
    ("2 frames", "2 frames"),
    ("3 frames", "3 frames"),
    ("50ms", "50ms"),
    ("100ms", "100ms"),
    ("<n> frames", "${1:4} frames"),
    ("<n>ms", "${1:200}ms"),
];

/// A pace's completion, its detail saying how long the pace is at 60 fps, and with `apart`, that
/// it spaces actions, where a `wait()`'s is how long it waits.
fn pace(
    n: usize,
    (label, insert): (&str, &str),
    space: &str,
    replace: Range,
    apart: bool,
) -> Completion {
    let apart = if apart { " apart" } else { "" };
    let detail = match Pace::parse(label) {
        Some(p) => format!("{p}{apart}, {}", at_60_fps(p)),
        None if label.ends_with("frames") => format!("Frames{apart}, at the sim's frame rate"),
        None => format!("Milliseconds{apart}"),
    };
    Completion {
        label: label.to_string(),
        kind: CompletionKind::Word,
        detail: Some(detail),
        insert: format!("{space}{insert}"),
        replace,
        sort: format!("0{n:02}"),
        filter: None,
        again: false,
    }
}

/// The paces inside a script's `.every('')` or `wait('')` at `at`, where TypeScript's type for a
/// pace takes any number and so offers at most its one literal, `1 frame`, each in place of what's
/// typed between the quote and the caret; or none anywhere else.
pub fn every_completions(text: &str, at: Pos) -> Vec<Completion> {
    let Some(l) = at.line.checked_sub(1) else {
        return Vec::new();
    };
    if !in_script(text, at) {
        return Vec::new();
    }
    let before: String = text
        .split('\n')
        .nth(l)
        .unwrap_or("")
        .chars()
        .take(at.column.saturating_sub(1))
        .collect();
    // A `wait(` is Dual Input's only with no name or `.` right before it, as `items.wait(` isn't.
    let every = before
        .rfind(".every(")
        .map(|at| (at + ".every(".len(), true));
    let wait = before
        .match_indices("wait(")
        .filter(|(at, _)| {
            !before[..*at]
                .chars()
                .next_back()
                .is_some_and(|c| c.is_alphanumeric() || matches!(c, '_' | '$' | '.'))
        })
        .last()
        .map(|(at, _)| (at + "wait(".len(), false));
    let Some((call, apart)) = every.max(wait) else {
        return Vec::new();
    };
    let arg = before[call..].trim_start();
    let Some(quote) = arg.chars().next().filter(|c| matches!(c, '\'' | '"' | '`')) else {
        return Vec::new();
    };
    let typed = &arg[quote.len_utf8()..];
    if typed.contains(quote) {
        return Vec::new();
    }
    let start = Pos::new(at.line, at.column - typed.chars().count());
    PACES
        .iter()
        .enumerate()
        .map(|(n, p)| pace(n, *p, "", Range::new(start, at), apart))
        .collect()
}

/// A snippet, which writes its fields in their table's order, as the formatter would, with the
/// caret on its first blank, the entry's key where it has one.
pub(crate) struct Snippet {
    pub(crate) label: &'static str,
    pub(crate) detail: &'static str,
    pub(crate) body: &'static str,
}

impl Snippet {
    fn completion(&self, replace: Range, n: usize) -> Completion {
        Completion {
            label: self.label.to_string(),
            kind: CompletionKind::Snippet,
            detail: Some(self.detail.to_string()),
            insert: self.body.to_string(),
            replace,
            sort: format!("1{n:02}"),
            filter: None,
            again: false,
        }
    }
}

/// The checker refuses an empty `state:`, so a new file's snippet writes one entry with blanks.
/// Its variant, `id: folder` with its placeholders untouched, is one the profile extension's Add
/// takes the place of, as `PLACEHOLDER` in tools/profile-builder/src/serve/variants.rs has it, so
/// change both together.
pub(crate) const NEW_PROFILE: Snippet = Snippet {
    label: "new profile",
    detail: "A profile: its maker, name, status, one variant, and one state entry",
    body: "maker: ${1:maker}\nname: ${2:model}\nstatus: ${3|experimental,partial,complete,flawless|}\n\naircraft:\n  variants:\n    ${4:id}: ${5:folder}\n\nstate:\n  ${6:key}:\n    name: ${7:name}\n    read: L('${8}')\n    write: L('${8}')\n",
};

pub(crate) const NEW_MODULE: Snippet = Snippet {
    label: "new module",
    detail: "A module: its maker, name, and one state entry",
    body: "maker: ${1:maker}\nname: ${2:name}\n\nstate:\n  ${3:key}:\n    name: ${4:name}\n    read: L('${5}')\n    write: L('${5}')\n",
};

const STATE_ENTRY: Snippet = Snippet {
    label: "state entry",
    detail: "A state entry whose write takes the name it reads",
    body: "${1:key}:\n  name: ${2:name}\n  read: L('${3}')\n  write: L('${3}')",
};

const READ_ONLY: Snippet = Snippet {
    label: "read-only entry",
    detail: "A state entry that's read and never written",
    body: "${1:key}:\n  name: ${2:name}\n  read: L('${3}')\n  write: none",
};

const COUNTED: Snippet = Snippet {
    label: "counted entry",
    detail: "A state entry that counts events into a shadow value, and steps it",
    body: "${1:key}:\n  name: ${2:name}\n  read:\n    inc: K('${3}')\n    dec: K('${4}')\n    wrap: ${5|false,true|}\n    range: [${6:0}, ${7:100}]\n  write:\n    inc: K('${3}')\n    dec: K('${4}')\n  default: ${8:0}",
};

const EVENT_ENTRY: Snippet = Snippet {
    label: "event entry",
    detail: "An event entry whose write sends the event it's on",
    body: "${1:key}:\n  name: ${2:name}\n  on: K('${3}')\n  write: K('${3}')",
};

// The four forms below are `write:`'s value, so each starts after `write:`, a map on the line
// below it.

const TOGGLE: Snippet = Snippet {
    label: "toggle",
    detail: "A write that sends an event when the wanted value differs",
    body: "\n  toggle: K('${1}')",
};

const STEPPING: Snippet = Snippet {
    label: "stepping write",
    detail: "A write that steps the control with inc and dec",
    body: "\n  inc: K('${1}')\n  dec: K('${2}')\n  wrap: ${3|false,true|}\n  range: [${4:0}, ${5:359}]",
};

/// A counted entry's write steps by the count's `wrap` and `range`.
const COUNTED_STEPPING: Snippet = Snippet {
    label: "stepping write",
    detail: "A write that steps the count with inc and dec",
    body: "\n  inc: K('${1}')\n  dec: K('${2}')",
};

const FUNCTION: Snippet = Snippet {
    label: "write function",
    detail: "A write function, which writes through write()",
    body: "|\n  (value) => {\n    write(L('${1}'), value)\n  }",
};

/// `inc` in an empty write map, with the fields that go with it.
const STEPS: Snippet = Snippet {
    label: "inc",
    detail: "inc, with dec, wrap, and range",
    body: "inc: K('${1}')\ndec: K('${2}')\nwrap: ${3|false,true|}\nrange: [${4:0}, ${5:359}]",
};

/// `inc` in a counted entry's write map, which steps by the count's `wrap` and `range`.
const COUNTED_STEPS: Snippet = Snippet {
    label: "inc",
    detail: "inc, with dec",
    body: "inc: K('${1}')\ndec: K('${2}')",
};

const SECTION: Snippet = Snippet {
    label: "section",
    detail: "A section's heading, # ═══ TITLE",
    body: "# ═══ ${1:TITLE}",
};

const SUBSECTION: Snippet = Snippet {
    label: "subsection",
    detail: "A subsection's heading, # ── Title",
    body: "# ── ${1:Title}",
};

const CHECKLIST_ITEM: Snippet = Snippet {
    label: "checklist item",
    detail: "Something every pilot should do before they start flying",
    body: "${1:key}:\n  name: ${2:name}\n  value: ${3:value}",
};

const SEAT: Snippet = Snippet {
    label: "seat",
    detail: "A seat, with zeros to tune",
    body: "${1:key}:\n  name: ${2:name}\n  hip: [0, 0, 0]\n  knees: [0, 0]\n  feet: [0, 0]\n  eye: [0, 0]",
};

const VARIANT: Snippet = Snippet {
    label: "variant",
    detail: "A variant: a short ID and its SimObjects folder, or a preset's path, where a * after the folder stands for any text within one part",
    body: "${1:id}: ${2:folder}",
};
