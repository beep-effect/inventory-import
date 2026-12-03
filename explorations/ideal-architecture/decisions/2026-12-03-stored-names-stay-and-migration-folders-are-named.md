---
type: Decision
title: "stored names stay, and a migration folder is named for what it does"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). Stored tables and columns are camelCase (`itemRow`, `organizationId`). drizzle-kit names a folder with a random adjective and hero unless it is given a name. He was asked by dialog, with the recommended option
first, and chose it.

- Question: do stored names change, and how are migration folders named?
- Answer: "Keep names; named folders (Recommended)". Every stored table, column and index name stays; a Drizzle column key equals its SQL name, with no casing transform. A new folder is `<timestamp>_<snake_case name>`, the name required. A re-housed folder keeps its old name after the timestamp.
- Rationale: no stored data is touched, and a failed deploy names a folder a person can read. Rejected: random folder names, and renaming everything to snake_case.
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: a rename migration, table by table.
