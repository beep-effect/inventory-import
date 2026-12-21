---
type: Exploration
title: Local-first inventory import
description: How an operator can work on a file without a connection and reconcile it with the organization’s inventory when back online.
status: active
stage: shape
next: Finish the evidence and shape the brief under Benjamin’s delegation.
---

# Local-first inventory import

A warehouse operator loses the connection while working on a spreadsheet. Which work can they finish, what survives closing the browser, and when can colleagues trust the result?

[Benjamin’s request](CAPTURE.md) starts with inventory import. The [earlier Alchemy work](../alchemy-domain/research/concepts/local-first.md) covers saving a review action before the server answers. This packet examines the rest of the journey, from opening a file without a connection to reconciling a draft with changes made elsewhere.

## Research

- [What survives a lost connection today](research/01-import-today.md) follows one item through the browser and server.

## Decisions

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

## Next question

Benjamin [delegated the remaining choices](CAPTURE.md). The first goal needs a clear boundary and a test of recovery with a real offline file.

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
