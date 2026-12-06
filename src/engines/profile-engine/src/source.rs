//! A profile and its modules, read through whoever runs the engine, since the engine reads no
//! file itself: the builder hands it files on disk, and the IDE its open editors.

use crate::report::{Diagnostic, Place, Report};
use crate::tree::{self, Kind, Node};
use crate::units::{edits, most_edits};

/// Hands the engine a file's bytes by its path from `profiles/`, as `modules/gns-430.yaml`.
pub trait Files {
    fn read(&self, path: &str) -> Option<Vec<u8>>;

    /// Each module's import, as `gns-430` or `garmin/gns-430`, so a missing module's error can
    /// name the one its import meant; none where the caller can't list its files.
    fn modules(&self) -> Vec<String> {
        Vec::new()
    }
}

/// A profile and every module it imports, parsed: the profile first, then each module once,
/// in the order it's first imported, which is the order a bundle holds their entries in.
pub struct Source {
    pub(crate) files: Vec<SourceFile>,
    /// Whether the first file is a module read on its own, which `module_source` gives, and
    /// `partial_source` with `module`.
    pub(crate) module: bool,
}

pub(crate) struct SourceFile {
    pub(crate) path: String,
    pub(crate) root: Node,
}

impl Source {
    /// Each file's path, the profile's first.
    pub fn paths(&self) -> Vec<&str> {
        self.files.iter().map(|f| f.path.as_str()).collect()
    }
}

/// Reads and parses a profile and its modules. A file that's missing or doesn't parse, and an
/// import cycle, fail it, since the checks need every file's tree.
pub fn source(files: &impl Files, path: &str) -> Result<Source, Report> {
    whole(partial_source(files, path, false))
}

/// Reads and parses a module and the modules it imports, for an editor to check a module that no
/// profile imports: the checker holds it to a module's rules, and its program has one file, which
/// declares its own entries alone (record/areas/profiles/03-the-extension.md, "Checks").
pub fn module_source(files: &impl Files, path: &str) -> Result<Source, Report> {
    whole(partial_source(files, path, true))
}

/// Reads and parses a profile, or with `module` a module, and every module it imports that reads,
/// with the errors of those that don't, so an editor checks the rest of a profile while one of
/// its imports is misspelled or half typed; none where the file itself doesn't read. A build
/// takes `source`, which fails on any of these errors.
pub fn partial_source(files: &impl Files, path: &str, module: bool) -> (Option<Source>, Report) {
    let mut loader = Loader {
        files,
        loaded: Vec::new(),
        stack: Vec::new(),
        report: Report::default(),
    };
    loader.load(path, None);
    loader.report.sort();
    let found = loader
        .loaded
        .first()
        .is_some_and(|f| f.path == path)
        .then_some(Source {
            files: loader.loaded,
            module,
        });
    (found, loader.report)
}

fn whole((found, report): (Option<Source>, Report)) -> Result<Source, Report> {
    match found {
        Some(source) if !report.has_errors() => Ok(source),
        _ => Err(report),
    }
}

struct Loader<'a, F: Files> {
    files: &'a F,
    loaded: Vec<SourceFile>,
    stack: Vec<String>,
    report: Report,
}

