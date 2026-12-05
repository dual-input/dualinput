//! The instrument inspector: what it holds for the `read:` line it opened on, its view, from the
//! panels' `hello`s and the list `authoring` carries from the instrument's panel, and the pick's
//! edit of that line (record/areas/profiles/log.md, "2026-11-28: The instrument inspector shows
//! an instrument's fields as a tree, and names the instrument as the display picker does").

use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;

use messages::authoring::{self as wire, CockpitPanel, FieldKind, Panel};
use profile_engine::{Fallback, Name, key_names};
use profile_language::Edit;

use super::displays::written_key;
use super::facts::InstrumentRead;
use super::view::{FieldRow, FieldShown, InspectorView, InstrumentRow, number};
use super::yaml_edit::{self, scalar};

/// What the inspector holds, as `serve` keeps it.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Inspecting {
    pub(crate) file: PathBuf,
    /// The entry whose `read:` line it opened on, which a pick writes into, or none for the MCP
    /// server's, which names a file alone.
    pub(crate) entry: Option<String>,
    /// The instrument's key and path that line named as it opened.
    pub(crate) named: Option<String>,
    pub(crate) path: Option<String>,
    /// Whether the line's instrument waits for the cockpit's panels, so the inspector opens on its
    /// fields when the cockpit holds it.
    pub(crate) waiting: bool,
    /// The row of the instrument list you're on, which the sim outlines.
    pub(crate) active: Option<String>,
    /// The instrument whose fields show, by its full key.
    pub(crate) instrument: Option<String>,
    /// The author's choices for that instrument's objects, open or closed, by path.
    pub(crate) chosen: BTreeMap<String, bool>,
    /// Whether the common fields show.
    pub(crate) common: bool,
}

impl Inspecting {
    /// The inspector on `file`, from its `read:` line `read`, if it opened on one.
    pub(crate) fn new(file: PathBuf, read: Option<&InstrumentRead>) -> Inspecting {
        let named = read.and_then(|r| r.key.clone());
        Inspecting {
            file,
            entry: read.map(|r| r.entry.clone()),
            path: read.and_then(|r| r.path.clone()),
            waiting: named.is_some(),
            named,
            active: None,
            instrument: None,
            chosen: BTreeMap::new(),
            common: false,
        }
    }

    /// Opens an instrument's fields, by its full key, or with none, the list of instruments.
    pub(crate) fn inspect(&mut self, instrument: Option<String>) {
        self.waiting = false;
        if instrument != self.instrument {
            self.chosen.clear();
        }
        if instrument.is_some() {
            self.active.clone_from(&instrument);
        }
        self.instrument = instrument;
    }

    /// The cockpit's panels came, so an inspector waiting for them opens on the instrument its
    /// line names, when one of them holds it, and says whether it did.
    pub(crate) fn panels(&mut self, panels: &[CockpitPanel]) -> bool {
        if !self.waiting || panels.is_empty() {
            return false;
        }
        self.waiting = false;
        let Some(named) = &self.named else {
            return false;
        };
        let held = panels
            .iter()
            .flat_map(|p| &p.instruments)
            .find(|i| key_names(named, i))
            .cloned();
        let opens = held.is_some();
        if opens {
            self.inspect(held);
        }
        opens
    }

    /// What `authoring` is told: the row, the instrument, and the author's choices.
    pub(crate) fn panel(&self) -> Panel {
        let chosen = |open: bool| {
            self.chosen
                .iter()
                .filter(|(_, o)| **o == open)
                .map(|(path, _)| path.clone())
                .collect()
        };
        Panel::Inspector {
            active: self.active.clone(),
            instrument: self.instrument.clone(),
            opened: chosen(true),
            closed: chosen(false),
            common: self.common,
        }
    }

    pub(crate) fn view(
        &self,
        panels: &[CockpitPanel],
        fields: Option<&wire::Fields>,
    ) -> InspectorView {
        let Some(instrument) = &self.instrument else {
            return InspectorView::Instruments {
                instruments: rows(panels),
                active: self.active.clone().unwrap_or_default(),
            };
        };
        let list = fields
            .filter(|f| f.instrument == *instrument)
            .and_then(|f| f.list.as_ref());
        let named = self
            .named
            .as_ref()
            .is_some_and(|n| key_names(n, instrument));
        InspectorView::Fields {
            instrument: instrument.clone(),
            show_common: self.common,
            common_count: list.map_or(0, |l| l.common),
            items: list.map(|l| l.items.iter().map(row).collect()),
            at: self.path.clone().filter(|_| named),
            cut: list.is_some_and(|l| l.cut),
        }
    }
}

