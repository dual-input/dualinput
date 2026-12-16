//! The notes home shows of the loaded aircraft's profile, before a session
//! (record/areas/interface/decisions.md, "The authors' notes are a handwritten slip on home, before
//! a session"). They come from the bundle a session in the aircraft would pin, since it holds each
//! entry's notes with the variants the entry applies to, and the cache holds every bundle the index
//! gives this core already, so home fetches nothing. An author's own build in the local folder
//! comes first, as it does for a pin, so an author sees their notes as pilots will.

use kernel::{Cx, Job, JobId};
use messages::profiles::{self as wire, AuthorsNotes, Contributor, EntryNotes};
use profile_engine::{NoteBlock, NoteSpan, PilotNotes, Profile, Write};
use session::Session;
use sim_service::SimAwareness;

use crate::Profiles;

#[derive(Default)]
pub(crate) struct Notes {
    /// The bundle they're read from, or being read from, by its hash.
    hash: Option<String>,
    job: Option<JobId>,
    /// The bundle's profile with nothing but what its notes need, once it's read.
    profile: Option<Profile>,
    /// The notes for the aircraft the sim last loaded, by its path.
    shown: Option<(String, PilotNotes)>,
}

impl Notes {
    /// The notes for `aircraft`, as the apps show them, signed by `contributors`.
    pub(crate) fn shown(
        &self,
        aircraft: &str,
        contributors: Vec<Contributor>,
    ) -> Option<AuthorsNotes> {
        let (_, notes) = self.shown.as_ref().filter(|(path, _)| path == aircraft)?;
        Some(AuthorsNotes {
            text: notes.text.iter().map(block).collect(),
            entries: notes
                .entries
                .iter()
                .map(|(name, notes)| EntryNotes {
                    name: name.clone(),
                    notes: notes.iter().map(block).collect(),
                })
                .collect(),
            contributors,
        })
    }
}

/// Brings the notes up to date with the aircraft the sim last loaded and the bundle a session in it
/// would pin. In a session they stay as they were, since home turns into the session's card while
/// it still shows them, and nothing shows them after.
pub(crate) fn follow(me: &mut Profiles, cx: &mut Cx) {
    if cx.read::<Session>().held() {
        return;
    }
    let aircraft = cx
        .read::<SimAwareness>()
        .selected
        .as_ref()
        .map(|a| a.path.clone());
    let hash = aircraft.as_deref().and_then(|a| me.taken(a));
    if hash != me.notes.hash {
        if let Some(job) = me.notes.job.take() {
            cx.cancel_job(job);
        }
        // The bundle before stays until the new one is read, so an author's save changes the notes
        // in place rather than taking them away for a moment. It gives an aircraft it doesn't cover
        // no notes, so the last aircraft's never show for the next.
        me.notes.job = hash
            .as_deref()
            .and_then(|h| me.held_path(h))
            .map(|path| cx.job(Job::read(path).then(noted), read));
        if hash.is_none() {
            me.notes.profile = None;
        }
        me.notes.hash = hash;
    }
    show(me, aircraft);
}

fn show(me: &mut Profiles, aircraft: Option<String>) {
    let notes = &mut me.notes;
    notes.shown = aircraft.and_then(|a| {
        let shown = notes.profile.as_ref()?.pilot_notes(&a)?;
        Some((a, shown))
    });
}

fn read(me: &mut Profiles, job: JobId, result: Result<Vec<u8>, String>, cx: &mut Cx) {
    if me.notes.job != Some(job) {
        return;
    }
    me.notes.job = None;
    let profile = result.and_then(|b| postcard::from_bytes(&b).map_err(|e| e.to_string()));
    me.notes.profile = match profile {
        Ok(profile) => Some(profile),
        Err(why) => {
            tracing::info!(
                why,
                "couldn't read the loaded aircraft's profile for its notes"
            );
            None
        }
    };
    follow(me, cx);
}

/// Runs at the edge on a bundle: its profile with the entries that have notes alone, and their
/// write functions left out, so a large profile's notes cost the loop a few hundred bytes.
fn noted(bytes: Vec<u8>) -> Result<Vec<u8>, String> {
    let mut profile =
        profile_engine::read(&bytes, profile_engine::LEVEL).map_err(|r| r.to_string())?;
    profile.state.retain(|e| e.notes.is_some());
    profile.events.retain(|e| e.notes.is_some());
    let writes = profile.state.iter_mut().map(|e| &mut e.write);
    for write in writes.chain(profile.events.iter_mut().map(|e| &mut e.write)) {
        *write = Write::None;
    }
    profile.features = Default::default();
    postcard::to_stdvec(&profile).map_err(|e| e.to_string())
}

fn block(block: &NoteBlock) -> wire::NoteBlock {
    let items = |items: &[Vec<NoteSpan>]| items.iter().map(|i| spans(i)).collect();
    match block {
        NoteBlock::Paragraph(text) => wire::NoteBlock::Paragraph { text: spans(text) },
        NoteBlock::Bullets(all) => wire::NoteBlock::Bullets { items: items(all) },
        NoteBlock::Numbers { first, items: all } => wire::NoteBlock::Numbers {
            first: *first,
            items: items(all),
        },
    }
}

fn spans(spans: &[NoteSpan]) -> Vec<wire::NoteSpan> {
    spans
        .iter()
        .map(|s| wire::NoteSpan {
            text: s.text.clone(),
            bold: s.bold,
            underline: s.underline,
        })
        .collect()
}
