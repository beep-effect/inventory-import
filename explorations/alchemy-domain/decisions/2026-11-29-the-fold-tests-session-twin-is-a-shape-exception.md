---
type: Decision
title: "The fold test's Session twin is a service-shape exception, with the same reason as the domain's test session"
date: 2026-11-29
state: answered
reversal: "Remove the exception and move the twin to one shared module, or drop the fold test's read back through the Api."
---

Question: `packages/catalog/web/test/ReviewModelFold.fold.test.ts` sends each press through `CatalogMemberApi`, and
so needs its own `Session` twin, `Layer.succeed(Session, fn)`, whose value is a function with no members.
`service-shape:check` refuses it. The same twin in `packages/catalog/domain/test/session.ts` is already an exception
in `ShapeRules.check.ts`. How does it pass?

Answer: one exception entry for that file, one place, with `session.ts`'s reason. "I chose; the agent recommended
the same."

Rationale: the smallest change, and the twin stays in test code, out of every bundle. Rejected: one shared twin in
an exported `src/Actor/Session.memory.ts` (a sign-in-free session in `src`, leaning harder on the production identity
check); dropping the read back through the Api (losing the check that presses read back through `ImportReview` and
`ImportActs`).
