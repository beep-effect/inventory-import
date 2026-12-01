---
type: Decision
title: "DisplayName, Sentence and Instant move to @beep/schema"
date: 2026-12-01
state: answered
---

`packages/kernel/src/Text.schema.ts` holds `DisplayName`, `Sentence` and `Instant`. 61 files in 12 packages import
it. Asked by dialog on 2026-12-01. He chose the option the agent recommended.

- Question: which of the three leave the kernel?
- Answer: "All three to @beep/schema (Recommended)". None names the product. Each becomes one file in
  `@beep/schema`, as a local file (see
  [Wire moves to @beep/schema as a local file](2026-12-01-wire-moves-to-beep-schema-as-a-local-file.md)).
- Consequence: their schema names begin `@beep/inventory/kernel/Text/` today and show in the generated OpenAPI
  document. The names change root, so the document changes in names only. Stored rows and wire values do not change.
- Rejected: only `Instant` leaves (`Sentence` kept as a rule of this product's voice). All three to a package of our
  own.
- Reverse: move the three back. The OpenAPI names change back with them.
