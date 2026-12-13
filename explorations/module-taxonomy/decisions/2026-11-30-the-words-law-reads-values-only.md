---
type: Decision
title: "the words law reads values only: a type or a schema class named ...Words passes"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/wordsCode.ts
---

Under [four smaller conventions](2026-11-29-four-smaller-conventions-join-the-ui-grammar.md), `...Words` is a table of
constants in a `.data.ts` file and a function that builds a sentence is named `...Sentence`. Counted on 2026-11-30
for step 6 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md): besides about 46 values, the name `...Words` is
carried by two schema classes (`ReviewWords`, `SourceWords`), two types (`RefusalWords`, the form package's `Words`)
and two token schemas with their decoders (`FieldWords`, `SearchWords`). Asked by dialog, the recommended option
first. He chose the recommended option.

- Question: does the words law read type-level names?
- Answer: "Values only (Recommended)": a type or a schema class named `...Words` is a table's shape and passes. The
  two token schemas and their decoders are refused, since they are no table. The ledger starts at about 50,
  `noticeWords` among them [as ruled](2026-11-30-noticewords-is-renamed-with-catalog-web.md).
- Rationale: the convention is about what a value named `...Words` holds; a shape has no cells to check. Rejected:
  "Every name" (about 54, and four type names change); "Values that are not schemas" (about 46; `FieldWords` and
  `SearchWords` keep their names).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, `words`.
- Reverse: widen or narrow what the law reads; its ledger takes the difference.
