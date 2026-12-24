---
type: Plan
title: Local CSV recovery plan
description: Four unstarted steps from the browser database boundary to a disconnected restart and an online regression check.
---

# Local CSV recovery plan

## Launch

Seeded for later under [Benjamin’s confirmation](../../explorations/local-first-import/decisions/2026-12-21-brief-confirmed.md). No implementation has started. No design question blocks this slice. The [specification](SPEC.md) limits the work to an isolated local proof. No deployments.

## Steps

| # | Work | Proof | Status |
| --- | --- | --- | --- |
| 1 | Add the optional local package layer, narrow driver permissions and generated workspaces with their first consumer. Build a typed database worker and bundled migrations. | [Boundary and generator cases](../../explorations/local-first-import/research/05-migration-and-proof.md#changes-that-must-travel-together) and [the rollback and reopen cases](../../explorations/local-first-import/research/02-one-writer.md). Introduce the race test before accepting the writer. | done [proof](history/2026-12-21-worker.md) |
| 2 | Prepare one opted-in editor on a synthetic local account. Save the bounded grant and static shell. Coordinate worker ownership, cached assets, expiry, switch and cleanup. | Launch from a closed browser offline. Reject an unprepared or expired scope. Run the [access matrix](../../explorations/local-first-import/research/04-offline-and-reconnect.md#access-and-ownership) across tabs and accounts. | done [proof](history/2026-12-22-application.md) |
| 3 | Connect local staging to the existing CSV reader, Match and Review. Persist choices and ordered actions atomically with each edit. Show provisional totals and device save status. | Use [both heading cases](../../explorations/local-first-import/research/05-migration-and-proof.md#a-manual-match-and-a-missing-comparison). Confirm the mapping and quantity, then Undo, reopen and Redo. Keep the rehearsal unable to send. | done [proof](history/2026-12-22-application.md) |
| 4 | Finish the local browser journey, close the active writer during a change, exercise quota and upgrade failures, then run the existing online path separately. | Record the [acceptance evidence](SPEC.md#acceptance), including request counts, browser versions, cold start and memory. Leave later work in the [brief](../../explorations/local-first-import/BRIEF.md#map). | todo |

## Limits and recovery

Each row is budgeted as one small pull request. If the proof will exceed four, stop at the last working local slice and document the remaining risk before revising scope. Keep the normal importer available. Disable a failed rehearsal without erasing private work. Preserve the previous compatible shell until an authorized recovery succeeds.

Add dated evidence under `history/` during the future run. The research measurements predate this goal and satisfy none of its checkboxes.
