---
type: Decision
title: "a schema and its type twin are one record under one category, and every export has a category"
date: 2026-12-03
state: answered
---

Raised by research [10](../research/10-a-category-taxonomy.md): a schema and its type or namespace twin are tagged
separately 648 times, and 414 times the type says `models` while the value says `schemas`; decision 18 of
module-taxonomy limited `@category` to a model's block files, yet 537 files carry one. He was asked by dialog, with
the recommended option first, and chose it.

- Question: how are a twin and the reach of `@category` held?
- Answer: "One record per shape, every export (Recommended)". A schema and its twin are one record in the model
  under one category; the 648 twin tags are deleted and the twin needs no block of its own. Every export has a
  category, generated where the form decides.
- Rationale: one shape has one heading on its page, and every page of the reference needs its records grouped.
  Rejected: "Two records as Effect, every export" (one shape keeps two headings); "One record, decision 18 kept"
  (non-block modules grouped by form alone).
- Supersedes: decision 18 of `explorations/module-taxonomy/DECISIONS.md`. Departs from Effect's model, which keeps
  the twin as its own record, so the port gains a merge step.
- Settles: the 2,341 doc blocks on an `Encoded` namespace or a `typeof X.Type` alias
  (research [11](../research/11-a-judged-sample-of-comments.md)) are not written; the law that requires a block on
  an export exempts a twin.
- Reverse: split the record in the model and require a block and a category on the twin.
