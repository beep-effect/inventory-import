---
type: History
title: "The unchecked constructor ledger is empty"
description: "The last ledger deletion, the remaining permitted calls and the checks run against main on December 15."
---

# The unchecked constructor ledger is empty

[Commit 24377594](https://github.com/beep-effect/inventory-import/commit/24377594f23b07ea53ed5363e8400a1384a827cd)
deleted the catalog web ledger. [PR 1043](https://github.com/beep-effect/inventory-import/pull/1043)
merged at `167afaf948`. At main `79fab319def523bc24acc2abe7595009c93d5729`,
`git ls-files '*ledgers/unchecked.json'` printed nothing. The check registry in
`LedgerLaws.schema.ts` includes unchecked. The CLI's scoped run of `Unchecked.test.ts`,
`Ci.test.ts` and `ReferenceWorkflow.test.ts` passed all 42 tests.

```text
$ bun run beep laws unchecked
unchecked:check OK  no constructor's checks are turned off outside a schema's decode (apps/ and packages/ and scratchpad/ are read but tests and the kit's hashed files; the files in ledgers/unchecked.json are listed)
```

Four production calls still name the flag. The account seed in AccessState.memory and two stored row
decoders in DraftStore.adapter construct values inside decodes. The [form opening](2026-12-03-step-5-form.md)
uses the encoded side for an unfinished input, as [SF-11](../../../docs/standards/schema-first.md#sf-11-a-typed-value-is-decoded-or-proved)
allows. The old host note's final zero-column placeholder went away in
[the no-file change](https://github.com/beep-effect/inventory-import/commit/f9579aaa2a).

## Where validation can refuse a value sooner

- [Catalog domain](2026-12-03-step-5-catalog-domain.md) checks a search over 200 characters before
  constructing the change, preserving the order of errors from `checkCommand`. Upload completion checks the
  chunks and staging bounds before building the table, preserving their messages.
- [The reader](2026-12-03-step-5-reader.md) refuses cell text over 32,767 characters before staging.
  It checks row and column counts there too. The encoded head and chunks retain their size checks.
- [Catalog web](2026-12-04-step-5-catalog-web.md) checks draft edits on transition and requests before
  sending, and checks the staged head on both sides of the worker boundary. An empty chunk fails before the
  request. Items checks sorting and filters after address correction, preserving the overlong input messages.
