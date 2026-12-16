---
type: Goal
title: UTF-8 byte sizes
description: Measure encoded text consistently across the repository and prevent duplicate measurements from returning.
status: active
from: explorations/ideal-architecture
---

# UTF-8 byte sizes

Benjamin requested this goal on 2026-12-15 after reviewing the D1 piece cutter. He asked for the investigation, enforcement and migration in one pull request.

## Objective

Find where the repository measures UTF-8 text. Check what Effect provides, compare the two existing approaches and investigate whether a typed oxlint rule can enforce the chosen pattern. Migrate the matching consumers.

## Non-goals

Keep existing storage limits, wire representations and user-visible behavior. Leave binary encoding for consumers that need the bytes intact.

## Constraints

Count the text actually sent, including escaping, delimiters and multibyte characters. Preserve the D1 cutter's order, count limit and single-value exception.

## Acceptance

- [x] The plan records the inventory, measured tradeoffs and enforcement findings, visible with `bun run beep docs packet goals/utf8-byte-size`.
- [x] Package tests prove UTF-8 parity and D1 cut and upload boundaries.
- [x] Rule fixtures distinguish measurements from other encoders and binary use. `bun run beep laws utf8-byte-size` passes after migration.
- [x] `bun run check:changed` verifies the single change set.

## Decisions

See the [architecture exploration](../../explorations/ideal-architecture/README.md) and the request above.
- [Finish the UTF-8 goal through the merge gate](../../explorations/ideal-architecture/decisions/2026-12-15-utf8-goal-merge.md)
- [Use ByteSize for UTF-8 budgets across the repository](../../explorations/ideal-architecture/decisions/2026-12-15-utf8-scope.md)
- [Measure UTF-8 text in @beep/text](../../explorations/ideal-architecture/decisions/2026-12-15-utf8-owner.md)
- [Block duplicate UTF-8 measurements with a typed check](../../explorations/ideal-architecture/decisions/2026-12-15-utf8-enforcement.md)
