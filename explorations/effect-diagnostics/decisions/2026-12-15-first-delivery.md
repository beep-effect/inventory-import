---
type: Decision
title: How much should the first delivery cover?
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - One rule end to end
  - Three rules first
  - Audit all seven first
recommended: One rule end to end
answer: One rule end to end
---

## Question

How much should the first delivery cover?

## Answer

Ship the discarded Effect check end to end and measure the shared checker before adding the other six.

## Rationale

Only the lost write has a reproduced runtime failure. Including guards and Option would couple it to schema resolution. Auditing all seven first delays that protection further.

## Revisit

If the shared checker cannot resolve the first fixture reliably, reconsider its design before expanding.
