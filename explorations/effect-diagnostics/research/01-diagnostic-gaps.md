---
type: Research
title: Seven gaps to test against the installed Effect checker
description: Candidate rules, control cases and the limits of the initial compiler and runtime experiment.
---

# Seven gaps to test against the installed Effect checker

The [lintEffect rules at 42f672a](https://github.com/Tradedal/biome-effect-linting-rules/tree/42f672a/rules) supplied 51 patterns. The review compared them with the 156 entries in the Oxlint schema for @effect/tsgo 0.76.0, [our configured severities](../../../tsconfig.base.json) and our own laws. The [pins](../../../package.json) still specify Effect 4.2.1 and Oxlint 1.95.0. Only the first candidate has a demonstrated runtime failure in the experiment. No repository-wide incidence or precision estimate follows from it.

## Reproduce the missed update

At 916e243f80 a scratch project extending the root tsconfig.base.json ran through effect-tsgo tsc with no emit. With a writable counter from effect/reactivity/Atom, the compiler accepted both expressions below.

```ts
Effect.sync(() => Atom.set(counter, 1)).pipe(Effect.asVoid)
Effect.sync(() => Atom.set(counter, 1)).pipe(Effect.as("done"))
```

Run each as an assigned program to isolate it from floating-expression checks. Supply the same fresh AtomRegistry to the program and the observation. The original runtime trial read zero initially, zero after the asVoid program and one after executing Atom.set directly. Repeat with a fresh registry per case and dispose it. Keep controls for TS377001 (discarded generator yield result), TS377020 (nested Effect in an explicit void channel) and TS377082 (Promise in sync). Failure of those controls invalidates a claim that the checker missed the case.

## What to report and what to leave alone

| Candidate and source | Positive fixture | Negative fixture or limit |
| --- | --- | --- |
| no-discarded-nested-effect from warn-effect-sync-wrapper and no-atom-registry-effect-sync | A sync thunk returns an Effect whose success is immediately discarded with asVoid or replaced with as | Synchronous registry.set, intentional flatten, saved inner Effect, unrelated sync method |
| prefer-schema-derived-guard from no-manual-data-guard | A predicate claims an existing schema type from unknown by testing only one property | Schema declarations, schema guards, known union narrowing, genuine nominal checks. Decode encoded input before using the result. |
| no-unchecked-schema-update from no-naked-object-state-update | A Ref update rebuilds schema-owned state and changes a constrained field without validation | Already validated replacement, ordinary records, original state. Check the state slot of modify. Test Opaque separately from class spread. |
| no-redundant-option-coalesce from no-fromnullable-nullish-coalesce | O.fromNullishOr receives a value coalesced to null or global undefined | Meaningful fallback, shadowed undefined, unrelated method, comments that a fix would lose |
| no-atom-write-in-render from no-render-side-effects | A component invokes a known atom setter immediately, including in a synchronous match arm | Handler passed for later use, pure JSX projection, construction of a lazy Effect |
| no-invalid-as-absence from no-unknown-boolean-coercion-helper | A present malformed flag and an omitted field take the same path at a strict input boundary | Deliberate filtering, supported wire conversions and explicitly lossy readers |
| prefer-sequential-effect-composition from no-effect-all-step-sequencing | Fixed sequential tuple of void commands with discarded output | Independent throttled work, result collection, batching, interruption or failure options |

The two introspection guards in [CaptureSchema](../../../packages/tooling/tool/app-map/src/CaptureSchema.task.ts) and [Introspection](../../../packages/tooling/tool/app-map/src/Introspection.rules.ts) claim the same external type using different evidence. Both call the GraphQL builder. Use them to test whether the checker can distinguish an adapter from a local schema bypass. Neither is a confirmed bug.

## Existing ownership

The [CLI](../../../docs/architecture.md) runs [typed rules](../../../packages/tooling/tool/cli/src/commands/Laws/internal/typedRule.ts) that the backend already understands. The [engine research](../../codemods/research/02-engines-and-costs.md) and the installed Oxlint plugin declaration agree that JavaScript plugins lack parser services. Enabling type-aware mode alone cannot supply a custom plugin with a checker.

Compare findings with [typed lint](../../../.oxlintrc.typed-lint.jsonc), [class spread](../../../docs/standards/misused-spread.md), [atom restrictions](../../../.oxlintrc.atoms.jsonc), [schema ownership](../../../docs/standards/schema-first.md) and [judgment rules](../../../docs/standards/traits.md). The [earlier audit](../../ideal-architecture/research/2026-12-05-type-aware-lint-audit.md) gives a measurement method. Remeasure on the same revision before and after enabling candidates.

## A local precedent for typed checks

The [Promise checker](../../../packages/tooling/tool/cli/src/commands/Laws/internal/promiseTypes.ts) already uses TypeScript 7's unstable/async API. It acquires and releases the checker, asks for each file's default project, reuses project readings and batches type queries. Its exceptional handling of tuple queries depends on what a Promise can be. Never copy that assumption into a different rule. Verify symbol identity, thunk signatures, unavailable projects and failure reporting in the first trial. Measure the additional pass against the existing Promise law before extracting shared code.
