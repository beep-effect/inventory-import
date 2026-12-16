---
type: History
title: Verifying the Knowledge model
description: The API boundaries, eight transition proofs and the model lock for tests 52 through 54.
---

# Verifying the Knowledge model

Step 6 starts at `38e7080634`. The first hosted run starts with empty API declarations, the Step 5
aggregate without transition predicates and no model lock. Each test must show its missing behavior
before implementation.

On `1c27e8b174`, [test 52](https://github.com/beep-effect/inventory-import/actions/runs/49819055086/job/153497769668)
found an empty server command list. [Test 54](https://github.com/beep-effect/inventory-import/actions/runs/49819055086/job/153497769978)
found no committed Knowledge lock.

[Test 53](https://github.com/beep-effect/inventory-import/actions/runs/49819055086/job/153497769294)
reported four commands and no transition rules on the same revision. The prover also could not interpret
the literal helper or the JSON fingerprint implementation.

The proof treats `matchesRulingDigest` and `validatedProposalDigest` as pure functions. It checks signature
presence and key identity. The digest vectors and the command stories check actual fingerprinting,
including a ruling for a different submission of the same claim. The initial lock records the eight
transition expressions from source. Hosted Verify checks those expressions against the model.

On `f7eef82ba4`, [test 54](https://github.com/beep-effect/inventory-import/actions/runs/49827056260/job/153530728047)
timed out after 50 minutes. Verify runs command induction before searching sequences. To limit branching
in both runs, the solver treats seven more functions as pure. They select the current claim, check
correction dates and refutation targets, match probe targets, detect duplicate and contradictory
rechecks, and compare fresh probes with submitted ones. The command stories exercise those calculations.
The clearance rule still requires a single probe with both a holding answer and a matching target.
The solver checks that relationship for arbitrary consistent results of the helpers. It does not prove
the helpers' implementations. Only the clearance expression changed in the lock. Search depth stays at three.
