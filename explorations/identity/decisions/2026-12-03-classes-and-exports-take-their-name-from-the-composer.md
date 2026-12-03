---
type: Decision
title: "every schema class and every exported schema takes its name from the composer"
date: 2026-12-03
state: answered
---

Raised by research [02](../research/02-unidentified-sites.md): in our own source 618 schema classes (272 with no
identifier), 395 exported non-class schemas (149 with none) and 277 module-local schema consts (206 with none). He
was asked by dialog, with the recommended option first, and chose it.

- Question: which schemas must take their name from the composer?
- Answer: "Classes and exports (Recommended)". Every schema class, exported or not, and every exported schema
  const: 1,013 places, about 750 to convert. A module-local const may stay unnamed. An `identifier` written by hand
  is refused everywhere, so a local schema that wants a name takes it from the composer.
- Rationale: a class with no identifier prints as its structure and a hand-written bare one collides (`RowPart`,
  `RowOutcome`); a local const is inlined where it is used. Rejected: "Every top-level schema" (206 names and
  descriptions invented for helpers nobody outside the file sees) and "Exports only" (a local class stays anonymous).
- Reverse: widen the law's rule to local consts, or narrow it to exports.
