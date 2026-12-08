-- The browser that started each linking, by the SHA-256 of the secret its cookie holds, so only
-- that browser carries the linking on: someone who learns a linking's ID, which Discord's sign-in
-- carries in its address, can't take the code it ends in.
ALTER TABLE linkings ADD COLUMN browser TEXT;

-- The modules a live profile imports, as a JSON list, as its file on main names them when the bot
-- last drew its summary, which a module's summary lists under "Used by".
ALTER TABLE posts ADD COLUMN imports TEXT NOT NULL DEFAULT '[]';