/// Each instrument the cockpit's panels hold, once, by its full key, with how many panels hold
/// it, in the display picker's order: by identifier, ignoring case, then by key.
pub(crate) fn rows(panels: &[CockpitPanel]) -> Vec<InstrumentRow> {
    let mut held: BTreeMap<(String, &str), u32> = BTreeMap::new();
    for panel in panels {
        let keys: BTreeSet<&str> = panel.instruments.iter().map(String::as_str).collect();
        for key in keys {
            let identifier = key.split('|').next().unwrap_or(key).to_lowercase();
            *held.entry((identifier, key)).or_default() += 1;
        }
    }
    held.into_iter()
        .map(|((_, key), panels)| InstrumentRow {
            key: key.to_string(),
            panels,
        })
        .collect()
}

/// A row as the panel shows it, a number as a box shows one, with at most 3 decimals.
fn row(item: &wire::FieldItem) -> FieldRow {
    match item {
        wire::FieldItem::Object {
            path,
            name,
            depth,
            open,
            big,
        } => FieldRow::Object {
            path: path.clone(),
            name: name.clone(),
            depth: *depth,
            open: *open,
            big: *big,
        },
        wire::FieldItem::Field {
            path,
            name,
            depth,
            value,
            common,
        } => FieldRow::Field {
            path: path.clone(),
            name: name.clone(),
            depth: *depth,
            value: FieldShown {
                kind: value.kind,
                text: match value.text.parse::<f64>() {
                    Ok(n) if value.kind == FieldKind::Number && n.is_finite() => number(n),
                    _ => value.text.clone(),
                },
            },
            common: *common,
        },
    }
}

/// The `instrument()` a pick of `path` writes, by the key the display picker would write for the
/// instrument, with `'string'` for a field the list shows as text, or none for a path that isn't
/// one of the list's fields. It keeps `kept`, the line's `.fallback()`, when the field reads the
/// fallback's kind, so a pick on the IFD's page tab, whose entry needs `.fallback('')`, doesn't
/// quietly leave the entry with no reading again; a fallback of the other kind would fail the
/// load, so it goes.
pub(crate) fn picked(
    panels: &[CockpitPanel],
    instrument: &str,
    path: &str,
    fields: Option<&wire::Fields>,
    kept: Option<&Fallback>,
) -> Option<String> {
    let list = fields
        .filter(|f| f.instrument == instrument)?
        .list
        .as_ref()?;
    let text = list.items.iter().find_map(|i| match i {
        wire::FieldItem::Field { path: p, value, .. } if p == path => {
            Some(value.kind == FieldKind::Text)
        }
        _ => None,
    })?;
    let fallback = kept
        .filter(|f| matches!(f, Fallback::Text(_)) == text)
        .cloned();
    let name = Name::Instrument {
        key: written_key(panels, instrument),
        path: path.to_string(),
        text,
        fallback,
    };
    Some(name.to_string())
}

/// The edit that makes `read`'s value `name`, keeping the line's trailing comment, and gives the
/// whole text as the formatter writes it, or none when the line already holds it.
pub(crate) fn edit(text: &str, read: &InstrumentRead, name: &str) -> Result<Option<Edit>, String> {
    let mut editing = yaml_edit::read(text, "the pick")?;
    let line = editing
        .lines
        .get_mut(read.line)
        .ok_or("the `read:` line is past the file's end")?;
    let start = line
        .char_indices()
        .nth(read.column)
        .map_or(line.len(), |(at, _)| at);
    let rest = &line[start..];
    let comment = comment_at(rest).map(|at| &rest[at..]);
    let value = scalar(name);
    *line = match comment {
        Some(comment) => format!("{}{value} {comment}", &line[..start]),
        None => format!("{}{value}", &line[..start]),
    };
    Ok(yaml_edit::finish(text, &editing.lines))
}

/// Where a YAML comment starts in a line's value: a `#` after a space, outside quotes, so the `#`
/// of `L('LIGHT #1')` stays part of the name.
fn comment_at(value: &str) -> Option<usize> {
    let mut quote: Option<char> = None;
    let mut before = ' ';
    for (at, c) in value.char_indices() {
        match (quote, c) {
            (Some(q), _) if c == q && before != '\\' => quote = None,
            (Some(_), _) => {}
            (None, '\'' | '"') => quote = Some(c),
            (None, '#') if before.is_whitespace() && at > 0 => return Some(at),
            (None, _) => {}
        }
        before = c;
    }
    None
}

#[cfg(test)]
mod tests {
    use messages::authoring::{FieldList, FieldValue};
    use profile_language::format;

    use super::*;

    fn panel(instruments: &[&str]) -> CockpitPanel {
        CockpitPanel {
            name: None,
            instruments: instruments.iter().map(|i| i.to_string()).collect(),
        }
    }

