//! A checked profile, as the core reads it from a bundle: each block in the order the bundle
//! holds it, and each write function as the JavaScript the builder compiled
//! (record/areas/profiles/01-format-and-delivery.md).

use serde::{Deserialize, Serialize};

use crate::features::{Blocks, EntryFields};
use crate::names::Name;
use crate::notes::{NoteBlock, blocks as note_blocks};
use crate::variants::{Carried, Scope};

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Profile {
    /// Who makes the aircraft, as the EFB app's list of supported aircraft shows it, such as
    /// "Synaptic Simulations".
    pub maker: String,
    /// The aircraft's model as that list shows it, such as "A220-300".
    pub name: String,
    pub status: ProfileStatus,
    /// What pilots should know before they fly together, in the markup `note_blocks` reads.
    pub notes: Option<String>,
    pub aircraft: Aircraft,
    pub state: Vec<StateEntry>,
    pub events: Vec<EventEntry>,
    /// Each feature's blocks, such as avatars' `seats`.
    pub features: Blocks,
}

/// How well a shared cockpit works in the aircraft, as the profile's authors judge it, which the
/// EFB app's list of supported aircraft tags the aircraft with. Best first.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ProfileStatus {
    /// Everything a crew uses syncs, with no known issue.
    Flawless,
    /// Everything the aircraft lets sync does, and what's left is its limits or rough edges.
    Complete,
    /// The profile doesn't yet sync everything the aircraft would let it.
    Partial,
    /// The way the aircraft is built works against a shared cockpit, as a custom flight model can.
    Experimental,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Aircraft {
    pub variants: Vec<Variant>,
    pub pace: Option<Pace>,
}

