---
type: Goal
title: Catch an Effect discarded immediately after Effect.sync
description: Prove the lost atom write, diagnose direct success replacement, measure the checker and review every existing finding before CI.
status: active
from: explorations/effect-diagnostics
---

# Catch an Effect discarded immediately after Effect.sync

## Objective

Give the author a precise diagnostic when Effect.sync returns an Effect and the next operation discards it through Effect.asVoid or Effect.as. Follow the [confirmed brief](../../explorations/effect-diagnostics/BRIEF.md) and [fixture matrix](../../explorations/effect-diagnostics/research/01-diagnostic-gaps.md).

## Non-goals

No analysis across saved values, ban on higher-order Effects, automatic execution of previously skipped work, private Oxlint fork or implementation of the other six candidates. No editor parity requirement for the local check.

## Constraints

Use the owning TypeScript project. Compare the [Promise checker](../../packages/tooling/tool/cli/src/commands/Laws/internal/promiseTypes.ts) with the pinned upstream coverage first. Report analysis failure separately. Keep CI unchanged pending the [per-rule audit](../../explorations/ideal-architecture/decisions/2026-12-05-type-aware-lint-is-audited-before-ci-runs-it.md) and Benjamin’s decision. A declined gate requires a recorded scope decision before closing.

## Acceptance

The test path and law command below name planned additions. If a pinned upstream rule takes ownership, record its equivalent invocation and keep the same fixtures.

- [x] `bun run test` in packages/tooling/tool/cli runs the new discarded-nested-effect fixtures. A fresh registry remains at zero after each discard and reaches one after direct execution. The compiler controls and pinned versions are recorded.
- [x] The same suite detects both combinators in data-first, function-pipe and method-pipe forms for atom, service and log work. It covers aliased imports and named thunks, reports a useful range and message, and accepts shadowed names, ordinary synchronous work, stored values and flattening. A broken checker fails visibly.
- [x] `bun run beep laws discarded-nested-effect` rejects a seeded defect and accepts the repair. A dated audit records the revision, files and exclusions, upstream overlap, reviewed findings, cold and warm timings and peak memory against the same baseline.
- [x] The audit command reruns clean without a ledger. Each behavior change has an explicit disposition and regression proof. A linked decision records Benjamin’s answer on CI after reviewing the evidence.
- [ ] After approval, `bun run check` and hosted CI pass with the rule wired once. A seeded violation proves the gate. `bun run beep docs check` verifies the updated law and repair guidance.

## Decisions

- [Repository checks and upstream adoption](../../explorations/effect-diagnostics/decisions/2026-12-15-typed-checks.md)
- [First delivery](../../explorations/effect-diagnostics/decisions/2026-12-15-first-delivery.md)
- [Immediate discard boundary](../../explorations/effect-diagnostics/decisions/2026-12-15-direct-discard.md)
- [Clear existing findings](../../explorations/effect-diagnostics/decisions/2026-12-15-clean-before-enforcement.md)
- [Separate opt-in reports](../../explorations/effect-diagnostics/decisions/2026-12-15-opt-in-reports.md)
- [Brief confirmation and separate launch](../../explorations/effect-diagnostics/decisions/2026-12-15-confirm-brief.md)
- [One cached CI law](../../explorations/effect-diagnostics/decisions/2026-12-15-enforce-discarded-nested-effect.md)