    fn field(path: &str, kind: FieldKind, text: &str) -> wire::FieldItem {
        wire::FieldItem::Field {
            path: path.into(),
            name: path.rsplit('.').next().unwrap_or(path).into(),
            depth: path.matches('.').count() as u32,
            value: FieldValue {
                kind,
                text: text.into(),
            },
            common: false,
        }
    }

    fn fields(instrument: &str) -> wire::Fields {
        wire::Fields {
            instrument: instrument.into(),
            list: Some(FieldList {
                items: vec![
                    field(
                        "armedVerticalSpeed",
                        FieldKind::Number,
                        "0.30000000000000004",
                    ),
                    wire::FieldItem::Object {
                        path: "settings".into(),
                        name: "settings".into(),
                        depth: 0,
                        open: true,
                        big: false,
                    },
                    field("settings.ident", FieldKind::Text, "ADF"),
                ],
                common: 64,
                cut: false,
            }),
        }
    }

    fn read(line: usize, column: usize, key: Option<&str>, path: Option<&str>) -> InstrumentRead {
        InstrumentRead {
            entry: "vs".into(),
            line,
            column,
            key: key.map(str::to_string),
            path: path.map(str::to_string),
            fallback: None,
        }
    }

    #[test]
    fn the_list_of_instruments_names_each_once_with_its_panels_in_the_pickers_order() {
        let panels = [
            panel(&["KX155B|Index=1", "GNS_DISABLED", "bksq_wradar1"]),
            panel(&["GNS_DISABLED", "KX155B|Index=2"]),
        ];
        let listed: Vec<(String, u32)> = rows(&panels)
            .into_iter()
            .map(|r| (r.key, r.panels))
            .collect();
        assert_eq!(
            listed,
            [
                ("bksq_wradar1".into(), 1),
                ("GNS_DISABLED".into(), 2),
                ("KX155B|Index=1".into(), 1),
                ("KX155B|Index=2".into(), 1)
            ]
        );
    }

    #[test]
    fn a_line_naming_an_instrument_the_cockpit_holds_opens_on_its_fields_at_its_path() {
        let line = read(4, 10, Some("KAS297B_1"), Some("armedVerticalSpeed"));
        let mut i = Inspecting::new("a.yaml".into(), Some(&line));
        assert!(!i.panels(&[]), "it waits for the panels");
        assert!(i.panels(&[panel(&["KR87", "KAS297B_1|Index=1"])]));
        assert_eq!(i.instrument.as_deref(), Some("KAS297B_1|Index=1"));
        let view = i.view(&[], Some(&fields("KAS297B_1|Index=1")));
        let InspectorView::Fields {
            at,
            common_count,
            items,
            ..
        } = view
        else {
            panic!("the fields");
        };
        assert_eq!(
            (at.as_deref(), common_count),
            (Some("armedVerticalSpeed"), 64)
        );
        assert_eq!(
            items.expect("the list")[0],
            FieldRow::Field {
                path: "armedVerticalSpeed".into(),
                name: "armedVerticalSpeed".into(),
                depth: 0,
                value: FieldShown {
                    kind: FieldKind::Number,
                    text: "0.3".into()
                },
                common: false
            },
            "a number as a box shows it"
        );
        // Another instrument's fields start on their first row.
        i.inspect(Some("KR87".into()));
        assert!(matches!(
            i.view(&[], None),
            InspectorView::Fields {
                at: None,
                items: None,
                ..
            }
        ));
        // A line naming an instrument no panel holds opens on the list.
        let mut away = Inspecting::new("a.yaml".into(), Some(&read(4, 10, Some("KT76C"), None)));
        assert!(!away.panels(&[panel(&["KR87"])]));
        assert!(matches!(
            away.view(&[panel(&["KR87"])], None),
            InspectorView::Instruments { .. }
        ));
    }

    #[test]
    fn the_authors_choices_go_to_authoring_and_clear_with_another_instrument() {
        let mut i = Inspecting::new("a.yaml".into(), None);
        i.inspect(Some("KR87".into()));
        i.chosen.insert("mainScreen._instance".into(), true);
        i.chosen.insert("navRadios".into(), false);
        i.common = true;
        assert_eq!(
            i.panel(),
            Panel::Inspector {
                active: Some("KR87".into()),
                instrument: Some("KR87".into()),
                opened: vec!["mainScreen._instance".into()],
                closed: vec!["navRadios".into()],
                common: true
            }
        );
        i.inspect(None);
        assert!(i.chosen.is_empty());
        assert_eq!(
            i.active.as_deref(),
            Some("KR87"),
            "the list opens on the instrument left"
        );
    }

