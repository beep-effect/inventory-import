---
type: Exploration
title: Local-first inventory import
description: How an operator can work on a file without a connection and reconcile it with the organization’s inventory when back online.
status: graduated
stage: graduated
next: The local CSV rehearsal passed. Three goals follow in order, all local. goals/inventory-comparison-feed and goals/offline-import-sharing are done. goals/offline-import-readiness is open and next. It has steps 0 to 4 done, and its step 5 can start.
---

# Local-first inventory import

The [local rehearsal](../../goals/offline-import-draft/SPEC.md) lets a prepared editor reopen a synthetic CSV through Review without a connection. The [brief](BRIEF.md) describes the remaining work before operators can use it. Inventory changes still require an online check and the operator’s explicit Confirm.

[Benjamin’s request](CAPTURE.md) starts with inventory import. The [earlier Alchemy work](../alchemy-domain/research/concepts/local-first.md) covers saving a review action before the server answers. This packet examines the rest of the journey, from opening a file without a connection to reconciling a draft with changes made elsewhere.

## Research

- [What survives a lost connection today](research/01-import-today.md) follows one item through the browser and server.
- [One transaction path](research/02-one-writer.md) records the dependency versions, two failing controls, and browser recovery in Chromium and WebKit.
- [The comparison feed](research/03-inventory-feed.md) explains the D1 rollback test, live Electric trial, backfill and recovery.
- [Offline access and reconnect](research/04-offline-and-reconnect.md) covers cold startup, membership changes, durable storage and delivery.
- [Migration and proof](research/05-migration-and-proof.md) names the checks, package boundaries, remaining failure tests and opportunities beyond import.

## Benjamin’s twelve decisions

[Start a new file offline and confirm online](../../decisions/2026-12-21-offline-import-scope.md). The operator can match columns, review and save edits while offline. Reconnection triggers a fresh check. Importing requires an explicit Confirm on the current totals.

[Keep comparison fields for every accessible item](../../decisions/2026-12-21-offline-inventory-comparisons.md), including costs and vendors. Show the last sync and any gaps.

[Operators opt in for this browser and organization](../../decisions/2026-12-21-offline-access-opt-in.md) after sign-in. They see what the device will keep.

[Lock the copy after 24 hours or at session expiry, whichever comes first](../../decisions/2026-12-21-offline-permission-window.md).

[Publish a rebuildable PostgreSQL copy for Electric and keep Alchemy and D1 writes](decisions/2026-12-21-postgres-source.md).

[Route ShapeStream and edits through one worker and one Effect client](decisions/2026-12-21-local-writers.md).

[Backfill from D1 and relay committed changes through a transactional outbox](decisions/2026-12-21-inventory-projection-feed.md).

[Stage the file and sync edits automatically after rechecking the same member’s access](../../decisions/2026-12-21-offline-draft-sharing.md).

[Undo cancels an unsent edit and preserves local Redo](../../decisions/2026-12-21-offline-undo.md).

[Clear that membership’s local data on confirmed removal](../../decisions/2026-12-21-offline-membership-removal.md).

[Keep a downgraded member’s draft read-only and ask before sharing after restoration](../../decisions/2026-12-21-offline-role-change.md).

[Use a browser-safe PGlite driver and a catalog-local package](../ideal-architecture/decisions/2026-12-21-local-import-database-boundary.md).

## Eight choices made under delegation

| Choice | What it protects |
| --- | --- |
| [Keep five provisional outcomes](../../decisions/2026-12-21-offline-provisional-review.md) | Missing coverage cannot establish that a SKU is new. |
| [Acknowledge durable saves only](../../decisions/2026-12-21-offline-save-failures.md) | Show a failed edit without losing the last saved value. |
| [Prepare a static shell and scoped grant](decisions/2026-12-21-offline-entry.md) | A closed browser can reopen without caching an authenticated response. |
| [Elect one worker and migrate before use](decisions/2026-12-21-worker-ownership.md) | No second connection or sender when the owner disappears. |
| [Capture actual changes in source order](decisions/2026-12-21-change-order.md) | A restore to an earlier revision still arrives. |
| [Check scope and coverage before claiming freshness](decisions/2026-12-21-shape-recovery.md) | An old snapshot or a lagging relay cannot certify the current price. |
| [Bind uploads and resolve uncertain delivery](decisions/2026-12-21-delivery-order.md) | A lost reply cannot silently duplicate or abandon an operator’s action. |
| [Start with a local CSV and a cold restart](decisions/2026-12-21-first-slice.md) | Four small pull requests bound the proof before adding the feed and sharing. |

## Outcome

