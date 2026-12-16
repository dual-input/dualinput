-- What a person picked for themselves since their commits, which people.yaml in the profiles'
-- repository holds for everyone who's credited there (src/bot/src/people.ts): whether they changed
-- their name with `/profiles name`, and the signature they made, as JSON.
ALTER TABLE accounts ADD COLUMN renamed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE accounts ADD COLUMN signature TEXT;

-- Each link `/profiles signature` answered with, by its secret's SHA-256 in hex, so the table holds
-- no link that works, and the account whose signature it changes.
CREATE TABLE signings (
  hash TEXT PRIMARY KEY,
  account TEXT NOT NULL,
  created INTEGER NOT NULL
) STRICT;
