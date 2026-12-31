---
type: Brief
title: Start an inventory import offline and confirm it online
description: An operator can prepare and reopen a draft without a connection. Reconnection shares it after an access check. Only a fresh, explicit Confirm changes inventory.
---

# Start an inventory import offline and confirm it online

## Problem

A delivery arrives during an outage. The operator has a spreadsheet and a browser they prepared yesterday. [The importer can read the file](research/01-import-today.md), but it still sends the rows to the server before Review. Closing the browser can also leave the operator waiting on a session response. They need to finish the review now and see what changed in the warehouse before they commit it.

## Appetite

Spend [up to four small pull requests](decisions/2026-12-21-first-slice.md) proving one journey with the existing app and synthetic accounts locally. A prepared editor starts a new CSV offline, matches columns, reviews, edits, closes the browser and sees the edit again. The first proof keeps comparisons visibly incomplete and sends nothing. Keep it out of the ordinary operator path until the remaining gates pass. Stop and reassess at that budget.

The [operator experience](../../decisions/2026-12-21-offline-import-scope.md) includes CSV and XLSX, full comparison coverage, automatic sharing and current totals before Confirm. The first proof is only the first part of that experience. [No deployments](CAPTURE.md).

## Sketch

**Prepare once.** After sign-in, the operator can [enable this browser for this organization](../../decisions/2026-12-21-offline-access-opt-in.md). Explain that files, edits, costs and vendors will stay in this profile. Show whether the app can open offline, the last verified comparison time and the offline deadline. Access lasts [at most 24 hours](../../decisions/2026-12-21-offline-permission-window.md), capped by session expiry.

**Work offline.** Choose a file. Explain that colleagues will see the draft after access is rechecked and sharing resumes. Run the same parser, matching and review rules. Save locally before acknowledging each change. Keep the [five counts provisional](../../decisions/2026-12-21-offline-provisional-review.md) when comparisons may be stale. [Undo a never-sent change](../../decisions/2026-12-21-offline-undo.md) without ever showing it to colleagues.

**Reconnect.** Recheck the same account, membership, organization and edit permission. [Automatically stage and share](../../decisions/2026-12-21-offline-draft-sharing.md) the file and outstanding choices in order. Explain any refusal. A colleague changed SHH-9574 from $12.33 to $13.45. Show the difference, revisit the affected choice and recompute totals from a fresh application read. Only a new online Confirm may change inventory. Show what the server actually stored.

| Flow | Who owns it |
| --- | --- |
| File → local draft and pending action | One [PGlite worker, Effect SQL client and Drizzle transaction path](research/02-one-writer.md). |
| D1 item changes → transactional outbox → catalog PostgreSQL → Electric → browser | A [rebuildable read copy](research/03-inventory-feed.md) of permitted comparison fields. The server scopes each Shape. |
| Local intent → upload or Alchemy command → receipt and fresh read | The [existing application](research/04-offline-and-reconnect.md) owns validation, access and inventory writes. |

## Rabbit holes

- A second writer committed an edit that Effect rolled back in five trials. Keep even incoming changes on the same transaction path.
- A Take back can reduce item revision. A fresh Shape snapshot can replay old prices. Track delivery order independently and [verify coverage](decisions/2026-12-21-shape-recovery.md) before advancing the displayed time.
- A lost reply is different from a never-sent edit. [Resolve the original outcome](decisions/2026-12-21-delivery-order.md) before Undo or replay. A full disk must [leave the last acknowledged draft recoverable](../../decisions/2026-12-21-offline-save-failures.md).
- Expiry locks. [Sign-out clears all memberships of that account](../../decisions/2026-12-03-sign-out-can-read-my-member-id-in-each-organization.md). [Confirmed removal clears that membership](../../decisions/2026-12-21-offline-membership-removal.md). [A viewer keeps a read-only draft](../../decisions/2026-12-21-offline-role-change.md) and must agree to resume if restored. A browser profile is a trust boundary. Revocation cannot reach an offline device immediately.

## No-gos

No queued Confirm, offline Take back, silent replacement, file upload on a mere network signal or alternate review engine. No auth database reuse, inventory write migration, broad browser SQL permission, general script evaluation exception or cache of personalized HTTP responses. No hosted resources, preview, staging or production deployment.

## Map

| Goal | First vertical slice and gate |
| --- | --- |
| 1. [`offline-import-draft`](../../goals/offline-import-draft/SPEC.md) | [Tested locally](../../goals/offline-import-draft/history/2026-12-23-recovery.md) with [one worker](../../packages/catalog/local/README.md), [the reader](../../packages/catalog/web/src/Reading/Reader.main.ts) and [Review](../../packages/catalog/domain/src/Review/Review.rules.ts). The 25-row sample matched automatically. With `sku` renamed to `Bin X7`, the editor mapped column A to SKU. The mapping and dependent edit to 3,846 for SHH-9574 survived restart and owner loss. Undo survived reopening and Redo restored 3,846. Reconnect sent no draft work. |
| 2. [`inventory-comparison-feed`](../../goals/inventory-comparison-feed/SPEC.md) | [Tested locally](../../goals/inventory-comparison-feed/history/2026-12-29-twenty-runs-of-the-feed-journey.md). Its [plan](../../goals/inventory-comparison-feed/PLAN.md) names each step. Start from [the D1 read](../../packages/catalog/host/src/internal/importReads.ts), whose source is now [`itemRow`](../../packages/catalog/host/src/ItemRow.table.ts). NET-NEW [capture and relay](decisions/2026-12-21-change-order.md), PostgreSQL projection, Shape proxy and coverage checks. Prove two organizations, an edit, a restore, a delete, lag and a forced refetch. |
| 3. [`offline-import-sharing`](../../goals/offline-import-sharing/SPEC.md) | [Tested locally](../../goals/offline-import-sharing/history/2026-12-30-twenty-runs-of-the-sharing-journey.md). Its [plan](../../goals/offline-import-sharing/PLAN.md) names each step. Extend [uploads](../../packages/catalog/domain/src/Import/Imports.handler.ts) and [Live Review](../../packages/catalog/web/src/Review/LiveReview.atoms.ts). NET-NEW retained upload-key binding, ordered reconciliation and terminal cancellation for uncertain Undo. Lose each reply. Verify a colleague sees one draft and inventory changes only after a fresh press. |
| 4. [`offline-import-readiness`](../../goals/offline-import-readiness/SPEC.md) | Open, local only. Its [plan](../../goals/offline-import-readiness/PLAN.md) names each step and which can start before sharing is finished. Extend [the reader and limits](../../packages/catalog/domain/src/Reading/Spreadsheet.rules.ts) to the offline workbook path, and to any CSV. NET-NEW recovery for browser data already saved, resource measurements and [full local acceptance](research/05-migration-and-proof.md) before offering opt-in, [in Chromium browsers only](../../decisions/2026-12-29-offline-import-is-offered-in-chromium-browsers-only.md). |

Deferred beyond import are Items reads until their field coverage is proven, item edits until conflicts have a policy and additional features until each has its own access and retention decision. Device size limits depend on measured startup, storage and memory. Hosted topology and costs are outside this local-only work.
