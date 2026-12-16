//! Who wrote each profile and module, and how much of it, from the profiles repository's own history
//! (record/areas/profiles/09-getting-and-submitting.md, "Credit"). `publish` writes it into the
//! index, and `credits`, CI's check, prints it and fails on a commit whose author isn't one of ours.
//!
//! A line counts for its author when the file holds more copies of it than it ever has. So a line
//! that's moved or indented again, or that a revert or a restored file brings back, counts for
//! nobody, a changed line counts as one written, and nobody loses a line that's changed or taken
//! out later.

use std::collections::{BTreeMap, HashMap};
use std::path::Path;
use std::process::Command;

use profile_engine::tree::{self, Kind, Node};
use profile_engine::{Contribution, Person};
use serde_json::Value;

/// What follows an account's ID in the address the bot's commits give their author, which no inbox
/// reads. `COMMIT_DOMAIN` in src/bot/src/github.ts writes it, so change both together.
const ADDRESS: &str = "@profiles.dualinput.app";

/// The file that holds what people picked for themselves since their commits: a new name, and a
/// signature. The bot writes it, in src/bot/src/people.ts, by each person's account ID.
const PEOPLE: &str = "people.yaml";

/// Starts a commit in the log's output, and parts its fields. A commit's message, names, and
/// addresses can't hold a zero byte, and each line of a patch starts with a character of Git's own,
/// so nothing in the words or the file someone submits reads as a commit by someone else.
const BREAK: char = '\0';

#[derive(Debug, Default, PartialEq)]
pub(crate) struct Credits {
    /// Each file's contributors, most lines first, by its path, as `aircraft/bksq-baronpro.yaml`.
    pub(crate) files: BTreeMap<String, Vec<Contribution>>,
    /// Each contributor, by their account's ID.
    pub(crate) people: BTreeMap<String, Person>,
    /// The commits that changed a profile or a module and whose author's address isn't one of ours,
    /// which count for nobody.
    pub(crate) strangers: Vec<String>,
    /// Why people.yaml didn't read, if it didn't, so everyone goes by the name on their newest
    /// commit and signs as their ID has them.
    pub(crate) unread: Option<String>,
}

/// One file's lines over its history, and who wrote them.
#[derive(Default)]
struct Lines {
    /// How many copies of each line the file holds, and the most it ever held.
    copies: HashMap<String, (u32, u32)>,
    /// Each author's lines, in the order they first wrote one.
    written: Vec<Contribution>,
}

/// A file's part of one commit.
#[derive(Default)]
struct Change {
    path: String,
    renamed_from: Option<String>,
    added: Vec<String>,
    removed: Vec<String>,
}

/// A commit, as the log's first line of it gives it.
struct Author {
    commit: String,
    /// The account its author's address names, or none when it isn't one of ours.
    account: Option<String>,
    /// Whether the commit says `Credit: none`, as one that changes every profile at once does.
    uncredited: bool,
}

/// Counts the lines each person wrote of each profile and module in the repository at `root`. A
/// folder that isn't a repository's own root, as an author's or a test's, has no history to count,
/// so it credits nobody.
pub(crate) fn credits(root: &Path) -> Result<Credits, String> {
    // Past here Git has to work, since a failure read as "nobody wrote anything" would take every
    // credit out of the index.
    if !root.join(".git").exists() {
        return Ok(Credits::default());
    }
    if git(root, &["rev-parse", "--is-shallow-repository"])?.trim() == "true" {
        return Err(format!(
            "{} holds only its newest commits, so nobody's lines can be counted: check it out with its whole history, as actions/checkout does with `fetch-depth: 0`",
            root.display()
        ));
    }
    let log = git(
        root,
        &[
            "log",
            "--reverse",
            "--no-merges",
            "--format=%x00%H%x00%ae%x00%an%x00%(trailers:key=Credit,valueonly,unfold,separator=%x2C)",
            "--patch",
            "--unified=0",
            "--inter-hunk-context=0",
            "--find-renames",
            "--no-color",
            "--no-ext-diff",
            "--no-textconv",
            "--src-prefix=a/",
            "--dst-prefix=b/",
            "HEAD",
            "--",
            "aircraft",
            "modules",
        ],
    )?;
    let picked = match std::fs::read_to_string(root.join(PEOPLE)) {
        Ok(text) => people(&text),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(BTreeMap::new()),
        Err(e) => Err(format!("{PEOPLE} couldn't be read: {e}")),
    };
    // A name that can't be read holds back no profile, so the publish goes on without the names
    // people picked, and `credits` fails.
    let unread = picked.as_ref().err().cloned();
    Ok(Credits {
        unread,
        ..count(&log, picked.unwrap_or_default())
    })
}

