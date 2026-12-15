---
type: Decision
title: "Fn keeps three unsafe asserts"
date: 2026-12-15
state: answered
decides: goals/knowledge-substrate-ports#6
chose: benjamin
asked: dialog
options:
  - "unsafeAssert via patch"
  - "Drop Fn from exiftool"
recommended: "unsafeAssert via patch"
answer: "unsafeAssert via patch"
---

# Fn keeps three unsafe asserts

I chose; the agent recommended the same.

## Question

Wave C vendors beep-effect's `Fn` module into `@beep/schema` for the exiftool driver, whose argument builders upstream
builds on it. Upstream's `packages/foundation/modeling/schema/src/Fn/Fn.schema.ts` writes three `as` casts, which the
assertions law refuses. I first chose to add the file to the assertions law's list of vendored kit files, with its two
clone groups ignored as the kit's other clones are. That list needs a line in the schema package's assertions ledger,
and the ledger takes no file main does not already list, so the route cannot land. The route that admits a claim with
an answered decision is an `unsafeAssert` call whose reason this decision quotes. Spell the casts that way through a
vendor source patch, or drop `Fn` and write exiftool's builders as plain functions?

## Answer

Spell them as `unsafeAssert` calls through a recorded vendor source patch. `Fn` behaves exactly as upstream; only the
spelling of each claim differs, and the patch is unnecessary once beep-effect types these without a cast. The two
clone groups inside `Fn.schema.ts` (`dup:9572e307` and `dup:fe689eaa`) are ignored as the kit's other vendored clones
are, as my first answer said.

The three approvals in `packages/foundation/modeling/schema/src/Fn/Fn.schema.ts`, each counted once:

- "S.overrideToEquivalence gives back a schema of a wider type; it is the same schema, whose values of Never are all equal."
- "implementEffect is one of two no-argument handler signatures, picked by whether the error schema is Never; FnSchemaNoArg names the two as one member."
- "implementEffect is one of two unary handler signatures, picked by whether the error schema is Never; FnSchemaUnary names the two as one member."
