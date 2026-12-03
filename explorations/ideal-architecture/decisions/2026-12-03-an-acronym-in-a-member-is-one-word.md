---
type: Decision
title: "An acronym in a PascalCase member is cased as one word"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Word case: Csv, Sku"
  - "All caps: CSV, SKU"
recommended: "Word case: Csv, Sku"
answer: "Word case: Csv, Sku"
---

Raised by [goals/pascal-case-literals](../../../goals/pascal-case-literals/SPEC.md). He was asked by dialog, with
the recommended option first.

- Question: how is an acronym cased inside a PascalCase member (`csv`, `xlsx`, `sku`, `http-error`)?
- Answer: "Word case: Csv, Sku (Recommended)": `Csv`, `Xlsx`, `Sku`, `HttpError`. "I chose; the agent recommended
  the same."
- Rationale: it is how Effect names its own (`HttpClient`, `HttpApi`, `Sql`, `Json`), and a word boundary stays
  visible in `HttpError`. Rejected: "All caps: CSV, SKU".
- Reverse: rename the members that hold an acronym.
