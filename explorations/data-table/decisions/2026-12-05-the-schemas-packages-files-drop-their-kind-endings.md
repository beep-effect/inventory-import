---
type: Decision
title: "The schemas package's files drop their kind endings"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/data-table#1
options:
  - "Drop the endings"
  - "One module per concept"
  - "Allow the endings for libraries"
recommended: "Drop the endings"
answer: "Drop the endings"
---

Question: 23 files of `@beep/table-schema` end `.model.ts`, `.behavior.ts`, `.policy.ts` or `.values.ts`, endings a
library may not hold under the block-files law. What happens?

Answer: the endings go in one mechanical commit: `Aggregation.model.ts` becomes `Aggregation.ts`,
`Aggregation.policy.ts` becomes `AggregationPolicy.ts`, and so on, with export keys, imports, documents and the
experiment updated. The concept names stay, as [decided](2026-12-05-the-ports-concept-names-are-kept.md). "I chose;
the agent recommended the same."

Rationale: a library names its files for their modules. Rejected: merging each concept's files into one module;
adding the four endings to the kinds registry for libraries, a repository-wide rule change.

Reverse: a new decision with another file layout.
