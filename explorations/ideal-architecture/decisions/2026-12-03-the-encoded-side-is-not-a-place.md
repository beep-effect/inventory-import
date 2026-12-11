---
type: Decision
title: "The encoded side is not a place: S.toEncoded(X).make with its checks off builds a draft"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/uncheckedCode.ts
---

This refines [an unchecked constructor stays only inside a schema's decode](2026-12-01-an-unchecked-constructor-stays-only-inside-a-schemas-decode.md),
which says where the law draws the line for [an unchecked value is decoded or proved](2026-11-30-an-unchecked-value-is-decoded-or-proved.md).
Step 5 of [reference-grade](../../../goals/reference-grade/PLAN.md) found one place that neither a decode nor a
checked `make` can take: `filled` in `packages/foundation/ui-system/form/src/Form.rules.ts`, which opens every form
built on `@inventory/form` with `S.toEncoded(schema).make(initial, { disableChecks: true })`. Its value is the
form's draft, on the schema's encoded side, and a blank (an empty Name, say) is meant not to be valid until the person
fills it; the form decodes the draft through the schema on submit. With its checks on, that `make` throws for a blank
(tried 2026-12-03 for a plain field and a codec field), so every form opening with a blank would break. Asked by dialog
through the orchestrator on 2026-12-03. I chose; the agent recommended the same.

- Question: how does a form's opening lose its unchecked constructor?
- Answer: "Encoded side isn't a place (Recommended)". SF-11 holds a value typed as a schema's class, and a `make` of
  `S.toEncoded(X)` builds the encoded type, a draft. The law reads it from the syntax tree, only where the `make`'s
  receiver is a call of `S.toEncoded`, so no list of places is named. The agent's reason: "it is what the rule already
  means, it is read from the syntax tree as the decision asked, and no list is named."
- Rejected: a `Draft` schema derived from each form's schema, its fields' checks stripped and its blanks carried over
  by hand (no rule change, but a walker over Effect's syntax tree of schemas in the form package, and every form's
  values typed anew); building the opening from the constructor defaults read off the schema without `make` (brittle
  against Effect's internals); keeping the line in the form package's ledger for good (step 5 would never reach zero).
- What a person filling a form sees: nothing changes. Forms open with the same blanks and say what is wrong on submit.
- Where: `docs/standards/schema-first.md`, SF-11; `packages/tooling/tool/cli/src/commands/Laws/internal/uncheckedCode.ts`
  and its test; the form package's `ledgers/unchecked.json`, deleted.
- Reverse: the law reads the encoded side's `make` as a place again, and the form's opening takes one of the rejected
  ways.
