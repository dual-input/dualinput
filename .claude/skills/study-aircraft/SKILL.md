---
name: study-aircraft
description: Studies how one MSFS 2024 aircraft is built, from every file of it we can open, and writes the study to the studies folder it's given. Use when the user asks to study or research an aircraft, for example "/study-aircraft <vendor>-<aircraft> <studies folder>", or "/study-aircraft <vendor>-<aircraft> <studies folder> the EFB" to take one part deeper. A study fills a whole context, so start a background subagent per aircraft and have it invoke this skill, rather than running it in your own session.
argument-hint: <aircraft> <studies folder> [focus]
---

Read `.agents/skills/study-aircraft/SKILL.md` and follow it for `$ARGUMENTS` (`<aircraft>` is `$0`, `<studies folder>` is `$1`, and any remaining words are the optional focus).
