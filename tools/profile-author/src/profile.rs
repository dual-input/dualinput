//! The profile the tool edits: its file, what the tool reads from it, and each edit, which the
//! profile engine checks before the tool writes it, so a profile the tool wrote is one the core
//! loads.

use std::path::{Path, PathBuf};

use profile_engine::features::avatars::{Location, Seat};
use profile_engine::{Covering, Files, Report, Variant, plain, single_quoted};
use profile_language::Unformatted;

use crate::yaml::{self, Value};

/// A profile's file, as `profiles/aircraft/bksq-baronpro.yaml`: it sits in a folder named
/// `aircraft`, whose parent is the profiles' folder its imports are found from, as the
/// builder takes it (tools/profile-builder/src/main.rs, `profiles`).
pub struct ProfileFile {
    pub path: PathBuf,
    root: PathBuf,
    /// Its path from the profiles' folder, as `aircraft/bksq-baronpro.yaml`.
    name: String,
}

impl ProfileFile {
    pub fn open(path: &Path) -> Result<ProfileFile, String> {
        let folder = path
            .parent()
            .filter(|f| f.file_name().is_some_and(|n| n == "aircraft"))
            .ok_or_else(|| format!("{} isn't in a folder named aircraft", path.display()))?;
        let file = path
            .file_name()
            .ok_or_else(|| format!("{} names no file", path.display()))?;
        let profile = ProfileFile {
            path: path.to_path_buf(),
            root: folder.parent().unwrap_or(Path::new(".")).to_path_buf(),
            name: format!("aircraft/{}", file.to_string_lossy()),
        };
        let text = profile.read()?;
        profile
            .check(&text)
            .map_err(|report| format!("{} has errors to fix first:\n{report}", path.display()))?;
        Ok(profile)
    }

    /// The file's text as it is now, so an edit lands on top of any other made since.
    pub fn read(&self) -> Result<String, String> {
        std::fs::read_to_string(&self.path)
            .map_err(|e| format!("couldn't read {}: {e}", self.path.display()))
    }

    /// Every check but TypeScript's, on `text` in place of the file, with its modules from
    /// the profiles' folder.
    pub fn check(&self, text: &str) -> Result<(), String> {
        check(
            &Edited {
                root: &self.root,
                name: &self.name,
                text,
            },
            &self.name,
        )
    }

    /// Writes `text` in the format's layout, once the profile engine finds no error in it,
    /// through a file beside the profile renamed over it, so an editor holding the profile never
    /// reads half of it.
    pub fn write(&self, text: &str) -> Result<(), String> {
        let text = laid_out(text)?;
        self.check(&text).map_err(|report| {
            format!("the edit would break the profile, so it isn't written:\n{report}")
        })?;
        let mut new = self.path.as_os_str().to_owned();
        new.push(".new");
        std::fs::write(&new, &text)
            .and_then(|()| std::fs::rename(&new, &self.path))
            .map_err(|e| format!("couldn't write {}: {e}", self.path.display()))
    }
}

/// `text` as the profile extension's formatter writes it, since CI's
/// `dualinput-profile-builder format profiles --check` fails a profile in any other layout, and
/// the tool's edits add each key at the end of its map.
fn laid_out(text: &str) -> Result<String, String> {
    profile_language::format(text).map_err(|e| match e {
        Unformatted::Yaml(diagnostics) => format!(
            "the edit doesn't parse as YAML, so it isn't written:\n{}",
            Report { diagnostics }
        ),
        Unformatted::Changed => "the formatter read the edit as a different profile, a fault of its own, so it isn't written".into(),
    })
}

/// The profiles' folder with one file's text replaced.
struct Edited<'a> {
    root: &'a Path,
    name: &'a str,
    text: &'a str,
}

impl Files for Edited<'_> {
    fn read(&self, path: &str) -> Option<Vec<u8>> {
        if path == self.name {
            Some(self.text.as_bytes().to_vec())
        } else {
            std::fs::read(self.root.join(path)).ok()
        }
    }
}

