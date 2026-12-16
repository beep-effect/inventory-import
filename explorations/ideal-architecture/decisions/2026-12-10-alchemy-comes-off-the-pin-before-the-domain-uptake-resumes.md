---
type: Decision
title: "Alchemy comes off the pin before the domain uptake resumes"
date: 2026-12-10
state: superseded
chose: benjamin
asked: dialog
decides: goals/alchemy-off-the-pin
options:
  - "Off the pin first"
  - "Both in parallel"
  - "Domain uptake first"
  - "Hold both"
recommended: "Off the pin first"
answer: "Off the pin first"
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-10-the-off-pin-move-waits-for-a-release-that-reads-the-v11-store"
---

# Alchemy comes off the pin before the domain uptake resumes

**Question.** Two Alchemy goals had sat for five days with nothing blocking them. `alchemy-off-the-pin` (steps 2–5) moves every workspace to the npm release `2.0.0-beta.88`, drops `vendor/alchemy` and the `overrides` lines, and re-makes the patches for that release. `alchemy-domain-uptake` has move 3 (the import's write side as domain blocks) half done, with moves 4–10 after it. Which starts now?

**Answer.** Benjamin chose to take Alchemy off the pin first. The agent recommended the same.

**Rationale.** The switch touches every `package.json` and `bun.lock`. Move 3 built on the pinned build would have to be rebased across it; built after, it is built once, on the release.

**Rejected.** Both in parallel (move 3 rebased across the switch); domain uptake first (the switch keeps waiting); hold both.

**Reversal.** A new decision; the domain uptake can resume on the pin at any time.
