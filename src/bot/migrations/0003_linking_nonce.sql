-- The SHA-256 of the nonce the extension made as it started each linking, which it sends again
-- with the code, so only the extension that started a linking can trade its code: a `vscode://`
-- link someone else made, carrying a code for their own account, links no other author to it.
ALTER TABLE linkings ADD COLUMN nonce TEXT;
