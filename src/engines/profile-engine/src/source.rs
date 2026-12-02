//! A profile and its modules, read through whoever runs the engine, since the engine reads no
//! file itself: the builder hands it files on disk, and the IDE its open editors.

use crate::check::either;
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
        for (name, at, _) in imports {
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

/// The modules a file imports, each with its place and the variants its `only` names, in the
/// order it lists them: a name, or a list item written as a key, as `- gns-430:` with `only:`
/// below it. The checker reports an `import` of the wrong shape.
fn imports(root: &Node) -> Vec<(String, Place, Vec<String>)> {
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
                let only = match &fields.kind {
                    Kind::Map(f) => f
                        .iter()
                        .find(|(k, _)| k.text == "only")
                        .map(|(_, v)| texts(v))
                        .unwrap_or_default(),
                    _ => Vec::new(),
                };
                Some((key.text.trim().to_string(), key.at.clone(), only))
            }
            _ => n
                .str()
                .map(|t| (t.text.trim().to_string(), n.at.clone(), Vec::new())),
        })
        .collect()
}

/// The variants each of a source's files applies to, or none for every variant, in its files'
/// order. A profile applies to every variant; a module the profile imports, to its import's
/// `only`; and a module a module imports, to that module's own, since a module has no variants.
/// A module that two imports reach applies to the variants of both, so a module the profile
/// imports for one variant, and that a module imported for every variant also imports, applies
/// to every variant.
pub(crate) fn scopes(source: &Source) -> Vec<Vec<String>> {
    let files = &source.files;
    let mut scopes: Vec<Option<Vec<String>>> = vec![None; files.len()];
    if let Some(first) = scopes.first_mut() {
        *first = Some(Vec::new());
    }
    // Each pass can only widen a scope, toward every variant, so the passes end.
    let mut changed = true;
    while changed {
        changed = false;
        for (i, file) in files.iter().enumerate() {
            let Some(from) = scopes[i].clone() else {
                continue;
            };
            for (name, _, only) in imports(&file.root) {
                let Some(j) =
                    module_file(&name).and_then(|m| files.iter().position(|f| f.path == m))
                else {
                    continue;
                };
                // A module's import can't take `only`, which the checker refuses, so it brings
                // its module wherever the module itself applies.
                let via = if i == 0 && !source.module {
                    only
                } else {
                    from.clone()
                };
                let next = match &scopes[j] {
                    Some(had) => either(had, &via),
                    None => via,
                };
                if scopes[j].as_ref() != Some(&next) {
                    scopes[j] = Some(next);
                    changed = true;
                }
            }
        }
    }
    scopes.into_iter().map(Option::unwrap_or_default).collect()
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
