---
type: History
title: The daily allowance on the admin page
description: The count on Model calls today follows the same daily limit as the refusal and resets at midnight UTC.
---

# The daily allowance on the admin page

At `c9e6f3085c`, the [admin page](../../../apps/inventory/src/web/Usage/ModelCalls.component.tsx)
reads the watched day and count described in [move 7](2026-12-15-move-7-usage-on-durable-objects.md).
The reader supplies today's UTC day to [usedOn and leftOn](../../../packages/usage/domain/src/Allowance/AllowanceLeft.rules.ts).
This lets the page show all 40 calls again at midnight while the watch still holds yesterday's count.
The page header and [refusal](../../../packages/usage/contract/src/Allowance/ModelAllowance.port.ts)
both use `dailyModelCalls`. The [server](../../../apps/inventory/src/server/Models.service.ts)
returns `usedUp(usedUpSentence)` when the allowance runs out.

On December 21, 43 tests passed across six files.

- The [domain tests](../../../packages/usage/domain/test/AllowanceLeft.test.ts) passed all 11 cases,
  including each count from zero through 41 and the day boundary.
- The two contract suites passed 25 tests, including the daily limit and the exact refusal.
- The app passed seven tests across the two Usage page suites and ModelCallCopies.
  The [page test](../../../apps/inventory/test/web/Usage/modelCalls.test.ts) renders the component
  to static HTML with the watch and clock values supplied through the atom registry.
  It reads 39 used and one left, 40 used and zero left, then zero used and 40 left on the
  next day. An empty watch also gives zero used and 40 left.

As a control I made the page report zero left whenever it had a count. Both new cases failed.
I restored the component and checked its diff against the commit. These renders exercise
the page with supplied snapshots. They do not measure live watch delivery or the minute timer.
