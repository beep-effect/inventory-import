---
type: Decision
title: "A machine is enrolled once, and every worktree on it uses the cache"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Once per machine, read by the CLI"
  - "Per worktree, written by a command"
  - "Copied from the primary clone at install"
recommended: "Once per machine, read by the CLI"
answer: "Once per machine, read by the CLI"
---

Question: the cache's settings live in a checkout's untracked `.env`, and a linked worktree has none, so every
agent worktree uses only the local cache. Where do a machine's cache settings live so every worktree gets them?

Answer: once per machine, read by the CLI. `bun run beep cache enroll` writes one file under `~/.config/beep/`
holding the Worker's address, the team and the token's `op://` reference. Every checkout and worktree on the
machine, existing and new, reads and writes the cache with no further step. A checkout's own `.env` still wins.
"I chose; the agent recommended the same."

Rationale: a new worktree needs nothing, so nothing can be forgotten, and the worktrees that exist today (227
on DankStation, 24 on tbk-worker; the dialog said about 40 on DankStation, a miscount) are covered without a sweep. Rejected: a command that writes each worktree's
`.env`, as beep-effect's `cache remote-reads` does, because every worktree is a step; copying the lines from the
primary clone at install, because a T3 worktree does not know which clone is primary on every machine and
DankStation's `.env` holds the token as a raw value.

Reverse: delete the machine's file; its checkouts fall back to their own `.env`, as before.
