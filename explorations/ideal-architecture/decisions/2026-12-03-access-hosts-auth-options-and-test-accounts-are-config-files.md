---
type: Decision
title: "access-host's AuthOptions and TestAccounts are .config.ts files"
date: 2026-12-03
state: answered
---

Raised by [goals/public-surface](../../../goals/public-surface/PLAN.md), by the fix lane of step 6. He was asked by
dialog, with the recommended option first, and chose it.

`AuthOptions` and `TestAccounts` are read by `apps/model` and `apps/inventory`, so they left `internal/`
([internals.md](../../../docs/standards/internals.md) PS-2) and need a public kind. The host layer has no schema, data
or rules kind. `TestAccounts` holds the five local test accounts and the shared test password: data, not settings.

- Question: which kind do the two files have?
- Answer: "Keep both .config.ts (Recommended)": `src/AuthOptions.config.ts` and `src/TestAccounts.config.ts`. The
  keys `./AuthOptions` and `./TestAccounts` and every importer stay as they are.
- Rationale: no change to the kind registry. `AuthOptions` fits `config`; `TestAccounts` is a stretch, and this
  entry records it as one. Rejected: "TestAccounts.data.ts" (the host layer would gain the `data` kind) and
  "TestAccounts.test-layer.ts" (the file is seed data and a schema, not a Layer).
- Lands with: goals/public-surface, step 6.
- Reverse: give the host layer the `data` kind and rename `TestAccounts`.
