---
type: Decision
title: "A GoalDone probe holds when the goal's files say done"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/knowledge-surfaces#4
options:
  - "Files say done"
  - "Files and no open goal PR"
  - "Always NotChecked for now"
recommended: "Files say done"
answer: "Files say done"
---

# A GoalDone probe holds when the goal's files say done

## Question

The model Worker's `ProbeReader` answers a `GoalDone` probe by reading GitHub. An agent's Cleared on a blocker can
rest on that answer, so a wrong `Holds` clears a blocker too early. GitHub's files alone cannot show a goal's open
pull requests or its evidence items, and `bun run beep goals done` checks both.

## Answer

Files say done. I chose; the agent recommended the same. `GoalDone` holds when the goal's `SPEC.md` says
`status: done`, every Acceptance box is ticked, and every step of its `PLAN.md` is `done` or `dropped`, all read at
the branch head's commit. A goal's closing pull request merges last, so its files change only when that pull request
lands.

- **Rejected: Files and no open goal PR.** It costs one more paginated call to GitHub for each probe.
- **Rejected: Always NotChecked for now.** No agent could clear a blocker by a goal being done.

## How to reverse

Record a new decision; only the `GoalDone` case of `ProbeReaderGitHub` changes.
