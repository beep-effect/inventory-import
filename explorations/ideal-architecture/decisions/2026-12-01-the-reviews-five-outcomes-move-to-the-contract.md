---
type: Decision
title: "The review's five outcomes move to the contract as ReviewOutcome"
date: 2026-12-01
state: answered
---

Schema-and-unions step 5, order 4, puts "the five outcomes as one `LiteralKit`" in `@inventory/catalog-contract`.
Three five-word kits exist: the contract's `OutcomeKind` (what a confirm did), catalog-domain's `RowOutcome` in
`Review.rules.ts` (the review's five: ready, decision, cannot, out, already), and `OutcomeWord`, which #584 (lane h)
adds to catalog-domain for the spans and the metric. Asked by dialog on 2026-12-01. Benjamin delegated this decision
to the orchestrator (night of 2026-12-01); the orchestrator chose the agent's recommendation.

The review's five become `ReviewOutcome` in the contract, with the same words. catalog-domain's `RowOutcome` is that
kit, imported, so no caller changes and nothing stored or sent changes. Once #584 has merged, `OutcomeWord` may follow
in a later pull request as a spelling of `ReviewOutcome`; order 4 does not touch #584's files.

The other choices were to take the contract's `OutcomeKind` as the one kit and add nothing, or to wait for #584 and
move both kits together.
