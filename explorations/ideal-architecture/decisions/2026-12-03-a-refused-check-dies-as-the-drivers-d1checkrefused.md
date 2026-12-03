---
type: Decision
title: "a refused check dies as the driver's D1CheckRefused"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md), step 4. [A refused check is a named
defect](2026-12-03-a-refused-check-is-a-named-defect.md) said the driver dies with an `Invariant` naming the table and
the check. `Invariant` lives in `@inventory/kernel`, and `@beep/d1` is a driver, which may import only drivers and
the foundation; the die law allows "an `Invariant` or another tagged error". He was asked by dialog, with the
recommended option first, and chose it.

- Question: "Your decision says a refused table CHECK dies with an Invariant naming the table and the check. But
  Invariant lives in @inventory/kernel, and @beep/d1 is a driver that may import only drivers and the foundation.
  What should a refused check die with?"
- Options: "D1CheckRefused in the driver (Recommended)" (the driver's own tagged defect `D1CheckRefused { table,
  check }` beside `D1BatchMismatch`, a few lines in `D1.run` and `D1.batch`); "Move Invariant to the foundation";
  "Typed error, hosts map it".
- Answer: "D1CheckRefused in the driver". `D1.run` and `D1.batch` die with `D1CheckRefused { table, check }` when
  D1's message names a check that decodes as a `CheckName` (`<table>_<column>_<rule>`). Everything else stays the
  `D1Error` at `execute` it was: an unnamed check, `UNIQUE`, `NOT NULL`, `FOREIGN KEY`. The defect holds no bound
  value and nothing else of D1's message; a batch still writes nothing. The person sees the "on our side" sentence
  with a reference, as for any defect.
- Rationale: it names the table and the check as the first decision asks, and nothing in the dependency rules
  changes. Rejected: "Move Invariant to the foundation" (a wider change outside this goal) and "Typed error, hosts
  map it" (every store repeats the same mapping).
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md), step 4.
- Reverse: once `Invariant` is in a foundation package (its move to `@beep/schema` is answered in
  [Invariant moves to @beep/schema](2026-12-01-invariant-moves-to-beep-schema.md) and not built yet),
  `D1CheckRefused` can become one; the die stays where it is.