    #[test]
    fn a_pick_writes_the_fields_instrument_with_string_for_text() {
        let panels = [panel(&["KR87", "KAS297B_1|Index=1"])];
        let f = fields("KAS297B_1|Index=1");
        assert_eq!(
            picked(
                &panels,
                "KAS297B_1|Index=1",
                "armedVerticalSpeed",
                Some(&f),
                None
            )
            .as_deref(),
            Some("instrument('KAS297B_1', 'armedVerticalSpeed')"),
            "the identifier alone, which no other instrument carries"
        );
        assert_eq!(
            picked(
                &panels,
                "KAS297B_1|Index=1",
                "settings.ident",
                Some(&f),
                None
            )
            .as_deref(),
            Some("instrument('KAS297B_1', 'settings.ident', 'string')")
        );
        let text = Fallback::Text(String::new());
        let number = Fallback::Number(-1.0);
        let pick = |path, kept| picked(&panels, "KAS297B_1|Index=1", path, Some(&f), Some(kept));
        assert_eq!(
            pick("settings.ident", &text).as_deref(),
            Some("instrument('KAS297B_1', 'settings.ident', 'string').fallback('')"),
            "a pick keeps the line's fallback when the field reads its kind"
        );
        assert_eq!(
            pick("armedVerticalSpeed", &number).as_deref(),
            Some("instrument('KAS297B_1', 'armedVerticalSpeed').fallback(-1)")
        );
        assert_eq!(
            pick("armedVerticalSpeed", &text).as_deref(),
            Some("instrument('KAS297B_1', 'armedVerticalSpeed')"),
            "a fallback of the other kind would fail the load, so it goes"
        );
        assert_eq!(
            picked(&panels, "KAS297B_1|Index=1", "settings", Some(&f), None),
            None,
            "an object isn't a field"
        );
        assert_eq!(
            picked(&panels, "KR87", "armedVerticalSpeed", Some(&f), None),
            None,
            "another instrument's list"
        );
    }

    #[test]
    fn a_pick_writes_the_full_key_of_an_instrument_that_shares_its_identifier_or_a_wasm_gauge() {
        let shared = [panel(&["KX155B|Index=1"]), panel(&["KX155B|Index=2"])];
        assert_eq!(
            picked(
                &shared,
                "KX155B|Index=2",
                "armedVerticalSpeed",
                Some(&fields("KX155B|Index=2")),
                None
            )
            .as_deref(),
            Some("instrument('KX155B|Index=2', 'armedVerticalSpeed')")
        );
        let wasm =
            "WasmInstrument|wasm_module=Gauge/TDSGTNXiGaugeModule.wasm&wasm_gauge=GTNXI750U1";
        assert_eq!(
            picked(
                &[panel(&[wasm])],
                wasm,
                "armedVerticalSpeed",
                Some(&fields(wasm)),
                None
            )
            .as_deref(),
            Some(format!("instrument('{wasm}', 'armedVerticalSpeed')").as_str())
        );
    }

    const TEXT: &str = "maker: M\nname: Test\nstatus: experimental\n\naircraft:\n  variants:\n    a: test-aircraft\n\nstate:\n  vs:\n    name: Vertical speed\n    read: instrument('KAS297B_1', 'armed #2')   # the KAS 297B\n    write: none\n";

    fn applied(text: &str, edit: Option<Edit>) -> String {
        let Some(edit) = edit else {
            return text.to_string();
        };
        let offset = |line: usize, column: usize| {
            let start: usize = text
                .split_inclusive('\n')
                .take(line - 1)
                .map(str::len)
                .sum();
            start + column - 1
        };
        let (from, to) = (
            offset(edit.range.start.line, edit.range.start.column),
            offset(edit.range.end.line, edit.range.end.column),
        );
        format!("{}{}{}", &text[..from], edit.text, &text[to..])
    }

    #[test]
    fn the_picks_edit_replaces_the_lines_value_and_keeps_its_comment() {
        let line = read(11, 10, None, None);
        let name = "instrument('KAS297B_1|Index=1', 'armedVerticalSpeed')";
        let after = applied(TEXT, edit(TEXT, &line, name).expect("an edit"));
        assert!(
            after.contains(
                "    read: instrument('KAS297B_1|Index=1', 'armedVerticalSpeed') # the KAS 297B\n"
            ),
            "{after}"
        );
        assert_eq!(
            after,
            format(&after).expect("formats"),
            "as the formatter writes it"
        );
        let half = TEXT.replace(
            "instrument('KAS297B_1', 'armed #2')   # the KAS 297B",
            "instrument('KAS",
        );
        let after = applied(&half, edit(&half, &line, name).expect("an edit"));
        assert!(after.contains(&format!("    read: {name}\n")), "{after}");
        let crlf = TEXT.replace('\n', "\r\n");
        let after = applied(&crlf, edit(&crlf, &line, name).expect("an edit"));
        assert!(
            after.contains(&format!("    read: {name} # the KAS 297B\r\n")),
            "{after}"
        );
    }
}
