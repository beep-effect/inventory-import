---
type: Goal
title: Verify kit controls and the Result dialog in Chromium
description: Run four paired browser checks locally and in CI, require three for merge and compare advisory geometry with the styled Result screen.
status: active
from: explorations/ui-sdk-verification
---

# Verify kit controls and the Result dialog in Chromium

## Objective

Make the [paired trials](../../explorations/ui-sdk-verification/research/02-paired-browser-trials.md)
repeatable from a fresh checkout. A contributor should see which control failed, what the browser
or agent observed, and whether the failure blocks a merge. The [approved brief](../../explorations/ui-sdk-verification/BRIEF.md)
defines the examples and the [plan](PLAN.md) orders delivery.

## Non-goals

No SDK upgrade, new browser service, product-facing agent access, change to production behavior or
replacement of visual approval. Defer the other techniques in the [source audit](../../explorations/ui-sdk-verification/research/01-coverage.md)
until they have paired evidence of their own. Other screens and browser engines are outside this goal.

## Constraints

- Deliver one implementation pull request. Use the [app CLI](../../apps/inventory/cli/src/commands/Journey/Journey.command.ts)
  and the existing Chrome runner. Keep the fixture independent of the backend and ignored files.
- Use fresh pages, the real kit and Result components, the existing bridge policy and synthetic state.
  Count callback invocations without touching inventory. Confine faults to tests. Never confirm a real take-back.
- Run every case and distinguish a failed assertion from missing evidence. Emit browser version,
  viewport, case, expected and observed values and duration. Keep personal data out of diagnostics.

## Acceptance

The commands below describe the implementation target. Each paired check must distinguish its
deliberate defect from a clean run and pass again when the defect is removed.

- [x] From a fresh checkout, `bun run beep app journey ui-verification` finds “Next item” in the SDK snapshot and diagnoses the missing label even when the button remains present.
- [x] The same command sends a real Tab from a known starting point, identifies the focused button and reports the wrong focus target when the button is skipped.
- [x] The same command verifies the specific refusal of “Take back 2 items” and zero calls. Without the marker in the test comparison, it sees success and exactly one harmless call.
- [x] The same command distinguishes a clipped trigger from a clean center hit at 390 × 844 and reports the page width independently. A geometry-only failure or missing measurement is visible and advisory.
- [x] App CLI tests run by `bun run --cwd apps/inventory test` prove a failed required check, lost detection, unavailable browser, failed mount, missing bridge or unrelated refusal cannot pass. One failed assertion does not suppress the remaining checks.
- [ ] [CI planner tests](../../packages/tooling/tool/cli/test/CiPlan.test.ts) cover kit, Result, bridge, harness and SDK dependency changes, a docs-only comparison and the full merge check. The hosted Chrome job runs the suite independently of grid selection and shows separate required and advisory results.
- [x] On the styled Result screen, record clean, temporarily clipped and restored states at 390 × 844 and 1440 × 900 in [QA](../../docs/qa/QA.md). Include bounds, hit results, keyboard access, screenshots, duration and discrepancies. Geometry stays advisory.
- [ ] The command's `--help` and the QA instructions explain how to reproduce and interpret failures. `bun run beep docs check` and `bun run check:changed` pass.

## Decisions

- [Scope across kit and app](../../explorations/ui-sdk-verification/decisions/2026-12-15-verification-scope.md)
- [Paired evidence](../../explorations/ui-sdk-verification/decisions/2026-12-15-fault-injection.md)
- [Repeatable suite](../../explorations/ui-sdk-verification/decisions/2026-12-15-repeatable-suite.md)
- [Required and advisory checks](../../explorations/ui-sdk-verification/decisions/2026-12-15-merge-policy.md)
- [Brief approval and launch boundary](../../explorations/ui-sdk-verification/decisions/2026-12-15-ui-sdk-verification-brief-matches.md)
