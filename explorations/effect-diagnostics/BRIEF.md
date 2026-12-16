---
type: Brief
title: Catch lost Effect work and extend coverage to six related patterns
description: Confirmed plan for a shared repository checker, its first runtime proof and the six checks that follow.
---

# Catch lost Effect work and extend coverage to six related patterns

## Problem

A command can finish successfully without updating the atom the screen reads. The compiler catches several nearby mistakes but misses [two immediate discards](research/01-diagnostic-gaps.md#reproduce-the-missed-update). An author needs a diagnostic at the mistaken expression that explains which work was dropped.

## Appetite

[One rule end to end](decisions/2026-12-15-first-delivery.md) before expanding. Include the runtime reproduction, a typed check in the repository CLI, an audit of its findings and cost, a repair guide and CI proof. Keep all six follow-ups in the map. Each has its own evidence to collect.

## Sketch

1. Reproduce both missed cases and the existing compiler controls on the current pins. Run a fresh registry per case and assert both the lost and the successful write. A new upstream diagnostic triggers a fixture comparison before building anything local.
2. Under [beep laws](../../packages/tooling/tool/cli/src/commands/Laws/), resolve the actual Effect exports and the instantiated thunk return type in the owning TypeScript project. Share analysis per project. Match [direct discards](decisions/2026-12-15-direct-discard.md) in data-first calls, method pipes and function pipes, including renamed imports and named thunks. Require proof for all possible returns. Unresolved types, any, never and mixed returns give no proof. Report analysis failures separately so a broken project cannot pass as clean.
3. Underline the discarded operation. Explain that sync returns the inner Effect without running it. Show direct composition for simple calls and preserving earlier deferred work for compound thunks. Do not autofix execution timing. Test logging, a service and atom writes, synchronous registry operations, shadowed names, stored results and flatten.
4. Compare the same tracked files and revision with and without the check. Record cold and warm wall time, peak memory, files analyzed, unresolved projects, findings by rule, duplicate upstream reports and reviewed dispositions. Use [the previous typed audit](../ideal-architecture/research/2026-12-05-type-aware-lint-audit.md) as a method. Prove the command rejects a seeded defect and accepts its repair.
5. Keep [one owner per diagnostic](decisions/2026-12-15-typed-checks.md). When a pinned upstream release passes the positive and negative corpus, move enforcement to it, remove duplicate reporting and retain regression proof.

## Rabbit holes

Inspect type resolution cost before committing to an engine. The [existing typed runner](../../packages/tooling/tool/cli/src/commands/Laws/internal/typedRule.ts) invokes supported Oxlint rules. Start with the [existing TypeScript 7 checker pattern](research/01-diagnostic-gaps.md#a-local-precedent-for-typed-checks). Prove symbol resolution and cost before extracting shared infrastructure. Resolve imports through package exports and verify that multiple workspace projects do not duplicate findings.

## No-gos

No Biome dependency, general ban on nested Effects, silent execution changes, syntax-only claims about return types or second implementation of an existing law. Keep judgment with [traits](../../docs/standards/traits.md). Saving a new trait requires its own approval.

## Map

The first goal is [seeded](../../goals/discarded-nested-effect/SPEC.md). Later names describe proposed work. [The fixture table](research/01-diagnostic-gaps.md#what-to-report-and-what-to-leave-alone) supplies the controls for every line.

| When | Proposed goal | Existing home and NET-NEW work |
| --- | --- | --- |
| First | discarded-nested-effect | [CLI laws](../../packages/tooling/tool/cli/src/commands/Laws/) and [tests](../../packages/tooling/tool/cli/test/). NET-NEW semantic analysis, direct discard rule, runtime proof and cost report. |
| After the first rule ships | schema-guards-and-option | [SF-8 and SF-11](../../docs/standards/schema-first.md). NET-NEW target resolution for hand-written predicates and a separate redundant Option coalesce check. Require preservation of comments and behavior for any fix. |
| After schema ownership is demonstrated | checked-state-transitions | [Spread law](../../docs/standards/misused-spread.md) and [atom restrictions](../../.oxlintrc.atoms.jsonc). NET-NEW validation bypass and render-time write checks. Test Opaque updates, typed refusals and deferred handlers separately. |
| After the first rule ships and reviewers have boundary examples | effect-review-patterns | [Trait standard](../../docs/standards/traits.md). NET-NEW [opt-in detectors](decisions/2026-12-15-opt-in-reports.md) for malformed flags treated as absence and ordered void commands. Report the location, evidence and decision to review. Findings never change the exit status. Test each example and counterexample. Compare with existing traits, preserve legitimate filters and concurrency semantics. |

## Enabling the first rule

Follow the [audit decision](../ideal-architecture/decisions/2026-12-05-type-aware-lint-is-audited-before-ci-runs-it.md) and [clear existing findings](decisions/2026-12-15-clean-before-enforcement.md). Audit tracked TypeScript in apps and packages, including tests, with the existing generated and vendored exclusions identified in the report. Run heavy work off the workstation if the compute hold still applies. For each finding, establish whether to execute the operation, remove dead construction or narrow the checker. Bring any change to intended behavior to Benjamin before repair. Require regression proof, a clean rerun without a ledger and a per-rule decision with measured cost before enabling CI. If declined, record the result and leave CI unchanged.

## Follow-up acceptance

For each of the four later enforcement candidates, run the fixture pairs and audit separately. A guard must resolve to a schema owner. An Option simplification must preserve the fallback and binding semantics. A state update must demonstrate a bypass even when ordinary spread checks pass. A render finding must establish immediate execution. Keep uncertain cases out of CI. Defer each enablement decision until its own findings and cost are known.

For both opt-in detectors, show the report on positive examples, verify excluded controls and prove an ordinary check run produces neither report. Report a failed analysis as a tool error. A reviewer decides whether input was intentionally filtered or a set of commands was intentionally throttled.
