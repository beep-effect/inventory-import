---
type: Decision
title: "Three goals take the slots freed today"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "All three"
  - "ui-sdk-migration only"
  - "data-table and effect-process-exits"
  - "Hold all three"
recommended: "All three"
answer: "All three"
---

# Three goals take the slots freed today

I chose; the agent recommended the same.

## Question

[One in, one out](2026-12-08-packets-open-now-and-goals-go-one-in-one-out.md) lets a new goal start only when an
active goal has closed. Three closed on 2026-12-09: [safe-fixes](../../../goals/safe-fixes/SPEC.md),
[type-aware-lint](../../../goals/type-aware-lint/SPEC.md) and
[app-mapping-tools](../../../goals/app-mapping-tools/SPEC.md), each with `bun run beep goals done <slug>` printing
`goals/<slug>: complete`. Three seeded goals had no blocker:

- [ui-sdk-migration](../../../goals/ui-sdk-migration/SPEC.md), which begins with its spike;
- [data-table](../../../goals/data-table/SPEC.md), from its step 1, `@beep/table-schema`;
- [effect-process-exits](../../../goals/effect-process-exits/SPEC.md), from its step 1, within the scan boundary set
  on 2026-12-05 ([its scope](2026-12-05-process-exits-scope.md)).

Which of them take the three freed slots?

## Answer

All three start now. The count of active goals is where it was before the three closed.

## Rationale

Each of the three is seeded and unblocked, and three slots are free, so starting fewer leaves a slot empty with work
ready for it. Holding all three keeps the count down for no reason the one-in-one-out rule asks for.

## How to reverse

A new decision that parks one or more of the three goals, which frees its slot for another.
