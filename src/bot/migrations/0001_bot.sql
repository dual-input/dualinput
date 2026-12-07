-- The submission bot's tables (record/areas/profiles/09-getting-and-submitting.md, "The bot's
-- tables"). Times are ms since 1970, and IDs of ours are random hex.

-- Each person, by an ID of ours that holds their linked Discord account and their display name,
-- so a rename changes one field and a move to another Discord account keeps their contributions.
-- `name_key` is the name as names are compared, in NFKC and lowercase, so a name is held once.
CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  discord TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE,
  blocked INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL
) STRICT;

-- Each token an extension holds, by its SHA-256 in hex, so the table holds no token itself. An
-- account has one for each PC it linked on, so linking a second PC leaves the first signed in.
CREATE TABLE tokens (
  hash TEXT PRIMARY KEY,
  account TEXT NOT NULL,
  created INTEGER NOT NULL
) STRICT;

-- A linking under way, from the extension opening Discord's sign-in to its token, keyed by the
-- state the sign-in carries there and back. Once Discord returns it holds the Discord account,
-- and once there's an account to link, the SHA-256 of the one-time code the browser hands VS Code.
CREATE TABLE linkings (
  id TEXT PRIMARY KEY,
  created INTEGER NOT NULL,
  discord TEXT,
  username TEXT,
  account TEXT,
  code TEXT UNIQUE
) STRICT;

-- Each profile's and module's post, by its file's path in the profiles' repository, as
-- `aircraft/asobo-c172sp.yaml`: the post, whose first message, the profile's card, shares its ID;
-- its followers' role; the members who held that role when the bot last gave it, as a JSON list;
-- when a change to it last went live; and whether it ended, with nothing of it live and nothing
-- waiting, which the daily check leaves closed.
CREATE TABLE posts (
  file TEXT PRIMARY KEY,
  thread TEXT NOT NULL UNIQUE,
  role TEXT,
  followers TEXT NOT NULL DEFAULT '[]',
  changed INTEGER,
  ended INTEGER NOT NULL DEFAULT 0
) STRICT;

-- Each submission: its file; its submitter's account; where it stands, as its card shows it, and
-- where its checks stand; its submitter's words; the hash of the version it started from, none for
-- a new file; its branch, pull request, newest commit, the commit its merge made on main, and its
-- card; its version, counted from 1, so an
-- approval holds for the version it was given; who approved, withdrew, or closed it, by their
-- Discord account, since a reviewer needn't have linked one, and why; and
-- what its newest version's file says: its name and a profile's maker, the paths its variants
-- cover, and the modules it imports, as JSON lists.
CREATE TABLE submissions (
  id TEXT PRIMARY KEY,
  file TEXT NOT NULL,
  name TEXT NOT NULL,
  maker TEXT,
  submitter TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('waiting', 'stale', 'approved', 'unpublished', 'live', 'withdrawn', 'closed')),
  checks TEXT NOT NULL CHECK (checks IN ('running', 'passed', 'failed')),
  description TEXT NOT NULL,
  base TEXT,
  adds INTEGER NOT NULL,
  branch TEXT NOT NULL,
  pull INTEGER,
  head TEXT,
  merge TEXT,
  card TEXT,
  version INTEGER NOT NULL,
  approved_version INTEGER,
  by TEXT,
  reason TEXT,
  paths TEXT NOT NULL DEFAULT '[]',
  imports TEXT NOT NULL DEFAULT '[]',
  created INTEGER NOT NULL
) STRICT;

-- A file has at most one submission that hasn't ended, so two inserts at once can't both open one.
CREATE UNIQUE INDEX one_open_submission ON submissions (file) WHERE state IN ('waiting', 'stale', 'approved', 'unpublished');

-- Each merged submission's file and submitter, which say who may approve a change to the file, who
-- submitted it first, and its contributors, most first.
CREATE TABLE contributions (
  submission TEXT PRIMARY KEY,
  file TEXT NOT NULL,
  account TEXT NOT NULL,
  merged INTEGER NOT NULL
) STRICT;

CREATE INDEX contributions_by_file ON contributions (file);
