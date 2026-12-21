---
type: History
title: Verifying the model check removal and old allowance events
description: The new call contract rejects Check while an old call still counts toward its day.
---

# Verifying the model check removal and old allowance events

The [move 5 review](2026-12-15-move-5-close.md) found that a caller could still send
`Check` after the HTTP endpoint left. Benjamin [kept it for stored events](../../../explorations/alchemy-domain/decisions/2026-12-16-the-check-purpose-stays-for-stored-calls-only.md)
and [ruled out an operator replacement](../../../explorations/alchemy-domain/decisions/2026-12-17-the-model-check-stays-removed.md).
The [move 9 review](2026-12-20-move-9-merged-work.md) records the source search.

At `31f3121562` on December 21, I ran these four suites. All 31 tests passed.

| Suite | Passed | What it checked |
| --- | ---: | --- |
| [ModelCall](../../../packages/usage/contract/test/ModelCall.test.ts) | 3 | A new call accepts View, Suggest or Score and rejects Check. |
| [Allowance stories](../../../packages/usage/domain/test/Allowance.story.test.ts) | 14 | A stored Check followed by View leaves two calls counted for the day, in both state and view. |
| [Usage API](../../../packages/usage/domain/test/UsageApi.test.ts) | 11 | The allowance through the in-process API. |
| [API surface](../../../apps/inventory/test/server/ApiSurface.test.ts) | 3 | The assembled endpoint list includes system status and excludes the removed check. |
