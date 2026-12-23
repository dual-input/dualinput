//! The display picker: its rows, from the cockpit panels' `hello`s, and Sync's edit, which writes
//! the ticked rows into `displays`.

use std::collections::{BTreeMap, BTreeSet};

use messages::authoring::CockpitPanel;
use profile_engine::{key_names, plain_variant_item};
use profile_language::Edit;

use super::facts::Listed;
use super::view::{DisplayRow, PickerGroup};
use super::yaml_edit::{self, scalar};

/// The identifier every WASM gauge's key starts with, the query naming its module and gauge, as
/// `WasmInstrument|wasm_module=Gauge/TDSGTNXiGaugeModule.wasm&wasm_gauge=GTNXI750U1`.
const WASM: &str = "WasmInstrument";

/// The picker's groups: an identifier one instrument holds is one row, which writes the
/// identifier, or a WASM gauge's full key, and one several instruments share is a heading over a row for each full key; a
/// full key that several panels hold is one row, with their count. Each row is ticked by
/// `ticks`, the rows the author ticked or unticked, by full key, or else by whether `displays`
/// names it.
pub(crate) fn groups(
    panels: &[CockpitPanel],
    displays: &[String],
    ticks: &BTreeMap<String, bool>,
) -> Vec<PickerGroup> {
    let mut held: BTreeMap<&str, u32> = BTreeMap::new();
    for panel in panels {
        let keys: BTreeSet<&str> = panel.instruments.iter().map(String::as_str).collect();
        for key in keys {
            *held.entry(key).or_default() += 1;
        }
    }
    let mut by_identifier: BTreeMap<(String, &str), Vec<(&str, u32)>> = BTreeMap::new();
    for (&key, &count) in &held {
        let identifier = key.split('|').next().unwrap_or(key);
        by_identifier
            .entry((identifier.to_lowercase(), identifier))
            .or_default()
            .push((key, count));
    }
    let row = |key: &str, full: &str, panels: u32| DisplayRow {
        key: key.to_string(),
        full_key: full.to_string(),
        panels,
        ticked: ticks
            .get(full)
            .copied()
            .unwrap_or_else(|| displays.iter().any(|d| key_names(d, full))),
    };
    by_identifier
        .into_iter()
        .map(|((_, identifier), keys)| match keys.as_slice() {
            [(full, count)] => PickerGroup::Single {
                row: row(&written_key(panels, full), full, *count),
            },
            _ => PickerGroup::Shared {
                identifier: identifier.to_string(),
                rows: keys
                    .iter()
                    .map(|(full, count)| row(full, full, *count))
                    .collect(),
            },
        })
        .collect()
}

/// The key a pick writes for the instrument whose full key is `full`, a display picker's row and
/// the inspector's `instrument()` alike. A key's query can carry the livery, as the A220's
/// `DisplayUnits|config=N324DU` does, so a full key would tie the profile to one livery. So the
/// pick writes the identifier when no other instrument the cockpit's panels hold carries it, and
/// the full key, which alone names one of several, otherwise. A WASM gauge's is always its full
/// key, since `WasmInstrument` alone would name every WASM gauge in every variant, panels the sim
/// hasn't loaded among them, and a livery leaves a WASM gauge's query as it is.
pub(crate) fn written_key(panels: &[CockpitPanel], full: &str) -> String {
    let identifier = full.split('|').next().unwrap_or(full);
    let shared = panels
        .iter()
        .flat_map(|p| &p.instruments)
        .any(|key| key != full && key.split('|').next() == Some(identifier));
    if shared || identifier == WASM {
        full.to_string()
    } else {
        identifier.to_string()
    }
}

/// Ticks the row `id`, or unticks it once ticked; on a heading, ticks every row under it, or
/// unticks them all once all are ticked.
pub(crate) fn tick(groups: &[PickerGroup], id: &str, ticks: &mut BTreeMap<String, bool>) {
    for group in groups {
        match group {
            PickerGroup::Single { row } if row.key == id => {
                ticks.insert(row.full_key.clone(), !row.ticked);
            }
            PickerGroup::Shared { identifier, rows } if identifier == id => {
                let all = rows.iter().all(|r| r.ticked);
                for r in rows {
                    ticks.insert(r.full_key.clone(), !all);
                }
            }
            PickerGroup::Shared { rows, .. } => {
                for r in rows.iter().filter(|r| r.key == id) {
                    ticks.insert(r.full_key.clone(), !r.ticked);
                }
            }
            PickerGroup::Single { .. } => {}
        }
    }
}

