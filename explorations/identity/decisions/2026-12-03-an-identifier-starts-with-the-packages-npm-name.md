---
type: Decision
title: "an identifier starts with the package's npm name"
date: 2026-12-03
state: answered
---

Raised by the round-one research ([01](../research/01-composer-usage.md), [04](../research/04-stored-and-wire-exposure.md)).
He was asked by dialog, with the recommended option first, and chose it.

Today nine product packages root at `Id.make("inventory")...` and mint `@beep/inventory/access/web/...`, nine
foundation packages mint `@beep/csv/...`, and 61 service keys are written by hand as `@inventory/catalog-domain/...`.
The vendored composer refuses an `@inventory` base, which is why the kernel took `@beep/inventory/kernel` on
2026-11-18.

- Question: what does a package's identifiers start with?
- Answer: "The npm name (Recommended)". `@inventory/access-web/...`, `@beep/csv/...`. `src/internal/identity.ts`
  is one call that takes the name `package.json` gives, and a law compares the two.
- Rationale: one format, equal to `package.json` and to the keys already written by hand, checkable by equality.
  Nothing stored holds an identity string (research 04), so no stored data moves. What changes: the text of 400
  messages, the OpenAPI component rename (its expression is tied to `_beep_`), one log annotation and about 40 test
  lines. Rejected: "Keep @beep/inventory/..." (never equal to `package.json`; the 61 hand-written keys rewritten to
  it) and "A short local form" (a third format, equal to nothing).
- Supersedes: "kernel identity", 2026-11-18, in the frozen
  [ideal-architecture log](../../ideal-architecture/DECISIONS.md), whose reversal was "when `@beep/identity` gains a
  second root": the package is redesigned here instead.
- Reverse: change the argument of each `identity.ts` and the law's comparison.
