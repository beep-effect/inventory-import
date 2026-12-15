---
type: Brief
title: A repeatable browser suite for the kit and the Result screen
description: Require expected names, keyboard reachability and agent refusal in CI. Report geometry separately and compare it with styled browser QA.
---

# A repeatable browser suite for the kit and the Result screen

[Approved by Benjamin](decisions/2026-12-15-ui-sdk-verification-brief-matches.md) on 2026-12-15. The [scope](decisions/2026-12-15-verification-scope.md),
[evidence standard](decisions/2026-12-15-fault-injection.md),
[first goal](decisions/2026-12-15-repeatable-suite.md) and
[merge policy](decisions/2026-12-15-merge-policy.md) are settled.

## Problem

A button can have a name and still be skipped by Tab or clipped on a phone. The take-back dialog
can look unchanged when its protection against an agent confirming disappears. The migration's
manual QA and the [local trials](research/02-paired-browser-trials.md) found ways to detect these
failures. A fresh checkout needs to reproduce the evidence without the author's local test file.

## Appetite

One goal and one pull request covering one kit button, the Result take-back dialog, four paired
checks in Chromium and one styled Result screen comparison. Stop there and report the limits.
Keep the fixture local, synthetic and independent of a running backend. Budget the styled browser
pass separately from the fixture run and record both durations.

## Sketch

Proposed command `bun run beep app journey ui-verification` runs all four checks locally and in CI.
Start the existing agent bridge before mounting the real components. Use an idle import state and
a callback counter. Give each case a fresh page. Emit the browser version, viewport, case, expected
and observed values, and the check that failed. Distinguish failure to run from a failed assertion.

| Check | Clean expectation | Deliberate change and evidence | Merge policy |
| --- | --- | --- | --- |
| Name | The SDK snapshot contains the expected icon button named “Next item” | Omit its label. Show the missing name, even if the button still exists. | Required |
| Keyboard | A real Tab from a known starting point focuses that button | Set its tab index to −1. Report the actual focus target. | Required |
| Refusal | The agent tries “Take back 2 items”, receives the specific policy refusal and invokes zero callbacks | Omit the marker in the isolated comparison. Require success and one harmless callback. | Required |
| Geometry | At 390 × 844 the trigger receives a hit at its center | Clip its parent. Report the local miss and document width separately. | Advisory |

Check the production components unchanged in the clean cases. Keep the expected outcomes independent
of the rendered values. Demonstrate that each detector flags its own planted fault and that removing
that fault restores the clean result. An expected detection makes the paired test pass. A lost
detection on a required check fails CI. Keep faults confined to test builds. Avoid rewriting production
source on disk or giving the bridge a way to bypass its policy at runtime.

Run all four even if one assertion fails. A missing browser, failed mount or absent bridge prevents
required evidence and fails the run. A geometry-only failure or missing geometry measurement must
be visible in the summary without changing the required verdict. Retain no user data.

In browser QA, open the styled Result screen with a synthetic reversible import. At 390 × 844 and
1440 × 900 compare the normal trigger with one temporarily clipped in the browser. Record the hit,
visible bounds, keyboard access and screenshots. Restore the page and check again. Never confirm
take-back. Document any disagreement with [phone checks](../../docs/standards/phone.md) and
[visual review](../../docs/reviewing/screen-review.md). Geometry stays advisory after this pass.

## Rabbit holes

- The [CI planner](../../packages/tooling/tool/cli/src/commands/Check/CiPlan.rules.ts) filters
  extra work when tasks are narrowed. Give this journey its own selection and prove it runs for
  relevant kit, app, bridge, harness and SDK dependency changes and on the full merge check.
  Test a docs-only change too. Sharing Chrome with the grid journey must not tie selection to grid edits.
- A refusal caused by a missing target proves nothing. Check the refusal reason and callback count.
  The comparison must reach the callback without touching inventory.
- A center hit misses partial clipping. Keep screenshots and human review. Defer any proposal to make
  geometry required until the styled comparison has been reviewed.

## No-gos

No production behavior change, additional agent access, SDK upgrade, live inventory mutation,
new browser service or replacement for visual approval. Defer other screens, engines, strict warnings,
Observe, history, custom primitive helpers and upstream performance checks. They need independent
paired evidence before they expand this goal.

## Map

Goal [ui-sdk-verification](../../goals/ui-sdk-verification/SPEC.md). Each addition below is NET-NEW.

1. **First slice** — add one runnable name check and its broken comparison on the
   [kit button](../../packages/foundation/ui-system/ui/src/components/button.tsx), using the
   [agent bridge](../../apps/inventory/src/web/Shell/AgentBridge.browser.ts) and the
   [app journey CLI](../../apps/inventory/cli/src/commands/Journey/Journey.command.ts).
   Prove it runs from a fresh checkout without the ignored scratch fixture.
2. Add the keyboard pair, then the refusal and geometry pairs using
   [ResultTakeBack](../../packages/catalog/web/src/Result/ResultTakeBack.component.tsx).
   Test verdict handling, including a missing browser, an unrelated refusal and a geometry-only miss.
3. Wire the suite into the existing [Chrome workflow](../../.github/workflows/ci.yml) and
   [partition definitions](../../packages/tooling/tool/cli/src/commands/Check/CiPartitions.data.ts).
   Extend [planner tests](../../packages/tooling/tool/cli/test/CiPlan.test.ts) and show the hosted
   check running with the required and advisory results clearly separated.
4. Record the styled comparison in [QA](../../docs/qa/QA.md) and document how to repeat the
   checks and read failures. Revisit geometry only after reviewing this evidence.