impl<F: Files> Loader<'_, F> {
    /// Loads the file at `path`, and the modules it imports. `import` is the import that names
    /// it, with the import's place, for a module.
    fn load(&mut self, path: &str, import: Option<(&str, &Place)>) {
        let Some(bytes) = self.files.read(path) else {
            let error = match import {
                Some((name, at)) => Diagnostic::error(at.clone(), "module-missing", {
                    let missing =
                        format!("There's no module `{name}`, since profiles/{path} doesn't exist");
                    // A module that imports this one, on the way here, would make a cycle.
                    let modules: Vec<String> = self
                        .files
                        .modules()
                        .into_iter()
                        .filter(|m| module_file(m).is_none_or(|f| !self.stack.contains(&f)))
                        .collect();
                    match nearest_module(name, &modules) {
                        Some(near) => format!("{missing}. The nearest is `{near}`"),
                        None => missing,
                    }
                }),
                None => Diagnostic::error(
                    Place::new(path, 1, 1),
                    "module-missing",
                    format!("{path} doesn't exist"),
                ),
            };
            self.report.push(error);
            return;
        };
        let Ok(text) = String::from_utf8(bytes) else {
            let at = import.map_or_else(|| Place::new(path, 1, 1), |(_, at)| at.clone());
            self.report.push(Diagnostic::error(
                at,
                "module-missing",
                format!("{path} isn't UTF-8 text"),
            ));
            return;
        };
        let root = match tree::parse(path, &text) {
            Ok(root) => root,
            Err(errors) => {
                for e in errors {
                    self.report.push(e);
                }
                return;
            }
        };
        let imports = imports(&root);
        self.loaded.push(SourceFile {
            path: path.to_string(),
            root,
        });
        self.stack.push(path.to_string());
        for Import {
            module: name, at, ..
        } in imports
        {
            let Some(module) = module_file(&name) else {
                self.report.push(Diagnostic::error(
                    at,
                    "module-missing",
                    format!(
                        "`{name}` is a module's path from profiles/modules/ without .yaml, as `gns-430` or `garmin/gns-430`"
                    ),
                ));
                continue;
            };
            if self.stack.contains(&module) {
                self.report.push(Diagnostic::error(
                    at,
                    "import-cycle",
                    format!(
                        "Importing `{name}` here makes a cycle: {} imports it again",
                        self.stack.join(", then ")
                    ),
                ));
                continue;
            }
            if self.loaded.iter().any(|f| f.path == module) {
                continue;
            }
            self.load(&module, Some((&name, &at)));
        }
        self.stack.pop();
    }
}

/// The modules a file imports, each with its place, its `variants`, and its `exclude` as written,
/// in the order it lists them: a name, or a list item written as a key, as `- gns-430:` with
/// `variants:` below it. The checker reports an `import` of the wrong shape.
fn imports(root: &Node) -> Vec<Import> {
    let Kind::Map(entries) = &root.kind else {
        return Vec::new();
    };
    let Some((_, node)) = entries.iter().find(|(k, _)| k.text == "import") else {
        return Vec::new();
    };
    let items: Vec<&Node> = match &node.kind {
        Kind::Seq(items) => items.iter().collect(),
        Kind::Map(_) => Vec::new(),
        _ => vec![node],
    };
    let texts = |n: &Node| -> Vec<String> {
        let items: Vec<&Node> = match &n.kind {
            Kind::Seq(items) => items.iter().collect(),
            _ => vec![n],
        };
        items
            .into_iter()
            .filter_map(|i| i.str().map(|t| t.text.clone()))
            .collect()
    };
    items
        .into_iter()
        .filter_map(|n| match &n.kind {
            Kind::Map(keyed) => {
                let [(key, fields)] = keyed.as_slice() else {
                    return None;
                };
                let field = |name: &str| match &fields.kind {
                    Kind::Map(f) => f
                        .iter()
                        .find(|(k, _)| k.text == name)
                        .map(|(_, v)| texts(v))
                        .unwrap_or_default(),
                    _ => Vec::new(),
                };
                Some(Import {
                    module: key.text.trim().to_string(),
                    at: key.at.clone(),
                    variants: field("variants"),
                    exclude: field("exclude"),
                })
            }
            _ => n.str().map(|t| Import {
                module: t.text.trim().to_string(),
                at: n.at.clone(),
                variants: Vec::new(),
                exclude: Vec::new(),
            }),
        })
        .collect()
}

/// What brings a file into a profile, which decides the variants it applies to: a module applies
/// wherever any of the profile's imports that bring it does, each by its `variants` as written.
#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct Brought {
    /// Whether it applies to every variant whatever its imports say: the profile itself, a module
    /// read on its own, and a module that one of those brings through a module's import.
    pub(crate) every: bool,
    /// Each of the profile's imports that brings it, itself or through a module it imports.
    pub(crate) imports: Vec<Import>,
}

/// One of the profile's imports.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Import {
    /// The module it names, as written.
    pub(crate) module: String,
    pub(crate) at: Place,
    /// Its `variants` as written, or none for every variant.
    pub(crate) variants: Vec<String>,
    /// The keys of the entries it leaves out, as written, which reach the entries of the modules
    /// its module imports too, as `variants` does.
    pub(crate) exclude: Vec<String>,
}

impl Brought {
    /// What brings the entry `key` of a file that `self` brings: the imports that don't exclude
    /// it, or none where every import excludes it. `kept` in
    /// src/engines/profile-language/src/navigate.rs follows the same rule for an editor's Rename,
    /// so change both together.
    pub(crate) fn keeping(&self, key: &str) -> Option<Brought> {
        if self.every {
            return Some(self.clone());
        }
        let imports: Vec<Import> = self
            .imports
            .iter()
            .filter(|i| !i.exclude.iter().any(|k| k == key))
            .cloned()
            .collect();
        (!imports.is_empty() || self.imports.is_empty()).then_some(Brought {
            every: false,
            imports,
        })
    }

