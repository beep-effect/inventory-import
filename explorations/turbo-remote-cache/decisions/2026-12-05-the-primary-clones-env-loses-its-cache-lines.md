---
type: Decision
title: "DankStation's primary clone loses the cache lines of its .env once the machine is enrolled"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Remove the three cache lines"
  - "Turn the token into a reference, keep the lines"
  - "Leave the file alone"
recommended: "Remove the three cache lines"
answer: "Remove the three cache lines"
---

Question: DankStation's primary clone holds the cache token as a raw value in its untracked `.env`, against the
rule of references only. Once the machine is enrolled, what happens to those lines?

Answer: the three cache lines are removed: `TURBO_API`, `TURBO_TEAM` and `TURBO_TOKEN`, after `cache probe` passes
from the machine's file. `TURBO_CACHE_API`, which the GitHub stack reads, stays. "I chose; the agent recommended
the same."

Rationale: the token then exists only in 1Password, and the primary clone takes the same path as every worktree,
so a fault in the machine's file is seen there too. Rejected: keeping the lines with a reference, which leaves the
primary clone on a path of its own; leaving the raw value in the file.

Reverse: write the three lines back with the token as an `op://` reference; a checkout's `.env` still wins over
the machine's file.
