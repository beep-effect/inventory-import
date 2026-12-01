---
type: Decision
title: "The upload's finish waits for DraftRows, so the staged table is never asked for before its rows exist: host-22 is met as built"
date: 2026-11-30
state: answered
---

**Decision:** host-22 asked that the staged table and an upload's pieces be answered only from rows staging itself
writes, never from a row a projection writes later. On main, the finish sends `StageImport` and then waits for the
`DraftRows` projection to write the import's row and pieces before it answers, and the table endpoint reads those rows.
Keep that, have the finish write its own staging batch and stop waiting, or let the table fall back to the uploader's
pending upload.

**Answer:** keep main's design and close host-22. I chose; the agent recommended the same.

**Why:** the finish answers only once its rows exist, so the page never asks for a table that is not there yet. A
member of another organization already gets "not found", and the piece guard reads only the upload's own row. Nothing
changes for the person; the finish takes as long as the projection. Rejected: a staging batch of the finish's own,
which would change how `DraftRows` moves the upload's rows and its once-only marker (decision 18), and a fallback to
the pending upload, which would let only the uploader read the table in that window.

**Where:** host-22 (`goals/alchemy-domain-uptake/INVENTORY.md`), the finish in `apps/inventory/src/server/` and the
table endpoint.
