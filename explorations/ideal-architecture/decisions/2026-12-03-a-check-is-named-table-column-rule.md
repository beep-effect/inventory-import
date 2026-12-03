---
type: Decision
title: "a check is named <table>_<column>_<rule>"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). All 52 checks today are unnamed; drizzle requires a name, and D1's message carries it. He was asked by dialog, with the recommended option
first, and chose it.

- Question: how are checks named?
- Answer: "<table>_<column>_<rule> (Recommended)", in our camelCase, as the indexes are named: `item_uom_known`, `item_quantityOnHand_count`, `importBatchRow_takeBack_together`.
- Rationale: a stable name that a log line or a test can match without showing a row. Rejected: snake_case with a `_check` suffix (beep-effect's form) and numbered names.
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: rename in a rebuild migration.