/// What Sync writes into `displays`: each ticked row's key, a shared identifier alone once every
/// row under it is ticked, since it then names them all and survives liveries, though never
/// `WasmInstrument`, for `written_key`'s reason, and after them each display `displays` names that
/// no listed panel holds, such as one in a panel the sim hasn't loaded, which the picker can't
/// show and so mustn't drop.
pub(crate) fn written(groups: &[PickerGroup], displays: &[String]) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    let mut listed: Vec<&str> = Vec::new();
    for group in groups {
        match group {
            PickerGroup::Single { row } => {
                listed.push(&row.full_key);
                if row.ticked {
                    out.push(row.key.clone());
                }
            }
            PickerGroup::Shared { identifier, rows } => {
                listed.extend(rows.iter().map(|r| r.full_key.as_str()));
                if identifier != WASM && rows.iter().all(|r| r.ticked) {
                    out.push(identifier.clone());
                } else {
                    out.extend(rows.iter().filter(|r| r.ticked).map(|r| r.key.clone()));
                }
            }
        }
    }
    for d in displays {
        if !listed.iter().any(|full| key_names(d, full)) && !out.contains(d) {
            out.push(d.clone());
        }
    }
    out
}

/// Each display Sync writes, with its `variants`: the list of each display `listed` holds that it
/// names or that names it, so a display whose key the pick writes another way, as `KAS297B_1` for
/// `KAS297B_1|Index=1`, keeps the variants it had. A display listed with several different lists
/// stays one item for each, since it applies wherever any of them does, and one list can't always
/// say that. One listed with no list, or that none of them names, which the author just ticked,
/// is every variant's.
pub(crate) fn scoped(written: Vec<String>, listed: &[Listed]) -> Vec<(String, Vec<String>)> {
    let mut out = Vec::new();
    for name in written {
        let named = |d: &&Listed| key_names(&name, &d.name) || key_names(&d.name, &name);
        let mut lists: Vec<Vec<String>> = Vec::new();
        for d in listed.iter().filter(named) {
            if !lists.contains(&d.variants) {
                lists.push(d.variants.clone());
            }
        }
        if lists.is_empty() || lists.iter().any(Vec::is_empty) {
            out.push((name, Vec::new()));
            continue;
        }
        out.extend(lists.into_iter().map(|l| (name.clone(), l)));
    }
    out
}

/// The edit that makes a file's `displays` the list `displays`, or none when the file's already
/// is: one display to a line, each with `variants` written as a key with `variants:` below it;
/// the `displays:` key's lines replaced, or, in a file with none, a `displays:` key added before
/// the first top-level key the format's layout puts after it, with the comments above that key
/// left with it; then the whole text as the formatter writes it.
pub(crate) fn edit(text: &str, displays: &[(String, Vec<String>)]) -> Result<Option<Edit>, String> {
    let mut editing = yaml_edit::read(text, "Sync")?;
    let mut block: Vec<String> = Vec::new();
    for (d, variants) in displays {
        if block.is_empty() {
            block.push("displays:".to_string());
        }
        let item = |id: &String| {
            if plain_variant_item(id) {
                id.clone()
            } else {
                scalar(id)
            }
        };
        let ids: Vec<String> = variants.iter().map(item).collect();
        match ids.as_slice() {
            [] => block.push(format!("  - {}", scalar(d))),
            [id] => block.extend([
                format!("  - {}:", scalar(d)),
                format!("      variants: {id}"),
            ]),
            ids => block.extend([
                format!("  - {}:", scalar(d)),
                format!("      variants: [{}]", ids.join(", ")),
            ]),
        }
    }
    if let Some(&(_, at)) = editing.top.iter().find(|(k, _)| k == "displays") {
        // Its lines are its key's and the ones below it indented or blank; a comment at the
        // file's edge after them is the next key's.
        let lines = &editing.lines;
        let end = (at + 1..lines.len())
            .find(|&l| !lines[l].trim().is_empty() && !lines[l].starts_with([' ', '\t']))
            .unwrap_or(lines.len());
        editing.lines.splice(at..end, block);
    } else if !block.is_empty() {
        let at = yaml_edit::new_key_line(&editing, "displays");
        editing.lines.splice(at..at, block);
    }
    Ok(yaml_edit::finish(text, &editing.lines))
}

