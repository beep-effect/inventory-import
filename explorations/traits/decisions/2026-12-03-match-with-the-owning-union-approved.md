---
type: Decision
title: "The trait match-with-the-owning-union is approved"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Approve as drafted"
  - "Require exhaustive match"
recommended: "Approve as drafted"
answer: "Approve as drafted"
---

I approved the five fields of [match-with-the-owning-union](../../../.agents/traits/match-with-the-owning-union.md)
as drafted. The agent recommended the same. Use the owning union's matcher when it provides one
and the dispatch is on its variants. A deliberate shared fallback may use the union's fallback matcher.
The judgment is whether the matcher fits the dispatch. The
[switch law](../../ideal-architecture/decisions/2026-12-03-no-switch-statements-in-owned-code.md)
checks the statement syntax.

Two runs with fresh Traits stores agreed on all eight fixtures. Both found the four breaches
and reported no finding on the four accepted examples. The fixtures covered schema unions,
an in-memory Data union, and an external value matched with `effect/Match`.