/// A variant: its short ID, which a `variants` list uses, and the SimObjects folders or presets it
/// covers, each a folder's name or a preset's path below `SimObjects\Airplanes\`, with `/`, and a
/// preset's path may hold `*`s after its folder.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Variant {
    pub id: String,
    pub paths: Vec<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct StateEntry {
    pub key: String,
    pub name: String,
    /// Notes for pilots, in the profile's notes' markup.
    pub notes: Option<String>,
    pub read: Read,
    /// A positive number in `read`'s units, under which two of the entry's values count as the
    /// same, so a value the aircraft moves slowly on its own, as the C172's gyro drifts its heading
    /// indicator about 7° an hour, sends once for each tolerance it moves rather than at every
    /// reading (record/areas/sync/05-units.md, the note of stage 25b).
    pub tolerance: Option<f64>,
    pub write: Write,
    pub owner: Owner,
    /// Where it applies: its own `variants`, or in a module, those of the imports that bring the
    /// module.
    pub variants: Scope,
    pub ignore: Vec<Name>,
    /// Each feature's fields of it, such as avatars' `location`.
    pub features: EntryFields,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct EventEntry {
    pub key: String,
    pub name: String,
    /// Notes for pilots, in the profile's notes' markup.
    pub notes: Option<String>,
    /// A `K:`, `H:`, or `B:` event, or an `L:`, `Z:`, or `O:` variable, each rise of it from 0
    /// one occurrence.
    pub on: Name,
    pub write: Write,
    pub variants: Scope,
    pub ignore: Vec<Name>,
    pub features: EntryFields,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub enum Read {
    Name(Name),
    /// Events counted into a shadow value, which starts at `default`.
    Count(Box<Count>),
}

impl Read {
    /// Whether it reads text, as `A('TITLE', 'string')` does, whose values have no distance a
    /// tolerance could measure.
    pub fn holds_text(&self) -> bool {
        match self {
            Read::Name(
                Name::L { unit: Some(u), .. }
                | Name::Z { unit: Some(u), .. }
                | Name::O { unit: Some(u), .. }
                | Name::A { unit: u, .. },
            ) => u.eq_ignore_ascii_case("string"),
            Read::Name(Name::Instrument { text, .. }) => *text,
            _ => false,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Count {
    pub default: f64,
    pub inc: Option<Name>,
    pub dec: Option<Name>,
    pub step: f64,
    /// An event whose value becomes the shadow.
    pub set: Option<Name>,
    /// A variable whose change is added.
    pub count: Option<Name>,
    pub wrap: bool,
    pub range: (f64, f64),
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub enum Write {
    /// Read-only: every machine reads the entry and compares the values.
    None,
    /// Sets the variable, or sends the event once.
    Name(Name),
    /// Flips the control only when the wanted value differs from the local one.
    Toggle(Name),
    Steps(Steps),
    /// JavaScript, compiled at ES2020, which takes the value to write.
    Function(String),
    /// A name call that holds expressions of `value`, as `K('KOHLSMAN_SET', Math.round(value *
    /// 16), 0)`, in JavaScript compiled at ES2020, which runs as the function
    /// `(value) => write(<the line>)` and otherwise writes as a name does: it reads no other entry,
    /// so it waits for none, and it writes nothing when the cockpit already reads the value.
    Line(String),
}

/// Turns the difference between the local value and the wanted one into steps.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Steps {
    pub inc: Name,
    pub dec: Name,
    pub step: f64,
    /// `None` on a counted entry, whose write steps by the count's `wrap` and `range`.
    pub wrap: Option<bool>,
    pub range: Option<(f64, f64)>,
    pub pace: Option<Pace>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Owner {
    Shared,
    PilotFlying,
}

/// The spacing of a write's steps or a chain's actions.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Pace {
    Frames(u32),
    Ms(u32),
}

impl Pace {
    /// Reads `<n> frames` or `<n>ms`, with `n` a whole number from 1, and the spellings an
    /// author types besides, which `Display` writes back in those forms: `frame` whatever the
    /// number, and spaces before the unit, as `2 frame` and `40 ms`. The `pace` pattern of the
    /// levels' schemas in levels.rs takes the same spellings, so change both together.
    pub fn parse(text: &str) -> Option<Pace> {
        let text = text.trim();
        let digits = text.chars().take_while(char::is_ascii_digit).count();
        let n = text[..digits].parse::<u32>().ok().filter(|n| *n > 0)?;
        match text[digits..].trim_start() {
            "frame" | "frames" => Some(Pace::Frames(n)),
            "ms" => Some(Pace::Ms(n)),
            _ => None,
        }
    }
}

impl std::fmt::Display for Pace {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Pace::Frames(1) => write!(f, "1 frame"),
            Pace::Frames(n) => write!(f, "{n} frames"),
            Pace::Ms(n) => write!(f, "{n}ms"),
        }
    }
}

impl Profile {
    /// The variants that cover an aircraft, given the path the sim service reports for it, the
    /// most specific first, as `variants::carried` gives them; none when the profile doesn't
    /// cover it.
    pub fn carried(&self, aircraft: &str) -> Vec<Carried<'_>> {
        let variants = self
            .aircraft
            .variants
            .iter()
            .map(|v| (v.id.as_str(), v.paths.as_slice()));
        crate::variants::carried(variants, aircraft)
    }

    /// What pilots of an aircraft read, given the path the sim service reports for it: the
    /// profile's notes, then those of each entry the aircraft has, by the entry's name. None when
    /// there are none, and for an aircraft the profile doesn't cover.
    pub fn pilot_notes(&self, aircraft: &str) -> Option<PilotNotes> {
        let carried: Vec<&str> = self.carried(aircraft).iter().map(|c| c.id).collect();
        if carried.is_empty() {
            return None;
        }
        let state = self.state.iter().map(|e| (&e.name, &e.notes, &e.variants));
        let events = self.events.iter().map(|e| (&e.name, &e.notes, &e.variants));
        let notes = PilotNotes {
            text: self.notes.as_deref().map(note_blocks).unwrap_or_default(),
            entries: state
                .chain(events)
                .filter(|(_, _, variants)| variants.applies(&carried))
                .filter_map(|(name, notes, _)| Some((name.clone(), note_blocks(notes.as_ref()?))))
                .collect(),
        };
        (!notes.text.is_empty() || !notes.entries.is_empty()).then_some(notes)
    }

    /// Each block as an aircraft that carries the variants `carried`, the most specific first,
    /// has it, with the entries whose variants leave it out gone. It takes the profile rather
    /// than copying it, since the core resolves a profile on its loop, where copying every
    /// entry's JavaScript would cost a large profile's load much of its handler's 1ms.
    pub fn resolve(self, carried: Vec<String>) -> Resolved {
        Resolved {
            features: self.features.resolve(&carried),
            pace: self.aircraft.pace,
            state: self
                .state
                .into_iter()
                .filter(|e| e.variants.applies(&carried))
                .collect(),
            events: self
                .events
                .into_iter()
                .filter(|e| e.variants.applies(&carried))
                .collect(),
            variants: carried,
        }
    }
}

/// A profile's notes as the pilots of one aircraft read them.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct PilotNotes {
    pub text: Vec<NoteBlock>,
    /// Each entry's notes, after its name, the state entries' first, as a bundle holds them.
    pub entries: Vec<(String, Vec<NoteBlock>)>,
}

/// A profile as one aircraft has it, which the features read once it's loaded.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Resolved {
    /// The variants the aircraft carries, the most specific first.
    pub variants: Vec<String>,
    pub pace: Option<Pace>,
    pub state: Vec<StateEntry>,
    pub events: Vec<EventEntry>,
    /// Each feature's blocks as this aircraft has them.
    pub features: Blocks,
}

