---
type: Research
title: Inventory of schema ownership patterns
description: Track code coverage, identifiable forms of misplaced operations and the evidence behind each check.
---

# Inventory

The audit starts at `96a00c8d0`. Three parallel lanes cover apps, non-tooling and non-foundation packages, and tooling plus foundation. The integrating lane owns root files, hidden tracked directories, scratchpad, policy references and cross-package reconciliation.

| Candidate | Evidence to collect | Control |
| --- | --- | --- |
| Codec or guard derived outside a named schema | Resolve the factory import and owning schema symbol, including aliases, callbacks and immediate application. | A generic reader accepting a schema parameter has no fixed owner. |
| Equivalence, equality or matcher helper | Identify the single subject, comparison semantics and any existing schema member. | A comparator over projections of two different types can express application policy. |
| Detached default, preset or initial value | Trace construction, meaning, freshness and use sites. | A test input or a request-specific configuration may resemble a canonical preset. |

For each family record representative file and line, total sites or a reproducible query, source owner, disposition, behavioral evidence and retained counterexamples. A text match starts review. Only a rule with enough evidence to distinguish its controls can fail a check.

## Coverage at the audit base

The Git index at `96a00c8d0` contains 3,497 paths ending in ts, tsx, cts, mts, js, jsx, cjs or mjs. Grouping by the first path component gives the following scopes.

| Scope | Files | Evidence |
| --- | ---: | --- |
| apps | 344 | [Application census](APPS.md) covers 343 TypeScript files. The remaining browser theme bootstrap is plain JavaScript without Effect Schema operations. |
| packages | 2,879 | [Product packages](PRODUCT.md) cover 1,651 TypeScript files. [Tooling and foundation](TOOLING.md) cover 1,228. |
| root | 3 | The deployment entry, shared Vitest config and trait config have no fixed schema-operation candidate. |
| .agents | 18 | The skill scripts, design assets and showcase examples have no Effect Schema operation binding. The maintained skill prose is part of the migration. |
| scratchpad | 253 | Experiments are outside the blocking law by [decision](../../explorations/ideal-architecture/decisions/2026-12-05-schema-operation-law-scope.md). |

The package counts include upstream copies. The law uses the vendoring manifests to distinguish hashed files from locally maintained files in the same package. It also reads rendered templates to check the code that a future consumer receives. Raw match counts in the lane reports use different units and cannot be added as a count of violations.

## Shared representations and false positives

The unconfigured `S.fromJsonString(S.Unknown)` contract is now `UnknownValue.FromJson` in `@beep/schema/Wire`. A schema with a domain decoder, a JSON pretty printer with spacing options, or a row with a JSON-valued field has a different contract. A valid arbitrary JSON value, malformed text and a non-serializable value exercise the shared view. Test-only arbitrary generation remains in tests by [decision](../../explorations/ideal-architecture/decisions/2026-12-05-test-generators-stay-in-tests.md).

## Error translation

A pure translator receives a known failure and explicit context and returns its tagged error. In the [database reset](../../apps/inventory/cli/src/commands/Db/Reset.command.ts), `CommandFailed.mapRemoveError(state)` keeps both the operation and the file visible. Its typed builder calls the same constructor that formats diagnostics elsewhere. Repeated message templates with the same error constructor are audit candidates. A detached alias of an existing schema mapper can be refused deterministically. A retry, fallback, service lookup or decision to ignore a failure belongs with the workflow. The [naming decision](../../explorations/ideal-architecture/decisions/2026-12-05-schema-owned-error-translations.md) and [CLI tests](../../apps/inventory/cli/test/CliErrors.test.ts) cover the distinction.

## From a candidate to a regression test

| What the old caller did | How the owner now reads | What the check needs to establish |
| --- | --- | --- |
| Passed `S.decodeUnknownEffect(S.Array(LedgerRow))` to `Effect.flatMap` | [The ledger reader](../../apps/inventory/cli/test/MigrateLedger.slow.test.ts) passes `LedgerRow.Collection.decodeUnknownEffect`. | The operand is the ordinary array of a resolved, maintained row schema. Empty, order and duplicate semantics stay the same. |
| Built a JSON text codec each time a known payload crossed storage | [QueuedReviewAct](../../packages/catalog/web/src/Draft/values/QueuedReviewAct.value.ts) exposes `QueuedReviewAct.FromJson`. | Follow the domain operand through its imports and aliases. A syntax-only reader must still accept arbitrary JSON. |
| Compared or guarded a document fragment inside an API-document comparison | [DocumentPart](../../apps/inventory/src/api/v1/Document.rules.ts) supplies `.is` and `.equivalence`. | Equality of two checked fragments is distinct from the comparison's fallback on other values. |
| Constructed well-known defaults beside a consumer | [XlsxReadOptions](../../packages/foundation/modeling/xlsx/src/XlsxOptions.schema.ts) exposes `.default`, and [Cell](../../packages/catalog/domain/src/Reading/values/Cell.value.ts) exposes `.empty`. | A detached alias or a provably identical scalar construction can be refused. A preset's meaning, fallbacks and freshness need review. |
| Gave a decision helper a second name at module scope | Callers use `RowDecision.fromFlags`, `.toFlags` and `.fromParts`. | Trace the subject and dependencies. Deriving a named parser or alias admits a deterministic check. Deciding where a hand-written algorithm belongs requires reading its behavior. |

Run `bun run beep laws schema-operations` at the repository root to repeat the blocking census. The same check reads generated package and scratch templates in memory. Its [fixtures](../../packages/tooling/tool/cli/test/SchemaOperations.test.ts) contain cases for symbol aliases, shadowed names, operation modes, collection and JSON views, mutable values and structural lookalikes. The [app census](APPS.md), [product census](PRODUCT.md) and [tooling census](TOOLING.md) retain the wider judgment-based searches and their dispositions.

## Patch proof syntax controls

The prover's [schema guard patch](../../packages/patches/alchemy-symbolic/03-a-schemas-own-guards.patch) reads the
source expression `Schema.is(Schema)(value)`. Its [guard aggregates](../../packages/patches/test/alchemy-symbolic/03-a-schemas-own-guards/)
exercise the native expression on classes, fields, checks, unions, tuples and deliberately unsupported values.
The [UTC and identifier proof](../../packages/patches/test/alchemy-symbolic/09-utc-day-and-kernel-id/Stamp.aggregate.ts)
also exercises the native expression for an anchored identifier check.

Each retained guard has a `schema-operation-proof` block comment inside its schema argument. The comment names the
matching patch and the behavior proved at that site. The allowance applies to that one applied Effect guard
factory in its proof aggregate. The law fixture verifies that the next unmarked call, a mismatched patch name and
the same comment outside the proof directory still produce findings. The ordinary patch test readers now use the
class's guard, the test project's codec or Effect's schema fixture verifier. All 34 affected patch tests passed.

## Changes that landed during publication

The census against the integration with `53cbd83fc` included the new Docs app, its shared model package, the browser handoff and trial output readers, the refactored CSV parser, and the rematch replay guard. All 363 app TypeScript files and 858 changed product TypeScript files passed the symbol check after migration. Seven foundation package checks, 164 CSV cases and 216 XLSX cases passed. The CSV header writer uses the nonempty headings view with the low-level parser so the writer still receives a schema issue on failure.

The `S.declareConstructor` callback for row decisions receives its parts schema as an argument. Its parser depends on that argument and the caller's parse options. It remains in the callback under the generic-schema rule.
