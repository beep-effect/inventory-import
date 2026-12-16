---
type: Plan
title: Discarded nested Effect implementation plan
description: One check from a reproducible lost write to a reviewed CI decision.
---

# Plan

The [specification](SPEC.md) sets the acceptance criteria. The [brief](../../explorations/effect-diagnostics/BRIEF.md) keeps the remaining six candidates separate.

| # | Step | Proof | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Recheck pins and upstream controls. Reproduce both lost writes and the direct repair in isolated registries. | Runtime assertions and compiler output tied to the tested revision | Separate launch | done |
| 2 | Test TypeScript 7 project resolution and thunk return types. Route to an equivalent upstream rule if available. | Fixtures for actual exports, aliases, uncertain types and analysis failure | 1 | done |
| 3 | Deliver direct discard detection through the CLI with one actionable diagnostic and no automatic edit. | Positive and negative fixture matrix plus CLI exit codes for defect and repair | 2 | done |
| 4 | Audit the same tree with and without the check. Classify every result, overlap and gap. | Dated coverage, timing and memory report with concrete examples | 3 | done [audit](history/2026-12-15-audit.md) |
| 5 | Resolve behavior questions before repairs. Clear findings and rerun without a ledger. Ask Benjamin about CI with the measured evidence. | Regression tests, clean audit and linked decision | 4 | done |
| 6 | If approved, wire the check once, document repairs and verify local and hosted enforcement. If declined, keep CI unchanged and record the resulting scope decision. | Seeded failure and clean checks or explicit revised scope | 5 | done |
| 7 | Verify every acceptance item and close through the repository goal process. | After merge, `bun run beep goals done discarded-nested-effect` prints `goals/discarded-nested-effect: complete` | 6 | done |

## Closing note

[PR #1963](https://github.com/beep-effect/inventory-import/pull/1963) merged as `5a028b449d` on 2026-12-15. The [audit](history/2026-12-15-audit.md) records the lost write, the seeded failure and repair, and the cache behavior. Benjamin approved one cached law. The audit found no production calls to change.

On `89cf1e0b88`, `bun run check` passed all 752 tasks, including 724 replayed from cache. Both CLI partitions passed all 5,267 tests. The [five fixtures](../../packages/tooling/tool/cli/test/DiscardedNestedEffect.test.ts) passed and `bun run beep docs check` validated 3,456 documents. The [hosted run](https://github.com/beep-effect/inventory-import/actions/runs/49685861616/attempts/4) passed after retries for timeouts. The [root laws](https://github.com/beep-effect/inventory-import/actions/runs/49685861616/job/153050620635) ran the new check once, scanning 6,277 files and sending 12 to TypeScript with no findings.

The [final fleet run](https://github.com/beep-effect/inventory-import/actions/runs/49712047355) on `3d3b9ffacb` was cancelled. The merged checker, fixtures and law registration match the passing revision. The other six proposals remain in the exploration.
