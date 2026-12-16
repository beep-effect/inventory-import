---
type: Decision
title: "The catalog model lock is re-locked for 37 invariants written through shared helpers"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "Accept the re-lock"
  - "Revert those invariants"
  - "Review them first"
recommended: "Accept the re-lock"
answer: "Accept the re-lock"
decides: "goals/fallow-burndown#5"
---

# The catalog model lock is re-locked for 37 invariants written through shared helpers

Question: to remove clone groups, 37 of catalog-domain's model invariants now go through shared helpers
(`ofAConfirmThatCloses`, `ofAMatch`, `putBack`, `keptUnder`, `onlyItsOwnOrganization`, `aViewerChangesNothing` and
others). Their meaning is unchanged, but `packages/catalog/domain/test/Catalog.lock.json` records each invariant's source
text, so its 37 entries changed.

Answer: accept the re-lock. Benjamin chose this; the agent recommended the same. The mutants, the prover and the tests
check what each invariant does; the lock records that its text changed.

Rejected: reverting the 37 invariants to main's text, which brings the clone groups back as a dozen ignore entries; and
holding this part of the pull request for a review of the 37 diffs.

Reverse: restore the invariants' former text and the former lock entries by a new decision.