    /// What brings a file that both `self` and `other` bring.
    fn join(&self, other: &Brought) -> Brought {
        let mut imports = self.imports.clone();
        imports.extend(
            other
                .imports
                .iter()
                .filter(|i| !self.imports.iter().any(|h| h.at == i.at))
                .cloned(),
        );
        Brought {
            every: self.every || other.every,
            imports,
        }
    }
}

/// What brings each of a source's files, in its files' order. A module the profile imports comes
/// through that import, and a module a module imports through whatever brings that module, since
/// a module's import has no `variants` or `exclude`. A module that two imports reach comes through
/// both, so it applies to the variants of both, and keeps an entry one of them excludes wherever
/// the other applies.
pub(crate) fn brought(source: &Source) -> Vec<Brought> {
    let files = &source.files;
    let mut brought: Vec<Option<Brought>> = vec![None; files.len()];
    if let Some(first) = brought.first_mut() {
        *first = Some(Brought {
            every: true,
            imports: Vec::new(),
        });
    }
    // Each pass can only add to what brings a file, from a finite set, so the passes end.
    let mut changed = true;
    while changed {
        changed = false;
        for (i, file) in files.iter().enumerate() {
            let Some(from) = brought[i].clone() else {
                continue;
            };
            for import in imports(&file.root) {
                let Some(j) = module_file(&import.module)
                    .and_then(|m| files.iter().position(|f| f.path == m))
                else {
                    continue;
                };
                let via = if i == 0 && !source.module {
                    Brought {
                        every: false,
                        imports: vec![import],
                    }
                } else {
                    from.clone()
                };
                let next = match &brought[j] {
                    Some(had) => had.join(&via),
                    None => via,
                };
                if brought[j].as_ref() != Some(&next) {
                    brought[j] = Some(next);
                    changed = true;
                }
            }
        }
    }
    brought.into_iter().map(Option::unwrap_or_default).collect()
}

/// A module's file from its import, its path from `profiles/modules/` without `.yaml`, as
/// `modules/gns-430.yaml` from `gns-430`, or `modules/garmin/gns-430.yaml` from
/// `garmin/gns-430`; none for an import that would leave `profiles/modules/`.
pub fn module_file(name: &str) -> Option<String> {
    let inside = !name.is_empty()
        && !name.starts_with('/')
        && !name.contains('\\')
        && !name.contains(':')
        && name
            .split('/')
            .all(|part| !part.is_empty() && part != "." && part != "..");
    inside.then(|| format!("modules/{name}.yaml"))
}

/// The import that names a module's file, by its path from `profiles/`, as `gns-430` for
/// `modules/gns-430.yaml`; none for a file outside `profiles/modules/`. `module_file` gives the
/// file back.
pub fn module_import(file: &str) -> Option<&str> {
    file.strip_prefix("modules/")?.strip_suffix(".yaml")
}

/// The module among `modules` that an import of a missing one most likely meant: the path after
/// `modules/` in an import written with it, as `radio` for `modules/radio` though
/// `archive/radio` is a module too; else, of the modules with the same file's name in another
/// folder, the one spelled closest to it; else one a letter or two off it, as a unit's spelling is
/// held (`units::most_edits`).
pub fn nearest_module<'m>(name: &str, modules: &'m [String]) -> Option<&'m str> {
    let wanted = name.trim().to_lowercase();
    let lower: Vec<String> = modules.iter().map(|m| m.to_lowercase()).collect();
    if let Some(rest) = wanted.strip_prefix("modules/")
        && let Some(at) = lower.iter().position(|m| m == rest)
    {
        return Some(&modules[at]);
    }
    let last = |m: &str| m.rsplit('/').next().unwrap_or(m).to_string();
    let closest = |keep: &dyn Fn(usize, usize) -> bool| {
        (0..modules.len())
            .map(|at| (edits(&wanted, &lower[at]), at))
            .filter(|&(d, at)| keep(d, at))
            .min_by_key(|&(d, _)| d)
            .map(|(_, at)| modules[at].as_str())
    };
    closest(&|_, at| last(&lower[at]) == last(&wanted))
        .or_else(|| closest(&|d, _| d <= most_edits(&wanted)))
}
