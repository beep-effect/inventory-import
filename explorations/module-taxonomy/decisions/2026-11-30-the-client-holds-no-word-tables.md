---
type: Decision
title: "the client holds no word tables"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/test/Words.test.ts
---

[Four smaller conventions join the UI grammar](2026-11-29-four-smaller-conventions-join-the-ui-grammar.md) puts a
`...Words` table in a `.data.ts` file, and [the words law reads values only](2026-11-30-the-words-law-reads-values-only.md).
Building the law in step 6 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md) met `packages/client`: the
registry of kinds does not let the client's layer hold a `.data.ts`, so for a client file the law's sentence named a
file `laws block-files` refuses. On 2026-11-30 the client held no table, only `FieldWords`, a token schema the law
lists as no table, so no ledger number rested on the answer. Asked by dialog, the recommended option first. He chose
the recommended option.

- Question: what does the words law say of a `...Words` table in `packages/client`?
- Answer: "The client holds no word tables (Recommended)": in a package whose layer holds no `.data.ts` the law still
  refuses a function and a non-table named `...Words`, and it tells a table to move to the web package that shows the
  words. The registry is unchanged.
- Rationale: words are for a screen, and the client has none; the two laws never disagree. Rejected: "The client may
  hold a .data.ts" (the registry's `data` kind gains a layer nobody uses today, and every law that reads the registry
  follows); "Leave it until it happens" (the first person to put a table in the client is told to write a file
  block-files then refuses).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, the `words` pull request.
- Reverse: add `client` to the `data` kind's `heldBy`; the law's sentence follows by itself, since it asks the registry.
