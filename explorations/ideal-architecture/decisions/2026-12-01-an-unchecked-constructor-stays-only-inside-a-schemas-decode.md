---
type: Decision
title: "An unchecked constructor stays only inside a schema's decode"
date: 2026-12-01
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/uncheckedCode.ts
---

[An unchecked value is decoded or proved](2026-11-30-an-unchecked-value-is-decoded-or-proved.md) keeps the unchecked
constructor (`X.make({…}, { disableChecks: true })`) only on a value just decoded, or read from storage through a
schema, and a law holds that. Step 5 of [reference-grade](../../../goals/reference-grade/PLAN.md) writes the law: it
reads every `disableChecks` in code that is not a test, 214 places on 2026-12-01 (163 at the baseline of 2026-11-30;
`catalog/web` grew from 46 to 100). Asked by dialog on 2026-12-01. I chose; the agent recommended the same.

- Question: how does the law tell an allowed place from a refused one?
- Answer: "Inside a schema's decode (Recommended)". A place is allowed only inside the `decode` of a schema
  transformation: an object literal's `decode` handed to `S.decodeTo`, `S.decode` or a call of
  `SchemaTransformation`'s. There the value was just decoded by the schema the transformation starts from, and a row
  read from storage is too once its mapper is a codec. The law reads it from the syntax tree, so no person judges a
  place. Every other place is rewritten to decode, or to `X.make` with its checks on.
- Rejected: a list of named exceptions in the law's source, each mine to grant (every new mapper would need my yes,
  and a reason in a list can drift from the code it names); no unchecked constructor at all (a value just decoded is
  checked twice, which costs time on a large import's draft and rows).
- Where: `docs/standards/schema-first.md`, SF-11; `packages/tooling/tool/cli/src/commands/Laws/Unchecked.check.ts`
  and `internal/uncheckedCode.ts`; `ledgers/unchecked.json` in each package.
- Reverse: let the law read an exception list as well, and name each place there.
