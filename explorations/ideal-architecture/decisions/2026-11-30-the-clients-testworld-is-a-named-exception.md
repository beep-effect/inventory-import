---
type: Decision
title: "the client's TestWorld fixture is a named exception of the pattern-keys law"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/internal/patternKeysCode.ts
  - packages/tooling/tool/cli/test/PatternKeys.test.ts
---

[A UI package exports one pattern key per kind](2026-11-29-a-ui-package-exports-one-pattern-key-per-kind.md), but
for the exceptions the law names: the kit's vendored keys, the stylesheets, the kit's test helper `StorageTwin` and
catalog-web's test fixtures. The client also exports a test fixture, `./TestWorld`
(`packages/client/test/TestWorld.fixture.ts`), which 19 lines of catalog-web's tests import. Asked by dialog for
step 6 of [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), the recommended option first. He chose the
recommended option.

- Question: is `./TestWorld` a named exception too?
- Answer: "Yes, a named exception (Recommended)": the same kind of thing as `StorageTwin`, a test helper another
  package's tests read. The client's ledger starts at 15 keys and the key stays as it is.
- Rationale: a fixture is no kind of the grammar, and it already has its sibling among the exceptions. Rejected:
  "No, it is in the ledger" (16, and step 9 must find it a home a pattern key opens).
- Lands with: [goals/ui-grammar](../../../goals/ui-grammar/PLAN.md), step 6, `pattern-keys`.
- Reverse: take it off the law's exceptions; it joins the client's ledger.
