---
type: Decision
title: "Feature-branch pushes, dev-server ports, check slots and an agent's own cleanup need no ask"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "All four"
  - "Pushes and ports only"
  - "Pushes only"
recommended: "All four"
answer: "All four"
---

# Feature-branch pushes, dev-server ports, check slots and an agent's own cleanup need no ask

## Question

The T3 store holds 145 command-approval prompts for the window, 144 accepted, nearly all a push of a feature branch;
agents also asked repeatedly for a dev-server port, a full-check slot and leave to clean up worktrees. Which asks
end?

## Answer

Benjamin chose; the agent recommended the same. All four. A push of a feature branch is allowlisted in every harness
(`main`, `release/*`, tags and force-pushes stay refused). An agent picks a free port, starts its own dev server and
stops it when done. There are no check slots. An agent removes its own merged, clean worktrees and branches; one
with changes or an unmerged branch is still listed, never removed.

## Rationale

None of the 144 approvals carried a judgement. Rejected: pushes and ports only, and pushes only.

## How to reverse

A new decision; the harness allowlists and `docs/commands.md`'s source follow it.