/// The profile engine's errors in the profile `name` and its modules, as its report prints them.
pub fn check(files: &impl Files, name: &str) -> Result<(), String> {
    let source = profile_engine::source(files, name).map_err(|r| r.to_string())?;
    let report = profile_engine::check(&source, profile_engine::LEVEL);
    if report.has_errors() {
        return Err(report.to_string());
    }
    Ok(())
}

/// An entry of the profile's own file. A module's entries take no `location`, which the
/// format allows only in a profile (src/engines/profile-engine/src/features/avatars.rs).
#[derive(Clone, Debug, PartialEq)]
pub struct Entry {
    /// Whether it's an event entry, one with `on:` and no `read:`, as the checker tells them.
    pub event: bool,
    pub key: String,
    pub name: String,
    /// Its `variants` as written.
    pub variants: Vec<String>,
    pub location: Option<Location>,
    pub deadband: Option<f64>,
}

impl Entry {
    /// Where the tool writes its fields, as `["state", "mixture_1", "location"]`.
    pub fn path<'a>(&'a self, field: &'a str) -> [&'a str; 3] {
        ["state", &self.key, field]
    }

    /// Whether it loads in an aircraft that carries the variants `carried`.
    pub fn applies(&self, carried: &[String]) -> bool {
        profile_engine::applies(&self.variants, carried)
    }
}

/// What the tool reads from a profile that the engine has checked.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Facts {
    pub variants: Vec<Variant>,
    /// The entries, in the file's order.
    pub entries: Vec<Entry>,
    pub seats: Vec<Seat>,
}

impl Facts {
    pub fn read(text: &str) -> Result<Facts, String> {
        let Some(root) = yaml::parse(text)? else {
            return Ok(Facts::default());
        };
        let variants = yaml::get(&root, "aircraft")
            .and_then(|a| yaml::get(a, "variants"))
            .map(yaml::entries)
            .unwrap_or_default()
            .into_iter()
            .map(|(id, paths)| Variant {
                id: id.to_string(),
                paths: strings(paths),
            })
            .collect();
        let mut entries = Vec::new();
        for (key, entry) in yaml::get(&root, "state")
            .map(yaml::entries)
            .unwrap_or_default()
        {
            let field = |k| yaml::get(entry, k);
            entries.push(Entry {
                event: field("on").is_some() && field("read").is_none(),
                key: key.to_string(),
                name: field("name")
                    .and_then(yaml::text)
                    .unwrap_or(key)
                    .to_string(),
                variants: field("variants").map(strings).unwrap_or_default(),
                location: field("location").and_then(location),
                deadband: field("deadband").and_then(yaml::number),
            });
        }
        let seats = yaml::get(&root, "seats")
            .map(yaml::entries)
            .unwrap_or_default()
            .into_iter()
            .map(|(key, s)| {
                let field = |k| yaml::get(s, k);
                Seat {
                    key: key.to_string(),
                    name: field("name")
                        .and_then(yaml::text)
                        .unwrap_or(key)
                        .to_string(),
                    hip: field("hip").and_then(yaml::numbers).unwrap_or_default(),
                    knees: field("knees").and_then(yaml::numbers).unwrap_or_default(),
                    feet: field("feet").and_then(yaml::numbers).unwrap_or_default(),
                    eye: field("eye").and_then(yaml::numbers).unwrap_or_default(),
                    facing: field("facing").and_then(yaml::number).unwrap_or(0.0),
                    take_radius: field("take_radius").and_then(yaml::number),
                    variants: field("variants").map(strings).unwrap_or_default(),
                }
            })
            .collect();
        Ok(Facts {
            variants,
            entries,
            seats,
        })
    }

    /// The variants the loaded aircraft at `aircraft` carries, the most specific first, by the
    /// core's own rule.
    pub fn carried(&self, aircraft: &str) -> Vec<String> {
        carried_by(&self.variants, aircraft)
    }

