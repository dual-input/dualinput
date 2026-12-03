//! The check that an `O()` name's path names a component of this pilot's aircraft, so the author
//! sees a wrong path where the name's box or Run's preview would otherwise show a value. SimConnect
//! takes any path, and one that names no component reads and writes a variable every such path
//! shares, so a wrong path reads back what a Run wrote and moves nothing in the cockpit. An alias
//! that names no model or attachment reads 0 and drops a write (measured on MSFS 2024, 2026-12-03,
//! record/areas/profiles/log.md, "An `O:` variable reads and writes through SimConnect in either
//! kind of aircraft").
//!
//! So authoring writes a marker at a made-up path with the name's alias and variable, reads it
//! there and at the name's own path, and puts back what the made-up path held: a name that reads
//! the marker shares the made-up path's variable, and an alias that drops the marker names
//! nothing. It can't tell a variable the component lacks, since SimConnect makes one there for the
//! read, or a path that stops at a component above the one meant, so the hover on `O()` says so.
//!
//! Every name with one alias and one variable shares one made-up path, so two checks that
//! overlapped would read each other's marker as what the path held before. So the checks run in
//! rounds, one at a time: a round takes every name waiting, reads each made-up path, writes the
//! marker into each, and reads each made-up path and each name together. A wrong path in the
//! session's own profile shares the made-up path's variable too, so state sync sees the marker
//! come and go there, and sends both changes to the crew, a known limit of
//! record/areas/profiles/04-the-extension-in-the-sim.md's note of 2026-12-03.

use std::collections::{BTreeMap, BTreeSet};

use kernel::{Cx, Handle};
use profile_engine::Name;
use sim_service::{Period, SimCx, SimEvent, Value, Var};

/// The made-up path the check writes its marker at, which no aircraft's component has. Its kind
/// is in record/areas/architecture/02-code-map.md, "Names the sim shares".
const MADE_UP: &str = "DUALINPUT_AUTHORING_CHECK";

/// A value no cockpit variable holds by chance.
const MARKER: f64 = -31_415.926_5;

/// The frames a round waits between writing its markers and reading them back. Our probe waited
/// 150ms (experiments/areas/profiles/lib/path-check.mjs), and how soon the sim applies a write
/// that a read follows on the same connection is unmeasured, so the round lets two frames pass.
const SETTLE_FRAMES: u32 = 2;

/// Every check: each name's verdict, the names waiting for a round, and the round running.
#[derive(Default)]
pub(crate) struct Paths {
    /// Each checked name's verdict, by the name as SimConnect takes it, `O:` and all: why it's
    /// wrong, or none when it names a component.
    verdicts: BTreeMap<String, Option<String>>,
    waiting: BTreeSet<String>,
    round: Option<Round>,
    /// The write definition of each made-up path, made once.
    defined: BTreeMap<String, Handle>,
}

struct Round {
    groups: Vec<Group>,
    step: Step,
}

/// One made-up path, the names that share it, and what it held before the marker.
#[derive(Debug, PartialEq)]
struct Group {
    made_up: String,
    names: Vec<String>,
    before: f64,
}

enum Step {
    /// Reading what each made-up path holds.
    Before { read: Handle },
    /// The markers went out, and this many frames are still to pass before reading them back.
    Settling { frames: u32 },
    /// Reading each made-up path, then each name.
    After { read: Handle },
}

/// What a round found for one name.
#[derive(Debug, PartialEq)]
enum Found {
    Holds,
    Wrong(String),
    /// The made-up path dropped the marker though the name has no alias, so the check itself
    /// failed, and says nothing of the path.
    Unchecked,
}

impl Paths {
    /// Puts `name` in the next round, when it's an `O()` no round has checked or is checking.
    pub(crate) fn want(&mut self, name: &Name) {
        let Name::O { name: path, .. } = name else {
            return;
        };
        let own = format!("O:{path}");
        let checking = self
            .round
            .as_ref()
            .is_some_and(|r| r.groups.iter().any(|g| g.names.contains(&own)));
        if !checking && !self.verdicts.contains_key(&own) {
            self.waiting.insert(own);
        }
    }

    /// Starts a round of every name waiting, when none is running.
    pub(crate) fn start(&mut self, cx: &Cx) {
        if self.round.is_some() || self.waiting.is_empty() {
            return;
        }
        let groups = groups(std::mem::take(&mut self.waiting));
        let read = cx.sim().watch(&vars(&groups, false), Period::Once);
        self.round = Some(Round {
            groups,
            step: Step::Before { read },
        });
    }

    /// Why each name a round found wrong is, by the name as SimConnect takes it, for each client
    /// to show.
    pub(crate) fn wrong(&self) -> BTreeMap<String, String> {
        self.verdicts
            .iter()
            .filter_map(|(own, why)| Some((own.clone(), why.clone()?)))
            .collect()
    }

