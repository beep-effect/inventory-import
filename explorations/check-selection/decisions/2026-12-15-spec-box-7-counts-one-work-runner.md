---
type: Decision
title: "SPEC Box 7 counts The plan of this run as the one work runner beside the two gate checks"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance#4
options:
  - "Clarify Box 7 as one work runner beside the two 2-3s gate checks"
  - "Keep literal Box 7 wording and revisit ruleset 28105025"
recommended: "Clarify Box 7 as one work runner beside the two 2-3s gate checks"
answer: "Clarify Box 7 as one work runner beside the two 2-3s gate checks"
---

# SPEC Box 7 counts The plan of this run as the one work runner beside the two gate checks

## Question

Live documents-only pull requests (`#1671`, `#1786`, `#1821`) allocate `0` runners for `Preview`, `Fallow audit`, `Fallow
similar code review`, and all matrix partitions, while running three jobs besides `Not held`: `The plan of this run`
(~1m41s–1m45s) and two 2–3s required aggregate gate jobs under ruleset `28105025` (`Check, test and build` and `Proofs
and search of the model`). Should `goals/check-relevance/SPEC.md` Box 7 be clarified or should ruleset `28105025`
change?

## Answer

Benjamin chose "Clarify Box 7 as one work runner beside the two 2-3s gate checks"; the agent recommended the same
(dialog, 2026-12-15).

- Keep ruleset `28105025` unchanged (`Check, test and build`, `Proofs and search of the model`, and `Fallow similar code
  review`).
- Clarify `goals/check-relevance/SPEC.md` Acceptance Box 7 to distinguish `The plan of this run` (one work runner) from
  the two required 2–3s aggregate gate checks, and mark Box 7 checked from `#1671`, `#1786`, and `#1821`.

## Reversing it

A new answered decision modifying ruleset `28105025`'s required check structure.