#[cfg(test)]
mod tests {
    use profile_language::format;

    use super::*;

    fn panel(name: &str, instruments: &[&str]) -> CockpitPanel {
        CockpitPanel {
            name: Some(name.into()),
            instruments: instruments.iter().map(|i| i.to_string()).collect(),
        }
    }

    /// Every row and heading, in the order the picker's Up and Down walk them.
    fn stops(groups: &[PickerGroup]) -> Vec<String> {
        groups
            .iter()
            .flat_map(|g| match g {
                PickerGroup::Single { row } => vec![row.key.clone()],
                PickerGroup::Shared { identifier, rows } => std::iter::once(identifier.clone())
                    .chain(rows.iter().map(|r| r.key.clone()))
                    .collect(),
            })
            .collect()
    }

    fn rows(groups: &[PickerGroup]) -> Vec<(String, String, u32, bool)> {
        groups
            .iter()
            .flat_map(|g| match g {
                PickerGroup::Single { row } => vec![row.clone()],
                PickerGroup::Shared { rows, .. } => rows.clone(),
            })
            .map(|r| (r.key, r.full_key, r.panels, r.ticked))
            .collect()
    }

    /// Panels shaped as the Black Square Baron 58P's, with a shared `KX155B` and `WTT` the 58P
    /// lacks, as the panel's dev page writes them.
    fn cockpit() -> Vec<CockpitPanel> {
        vec![
            panel(
                "VCockpit60",
                &["KAS297B_1|Index=1", "GNS_DISABLED", "KX155B|Index=1"],
            ),
            panel(
                "VCockpit61",
                &["GNS_DISABLED", "KX155B|Index=2", "bksq_wradar1"],
            ),
            panel(
                "VCockpit62",
                &[
                    "WasmInstrument|wasm_module=Gauge/TDSGTNXiGaugeModule.wasm&wasm_gauge=GTNXI750U1",
                ],
            ),
        ]
    }

    #[test]
    fn an_identifier_one_instrument_holds_is_one_row_and_a_shared_one_a_heading_over_its_keys() {
        let displays = ["KAS297B_1".to_string(), "KX155B|Index=2".to_string()];
        let groups = groups(&cockpit(), &displays, &BTreeMap::new());
        let wasm =
            "WasmInstrument|wasm_module=Gauge/TDSGTNXiGaugeModule.wasm&wasm_gauge=GTNXI750U1";
        assert_eq!(
            stops(&groups),
            [
                "bksq_wradar1",
                "GNS_DISABLED",
                "KAS297B_1",
                "KX155B",
                "KX155B|Index=1",
                "KX155B|Index=2",
                wasm
            ]
        );
        assert_eq!(
            rows(&groups),
            [
                ("bksq_wradar1".into(), "bksq_wradar1".into(), 1, false),
                ("GNS_DISABLED".into(), "GNS_DISABLED".into(), 2, false),
                ("KAS297B_1".into(), "KAS297B_1|Index=1".into(), 1, true),
                ("KX155B|Index=1".into(), "KX155B|Index=1".into(), 1, false),
                ("KX155B|Index=2".into(), "KX155B|Index=2".into(), 1, true),
                (wasm.into(), wasm.into(), 1, false),
            ]
        );
    }