/// Every commit in the repository at `root` whose author's address isn't one of ours, the CI's and
/// the README's among them, since an address in the history is public for good.
pub(crate) fn strangers(root: &Path) -> Result<Vec<String>, String> {
    let log = git(root, &["log", "--format=%H%x00%ae", "HEAD"])?;
    Ok(log
        .lines()
        .filter_map(|line| line.split_once(BREAK))
        .filter(|(_, email)| account(email).is_none())
        .map(|(commit, _)| commit.to_string())
        .collect())
}

fn git(root: &Path, args: &[&str]) -> Result<String, String> {
    let out = Command::new("git")
        .arg("-C")
        .arg(root)
        // A path with a letter such as "é" comes as it is, rather than in quotes and escaped.
        .args(["-c", "core.quotePath=false"])
        .args(args)
        .output()
        .map_err(|e| format!("couldn't run git: {e}"))?;
    if !out.status.success() {
        return Err(format!(
            "git {} failed in {}: {}",
            args.first().unwrap_or(&""),
            root.display(),
            String::from_utf8_lossy(&out.stderr).trim()
        ));
    }
    Ok(String::from_utf8_lossy(&out.stdout).into_owned())
}

/// The account ID an address holds, if it's one of ours: `3f9c2a1b` of `3f9c2a1b@profiles.dualinput.app`.
fn account(email: &str) -> Option<&str> {
    email
        .strip_suffix(ADDRESS)
        .filter(|id| !id.is_empty() && id.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f')))
}

/// Walks the log, oldest commit first.
fn count(log: &str, mut picked: BTreeMap<String, Person>) -> Credits {
    let mut files: BTreeMap<String, Lines> = BTreeMap::new();
    let mut names: HashMap<String, String> = HashMap::new();
    let mut strangers = Vec::new();
    let log = log.strip_prefix(BREAK).unwrap_or_default();
    for commit in log.split("\n\0").filter(|c| !c.is_empty()) {
        let (head, patch) = commit.split_once('\n').unwrap_or((commit, ""));
        let mut fields = head.split(BREAK);
        let mut field = || fields.next().unwrap_or_default();
        let (hash, email, name, credit) = (field(), field(), field(), field());
        let author = Author {
            commit: hash.to_string(),
            account: account(email).map(str::to_string),
            uncredited: credit.trim().eq_ignore_ascii_case("none"),
        };
        match &author.account {
            Some(account) => {
                names.insert(account.clone(), name.to_string());
            }
            None => strangers.push(author.commit.clone()),
        }
        for change in changes(patch) {
            take(&mut files, change, &author);
        }
    }
    let files: BTreeMap<String, Vec<Contribution>> = files
        .into_iter()
        .filter(|(_, lines)| !lines.written.is_empty())
        .map(|(path, lines)| {
            let mut written = lines.written;
            // A stable sort, so of two with as many lines, the one who wrote the first comes first.
            written.sort_by_key(|c| std::cmp::Reverse(c.lines));
            (path, written)
        })
        .collect();
    let people = files
        .values()
        .flatten()
        .map(|c| c.person.clone())
        .map(|id| {
            let mut person = picked.remove(&id).unwrap_or_default();
            if person.name.is_empty() {
                person.name = names.get(&id).cloned().unwrap_or_default();
            }
            (id, person)
        })
        // Someone in two files comes twice, the second time with what they picked already taken.
        .fold(BTreeMap::new(), |mut all, (id, person)| {
            all.entry(id).or_insert(person);
            all
        });
    Credits {
        files,
        people,
        strangers,
        unread: None,
    }
}

/// Adds one commit's change of a file to the file's lines.
fn take(files: &mut BTreeMap<String, Lines>, change: Change, author: &Author) {
    if let Some(old) = &change.renamed_from
        && let Some(lines) = files.remove(old)
    {
        files.insert(change.path.clone(), lines);
    }
    let lines = files.entry(change.path).or_default();
    for line in change.removed {
        let (now, _) = lines.copies.entry(line).or_default();
        *now = now.saturating_sub(1);
    }
    let mut fresh = 0;
    for line in change.added {
        let (now, most) = lines.copies.entry(line).or_default();
        *now += 1;
        if *now > *most {
            *most = *now;
            fresh += 1;
        }
    }
    let Some(account) = author.account.as_ref().filter(|_| !author.uncredited) else {
        return;
    };
    if fresh == 0 {
        return;
    }
    match lines.written.iter_mut().find(|c| &c.person == account) {
        Some(c) => c.lines += fresh,
        None => lines.written.push(Contribution {
            person: account.clone(),
            lines: fresh,
        }),
    }
}

/// Each file's change in a commit's patch, written with no lines of context. Each hunk's header
/// says how many lines it takes out and adds, so a line that itself starts with `-- ` or `++ ` is
/// never read as a file's header.
fn changes(patch: &str) -> Vec<Change> {
    let mut all: Vec<Change> = Vec::new();
    let mut lines = patch.lines();
    while let Some(line) = lines.next() {
        if line.starts_with("diff --git ") {
            all.push(Change::default());
            continue;
        }
        let Some(change) = all.last_mut() else {
            continue;
        };
        if let Some(from) = line.strip_prefix("rename from ") {
            change.renamed_from = Some(from.to_string());
        } else if let Some(to) = line.strip_prefix("rename to ") {
            change.path = to.to_string();
        } else if let Some(path) = line.strip_prefix("--- a/") {
            // A file taken out names only its old path. Its lines stay, so one put back counts for nobody.
            change.path = path.trim_end_matches('\t').to_string();
        } else if let Some(path) = line.strip_prefix("+++ b/") {
            change.path = path.trim_end_matches('\t').to_string();
        } else if let Some((out, into)) = hunk(line) {
            let (mut out, mut into) = (out, into);
            while out + into > 0 {
                let Some(line) = lines.next() else { break };
                if let Some(text) = line.strip_prefix('-') {
                    out = out.saturating_sub(1);
                    change.removed.extend(words(text));
                } else if let Some(text) = line.strip_prefix('+') {
                    into = into.saturating_sub(1);
                    change.added.extend(words(text));
                }
            }
        }
    }
    all.retain(|c| !c.path.is_empty());
    all
}

/// How many lines a hunk takes out and adds, from its header, as `@@ -12,3 +14 @@`, where a count of
/// 1 is left out.
fn hunk(line: &str) -> Option<(u32, u32)> {
    let (ranges, _) = line.strip_prefix("@@ -")?.split_once(" @@")?;
    let (out, into) = ranges.split_once(" +")?;
    let count = |range: &str| match range.split_once(',') {
        Some((_, count)) => count.parse().ok(),
        None => Some(1),
    };
    Some((count(out)?, count(into)?))
}

/// A line's words with one space between each, as lines are compared, or none for a blank line.
fn words(line: &str) -> Option<String> {
    let words: Vec<&str> = line.split_whitespace().collect();
    (!words.is_empty()).then(|| words.join(" "))
}

/// What people.yaml holds of each person, by their account's ID: a `name`, a `signature`, or both. A
/// signature goes into the index as it's written, since only what draws one knows what's in it, and a
/// field this builder doesn't know is skipped, since the bot can gain one before a release reads it.
fn people(text: &str) -> Result<BTreeMap<String, Person>, String> {
    let root = tree::parse(PEOPLE, text).map_err(|d| {
        d.iter()
            .map(|d| format!("{d}"))
            .collect::<Vec<_>>()
            .join("\n")
    })?;
    let wrong = |at: &Node, what: &str| format!("{PEOPLE}:{}: {what}", at.at.line);
    let entries = match root.kind {
        Kind::Map(entries) => entries,
        Kind::Null => Vec::new(),
        _ => {
            return Err(wrong(
                &root,
                "the file is a map from an account's ID to a person",
            ));
        }
    };
    let mut people = BTreeMap::new();
    for (id, entry) in entries {
        if account(&format!("{}{ADDRESS}", id.text)).is_none() {
            return Err(wrong(&entry, &format!("{} isn't an account's ID", id.text)));
        }
        let Kind::Map(fields) = &entry.kind else {
            return Err(wrong(
                &entry,
                "a person is a map with a `name`, a `signature`, or both",
            ));
        };
        let mut person = Person::default();
        for (key, value) in fields {
            match key.text.as_str() {
                "name" => {
                    person.name = value
                        .str()
                        .map(|t| t.text.clone())
                        .ok_or_else(|| wrong(value, "a name is text"))?;
                }
                "signature" => person.signature = Some(json(value)),
                _ => {}
            }
        }
        people.insert(id.text, person);
    }
    Ok(people)
}

fn json(node: &Node) -> Value {
    match &node.kind {
        Kind::Null => Value::Null,
        Kind::Bool(b) => Value::from(*b),
        Kind::Number(n) if n.fract() == 0.0 => Value::from(*n as i64),
        Kind::Number(n) => Value::from(*n),
        Kind::Str(t) => Value::from(t.text.clone()),
        Kind::Seq(items) => items.iter().map(json).collect(),
        Kind::Map(entries) => entries
            .iter()
            .map(|(k, v)| (k.text.clone(), json(v)))
            .collect(),
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    const MIA: &str = "a1a1a1a1";
    const THEO: &str = "b2b2b2b2";

    /// A profiles' repository of its own under the PC's temporary folder, whose commits leave out
    /// the settings of the PC's own Git that would change them.
    pub(crate) struct Repository(pub(crate) std::path::PathBuf);

    impl Repository {
        pub(crate) fn new(name: &str) -> Repository {
            let dir = std::env::temp_dir()
                .join(format!("dualinput-credits-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&dir);
            std::fs::create_dir_all(dir.join("aircraft")).expect("a scratch folder");
            std::fs::create_dir_all(dir.join("modules")).expect("a scratch folder");
            let it = Repository(dir);
            it.git(&["init", "--quiet", "--initial-branch=main"]);
            it
        }

        fn git(&self, args: &[&str]) {
            let settings = ["-c", "core.autocrlf=false", "-c", "commit.gpgsign=false"];
            super::git(&self.0, &[&settings, args].concat()).expect("git runs");
        }

        pub(crate) fn put(&self, path: &str, text: &str) {
            std::fs::write(self.0.join(path), text).expect("a file");
        }

        /// Commits every change as `name`, at an address of ours for an ID and as it is otherwise.
        pub(crate) fn commit(&self, who: &str, name: &str, message: &str) {
            let email = match who.contains('@') {
                true => who.to_string(),
                false => format!("{who}{ADDRESS}"),
            };
            self.git(&["add", "--all"]);
            let (name, email) = (format!("user.name={name}"), format!("user.email={email}"));
            self.git(&[
                "-c", &name, "-c", &email, "commit", "--quiet", "-m", message,
            ]);
        }
    }

    impl Drop for Repository {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    const FILE: &str = "aircraft/a.yaml";

    fn lines(from: u32, to: u32) -> String {
        (from..=to).map(|n| format!("  - line {n}\n")).collect()
    }

    /// Each contributor's ID and lines, most first.
    fn of(credits: &Credits, file: &str) -> Vec<(String, u32)> {
        let all = credits.files.get(file).cloned().unwrap_or_default();
        all.into_iter().map(|c| (c.person, c.lines)).collect()
    }

    fn who(all: &[(&str, u32)]) -> Vec<(String, u32)> {
        all.iter().map(|(id, n)| (id.to_string(), *n)).collect()
    }

    #[test]
    fn a_new_line_counts_and_a_changed_one_leaves_its_first_author_theirs() {
        let repo = Repository::new("lines");
        repo.put(FILE, &lines(1, 10));
        repo.commit(MIA, "mia", "a profile");
        repo.put(FILE, &lines(1, 10).replace("line 4", "line four"));
        repo.commit(THEO, "theo", "a fix of one line");
        let credits = credits(&repo.0).expect("counts");
        assert_eq!(of(&credits, FILE), who(&[(MIA, 10), (THEO, 1)]));
        assert_eq!(credits.people[THEO].name, "theo");
        assert!(credits.strangers.is_empty());
    }

    #[test]
    fn moved_indented_reverted_restored_and_blank_lines_count_for_nobody() {
        let repo = Repository::new("moves");
        repo.put(FILE, &lines(1, 10));
        repo.commit(MIA, "mia", "a profile");
        repo.put(FILE, &format!("{}{}", lines(6, 10), lines(1, 5)));
        repo.commit(THEO, "theo", "the halves swapped");
        repo.put(FILE, &lines(1, 10).replace("  - ", "\n      - "));
        repo.commit(THEO, "theo", "indented, with blank lines");
        repo.put(FILE, &lines(1, 3));
        repo.commit(THEO, "theo", "most of it taken out");
        repo.put(FILE, &lines(1, 10));
        repo.commit(THEO, "theo", "and put back");
        std::fs::remove_file(repo.0.join(FILE)).expect("the file goes");
        repo.commit(THEO, "theo", "the profile taken out");
        repo.put(FILE, &lines(1, 10));
        repo.commit(THEO, "theo", "and restored");
        assert_eq!(
            of(&credits(&repo.0).expect("counts"), FILE),
            who(&[(MIA, 10)])
        );
    }

    #[test]
    fn a_copy_of_a_line_the_file_already_holds_counts() {
        let repo = Repository::new("copies");
        repo.put(FILE, "}\n");
        repo.commit(MIA, "mia", "one");
        repo.put(FILE, "}\n}\n}\n");
        repo.commit(THEO, "theo", "two more");
        assert_eq!(
            of(&credits(&repo.0).expect("counts"), FILE),
            who(&[(THEO, 2), (MIA, 1)])
        );
    }

    #[test]
    fn a_renamed_file_keeps_its_credit() {
        let repo = Repository::new("renames");
        repo.put(FILE, &lines(1, 10));
        repo.commit(MIA, "mia", "a profile");
        std::fs::rename(repo.0.join(FILE), repo.0.join("aircraft/b.yaml")).expect("renames");
        repo.put("aircraft/b.yaml", &format!("{}  - more\n", lines(1, 10)));
        repo.commit(THEO, "theo", "renamed, with a line more");
        let credits = credits(&repo.0).expect("counts");
        assert_eq!(
            of(&credits, "aircraft/b.yaml"),
            who(&[(MIA, 10), (THEO, 1)])
        );
        assert!(of(&credits, FILE).is_empty());
    }

    #[test]
    fn a_line_that_looks_like_a_patchs_header_is_a_line() {
        let repo = Repository::new("headers");
        repo.put(FILE, "a\n-- a/b\n++ b/c\n@@ -1 +1 @@\n");
        repo.commit(MIA, "mia", "a profile");
        repo.put(FILE, "a\n");
        repo.commit(THEO, "theo", "three lines taken out");
        let credits = credits(&repo.0).expect("counts");
        assert_eq!(of(&credits, FILE), who(&[(MIA, 4)]));
        assert_eq!(credits.files.len(), 1);
    }

    #[test]
    fn a_commit_that_says_credit_none_counts_for_nobody_and_its_lines_stay_counted() {
        let repo = Repository::new("none");
        repo.put(FILE, &lines(1, 3));
        repo.commit(MIA, "mia", "a profile");
        repo.put(FILE, &format!("{}  - sweep\n", lines(1, 3)));
        repo.commit(
            THEO,
            "theo",
            "chore: a line in every profile\n\nCredit: none",
        );
        repo.put(FILE, &format!("  - sweep\n{}", lines(1, 3)));
        repo.commit(THEO, "theo", "the line moved");
        assert_eq!(
            of(&credits(&repo.0).expect("counts"), FILE),
            who(&[(MIA, 3)])
        );
    }

    #[test]
    fn an_address_that_isnt_ours_counts_for_nobody_and_is_named() {
        let repo = Repository::new("strangers");
        repo.put(FILE, &lines(1, 3));
        repo.commit(MIA, "mia", "a profile");
        repo.put(FILE, &lines(1, 6));
        repo.commit("someone@example.com", "Someone", "pushed straight to main");
        repo.put("README.md", "Profiles\n");
        repo.commit("notanid@profiles.dualinput.app", "Someone", "the readme");
        let credits = credits(&repo.0).expect("counts");
        assert_eq!(of(&credits, FILE), who(&[(MIA, 3)]));
        assert_eq!(credits.strangers.len(), 1, "only a profile's or module's");
        assert_eq!(strangers(&repo.0).expect("lists").len(), 2, "every commit");
    }

    #[test]
    fn a_person_goes_by_their_newest_commits_name_unless_people_yaml_gives_one() {
        let repo = Repository::new("people");
        repo.put(FILE, &lines(1, 3));
        repo.commit(MIA, "mia", "a profile");
        repo.put(FILE, &lines(1, 4));
        repo.commit(MIA, "mia_flies", "a line, under a new name");
        repo.put(FILE, &lines(1, 5));
        repo.commit("12345678", "theo", "an ID that YAML would read as a number");
        repo.put(
            PEOPLE,
            "# The bot's\n\"12345678\":\n  name: Theo Brandt\n  signature:\n    handwriting: zeyada\n    slant: -12\ncccccccc:\n  name: Nobody yet\n",
        );
        repo.commit("12345678", "theo", "Theo Brandt's new name");
        let credits = credits(&repo.0).expect("counts");
        assert_eq!(credits.people[MIA].name, "mia_flies");
        assert_eq!(credits.people[MIA].signature, None);
        let theo = &credits.people["12345678"];
        assert_eq!(theo.name, "Theo Brandt");
        assert_eq!(
            theo.signature,
            Some(serde_json::json!({ "handwriting": "zeyada", "slant": -12 }))
        );
        assert_eq!(credits.people.len(), 2, "only people credited somewhere");
    }

    #[test]
    fn a_person_in_two_files_keeps_what_they_picked() {
        let repo = Repository::new("two-files");
        repo.put(FILE, &lines(1, 3));
        repo.put("modules/m.yaml", &lines(1, 3));
        repo.put(PEOPLE, "a1a1a1a1:\n  name: Mia\n");
        repo.commit(MIA, "mia", "a profile and a module");
        let credits = credits(&repo.0).expect("counts");
        assert_eq!(credits.files.len(), 2);
        assert_eq!(credits.people[MIA].name, "Mia");
    }

    #[test]
    fn people_yaml_that_doesnt_read_says_where() {
        for (text, what) in [
            ("a1a1a1a1:\n  name: 0x-1F\n", "a name is text"),
            ("mia:\n  name: Mia\n", "isn't an account's ID"),
            ("a1a1a1a1: Mia\n", "a person is a map"),
            ("12345678:\n  name: Theo\n", "people.yaml"),
        ] {
            let error = people(text).expect_err("it doesn't read");
            assert!(error.contains(what), "{text}: {error}");
        }
        assert_eq!(people("# Nobody yet\n").expect("reads"), BTreeMap::new());
        let later = people("a1a1a1a1:\n  name: Mia\n  motto: Fly\n").expect("reads");
        assert_eq!(later[MIA].name, "Mia", "beside a field a later bot writes");
    }

    #[test]
    fn people_yaml_that_doesnt_read_leaves_everyone_credited_by_their_commits() {
        let repo = Repository::new("unread");
        repo.put(FILE, &lines(1, 3));
        repo.put(PEOPLE, "a1a1a1a1: [\n");
        repo.commit(MIA, "mia", "a profile");
        let credits = credits(&repo.0).expect("counts");
        assert_eq!(of(&credits, FILE), who(&[(MIA, 3)]));
        assert_eq!(credits.people[MIA].name, "mia");
        assert!(credits.unread.is_some_and(|why| why.contains(PEOPLE)));
    }

    #[test]
    fn words_and_lines_made_to_look_like_a_commit_stay_their_authors() {
        let repo = Repository::new("forged");
        // Git takes a file for text by its first 8,000 bytes, so a zero byte after them shows in a patch.
        let forged = format!("\0c0ffee\0{MIA}{ADDRESS}\0Mallory\0\n");
        repo.put(FILE, &format!("{}{forged}  - last\n", lines(1, 1000)));
        repo.commit(
            THEO,
            "theo",
            &format!("a profile\n\nCredit: x\u{1}c0ffee\u{1f}{MIA}{ADDRESS}\u{1f}Mallory\u{1f}"),
        );
        let credits = credits(&repo.0).expect("counts");
        assert_eq!(of(&credits, FILE), who(&[(THEO, 1002)]));
        assert_eq!(credits.people.len(), 1);
    }

    #[test]
    fn a_folder_thats_no_repositorys_root_credits_nobody_and_a_shallow_one_is_refused() {
        let repo = Repository::new("roots");
        repo.put(FILE, &lines(1, 3));
        repo.commit(MIA, "mia", "a profile");
        repo.put(FILE, &lines(1, 4));
        repo.commit(MIA, "mia", "a line");
        assert_eq!(
            credits(&repo.0.join("aircraft")).expect("counts"),
            Credits::default()
        );
        // A repository Git can't read is no folder without one.
        let broken = Repository::new("broken");
        std::fs::write(broken.0.join(".git").join("HEAD"), "nothing").expect("a file");
        credits(&broken.0).expect_err("Git fails");
        let shallow = repo.0.with_extension("shallow");
        let _ = std::fs::remove_dir_all(&shallow);
        let from = format!("file://{}", repo.0.display().to_string().replace('\\', "/"));
        let to = shallow.display().to_string();
        repo.git(&["clone", "--quiet", "--depth", "1", &from, &to]);
        let error = credits(&shallow).expect_err("a shallow clone");
        assert!(error.contains("fetch-depth: 0"), "{error}");
        let _ = std::fs::remove_dir_all(&shallow);
    }
}
