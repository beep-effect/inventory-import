---
type: History
title: "Move 7 on Durable Objects, 2026-12-15"
description: "Move 7 under his decision of 2026-12-14, Usage stays on Durable Objects: the modelCall table dropped, the admin's page Model calls today, and each day of model calls closed into a history; host-31, ops-03 and tests-37 closed."
---

# Move 7 on Durable Objects

Under [his decision of 2026-12-14](../../../explorations/alchemy-domain/decisions/2026-12-14-usage-stays-on-durable-objects-no-cluster-in-move-7.md)
`Usage` stays on Durable Objects. host-31 (the cluster pool), ops-03 (carrying the day's count to it) and tests-37 (the
suite on it) are closed by it. Nothing was run on the workstation (the compute limit); hosted CI is the check.

- **modelCall dropped**: nothing read or wrote it since the allowance moved to `Usage`. Migration
  `20261215061541_drop_model_call` (the generator's, made with `--custom`) drops the table and its index; its rows are not carried.
- **usage-08**: the admin's page "Model calls today", a React screen on the app's atoms that follows
  `AllowanceToday.watch` through the usage member Api, offered to admins, used and left worked out from the view's
  `{ day, taken }` and today's UTC day.
- **usage-09**: `CloseDay` records `DayClosed` with the day's count once the clock is past it, nothing for a day closed,
  running or never counted. A first call of a later day before any `CloseDay` closes the day before itself, once. Views
  `AllowanceDays` (closed days, lazy) and `DaysToClose` (for the cron). The model Worker's cron at 00:05 UTC sends
  `CloseDay` through `closeEndedDays` as the system member `usage-day-close`, one command id per day. Ten rules proved
  (eight before).

Not covered: the cron firing on a harness (only `closeEndedDays` is tested), the page seen on screen. `AllowanceDays` is
on no Api: who may read it, how long it keeps, and the page's words are put to him.

Done since: #1789 (merged as 036ca920b8) put `AllowanceDays` on the usage member Api, which closes the move.
