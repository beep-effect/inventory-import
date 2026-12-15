---
type: Folder Guide
title: Session record
description: What the hook-written session record in docs/session/ holds and how it is made.
tags: [session, evidence]
---

# Session record

What happened while building, written by hooks, not by Benjamin or the agent. Until `bun run session` runs, this folder
holds only this file.

- `TIMELINE.md`: one section per prompt Benjamin typed in the main session, quoted exactly, then what followed,
  minute by minute: his answers in a question dialog (each question's header, the options he chose, his own words),
  skills, delegations with the subagent's own commands indented under them, each check, build and pack with PASS or
  FAIL, each edited file and each commit.
- `SUMMARY.md`: counts (his prompts in the main session, subagents by type, skills, checks run and failed, commits,
  commits made with `--no-verify`, the longest stretch without a check, the first passing pack), each with the event lines it counts.
- `events.jsonl`: the events themselves, one per line, redacted. `[e12]` in the other two files is line 12 here.

How it is made: `.claude/settings.json` runs `scripts/session-log.mjs` on Claude Code hook events for the main agent
and every subagent. It appends one line per event to `.session/events.jsonl`, which is git-ignored. Each line carries
its session's id and the checkout it worked in (`dir`: `.` for this one). A session working in another checkout, such
as a git worktree under `.claude/worktrees/`, writes into that checkout's own `.session/`, never this one, and the
report leaves out of every count any such event an older log still holds, and names it. The counts in `SUMMARY.md`
cover this checkout's sessions only, with one line saying what each session added. `bun run session`
(`scripts/session-report.mjs`) turns that log and `git log` into these files; the same log gives the
same files. Never recorded: other tool output (a dialog's question text and option descriptions too), file
contents, environment variables. Redacted as written, by the hook
and again by the report: any private marker (one of the strings in the file `OUTSIDE_GRADE_PRIVATE_MARKERS` names, written
`[private]`), any path outside the project, this machine's network names, key-shaped strings, email addresses. So the
record never needs an edit by hand, and nobody edits `.session/` or this folder. A subagent's report that the harness
relays to the main agent is the harness's turn, never counted as his prompt. Not recorded either: what the agent said
in reply.
