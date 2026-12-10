---
type: Decision
title: "The doc loop runs first, and the migration after it"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
decides: goals/doc-loop#3
options:
  - "doc-loop now, migration after"
  - "doc-loop and doc-migration now"
  - "Hold the docs goals"
recommended: "doc-loop now, migration after"
answer: "doc-loop now, migration after"
---

# The doc loop runs first, and the migration after it

**Question.** `doc-loop` waited on `doc-standard`, which is done. Its step 3 (`bun run beep docs loop <package>`, run once on a real package, one pull request) can start. `doc-migration` waits on `doc-loop`, and `doc-site`'s step 6 waits on the staging cutover, held for billing. What starts?

**Answer.** Benjamin chose to run `doc-loop` now and `doc-migration` after it merges. The agent recommended the same.

**Rationale.** The migration runs the loop over every package; proving the loop on one package first means the fixers are not run twice.

**Rejected.** Both at once (the fixers may run again after a change to the loop); holding the docs goals.

**Reversal.** A new decision; `doc-migration` can start before the loop's pull request merges.
