---
type: Decision
title: "A free helper of one schema value breaks rung 5 even in the schema's own file"
date: 2026-12-03
state: answered
reversal: "Reword the trait to allow a free export in the schema's file and recount its verdicts."
---

Question: whether a pure function of one schema value breaks `behaviour-sits-on-its-schema` when it is a free export in the schema's own file, as `notImported(counts)` beside the `Counts` schema in `Counts.value.ts`. The trait said "not a free helper beside the business logic"; the reviewer counted the schema's file too, and its 25 verdicts on the trait rest on that.

Answer: yes, it is a static: `Counts.notImported`. The verdicts stand, the trait's words are tightened to say so, and the places the models found are real work for a later sweep. "I chose; the agent recommended the same."

Rationale: crispen's rung 5 says `largestOf(picture)` becomes `Picture.largest(picture)` wherever it lives. Rejected: the schema's own file is fine (most verdicts would flip), and a static only for an `S.Class` or `S.Opaque`.