    /// Takes a reading or a refusal of the round's, or a frame, and says whether the round
    /// finished, so every preview that holds one of its names is planned again.
    pub(crate) fn got(&mut self, event: &SimEvent, cx: &Cx) -> bool {
        let Some(round) = &mut self.round else {
            return false;
        };
        let reading = match &round.step {
            Step::Before { read } | Step::After { read } => Some(*read),
            Step::Settling { .. } => None,
        };
        match event {
            SimEvent::Values { watch, values } if Some(*watch) == reading => {
                if let Step::Before { .. } = round.step {
                    for (group, place) in round.groups.iter_mut().zip(0..) {
                        group.before = number(values, place).unwrap_or(0.0);
                    }
                    for group in &round.groups {
                        let made_up =
                            *self
                                .defined
                                .entry(group.made_up.clone())
                                .or_insert_with(|| {
                                    cx.sim().define(&Var::number(&group.made_up, "Number"))
                                });
                        cx.sim().write(made_up, vec![Value::Number(MARKER)]);
                    }
                    round.step = Step::Settling {
                        frames: SETTLE_FRAMES,
                    };
                    false
                } else {
                    self.finish(values, cx);
                    true
                }
            }
            // A read the sim refused, or the service couldn't carry out, ends the round with its
            // names unchecked; their next want checks them again.
            SimEvent::Failed { call }
            | SimEvent::Exception {
                call: Some(call), ..
            } if Some(*call) == reading => {
                tracing::warn!("a check of O() paths lost its read, so its names stay unchecked");
                self.end_round(cx);
                false
            }
            SimEvent::Frame { .. } => {
                if let Step::Settling { frames } = &mut round.step {
                    *frames = frames.saturating_sub(1);
                    if *frames == 0 {
                        let read = cx.sim().watch(&vars(&round.groups, true), Period::Once);
                        round.step = Step::After { read };
                    }
                }
                false
            }
            _ => false,
        }
    }

    /// Notes what the round found, puts back what each made-up path held, and ends it.
    fn finish(&mut self, values: &[(usize, Value)], cx: &Cx) {
        let Some(round) = &self.round else {
            return;
        };
        for (own, found) in verdicts(&round.groups, values) {
            match found {
                Found::Holds => {
                    self.verdicts.insert(own, None);
                }
                Found::Wrong(why) => {
                    tracing::info!(name = own, why, "an O: name's path names no component");
                    self.verdicts.insert(own, Some(why));
                }
                Found::Unchecked => {
                    tracing::warn!(
                        name = own,
                        "the made-up path didn't hold the marker, so this O: name stays unchecked"
                    );
                }
            }
        }
        self.end_round(cx);
    }

    /// Ends the round, putting back what each made-up path held once its marker went out.
    fn end_round(&mut self, cx: &Cx) {
        let Some(round) = self.round.take() else {
            return;
        };
        if let Step::Settling { .. } | Step::After { .. } = round.step {
            for group in &round.groups {
                if let Some(made_up) = self.defined.get(&group.made_up) {
                    cx.sim().write(*made_up, vec![Value::Number(group.before)]);
                }
            }
        }
    }

    /// The connection to the sim was lost, and the round's read with it, so its names wait for
    /// the next round. A marker that went out before the loss stays in its made-up path until a
    /// round puts back what it held, and since a round reads that marker as what the path held,
    /// the marker stays; only a wrong path in the session's own profile reads it.
    pub(crate) fn lost(&mut self) {
        if let Some(round) = self.round.take() {
            self.waiting
                .extend(round.groups.into_iter().flat_map(|g| g.names));
        }
        self.defined.clear();
    }

    /// Forgets every verdict, for an aircraft whose components may differ, and ends the round.
    pub(crate) fn reset(&mut self, cx: &Cx) {
        self.end_round(cx);
        self.verdicts.clear();
        self.waiting.clear();
    }
}

/// The names, grouped by the made-up path each shares, in order.
fn groups(names: BTreeSet<String>) -> Vec<Group> {
    let mut groups: Vec<Group> = Vec::new();
    for own in names {
        let made_up = made_up(&own["O:".len()..]);
        match groups.iter_mut().find(|g| g.made_up == made_up) {
            Some(group) => group.names.push(own),
            None => groups.push(Group {
                made_up,
                names: vec![own],
                before: 0.0,
            }),
        }
    }
    groups
}

/// A round's read: each made-up path, then, after the markers, each name too.
fn vars(groups: &[Group], names: bool) -> Vec<Var> {
    let made_ups = groups.iter().map(|g| g.made_up.as_str());
    let owns = groups
        .iter()
        .flat_map(|g| g.names.iter().map(String::as_str))
        .filter(|_| names);
    made_ups
        .chain(owns)
        .map(|name| Var::number(name, "Number"))
        .collect()
}

fn number(values: &[(usize, Value)], place: usize) -> Option<f64> {
    values.iter().find_map(|(p, v)| match v {
        Value::Number(n) if *p == place => Some(*n),
        _ => None,
    })
}

