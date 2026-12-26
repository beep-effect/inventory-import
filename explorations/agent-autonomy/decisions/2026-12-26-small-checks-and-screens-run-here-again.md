---
type: Decision
title: "Small checks and screens run on this computer again"
date: 2026-12-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Small checks and screens"
  - "Screens only"
  - "Lift the order"
  - "Keep it as it is"
recommended: "Small checks and screens"
answer: "Small checks and screens"
supersedes:
  - "explorations/agent-autonomy/decisions/2026-12-25-a-draft-is-ready-on-green-ci-while-local-checks-are-off"
---

# Small checks and screens run on this computer again

**Question.** This computer has room again. My order of 2026-12-25 to leave every check to CI still stands. What may
sessions on inventory-import run here from now on?

**Answer.** Small checks and screens. I chose; the agent recommended the same. Sessions may run the check of their
changed files and one dev server to look at screens, each only after `machine-load` says there is room. Full checks,
suites and builds stay in CI. I then wrote: "Undo the no checks ruling."

**What follows.**

- A push runs its hook again. `--no-verify` is no longer the rule.
- The leave to mark a draft ready on green CI alone ended with the order. No draft is open. `bun run beep pr ready` runs
  every CI step here, which this answer leaves to CI, so the next draft needs a new decision.

**Rationale.** Fewer runs turn red for a small rule mistake, and the screens nobody has seen get looked at.

**Rejected.**

- Screens only: small rule mistakes would still be found only by CI.
- Lift the order: full checks of several sessions at once are what filled the computer.
- Keep it as it is: the screens stay unseen.
