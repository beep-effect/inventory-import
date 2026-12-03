---
type: Decision
title: "The freeze skips `governs:`"
date: 2026-12-03
state: answered
reversal: "Hold `governs:` frozen with every other value, so a file that newly points at an answered decision needs a new decision."
---

Question: the freeze refuses any change to a value of a decision `main` holds as answered. The decision-pointers law requires a decision's `governs:` list to follow the code files that point at it, so that list changes after the decision is answered. Ten answered decisions carried `governs:` on 2026-12-03 (four under `explorations/documentation/decisions/`, six under `explorations/ideal-architecture/decisions/`). Which law gives way?

Answer: the freeze. `governs:` may change in a frozen decision, and may be added or removed; every other value stays frozen. He was asked by dialog, with this option first. "I chose; the agent recommended the same."

Rationale: the list says where the decision is cited. That is a fact about the code, and it moves when a file moves; what was decided does not. Rejected: `governs:` frozen too, which asks for a new decision at every file move; and the list kept in a ledger beside the law, which rebuilds another goal's law and takes the key out of ten decisions.

Lands with: [`decisions-frozen`](../../../goals/decisions-frozen/SPEC.md), step 1.
