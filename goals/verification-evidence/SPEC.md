---
type: Goal
title: Evidence for agent-written changes
description: Reuse domain checks, compare service implementations, bind acceptance claims to tested commits, follow agent changes to outcomes and shorten the wait for a useful diagnostic.
status: active
from: explorations/verification-ladder
---

# Evidence for agent-written changes

[Benjamin's request](#request) opens this goal under the [goal convention](../README.md).
The [plan](PLAN.md) identifies the first two domains, the checks and the work other goals own.

## Request

On 2026-12-15 Benjamin asked, “Also create a new goal packet to implement these improvements.”
The five improvements are the five objectives below. The workflow example prompted the request.
At [the assessed commit](https://github.com/beep-effect/inventory-import/commit/8f1e51a77337c2b7ad633904dd456b571e2709d9),
a save accepted a state reachable only through a finished state. A corrected event finished in memory
and stayed refused on the saga engine. Recording the destination as the starting state also passed the
package tests. The [workflow goal](../workflow-table/SPEC.md) had met its stated acceptance checks.

## Objective

1. Give an agent adding a domain that changes business records a reusable standard for proving its
   invariants, refusals, recovery after interruption and sensitivity to deliberately broken behavior.
2. Run the same scenarios through each interchangeable implementation of a service. Compare the
   results a caller can observe, including errors, history, persisted state and side effects.
3. Make a goal's acceptance claims traceable to executable evidence and the exact revision it covers.
   Detect a stale claim even when the acceptance box stays checked.
4. Follow a change to agent guidance from the failures that motivated it through the observed outcome.
   Show what the available evidence cannot establish.
5. Measure and reduce the wait from an edit to the first diagnostic that identifies the mistake and
   gives the agent an actionable correction. A job starting or a generic failure alone does not qualify.

## Non-goals

- No new workflow features, second proof engine, parallel agent scheduler or replacement for CI.
- No blanket requirement to run a solver on a service it cannot model. Record which properties are
  proved, sampled, tested by example or still unknown.
- No retrospective declaration that every closed goal has current evidence. Preserve the original
  completion record and show current validity separately.
- No public session text, production export, autonomous merge of a loop proposal or change to an
  existing approval boundary.

## Constraints

- Start with [workflow-table](../workflow-table/SPEC.md) and the catalog's
  [interrupted take-back](../take-back-agreement/SPEC.md). Use the same enrollment mechanism for both.
  Each obligation names a failing example, a runnable check and the inputs that can invalidate it.
- Keep evidence typed and reproducible. Record the criterion ID, source revision, checked tree,
  relevant input digests, command, runner, result and a durable reference to the run. A manual observation
  names its observer and scope. It cannot stand in for a missing executable check.
- Preserve the existing [completion test](../../packages/tooling/tool/cli/src/commands/Goals/GoalDone.task.ts)
  against main and open pull requests. Separate recording a result from the revision it describes so
  attaching the result cannot invalidate itself. An unknown dependency requires a fresh check.
- Extend [agent-loop](../agent-loop/PLAN.md) and [back-pressure](../back-pressure/PLAN.md) through their
  owning steps. Reuse [check-selection](../check-selection/SPEC.md) and
  [check-relevance](../check-relevance/SPEC.md) for selection and cost. Keep the full verification path.
- Introduce new operations through the repository CLI. Command names described as planned below are
  deliverables. Record any changes of spelling in the plan before relying on them.

## Acceptance

- [x] **Domain checks.** A planned `bun run beep check verification` inventories enrolled domains and
      refuses a missing obligation, a missing test and an undetected planted error. Demonstrate all three
      failures and a clean run for the two pilots. A fresh fixture generated with `bun run beep create-package`
      can adopt the standard without editing the checker. Publish the instructions and CI selection test.
- [x] **Service agreement.** `bun run --cwd packages/foundation/modeling/workflow test` runs the same
      submission sequence on memory and engine. Demonstrate failures for an unreachable state, a replayed
      refusal, a damaged history and a repeated action. Run the shared comparison on a second service
      with two real implementations. Record the commands, expected differences and the first divergent
      operation for a planted mismatch in each pair.
- [x] **Evidence.** A planned `bun run beep goals evidence <slug>` resolves each enrolled criterion to
      its result and commit. CLI fixture tests show that `bun run beep goals done <slug>` refuses missing,
      failed, unrelated or stale evidence even with every box checked. A relevant code or test edit
      invalidates a prior pass. An unrelated edit retains it only with proven unchanged inputs. Rerunning
      repairs the claim. Test an unenrolled historical goal and an unavailable evidence source too.
- [ ] **Agent outcomes.** Record a real scheduled run against a complete local generation, its eligible
      and unknown counts, and the dated prediction and follow-up of a qualifying proposal through
      [agent-loop steps 3 and 4](../agent-loop/PLAN.md). Cite the settlement command and
      `bun run beep agents rates` output as aggregates. A missing generation, too few cases, or a
      follow-up window still open must remain distinguishable. Synthetic tests alone cannot close this box.
- [ ] **Useful diagnostics.** Compare two complete seven-day windows with
      `bun run beep check pressure --since <start> --until <end> --json` extended to identify the first
      useful refusal per edit. Report sample sizes, unknowns, median and p90 by check and harness. Show
      an earlier actionable result on a matched replay, meet [the existing time targets](../back-pressure/SPEC.md)
      on eligible observations and show no lost failures against full checks. An empty window cannot pass.
- [ ] **Closeout.** Record the two pilots, negative controls, operational observations, limitations and
      merged revisions in [the plan](PLAN.md) or linked history. `bun run beep docs check` passes and
      `bun run beep goals done verification-evidence` prints `goals/verification-evidence: complete`
      against main after the closing pull request merges.

## Decisions

The [verification ladder](../../explorations/verification-ladder/README.md) owns new decisions for this
goal. Existing decisions govern [testing broken variants first](../../explorations/verification-ladder/decisions/2026-12-09-trial-1s-two-breaks-are-tried-on-the-existing-tests-first.md),
[rule evaluation in agent-loop](../../explorations/verification-ladder/decisions/2026-12-08-rule-evals-are-designed-here-and-built-in-agent-loop.md),
[local evidence for the weekly run](../../explorations/agent-metrics/decisions/2026-12-15-the-briefing-rebuild-keeps-local-loop-evidence.md)
and [the timing baseline](../../explorations/check-selection/decisions/2026-12-10-back-pressure-is-measured-from-the-write-to-the-refusal.md).
