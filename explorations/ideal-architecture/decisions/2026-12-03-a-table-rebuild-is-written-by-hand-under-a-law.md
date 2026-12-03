---
type: Decision
title: "a table rebuild is written by hand, under a law"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). Any added or changed check makes drizzle-kit rebuild the table. Its rebuild turns foreign keys off with `PRAGMA foreign_keys=OFF`, which does nothing inside D1's migration batch: rebuilding `user`, `organization`, `item` or `confirmPlan` deletes their cascade children (reproduced on a scratch database: sessions 1 to 0), renumbers rowids, which breaks the item search index, and drops triggers. He was asked by dialog, with the recommended option
first, and chose it.

- Question: who writes the SQL that rebuilds a table?
- Answer: "Hand-written, under a law (Recommended)". drizzle-kit owns the snapshot and writes the additive migrations. Every table rebuild is a `generate --custom` migration written on migration 0008's pattern (copy `rowid`, children first, `PRAGMA defer_foreign_keys`, triggers recreated, the search index refilled). A law refuses `PRAGMA foreign_keys` in any migration, and a test proves the search triggers are there after migrating.
- Rationale: no stored row is lost, and the safe form is the only form. Rejected: "generated, then reviewed" (one missed review deletes rows on a deployed stage) and "tables are definitions only" (gives up the generated migrations he asked for).
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: drop the law and accept drizzle-kit's rebuild once it is safe inside a D1 batch.
