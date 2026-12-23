@AGENTS.md

## Claude-specific notes

- Don't use the Claude desktop app's `sync_with_base_branch` tool — it makes merge commits.
- When removing a Claude desktop worktree after cleaning its build output (steps 1–3 in `AGENTS.md`), call `archive_session` with `session_id` set to `self` so the Claude app removes the worktree.