    #[test]
    fn a_lone_wasm_gauge_writes_its_full_key_in_place_of_the_bare_identifier() {
        let wasm =
            "WasmInstrument|wasm_module=Gauge/TDSGTNXiGaugeModule.wasm&wasm_gauge=GTNXI750U1";
        let displays = ["WasmInstrument".to_string()];
        let groups = groups(&cockpit(), &displays, &BTreeMap::new());
        assert_eq!(written(&groups, &displays), [wasm]);
        let mut ticks = BTreeMap::new();
        tick(&groups, wasm, &mut ticks);
        let cleared = super::groups(&cockpit(), &displays, &ticks);
        assert!(written(&cleared, &displays).is_empty());
    }

    #[test]
    fn wasm_gauges_all_ticked_write_their_full_keys_and_keep_the_bare_identifiers_variants() {
        let gauges = [
            "WasmInstrument|wasm_module=Gauge/TDSGTNXiGaugeModule.wasm&wasm_gauge=GTNXI650U2",
            "WasmInstrument|wasm_module=Gauge/TDSGTNXiGaugeModule.wasm&wasm_gauge=GTNXI750U1",
        ];
        let mut panels = cockpit();
        panels.push(panel("VCockpit63", &[gauges[0]]));
        let none: [String; 0] = [];
        let mut ticks = BTreeMap::new();
        tick(
            &groups(&panels, &none, &ticks),
            "WasmInstrument",
            &mut ticks,
        );
        assert_eq!(written(&groups(&panels, &none, &ticks), &none), gauges);

        let listed = [Listed {
            name: "WasmInstrument".into(),
            variants: vec!["gtnxi".into()],
            line: 0,
            end: 0,
            last: 0,
        }];
        let displays = ["WasmInstrument".to_string()];
        let picked = written(&groups(&panels, &displays, &BTreeMap::new()), &displays);
        assert_eq!(
            scoped(picked, &listed),
            gauges.map(|g| (g.to_string(), vec!["gtnxi".to_string()]))
        );
    }

    #[test]
    fn a_heading_ticks_every_row_under_it_and_sync_writes_the_identifier_once_all_are() {
        let mut ticks = BTreeMap::new();
        let none: [String; 0] = [];
        let first = groups(&cockpit(), &none, &ticks);
        tick(&first, "KX155B", &mut ticks);
        tick(&first, "GNS_DISABLED", &mut ticks);
        let ticked = groups(&cockpit(), &none, &ticks);
        assert_eq!(written(&ticked, &none), ["GNS_DISABLED", "KX155B"]);
        tick(&ticked, "KX155B|Index=2", &mut ticks);
        let one = groups(&cockpit(), &none, &ticks);
        assert_eq!(written(&one, &none), ["GNS_DISABLED", "KX155B|Index=1"]);
        tick(&one, "KX155B", &mut ticks);
        let all = groups(&cockpit(), &none, &ticks);
        assert_eq!(written(&all, &none), ["GNS_DISABLED", "KX155B"]);
        tick(&all, "KX155B", &mut ticks);
        let cleared = groups(&cockpit(), &none, &ticks);
        assert_eq!(written(&cleared, &none), ["GNS_DISABLED"]);
    }

    #[test]
    fn sync_keeps_a_display_no_listed_panel_holds() {
        let displays = ["BlackSquareTablet".to_string(), "GNS_DISABLED".to_string()];
        let groups = groups(&cockpit(), &displays, &BTreeMap::new());
        assert_eq!(
            written(&groups, &displays),
            ["GNS_DISABLED", "BlackSquareTablet"]
        );
    }

    const PROFILE: &str = "maker: M
name: Test
status: experimental

aircraft:
  variants:
    a: test-aircraft

# ═══ STATE

state:
  battery:
    name: Battery
    read: L('BATTERY')
    write: L('BATTERY')
";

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

    /// Displays of every variant, by name.
    fn bare(names: &[&str]) -> Vec<(String, Vec<String>)> {
        names.iter().map(|n| (n.to_string(), Vec::new())).collect()
    }

