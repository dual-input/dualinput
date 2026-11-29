//! The instrument inspector's side of the core: which panel's `inspector` module walks the
//! instrument a client's inspector shows, and the list that comes back
//! (record/areas/profiles/log.md, "2026-11-28: The instrument inspector shows an instrument's
//! fields as a tree, and names the instrument as the display picker does").

use std::collections::BTreeMap;

use messages::authoring::{FieldList, Panel, Walk};
use profile_engine::key_names;

use crate::PanelSeen;

/// The last list a client's walk sent, and the panel it came from.
#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct Inspecting {
    walked: Option<Walked>,
}

#[derive(Clone, Debug, PartialEq)]
struct Walked {
    socket: u64,
    instrument: String,
    list: FieldList,
}

impl Inspecting {
    /// A walk's list, from the panel at `socket`.
    pub(crate) fn walked(&mut self, socket: u64, instrument: String, list: FieldList) {
        self.walked = Some(Walked {
            socket,
            instrument,
            list,
        });
    }

    /// The list of `instrument`, as the client's panel names it, or none before its walk sent one.
    pub(crate) fn list(&self, instrument: &str) -> Option<FieldList> {
        self.walked
            .as_ref()
            .filter(|w| key_names(instrument, &w.instrument))
            .map(|w| w.list.clone())
    }

    /// The client's panel became `panel`, so a list of an instrument it doesn't show goes. A
    /// closed inspector reopened on the same instrument then waits for its first new walk, which
    /// the MCP server's Instrument paths would otherwise answer with the list from before.
    pub(crate) fn shown(&mut self, panel: &Panel) {
        let shows = |walked: &Walked| match panel {
            Panel::Inspector {
                instrument: Some(wanted),
                ..
            } => key_names(wanted, &walked.instrument),
            _ => false,
        };
        if !self.walked.as_ref().is_some_and(shows) {
            self.walked = None;
        }
    }

    /// A panel's socket closed, and its module with it, so nothing walks its list.
    pub(crate) fn panel_left(&mut self, socket: u64) {
        if self.walked.as_ref().is_some_and(|w| w.socket == socket) {
            self.walked = None;
        }
    }
}

/// The walk a client numbered `number` asks for while its inspector shows one instrument's
/// fields, with the socket of the first open panel that holds it, or none.
pub(crate) fn walk(number: u32, panel: &Panel, panels: &[PanelSeen]) -> Option<(u64, Walk)> {
    let Panel::Inspector {
        instrument: Some(wanted),
        opened,
        closed,
        common,
        ..
    } = panel
    else {
        return None;
    };
    panels.iter().find_map(|p| {
        let instrument = p.instruments.iter().find(|i| key_names(wanted, i))?;
        Some((
            p.socket,
            Walk {
                number,
                instrument: instrument.clone(),
                opened: opened.clone(),
                closed: closed.clone(),
                common: *common,
            },
        ))
    })
}

/// What each panel's module is told when the walks change from `before` to `after`: its walks
/// where they differ, and none where it had some and has none now.
pub(crate) fn told(
    before: &BTreeMap<u64, Vec<Walk>>,
    after: &BTreeMap<u64, Vec<Walk>>,
) -> Vec<(u64, Vec<Walk>)> {
    let mut out: Vec<(u64, Vec<Walk>)> = after
        .iter()
        .filter(|(socket, walks)| before.get(socket) != Some(walks))
        .map(|(&socket, walks)| (socket, walks.clone()))
        .collect();
    out.extend(
        before
            .keys()
            .filter(|socket| !after.contains_key(socket))
            .map(|&socket| (socket, Vec::new())),
    );
    out
}

#[cfg(test)]
mod tests {
    use messages::authoring::{FieldItem, FieldKind, FieldValue};

    use super::*;

    fn seen(socket: u64, instruments: &[&str]) -> PanelSeen {
        PanelSeen {
            socket,
            name: None,
            instruments: instruments.iter().map(|i| i.to_string()).collect(),
        }
    }