    /// The variant a mark or a new seat goes under in the loaded aircraft: the most specific it
    /// carries whose path names the aircraft's preset or folder whole, since a pattern is a layer
    /// such as skis on several cockpits, and a point under it would move the hand in all of them;
    /// a pattern only when the aircraft carries nothing else.
    pub fn variant(&self, aircraft: &str) -> Option<String> {
        let variants = self
            .variants
            .iter()
            .map(|v| (v.id.as_str(), v.paths.as_slice()));
        let carried = profile_engine::carried(variants, aircraft);
        carried
            .iter()
            .find(|c| c.how != Covering::Pattern)
            .or(carried.first())
            .map(|c| c.id.to_string())
    }
}

/// The variants an aircraft at `path` carries, of `variants`, the most specific first.
fn carried_by(variants: &[Variant], path: &str) -> Vec<String> {
    let variants = variants.iter().map(|v| (v.id.as_str(), v.paths.as_slice()));
    profile_engine::carried(variants, path)
        .iter()
        .map(|c| c.id.to_string())
        .collect()
}

/// A field that takes a list of text or one item, such as `variants`.
fn strings(node: &saphyr::MarkedYaml<'_>) -> Vec<String> {
    yaml::items(node)
        .into_iter()
        .filter_map(|n| yaml::text(n).map(str::to_string))
        .collect()
}

fn location(node: &saphyr::MarkedYaml<'_>) -> Option<Location> {
    if let Some(p) = yaml::numbers::<3>(node) {
        return Some(Location::Everywhere(p));
    }
    let points: Vec<(String, [f64; 3])> = yaml::entries(node)
        .into_iter()
        .filter_map(|(v, p)| Some((v.to_string(), yaml::numbers::<3>(p)?)))
        .collect();
    (!points.is_empty()).then_some(Location::ByVariant(points))
}

/// The entry's location once the author marks `point` with `variant` loaded. An entry that loads
/// in one cockpit takes one point; one that loads in several takes a point for each, by the
/// variant that names the cockpit's folder or preset whole, keeping the others' points, so
/// walking the entries once in each cockpit leaves each its own. A single point written before
/// for all of them stays each other cockpit's. A preset takes the point of the variant that
/// names its folder, as a core gives it one, so it gets a point of its own only when it's the
/// one loaded or the map named it before; otherwise a mark in the folder's aircraft would leave
/// it the old point.
pub fn located(entry: &Entry, variants: &[Variant], variant: &str, point: [f64; 3]) -> Location {
    // Each variant that names a cockpit whole, with what an aircraft there carries.
    let cockpits: Vec<(&str, Vec<String>)> = variants
        .iter()
        .filter_map(|v| {
            let path = v.paths.iter().find(|p| !p.contains('*'))?;
            Some((v.id.as_str(), carried_by(variants, path)))
        })
        .filter(|(_, carried)| entry.applies(carried))
        .collect();
    let reached: Vec<&str> = cockpits.iter().map(|(v, _)| *v).collect();
    let named = |v: &str| matches!(&entry.location, Some(Location::ByVariant(points)) if points.iter().any(|(w, _)| w == v));
    let applies: Vec<&str> = cockpits
        .iter()
        .filter(|(v, carried)| {
            *v == variant
                || named(v)
                || !carried
                    .iter()
                    .any(|c| c != v && reached.contains(&c.as_str()))
        })
        .map(|(v, _)| *v)
        .collect();
    if applies.len() <= 1 {
        return Location::Everywhere(point);
    }
    let old = |v: &str| match &entry.location {
        Some(Location::Everywhere(p)) => Some(*p),
        Some(Location::ByVariant(points)) => points.iter().find(|(w, _)| w == v).map(|(_, p)| *p),
        None => None,
    };
    let points = applies
        .into_iter()
        .filter_map(|v| {
            let p = if v == variant { Some(point) } else { old(v) };
            p.map(|p| (v.to_string(), p))
        })
        .collect();
    Location::ByVariant(points)
}

