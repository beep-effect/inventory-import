---
type: Decision
title: "a Drizzle table is its own kind, one a file, exported under its SQL name"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts
  - packages/tooling/tool/cli/test/Kinds.test.ts
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). No `table` kind existed, and a new kind is Benjamin's word
(module-taxonomy decision 17). He was asked by dialog, with the recommended option first, and chose it.

- Question: what file ending and export name does a Drizzle table take?
- Answer: "ItemRow.table.ts → itemRow (Recommended)". A new kind `table`: one table a file, the file named in
  PascalCase for its table, the const exported under the SQL table name
  (`export const itemRow = sqliteTable("itemRow", …)`), its indexes and checks in the same file. A `relations` kind
  is added when a query first needs one. drizzle-kit reads a glob of `*.table.ts`, never a barrel.
- Rationale: an ending says what the file is, and `schema` already means an Effect Schema. The export reads like the
  SQL in the adapters. Rejected: exporting `Table` as a namespace, and reusing the `schema` ending.
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: rename the files and drop the kind's row.
