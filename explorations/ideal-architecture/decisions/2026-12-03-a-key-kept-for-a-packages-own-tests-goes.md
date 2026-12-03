---
type: Decision
title: "a key kept for a package's own tests goes, and the tests import by a relative path"
date: 2026-12-03
state: answered
---

Raised by [goals/public-surface](../../../goals/public-surface/SPEC.md), step 4, from
[the census](../research/06-public-surface-census.md). He was asked by dialog, with the recommended option first,
and chose it.

15 export keys open a file under `internal/`. Seven are read only by the owning package's own tests
(`@inventory/catalog-host/ImportRows`, by 5 of its tests) and one, catalog-host's `./AuditLine`, is read by nothing.

- Question: what happens to those 8 keys?
- Answer: "Drop them; tests go relative (Recommended)". The 8 keys are removed, and each test imports the internal
  file by its relative path, as [imports.md](../../../docs/standards/imports.md) IM-4 already says.
- Rationale: nothing a consumer reads changes, and a key is for a consumer. Rejected: "Move the files out of
  internal/" (8 more public modules nobody else reads) and "Keep them, as a ledger" (8 standing exceptions).
- Lands with: [goals/public-surface](../../../goals/public-surface/PLAN.md): catalog-host's four (`./ItemRow`,
  `./AuditLine`, `./ImportRows`, `./Pieces`) at step 6; catalog-web's four (`./ImportWords`, `./ItemText`,
  `./CellDrafts`, `./TableViewState`) at step 12, after goals/ui-grammar's step 12. The other seven keys into
  `internal/`, which another package reads, are not settled by this answer.
- Reverse: put the keys back.
