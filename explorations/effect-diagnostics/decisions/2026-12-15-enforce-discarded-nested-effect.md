---
type: Decision
title: Should discarded-nested-effect fail CI?
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/discarded-nested-effect#5
options:
  - Enable one cached law
  - Keep it on demand
  - Optimize further before deciding
recommended: Enable one cached law
answer: Enable one cached law
---

## Question

Should discarded-nested-effect fail CI?

## Answer

I chose the recommended option. Enable one cached law to prevent the reproduced lost write, with no ledger or automatic fixes. Verify the gate locally and in hosted CI.

## Rationale

The [audit](../../../goals/discarded-nested-effect/history/2026-12-15-audit.md) checked 6,276 files twice and found no existing violations. The seeded write failed and the repair passed. On a cache miss the worker spent 63 seconds cold and 50 seconds warm, peaking at 2.4 GiB RSS.

## Revisit

Retire the local diagnostic once a pinned upstream checker passes the same fixtures. The other six candidates keep their separate decisions.
