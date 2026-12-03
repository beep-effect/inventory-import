---
type: Decision
title: "the Effect Schema is the source; the table sits beside it"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). A host decodes rows today through branded `S.Opaque` structs with Option, `D1Instant` and `BooleanFromBit`. He was asked by dialog, with the recommended option
first, and chose it.

- Question: what is the source of truth between a Drizzle table and the row schema a host decodes with?
- Answer: "Schema first, table beside it (Recommended)". The Effect Schema stays the source. The table is written beside it, the check helper deriving what it can. A parity test in the app compares each table's columns with its row schema's encoded fields, and a zero-diff check compares the tables with a database built from the migrations.
- Rationale: it keeps schema-first and the decode boundary. The test sits in the app because only its turbo hash covers both the hosts and the migrations. Rejected: "derive schemas from tables" (`createSelectSchema` gives plain structs: no brands, null for Option).
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: derive one from the other when a tool keeps brands and Option.
