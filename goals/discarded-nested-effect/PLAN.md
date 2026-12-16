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
| 6 | If approved, wire the check once, document repairs and verify local and hosted enforcement. If declined, keep CI unchanged and record the resulting scope decision. | Seeded failure and clean checks or explicit revised scope | 5 | doing |
| 7 | Verify every acceptance item and close through the repository goal process. | After merge, `bun run beep goals done discarded-nested-effect` prints `goals/discarded-nested-effect: complete` | 6 | todo |

## Current blocker

Launched 2026-12-15. Benjamin approved one cached law after the clean audit. Local and hosted verification are in progress.
