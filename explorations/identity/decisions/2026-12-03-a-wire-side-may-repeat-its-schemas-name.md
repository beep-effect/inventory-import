---
type: Decision
title: "a schema's wire side may carry its schema's name, the one exception to once in a package"
date: 2026-12-03
state: answered
---

Raised by the sceptic's audit of the law prototype and by the review of the draft goal, which found the question had
been written down as settled without being asked. Two schemas name their wire side with their own name through
`S.annotateEncoded`: `Instant` (`packages/kernel/src/Text.schema.ts`, which says it is on purpose) and `UnitCost`.
He was asked by dialog, with the recommended option first, and chose it.

- Question: may a schema's wire side carry the same name as the schema?
- Answer: "Yes, the one exception (Recommended)". `S.annotateEncoded($I.named("Instant", { ... }))` may repeat the
  name of the schema it sits on, and only that name. Any other repeat in a package is refused.
- Rationale: the OpenAPI document keeps one component for both sides of `Instant` and of `UnitCost`, as today. A
  wire side that wants no name keeps a plain record, as the other `S.annotateEncoded` calls do. Rejected: "No, its
  own name" (`InstantEncoded`, `UnitCostEncoded`: two more components in the document and two tests that read it
  changed, for a rule with no exception).
- Reverse: have the law refuse the repeat, and name the two wire sides apart.
