---
type: Decision
title: "A goal run asks and holds its turn at a step that is mine"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Ask and hold the turn"
  - "Stop, but as blocked"
  - "Keep the clause"
recommended: "Ask and hold the turn"
answer: "Ask and hold the turn"
---

Question: when the only work left in a goal is mine (a deploy, a secret, a repository setting, a product decision),
what does the run do? The `/goal` condition ended "or stop when the only work left is a step the plan names as
Benjamin's", and stopping there marked the goal complete.

Answer: I chose that the run asks me and holds its turn. The agent recommended the same. The clause is gone from the
condition. The run asks with the harness's ask tool, names the step and what it unblocks, and carries on when I
answer; the turn stays open, so the goal stays active and the thread reads as waiting on my input. A run waits for
checks and merges inside its turn too, never by ending it.

Rationale: a turn that ends is what the judge reads as finished, and Claude Code has no blocked state to end in. An
open question is the one state every harness shows truthfully.

Reverse: record a new decision that supersedes this one, and restore the clause in `goals/README.md`.
