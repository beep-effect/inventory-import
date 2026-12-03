---
type: Decision
title: "Step 9: families A, C and D now, B once LevelState is written"
date: 2026-12-02
state: answered
---

**Question:** Step 9's list ([history](../history/2026-12-01-step-9-lock-held-bodies.md), #654) groups the
lock-held rule bodies of `packages/catalog/domain/test/Catalog.lock.json` in eight families, A to H, each with a
rewrite of the sentinel it reads. Which families are applied to the lock now
([decision 6](../../../explorations/ideal-architecture/decisions/2026-11-30-lock-held-rule-bodies-wait-for-one-round-at-the-close.md))?

**Answer (Benjamin, 2026-12-02):** "A, C, D now; B later (Recommended)". I chose A, C and D now, and B once its
LevelState union is written; the agent recommended the same. E, F and G come in a later round; H stays as it is.

**What follows:** A (`ActStanding`), C (`BelowState`) and D (the decision as an `Option`) are applied on a branch.
The prove tests decide whether each body reaches the lock, and a family that fails its proofs is kept out and comes
back with its reason. B waits for `LevelState`. The census lines of E to H stay kept, with "the lock: Benjamin's
step 9 round, E–H later" as their reason.