/// A number of meters as the tool writes it: to the millimeter, which a cast lands well
/// within, so the file reads `0.31` rather than `0.30999999`.
pub fn meters(v: f64) -> String {
    let rounded = (v * 1_000.0).round() / 1_000.0;
    // −0.0 prints as `-0`.
    format!("{}", if rounded == 0.0 { 0.0 } else { rounded })
}

pub fn list(values: &[f64]) -> Value {
    let items: Vec<String> = values.iter().map(|v| meters(*v)).collect();
    Value::Line(format!("[{}]", items.join(", ")))
}

pub fn location_value(location: &Location) -> Value {
    match location {
        Location::Everywhere(p) => list(p),
        Location::ByVariant(points) => {
            Value::Map(points.iter().map(|(v, p)| (v.clone(), list(p))).collect())
        }
    }
}

/// Writes `seat` into `text`'s `seats`, each field in place, in the order the format's
/// examples give them, adding the seat when the text lacks it.
pub fn write_seat(text: &str, seat: &Seat) -> Result<String, String> {
    let at = |field| ["seats", seat.key.as_str(), field];
    let mut text = yaml::set(text, &at("name"), &Value::Line(quoted(&seat.name)))?;
    text = yaml::set(&text, &at("hip"), &list(&seat.hip))?;
    text = yaml::set(&text, &at("knees"), &list(&seat.knees))?;
    text = yaml::set(&text, &at("feet"), &list(&seat.feet))?;
    text = yaml::set(&text, &at("eye"), &list(&seat.eye))?;
    text = if seat.facing == 0.0 {
        yaml::remove(&text, &at("facing"))?
    } else {
        yaml::set(&text, &at("facing"), &Value::Line(meters(seat.facing)))?
    };
    text = match seat.take_radius {
        Some(r) => yaml::set(&text, &at("take_radius"), &Value::Line(meters(r)))?,
        None => yaml::remove(&text, &at("take_radius"))?,
    };
    text = if seat.variants.is_empty() {
        yaml::remove(&text, &at("variants"))?
    } else {
        let ids: Vec<String> = seat.variants.iter().map(|o| variant_out(o)).collect();
        yaml::set(
            &text,
            &at("variants"),
            &Value::Line(format!("[{}]", ids.join(", "))),
        )?
    };
    Ok(text)
}

/// A `variants` item as the formatter writes it, plain where `plain_variant_item` says it goes so.
fn variant_out(item: &str) -> String {
    if profile_engine::plain_variant_item(item) {
        item.to_string()
    } else {
        quoted(item)
    }
}

