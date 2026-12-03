---
type: Decision
title: "for a schema or a model block the annotation description is the summary, and a fixer writes it as the JSDoc lead"
date: 2026-12-03
state: answered
---

Raised by research [05](../research/05-annotations-as-documentation.md): 1,079 schemas and blocks carry a JSDoc
summary and an annotation `description` that say the same thing twice, 246 of them word for word; the identity
exploration already requires the description by type. He was asked by dialog, with the recommended option first,
and chose it.

- Question: for a schema or an `@alchemy.run/domain` block, which text is the source?
- Answer: "Annotation is the source (Recommended)". The annotation `description` is the only hand-written summary
  of a schema or a block. A fixer writes it as the first line of the JSDoc block, so hover still shows it, and a law
  refuses drift. The JSDoc keeps **When to use**, **Details**, **Gotchas** and the examples. Functions, types and
  services stay JSDoc only.
- Rationale: the annotation already reaches OpenAPI, the AI tools and the CLI, and the type already requires it.
  Rejected: "JSDoc is the source" (the runtime text would depend on a generator); "Both by hand, a law compares"
  (every summary still typed twice); "Annotation only, no JSDoc lead" (hover shows no summary).
- Reverse: stop the fixer and let the lead be written by hand; the law then compares the two.