Benjamin [confirmed the brief and the eight delegated choices](decisions/2026-12-21-brief-confirmed.md). In the [browser rehearsal](../../goals/offline-import-draft/history/2026-12-23-recovery.md), the editor mapped `Bin X7` to SKU and saved 3,846 for SHH-9574. A second tab recovered that value after an interrupted change. No draft work left the device. How to [verify comparison coverage](BRIEF.md#map) before telling an operator that an item is new is answered by the [inventory comparison feed](../../goals/inventory-comparison-feed/SPEC.md), with [20 recorded runs](../../goals/inventory-comparison-feed/history/2026-12-29-twenty-runs-of-the-feed-journey.md). How to [share a draft](../../goals/offline-import-sharing/SPEC.md) is answered too, with [20 recorded runs](../../goals/offline-import-sharing/history/2026-12-30-twenty-runs-of-the-sharing-journey.md). [Offline import readiness](../../goals/offline-import-readiness/SPEC.md) is next.

List linked goals with `bun run beep docs links explorations/local-first-import`, or search with `rg -l "^from: explorations/local-first-import$" goals/*/SPEC.md`.

## Trail

- 2026-12-21 — Opened from Benjamin’s request on `fd11af8f56`. Traced file reading, the saved review queue and the server’s role in Confirm.
- 2026-12-21 — Benjamin chose a new file through Review offline, then a fresh check and explicit Confirm online.
- 2026-12-21 — Benjamin chose complete comparison data for permitted items, with visible freshness and gaps.
- 2026-12-21 — Benjamin chose explicit opt-in by the operator for the current browser and organization.
- 2026-12-21 — Benjamin chose the shorter of 24 hours from an online permission check and the remaining session.
- 2026-12-21 — Benjamin chose a rebuildable PostgreSQL read model for Electric, leaving catalog writes where they run.
- 2026-12-21 — Benjamin chose one Effect and Drizzle transaction path for both incoming changes and edits.
- 2026-12-21 — Benjamin chose a D1 backfill and transactional outbox with retries and reconciliation.
- 2026-12-21 — Benjamin chose automatic draft sharing after reauthorization, explained at file selection.
- 2026-12-21 — Benjamin chose local cancellation for an unsent edit and receipt reconciliation for an uncertain send.
- 2026-12-21 — Benjamin chose scoped cleanup on confirmed removal and preservation during an unresolved session check.
- 2026-12-21 — Benjamin chose read-only retention on downgrade and an explicit resume after restoration.
- 2026-12-21 — Benjamin chose separate driver and catalog-local packages with narrow Drizzle permissions.
- 2026-12-21 — After twelve answers Benjamin delegated the remaining choices. The packet moved to shape.
- 2026-12-21 — Verified rollback and restart in isolated databases, transfer between two browser tabs and a live Electric refetch. Benjamin reiterated that the application is local-only.
- 2026-12-21 — Recorded eight delegated choices, five reports and the brief for a CSV rehearsal, followed by comparisons, sharing and workbook recovery.
- 2026-12-21 — Checked the manual Match and partial coverage examples against the real reader. Review tightened sign-out across organizations, duplicate begin, uncertain Undo and verification of a local copy. Browser upgrade trials passed in both engines.
- 2026-12-21 — Benjamin confirmed the brief and all eight delegated choices. The packet graduated to the unstarted `offline-import-draft` goal. No implementation or deployment was launched.
- 2026-12-23 — The [local journey](https://github.com/beep-effect/inventory-import/pull/2306) landed with cold restart, worker recovery and scoped cleanup checks. The [ordinary importer](../../goals/offline-import-draft/history/2026-12-22-journey.md#worker-results-on-december-22) still reached its stored Result separately.
- 2026-12-24 — The [rehearsal on merged main](../../goals/offline-import-draft/history/2026-12-24-main.md) passed with the updated local accounts and PGlite. Reconnect left shared drafts, items and activity unchanged.
- 2026-12-29 — Benjamin chose to build [all three remaining goals, in order](decisions/2026-12-29-all-three-local-first-goals-are-built-in-order.md). They run locally, with nothing deployed.
- 2026-12-29 — Opened [`inventory-comparison-feed`](../../goals/inventory-comparison-feed/SPEC.md) after checking its plan against the code. The feed’s source is now `itemRow`, and hosted resources are out of scope.
- 2026-12-29 — Opened [`offline-import-sharing`](../../goals/offline-import-sharing/SPEC.md) after checking its plan against the code. One question on when the device lets go of a shared draft is open for Benjamin.
- 2026-12-29 — Opened [`offline-import-readiness`](../../goals/offline-import-readiness/SPEC.md) after checking its plan against the code. The offline page still accepts only the sample, so a real CSV is as new as a workbook. Three questions are open for Benjamin: where the offer appears, in which browsers, and when a workbook asks for its sheet.
- 2026-12-29 — Benjamin answered the three. Offline import is offered [in the normal app, off by default](../../decisions/2026-12-29-offline-import-is-offered-in-the-normal-app-off-by-default.md) and [in Chromium browsers only](../../decisions/2026-12-29-offline-import-is-offered-in-chromium-browsers-only.md). A workbook with several sheets [asks which one to read first](../../decisions/2026-12-29-an-offline-workbook-asks-which-sheet-to-read-first.md).