/// What the read after the markers found for each name, in `vars`' order: each made-up path,
/// then each name.
fn verdicts(groups: &[Group], values: &[(usize, Value)]) -> Vec<(String, Found)> {
    let mut place = groups.len();
    let mut found = Vec::new();
    for (group, at) in groups.iter().zip(0..) {
        let held = number(values, at) == Some(MARKER);
        for own in &group.names {
            let path = &own["O:".len()..];
            let verdict = match (held, alias(path)) {
                (false, None) => Found::Unchecked,
                (false, Some(alias)) => Found::Wrong(format!(
                    "`{}`'s `@{alias}` names no model or attachment of this aircraft, so it reads 0 and a write does nothing; leave the alias off",
                    o(path)
                )),
                (true, _) if number(values, place) == Some(MARKER) => Found::Wrong(format!(
                    "`{}` names no component of this aircraft, so it reads and writes a variable every such path shares; copy the component's Path from Developer Mode's behaviors debugger",
                    o(path)
                )),
                (true, _) => Found::Holds,
            };
            found.push((own.clone(), verdict));
            place += 1;
        }
    }
    found
}

fn o(path: &str) -> Name {
    Name::O {
        name: path.to_string(),
        unit: None,
    }
}

/// The alias on the path's last component, as `GNS530` in
/// `AS530:AS530_PUSH_CLEAR_1@GNS530:_ButtonAnimVar`, which SimConnect reads at that place only.
fn alias(path: &str) -> Option<&str> {
    let (components, _) = path.rsplit_once(':')?;
    let last = components.rsplit(':').next()?;
    last.split_once('@').map(|(_, alias)| alias)
}

/// The made-up path, with the alias `path` gives its component, and the variable's name.
fn made_up(path: &str) -> String {
    let variable = path.rsplit_once(':').map_or(path, |(_, v)| v);
    match alias(path) {
        Some(alias) => format!("O:{MADE_UP}@{alias}:{variable}"),
        None => format!("O:{MADE_UP}:{variable}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn values(numbers: &[f64]) -> Vec<(usize, Value)> {
        numbers
            .iter()
            .enumerate()
            .map(|(place, n)| (place, Value::Number(*n)))
            .collect()
    }

    #[test]
    fn the_made_up_path_keeps_the_last_components_alias_and_the_variable() {
        assert_eq!(
            made_up("CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON:_ButtonAnimVar"),
            "O:DUALINPUT_AUTHORING_CHECK:_ButtonAnimVar"
        );
        assert_eq!(
            made_up("AS530:AS530_PUSH_CLEAR_1@GNS530:_ButtonAnimVar"),
            "O:DUALINPUT_AUTHORING_CHECK@GNS530:_ButtonAnimVar"
        );
        assert_eq!(
            alias("A@X:B:_v"),
            None,
            "an @ before the last component is no alias"
        );
    }

    #[test]
    fn a_round_reads_each_made_up_path_once_and_its_names_after_them() {
        let groups = groups(
            [
                "O:A:B:_ButtonAnimVar",
                "O:C:D:_ButtonAnimVar",
                "O:E:F@GNS530:_ButtonAnimVar",
            ]
            .map(String::from)
            .into(),
        );
        let made_ups: Vec<&str> = groups.iter().map(|g| g.made_up.as_str()).collect();
        assert_eq!(
            made_ups,
            [
                "O:DUALINPUT_AUTHORING_CHECK:_ButtonAnimVar",
                "O:DUALINPUT_AUTHORING_CHECK@GNS530:_ButtonAnimVar"
            ],
            "two names with one alias and one variable share one made-up path"
        );
        assert_eq!(vars(&groups, false).len(), 2);
        assert_eq!(vars(&groups, true).len(), 5);
    }

    #[test]
    fn a_name_that_reads_the_marker_or_an_alias_that_drops_it_is_wrong() {
        let groups = groups(
            ["O:A:B:_ButtonAnimVar", "O:B:_ButtonAnimVar"]
                .map(String::from)
                .into(),
        );
        let found = verdicts(&groups, &values(&[MARKER, 0.0, MARKER]));
        assert_eq!(found[0], ("O:A:B:_ButtonAnimVar".into(), Found::Holds));
        assert!(
            matches!(&found[1].1, Found::Wrong(why) if why.contains("names no component")),
            "{found:?}"
        );
        let aliased = groups_of("O:A:B@NOPE:_ButtonAnimVar");
        let found = verdicts(&aliased, &values(&[0.0, 0.0]));
        assert!(
            matches!(&found[0].1, Found::Wrong(why) if why.contains("`@NOPE`")),
            "{found:?}"
        );
    }

    #[test]
    fn a_marker_dropped_with_no_alias_leaves_the_name_unchecked() {
        let found = verdicts(&groups_of("O:A:B:_ButtonAnimVar"), &values(&[0.0, 0.0]));
        assert_eq!(found[0].1, Found::Unchecked);
    }

    fn groups_of(name: &str) -> Vec<Group> {
        groups([name.to_string()].into())
    }
}
