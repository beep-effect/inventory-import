---
type: Decision
title: "An unchecked value is decoded or proved"
date: 2026-11-30
state: answered
---

R6 of [shape-rules](../../../goals/shape-rules/SPEC.md) says a struct built from data "not validated yet" is
`X.make({…}, { disableChecks: true })`. 163 places in code that is not a test do so (at `29c0ac0c`), and so a value
typed as a schema's class can be invalid. Asked by dialog on 2026-11-30, for
[reference-grade](../../../goals/reference-grade/SPEC.md). He chose the option the agent recommended.

- Question: what is the rule for a place that builds a value with `disableChecks: true`?
- Answer: "Decode or prove (Recommended)". Data not yet validated goes through the schema's decode, and the caller
  handles the refusal. The unchecked constructor stays only where the value was just decoded, or read from storage
  through a schema, and a law holds that. This replaces R6's sentence on data "not validated yet".
- What it may change: a place where a value past a bound flowed on to a later check now meets the refusal where the
  value is built. Each such place is listed, with the check it reached before, ahead of the change; one that would
  change what a person sees is put to Benjamin.
- Rejected: one named helper for each reason (nothing behaves differently, and a typed value can still be invalid).
  Leaving R6 as it is.
- Where: reference-grade's step 5: the law and its ledger first, the rule written into
  `docs/standards/schema-first.md`, then a package a pull request.
- Reverse: restore R6's sentence and delete the law.