#[cfg(test)]
mod tests {
    use super::*;

    fn profile(variants: &[(&str, &[&str])]) -> Profile {
        Profile {
            maker: "A maker".into(),
            name: "An aircraft".into(),
            status: ProfileStatus::Complete,
            notes: None,
            aircraft: Aircraft {
                variants: variants
                    .iter()
                    .map(|(id, paths)| Variant {
                        id: id.to_string(),
                        paths: paths.iter().map(|p| p.to_string()).collect(),
                    })
                    .collect(),
                pace: None,
            },
            state: Vec::new(),
            events: Vec::new(),
            features: Blocks::default(),
        }
    }

    #[test]
    fn a_preset_carries_its_folders_variant_after_its_own() {
        let p = profile(&[
            ("any", &["A350"]),
            ("a359", &["A350/presets/inibuilds/A350-900_Default_Cabin"]),
        ]);
        let ids = |path: &str| -> Vec<String> {
            p.carried(path).iter().map(|c| c.id.to_string()).collect()
        };
        assert_eq!(
            ids("a350/presets/inibuilds/a350-900_default_cabin"),
            ["a359", "any"]
        );
        assert_eq!(ids("a350/presets/inibuilds/a350-1000"), ["any"]);
        assert_eq!(ids("a350"), ["any"]);
        assert!(ids("fnx_32x").is_empty());
    }

    #[test]
    fn a_pace_is_frames_or_ms() {
        assert_eq!(Pace::parse("1 frame"), Some(Pace::Frames(1)));
        assert_eq!(Pace::parse("2 frames"), Some(Pace::Frames(2)));
        assert_eq!(Pace::parse("40ms"), Some(Pace::Ms(40)));
        for bad in [
            "0ms",
            "1.5 frames",
            "-2 frames",
            "fast",
            "40 s",
            "ms",
            "2 framess",
        ] {
            assert_eq!(Pace::parse(bad), None, "{bad}");
        }
    }

    #[test]
    fn a_pace_typed_another_way_reads_as_one_and_writes_back_in_its_form() {
        for (typed, written) in [
            ("40 ms", "40ms"),
            ("2 frame", "2 frames"),
            ("1 frames", "1 frame"),
            ("3  frames", "3 frames"),
        ] {
            let pace = Pace::parse(typed).unwrap_or_else(|| panic!("{typed} reads"));
            assert_eq!(pace.to_string(), written);
        }
    }
}
