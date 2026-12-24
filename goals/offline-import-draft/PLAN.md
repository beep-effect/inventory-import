---
type: Plan
title: Local CSV recovery plan
description: How one browser worker, scoped offline access and the existing importer recovered a private CSV after interruption.
---

# Local CSV recovery plan

## Scope

Under [Benjamin’s confirmation](../../explorations/local-first-import/decisions/2026-12-21-brief-confirmed.md), the [specification](SPEC.md) limits this proof to local synthetic accounts and files. No deployment or operator access.

## Steps

| # | Work | Proof | Status |
| --- | --- | --- | --- |
| 1 | Add the optional local package layer, narrow driver permissions and generated workspaces with their first consumer. Build a typed database worker and bundled migrations. | [Boundary and generator cases](../../explorations/local-first-import/research/05-migration-and-proof.md#changes-that-must-travel-together) and [the rollback and reopen cases](../../explorations/local-first-import/research/02-one-writer.md). Introduce the race test before accepting the writer. | done [proof](history/2026-12-21-worker.md) |
| 2 | Prepare one opted-in editor on a synthetic local account. Save the bounded grant and static shell. Coordinate worker ownership, cached assets, expiry, switch and cleanup. | Launch from a closed browser offline. Reject an unprepared or expired scope. Run the [access matrix](../../explorations/local-first-import/research/04-offline-and-reconnect.md#access-and-ownership) across tabs and accounts. | done [proof](history/2026-12-22-application.md) |
| 3 | Connect local staging to the existing CSV reader, Match and Review. Persist choices and ordered actions atomically with each edit. Show provisional totals and device save status. | Use [both heading cases](../../explorations/local-first-import/research/05-migration-and-proof.md#a-manual-match-and-a-missing-comparison). Confirm the mapping and quantity, then Undo, reopen and Redo. Keep the rehearsal unable to send. | done [proof](history/2026-12-22-application.md) |
| 4 | Finish the local browser journey, close the active writer during a change, exercise quota and upgrade failures, then run the existing online path separately. | Record the [acceptance evidence](SPEC.md#acceptance), including request counts, browser versions, cold start and memory. Leave later work in the [brief](../../explorations/local-first-import/BRIEF.md#map). | done [proof](history/2026-12-23-recovery.md) |

## Closing note

The [worker](https://github.com/beep-effect/inventory-import/pull/2297) owns the database and every transaction. The [application](https://github.com/beep-effect/inventory-import/pull/2301) combined steps 2 and 3 so that preparation, the file and the edit could be exercised together. The [journey](https://github.com/beep-effect/inventory-import/pull/2306) builds in a temporary directory and leaves the ordinary preview alone. The fourth pull request records the evidence.

Closing the owner while 3,999 was still saving left the next tab with 3,846 and the original two actions. The [restart and cleanup checks](history/2026-12-23-recovery.md) compare those actions across processes and verify that the other account keeps its work. Only the [separate online sample](history/2026-12-22-journey.md#worker-results-on-december-22) reached Confirm. Comparison data, sharing and workbook support remain in the [later slices](../../explorations/local-first-import/BRIEF.md#map).

The [December 24 run on merged main](history/2026-12-24-main.md) repeated the offline journey after the local account setup changed and PGlite moved to 0.6.4. Both profiles reopened offline. Neither sent draft work on reconnect.
