---
type: Decision
title: "The turbo-remote-cache brief matches"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "It matches; seed the goal"
  - "It matches, but keep bare turbo covered too"
  - "Not yet"
recommended: "It matches; seed the goal"
answer: "It matches; seed the goal"
---

Question: does the [brief](../BRIEF.md) match what I want built: one `beep cache enroll` per machine, a runner
that decides each run's cache in one rule, a write token per machine, and `cache status` and `cache probe`?

Answer: it matches; seed the goal. "I chose; the agent recommended the same." The packet graduates to the goal
[turbo-remote-cache](../../../goals/turbo-remote-cache/SPEC.md).

Rationale: the first goal has a proof a person can read from a fresh worktree on each machine and from a pull
request's log. Rejected: a wrapper that gives a bare `bunx turbo` the machine's cache, which stays a no-go of the
brief, since the repository's commands are how turbo is started; another round on the brief.

Reverse: a new decision reopens the brief, and the goal's SPEC follows it.