    fn inspecting(instrument: Option<&str>) -> Panel {
        Panel::Inspector {
            active: None,
            instrument: instrument.map(str::to_string),
            opened: vec!["mainScreen._instance".into()],
            closed: vec!["navRadios".into()],
            common: true,
        }
    }

    fn walk(number: u32, instrument: &str) -> Walk {
        Walk {
            number,
            instrument: instrument.into(),
            opened: vec!["mainScreen._instance".into()],
            closed: vec!["navRadios".into()],
            common: true,
        }
    }

    fn listed(path: &str) -> FieldList {
        FieldList {
            items: vec![FieldItem::Field {
                path: path.into(),
                name: path.into(),
                depth: 0,
                value: FieldValue {
                    kind: FieldKind::Number,
                    text: "1".into(),
                },
                common: false,
            }],
            common: 64,
            cut: false,
        }
    }

    #[test]
    fn a_walk_goes_to_the_first_panel_that_holds_the_instrument_with_the_authors_choices() {
        let panels = [
            seen(4, &["KR87"]),
            seen(7, &["KX155B|Index=1", "KX155B|Index=2"]),
            seen(9, &["KX155B|Index=2"]),
        ];
        assert_eq!(
            super::walk(3, &inspecting(Some("KX155B|Index=2")), &panels),
            Some((7, walk(3, "KX155B|Index=2")))
        );
        assert_eq!(
            super::walk(3, &inspecting(Some("KX155B")), &panels),
            Some((7, walk(3, "KX155B|Index=1"))),
            "an identifier names its first"
        );
        assert_eq!(super::walk(3, &inspecting(Some("KT76C")), &panels), None);
        assert_eq!(super::walk(3, &inspecting(None), &panels), None);
        assert_eq!(super::walk(3, &Panel::Nothing, &panels), None);
    }

    #[test]
    fn each_panel_is_told_its_walks_when_they_change_and_none_once_it_has_none() {
        let before = BTreeMap::from([(4, vec![walk(1, "KR87")]), (7, vec![walk(2, "KR87")])]);
        let after = BTreeMap::from([(4, vec![walk(1, "KR87")]), (9, vec![walk(2, "KR87")])]);
        assert_eq!(
            told(&before, &after),
            [(9, vec![walk(2, "KR87")]), (7, Vec::new())]
        );
        assert_eq!(told(&after, &after), []);
    }

    #[test]
    fn a_list_shows_for_its_own_instrument_until_its_panel_leaves() {
        let mut inspecting = Inspecting::default();
        assert_eq!(inspecting.list("KR87"), None);
        inspecting.walked(4, "KR87|Index=1".into(), listed("AntMode"));
        assert_eq!(inspecting.list("KR87|Index=1"), Some(listed("AntMode")));
        assert_eq!(inspecting.list("KR87"), Some(listed("AntMode")));
        assert_eq!(
            inspecting.list("KT76C"),
            None,
            "another instrument's list is none"
        );
        inspecting.panel_left(5);
        assert!(inspecting.list("KR87").is_some());
        inspecting.panel_left(4);
        assert_eq!(inspecting.list("KR87"), None);
    }

    #[test]
    fn a_list_goes_once_the_panel_shows_another_instrument_or_none() {
        let mut held = Inspecting::default();
        held.walked(4, "KR87|Index=1".into(), listed("AntMode"));
        held.shown(&inspecting(Some("KR87")));
        assert!(held.list("KR87").is_some(), "opening an object keeps it");
        held.shown(&Panel::Nothing);
        assert_eq!(held.list("KR87"), None, "closing drops it");
        held.walked(4, "KR87|Index=1".into(), listed("AntMode"));
        held.shown(&inspecting(None));
        assert_eq!(held.list("KR87"), None, "the list of instruments drops it");
    }
}