/// Text as a YAML scalar, as the formatter writes one: plain where YAML reads it back as the same
/// text, and in single quotes otherwise.
fn quoted(text: &str) -> String {
    if plain(text) {
        text.to_string()
    } else {
        single_quoted(text)
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use std::collections::BTreeMap;

    use super::*;

    /// A profile with two variants, a state entry and an event entry, and comments to keep.
    pub(crate) const PROFILE: &str = "maker: Black Square
name: Baron 58P
status: experimental
authors: Dual Input # the team

aircraft:
  variants:
    base: bksq-aircraft-baronpro
    press: bksq-aircraft-baronpropress

# ═══ STATE
state:
  battery:
    name: Battery
    read: L('BKSQ_Battery')
    write: L('BKSQ_Battery')
  mixture_1:
    name: Left mixture
    variants: press
    read: L('BKSQ_MixtureLeverPosition_1')
    write: L('BKSQ_MixtureLeverPosition_1')
  ap_master:
    name: Autopilot master
    on: K('AP_MASTER')
    write: K('AP_MASTER')
";

    pub(crate) struct Memory(pub(crate) BTreeMap<String, String>);

    impl Files for Memory {
        fn read(&self, path: &str) -> Option<Vec<u8>> {
            self.0.get(path).map(|t| t.as_bytes().to_vec())
        }
    }

    /// Checks `text` as `aircraft/test.yaml`, then reads it back as a bundle, which holds every
    /// field the source does, since the profile has no imports.
    pub(crate) fn read_back(text: &str) -> profile_engine::Profile {
        let files = Memory(BTreeMap::from([(
            "aircraft/test.yaml".to_string(),
            text.to_string(),
        )]));
        check(&files, "aircraft/test.yaml").unwrap_or_else(|r| panic!("{r}\n{text}"));
        profile_engine::read(text.as_bytes(), profile_engine::LEVEL)
            .unwrap_or_else(|r| panic!("{r}\n{text}"))
    }

    fn seat() -> Seat {
        Seat {
            key: "pilot".into(),
            name: "Pilot".into(),
            hip: [0.283, 0.121, 1.4],
            knees: [0.05, 0.45],
            feet: [-0.42, 0.62],
            eye: [0.63, -0.05],
            facing: 0.0,
            take_radius: Some(0.5),
            variants: Vec::new(),
        }
    }

    #[test]
    fn a_seat_written_reads_back_through_the_profile_engine_and_keeps_the_comments() {
        let text = write_seat(PROFILE, &seat()).unwrap();
        let profile = read_back(&text);
        assert_eq!(profile.features.avatars.seats, vec![seat()]);
        assert!(text.contains("authors: Dual Input # the team\n"));
        assert!(text.contains("# ═══ STATE\n"));
        let mut moved = seat();
        moved.hip[2] = 1.35;
        moved.take_radius = None;
        moved.facing = 12.5;
        let again = write_seat(&text, &moved).unwrap();
        assert_eq!(read_back(&again).features.avatars.seats, vec![moved]);
        assert_eq!(Facts::read(&again).unwrap().seats[0].facing, 12.5);
        assert!(!again.contains("take_radius"), "{again}");
    }

    /// A mark in the folder's aircraft leaves the preset's variant to inherit the new point, and a
    /// mark in the preset's own aircraft gives it a point of its own.
    #[test]
    fn a_presets_variant_takes_its_folders_point_unless_its_own_aircraft_is_marked() {
        let variant = |id: &str, path: &str| Variant {
            id: id.into(),
            paths: vec![path.into()],
        };
        let variants = [
            variant("basic", "asobo_c172sp"),
            variant(
                "ifd",
                "asobo_c172sp/presets/workingtitle/c172sp_ifd_passengers",
            ),
            variant("g1000", "asobo_c172sp_g1000"),
        ];
        let old = [0.1, 0.1, 0.1];
        let entry = Entry {
            event: false,
            key: "fuel".into(),
            name: "Fuel".into(),
            variants: Vec::new(),
            location: Some(Location::Everywhere(old)),
            deadband: None,
        };
        let point = [0.2, 0.2, 0.2];
        assert_eq!(
            located(&entry, &variants, "basic", point),
            Location::ByVariant(vec![("basic".into(), point), ("g1000".into(), old)]),
            "the IFD's preset takes basic's new point"
        );
        assert_eq!(
            located(&entry, &variants, "ifd", point),
            Location::ByVariant(vec![
                ("basic".into(), old),
                ("ifd".into(), point),
                ("g1000".into(), old)
            ])
        );
    }

    #[test]
    fn a_location_and_a_deadband_written_read_back_through_the_profile_engine() {
        let facts = Facts::read(PROFILE).unwrap();
        let battery = &facts.entries[0];
        let point = [0.2104, 0.5507, 1.9213];
        let first = located(battery, &facts.variants, "press", point);
        assert_eq!(
            first,
            Location::ByVariant(vec![("press".into(), point)]),
            "the battery is in both variants"
        );
        let mut text =
            yaml::set(PROFILE, &battery.path("location"), &location_value(&first)).unwrap();
        text = yaml::set(&text, &battery.path("deadband"), &Value::Line("2".into())).unwrap();
        let profile = read_back(&text);
        let fields = &profile.state[0].features.avatars;
        assert_eq!(
            fields.location,
            Some(Location::ByVariant(vec![(
                "press".into(),
                [0.21, 0.551, 1.921]
            )]))
        );
        assert_eq!(fields.deadband, Some(2.0));

        // Walked again with the other variant loaded, the battery keeps the first point.
        let battery = &Facts::read(&text).unwrap().entries[0];
        let both = located(battery, &facts.variants, "base", [0.1, 0.5, 1.9]);
        assert_eq!(
            both,
            Location::ByVariant(vec![
                ("base".into(), [0.1, 0.5, 1.9]),
                ("press".into(), [0.21, 0.551, 1.921]),
            ])
        );

        // The mixture is only in the 58P, so it takes one point.
        let mixture = &facts.entries[1];
        let one = located(mixture, &facts.variants, "press", [0.3, 0.6, 1.8]);
        let text = yaml::set(PROFILE, &mixture.path("location"), &location_value(&one)).unwrap();
        assert_eq!(
            read_back(&text).state[1].features.avatars.location,
            Some(Location::Everywhere([0.3, 0.6, 1.8]))
        );
        let ap = &facts.entries[2];
        let text = yaml::set(
            PROFILE,
            &ap.path("location"),
            &location_value(&Location::Everywhere([0.0, 0.7, 2.0])),
        )
        .unwrap();
        assert!(
            read_back(&text).events[0]
                .features
                .avatars
                .location
                .is_some()
        );
    }

    #[test]
    fn one_point_for_every_variant_stays_the_other_variants_once_one_is_marked() {
        let facts = Facts::read(PROFILE).unwrap();
        let mut battery = facts.entries[0].clone();
        battery.location = Some(Location::Everywhere([1.0, 1.0, 1.0]));
        assert_eq!(
            located(&battery, &facts.variants, "press", [2.0, 2.0, 2.0]),
            Location::ByVariant(vec![
                ("base".into(), [1.0, 1.0, 1.0]),
                ("press".into(), [2.0, 2.0, 2.0]),
            ])
        );
    }

    #[test]
    fn the_loaded_aircraft_picks_its_variant() {
        let facts = Facts::read(PROFILE).unwrap();
        assert_eq!(
            facts.variant("bksq-aircraft-baronpropress").as_deref(),
            Some("press")
        );
        assert_eq!(facts.variant("pa24-250/presets/a2a/pa24-250"), None);
    }

    #[test]
    fn meters_are_written_to_the_millimeter_and_names_quoted_only_when_they_need_it() {
        assert_eq!(meters(0.30999999), "0.31");
        assert_eq!(meters(-0.0004), "0");
        assert_eq!(meters(2.0), "2");
        assert_eq!(quoted("Pilot"), "Pilot");
        assert_eq!(quoted("Pilot's seat"), "Pilot's seat");
        assert_eq!(quoted("yes"), "yes");
        assert_eq!(quoted("1st officer"), "1st officer");
        assert_eq!(quoted("null"), "'null'");
        assert_eq!(quoted("Radio: COM1"), "'Radio: COM1'");
    }

    /// A folder of its own under the system's temporary folder, deleted when the test ends.
    struct Scratch(PathBuf);

    impl Drop for Scratch {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn a_seat_written_to_the_profile_is_in_the_formats_layout() {
        let scratch = Scratch(std::env::temp_dir().join(format!(
            "dualinput-profile-author-layout-{}",
            std::process::id()
        )));
        let path = scratch.0.join("aircraft").join("test.yaml");
        std::fs::create_dir_all(path.parent().expect("a folder")).expect("makes folders");
        std::fs::write(&path, PROFILE).expect("writes the profile");
        let file = ProfileFile::open(&path).expect("opens");
        let mut named = seat();
        named.name = "Pilot's seat".into();
        let text = write_seat(&file.read().expect("reads"), &named).expect("edits");
        file.write(&text).expect("writes");
        let written = file.read().expect("reads");
        assert!(
            written.contains("\n\nseats:\n  pilot:\n    name: Pilot's seat\n"),
            "{written}"
        );
        // What `dualinput-profile-builder format --check` asks of each profile.
        assert_eq!(
            profile_language::format(&written).ok().as_deref(),
            Some(written.as_str())
        );
    }
}
