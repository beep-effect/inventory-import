---
type: Decision
title: "A value type's identity is checked at run time, and a test holds every kit to no problems"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "At run time, plus a test"
  - "State the id in code"
recommended: "At run time, plus a test"
answer: "At run time, plus a test"
---

Question: a named value type (a SKU, a unit cost) is matched by its schema's identifier, which is an annotation
and no part of the TypeScript type. Two value types carrying one identifier, or one carrying none, compile. How is
that caught?

Answer: at run time, in two places, and by a test. The kit keeps the first entry for an identifier and lists the
later one, or one without an identifier, among its problems. The adapter refuses a field whose value type does not
fit the field's structure (an integer value type on a text field). A test holds every kit to an empty list of
problems.

Rationale: the kit and the adapter read one table of value types, so they cannot disagree, and nothing more is
written where a value type is declared. Rejected: stating the identifier in code as a literal beside the schema,
with a duplicate within a kit refused by the compiler; it catches the mistake earlier, at the cost of the
identifier written twice and of type-level machinery whose errors are hard to read.

Reverse: `ValueType.of` takes the identifier as a literal and checks it against the annotation.
