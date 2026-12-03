---
type: Decision
title: "annotate's one compiler claim is an unsafeAssert with one approved ledger entry"
date: 2026-12-03
state: answered
superseded_by:
  - "explorations/identity/decisions/2026-12-03-the-one-claims-approval-names-its-file-and-reason#the reason written as a placeholder, and no file named"
---

Raised by the review of `scratchpad/experiments/identity/Identity.ts`. `$I.annotate` copies a schema's statics onto
the schema Effect rebuilds, and returns it typed as the rebuilt schema with those statics. The compiler cannot see
the copy, so the file held one `as`, which `assertions:check` refuses in owned code
([docs/laws.md](../../../docs/laws.md), "Type assertions"). He was asked by dialog, with the recommended option
first, and chose it.

- Question: how is the one claim written?
- Answer: "unsafeAssert, one entry (Recommended)". `unsafeAssert<Annotated<Schema>>(rebuilt, "<reason>")` from
  `@beep/unsafe-assert`, with one entry in the new package's `ledgers/unsafe-asserts.json`. Benjamin approves that
  entry by this answer. `annotate` behaves as tested: statics kept in any order.
- Rationale: it is the repository's own tool for a typing gap a library's types cannot express, counted and with
  its reason beside it. The vendored package's `ledgers/assertions.json` (39 assertions in seven files, `Id.ts` 22
  of them, `internal/schemaStatics.ts` one for this same copy) is deleted at the close, so the repository's total
  falls. Rejected: "No copy, an order rule" (no claim at all, but it takes back
  [three verbs](2026-12-03-three-verbs-on-the-composer.md)'s "keeps a schema's statics in any order", makes the fix
  reorder existing pipes, and was not tested on `LiteralKit`'s statics) and "A lint override" (the override list
  is for vendored files, and no list may grow).
- Reverse: delete the copy and the claim, have `annotate` return Effect's rebuilt schema, and add the law rule that
  `S.toTaggedUnion` and `withStatics` follow `$I.annotate`.