    #[test]
    fn sync_adds_displays_in_its_layout_place_and_leaves_the_comments_above_the_next_key() {
        let displays = bare(&["GNS_DISABLED", "KX155B|Index=1"]);
        let after = applied(PROFILE, edit(PROFILE, &displays).expect("an edit"));
        let at = |part: &str| {
            after
                .find(part)
                .unwrap_or_else(|| panic!("{part}: {after}"))
        };
        assert!(after.contains("\n\ndisplays:\n  - GNS_DISABLED\n  - KX155B|Index=1\n\n"));
        assert!(at("test-aircraft") < at("displays:") && at("displays:") < at("# ═══ STATE"));
        assert_eq!(
            after,
            format(&after).expect("formats"),
            "as the formatter writes it"
        );
    }

    #[test]
    fn sync_replaces_the_displays_lines_one_to_a_line_and_writes_nothing_when_they_hold() {
        let text = PROFILE.replace(
            "\n# ═══ STATE",
            "\ndisplays: BlackSquareTablet\n\n# ═══ STATE",
        );
        let displays = bare(&["BlackSquareTablet", "KX155B"]);
        let after = applied(&text, edit(&text, &displays).expect("an edit"));
        assert!(
            after.contains("displays:\n  - BlackSquareTablet\n  - KX155B\n\n# ═══ STATE"),
            "{after}"
        );
        assert_eq!(after.matches("displays").count(), 1, "{after}");
        assert_eq!(edit(&after, &displays).expect("no edit"), None);
        let cleared = applied(&after, edit(&after, &[]).expect("an edit"));
        assert!(!cleared.contains("displays"), "{cleared}");
    }

    /// A display written as a key keeps its `variants` through Sync, one variant written on its
    /// own and several in brackets, as the formatter writes them.
    #[test]
    fn sync_writes_a_display_with_its_variants_as_a_key() {
        let displays = vec![
            ("AS530".to_string(), vec!["basic".to_string()]),
            (
                "AS1000_PFD".to_string(),
                vec!["g1000".to_string(), "-skis".to_string()],
            ),
            ("KX155B".to_string(), Vec::new()),
        ];
        let after = applied(PROFILE, edit(PROFILE, &displays).expect("an edit"));
        assert!(
            after.contains("displays:\n  - AS530:\n      variants: basic\n  - AS1000_PFD:\n      variants: [g1000, -skis]\n  - KX155B\n"),
            "{after}"
        );
        assert_eq!(edit(&after, &displays).expect("no edit"), None);
    }

    /// A display keeps its variants when the pick writes its key another way, and one listed
    /// with two different lists stays one item for each, since one list can't always say
    /// "either"; one listed with no list, or that nothing listed names, is every variant's.
    #[test]
    fn a_written_display_keeps_the_variants_of_every_listed_display_it_names() {
        let listed = |name: &str, variants: &[&str]| Listed {
            name: name.into(),
            variants: variants.iter().map(|s| s.to_string()).collect(),
            line: 0,
            end: 0,
            last: 0,
        };
        let displays = [
            listed("KAS297B_1|Index=1", &["basic"]),
            listed("AS530", &["basic", "-ifd"]),
            listed("AS530", &["g1000"]),
            listed("KX155B", &[]),
            listed("KX155B|Index=2", &["basic"]),
            listed("AS1000_PFD", &["-basic"]),
        ];
        let written = [
            "KAS297B_1",
            "AS530",
            "KX155B|Index=1",
            "GNS_DISABLED",
            "AS1000_PFD",
        ]
        .map(String::from)
        .to_vec();
        let ids = |ids: &[&str]| ids.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert_eq!(
            scoped(written, &displays),
            [
                ("KAS297B_1".to_string(), ids(&["basic"])),
                ("AS530".to_string(), ids(&["basic", "-ifd"])),
                ("AS530".to_string(), ids(&["g1000"])),
                ("KX155B|Index=1".to_string(), ids(&[])),
                ("GNS_DISABLED".to_string(), ids(&[])),
                ("AS1000_PFD".to_string(), ids(&["-basic"])),
            ]
        );
    }

    #[test]
    fn sync_keeps_the_files_line_ends() {
        let text = PROFILE.replace('\n', "\r\n");
        let after = applied(&text, edit(&text, &bare(&["A"])).expect("an edit"));
        assert!(after.contains("displays:\r\n  - A\r\n"), "{after}");
        assert!(!after.replace("\r\n", "").contains('\n'));
    }
}
