---
type: Decision
title: "`verified` is allowed on a Guide and on a Standard"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Allow it on Guide and Standard"
  - "Refuse it until someone needs it"
  - "Allow it on every type"
recommended: "Allow it on Guide and Standard"
answer: "Allow it on Guide and Standard"
reversal: "Take `verified` out of the two schemas, so the key is refused until a file needs it."
---

Question: [a type carries what its files carry today](2026-12-03-a-type-carries-what-its-files-carry-today.md), so step 4 of [`documents-graph`](../../../goals/documents-graph/SPEC.md) refuses a frontmatter key no file of the type has. No document has `verified` yet, and `docs/standards/honest-reporting.md` says the reviewer of a page adds it. The first review that wrote it would fail the check. What does the schema do with `verified`?

Answer: a `Guide` and a `Standard`, the two types that carry `status` and `generated`, may also carry `verified`, shaped like `generated`: who and when. No file changes. He was asked by dialog, with this option first. "I chose; the agent recommended the same."

Rationale: the standard stays workable for one declared key that no file uses yet. Rejected: refusing it until a file needs it, which makes the first reviewer change the schema in the same pull request; and allowing it on every type, which declares it on thirteen types whose pages are never reviewed that way.

Lands with: [`documents-graph`](../../../goals/documents-graph/SPEC.md), step 4.
