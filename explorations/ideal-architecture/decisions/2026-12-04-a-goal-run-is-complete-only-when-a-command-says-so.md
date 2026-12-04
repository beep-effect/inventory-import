---
type: Decision
title: "A goal run is complete only when a command says its packet is"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "A command is the only evidence"
  - "Command plus a Stop hook"
  - "Written rule only"
recommended: "A command is the only evidence"
answer: "A command is the only evidence"
---

Question: how is "the goal packet is complete" proven to an agent's harness, so a `/goal` run is never marked
complete while its packet is not?

Answer: I chose one command as the only evidence. The agent recommended the same. A goal packet is done when all of
its success criteria are met and its pull requests are all merged into `main`. `bun run beep goals done <slug>` reads
`origin/main` and GitHub and prints `goals/<slug>: complete` only when the SPEC's `status` is `done`, every
Acceptance box is checked, every step of the plan is `done` or `dropped`, and no pull request of the goal is open.
The condition a goal is launched with names that line, and no agent reports a goal complete, or marks it complete in
its harness, before the command printed it in that run.

Rationale: Claude Code's `/goal` judge reads only the conversation, and "follow the instructions in the goal" names
nothing it can check, so "pull request opened" passed. Codex marks a goal complete by its own call. A line a command
prints from what `main` holds is evidence both can be held to.

Rejected: a Stop hook that refuses to end a turn must work out which packet a session pursues and blocks stops that
are right. A written rule alone is what slipped before.

Reverse: record a new decision that supersedes this one, and change "Running a goal with `/goal`" in
`goals/README.md`.
