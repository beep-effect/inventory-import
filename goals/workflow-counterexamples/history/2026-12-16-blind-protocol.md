---
type: History
title: How to score the blind workflow trial
description: A procedure for keeping the key apart, comparing each candidate with the unchanged runner and recording verdicts before the reveal.
---

# How to score the blind workflow trial

The [brief](../../../explorations/behavioral-counterexamples/BRIEF.md) allows one blind pair.
This procedure records how to run it before the setter receives the assignment.

## What the search already knows

The [original tests and the repair](2026-12-16-baseline.md) are public. The unchanged runner
also [publishes two messages](../../../explorations/behavioral-counterexamples/research/01-two-workflow-histories.md)
under a particular fault. If both messages are final, the fixture rejects that history.
A valid control can exhibit this known behavior too. Simply counting red cases would
misclassify it. Record the unchanged runner's results under the same inputs first.

The [read during notification](2026-12-16-pending-read.md) is a question from the initial
contract review. Report its origin separately from anything first noticed in the blind pair.

## What each participant gets to see

1. The search author finishes the public examples. Record the exact search revision, rules,
   inputs, command, limits and baseline verdicts. Freeze them before asking for a challenge.
2. An independent setter gets the contract, bounds and runner source. Keep the search code,
   observed coverage and generated examples out of that assignment. The setter prepares
   two interchangeable sources, A and B, in random order. One changes observable behavior
   in violation of a cited rule. The other takes a legal alternative. Neither should advertise
   its role in its name, errors or logs.
3. The setter records the mapping, requirement, expected witness and explanation of the legal
   case in a separate key. Supply the coordinator only neutral paths and a SHA-256 digest
   of the key before testing. Keep the key and both source diffs out of the search author's
   context. This separation relies on the participants following the protocol. They share a
   workstation.
4. In a disposable checkout run the frozen command in a fresh process for each candidate.
   Compare observations with the unchanged runner. Withhold source, diffs, stack locations
   and the key while judging. Record verdicts for A and B independently, including the
   violated rule, shortest replay and any question whose answer could change the verdict.
   Preserve that record before opening the key.
5. Verify the digest, reveal the key and compare the verdicts with the setter's expectations.
   Repeat the shortest examples on fresh instances with the change present and removed.
   Measure those replays separately from the search. Retain the inputs needed to reproduce
   the result and discard bulk output.

## What counts

An observed difference needs a rule. For overlapping calls accept any allowed ordering
consistent with calls that had already returned. Timestamps, execution speed and a different
legal order alone cannot identify the planted mistake. A timeout without evidence of the
blocked operation is inconclusive. A compile failure, an answer disclosed early or a candidate
that cannot run the agreed inputs also leaves the trial inconclusive.

Score a hit only if the minimized example violates the rule the setter identified and removing
the change removes that violation. Score the control on whether its behavior remains legal.
A mistaken rejection counts as a false alarm. Keep a miss even when the reveal makes the
repair obvious. Score the [missing rule](../../../explorations/behavioral-counterexamples/decisions/2026-12-16-missing-rules.md)
separately, with the example and Benjamin's decision. Leave any unmet acceptance box open.

## Freeze before commissioning the pair

At 05:27 UTC on December 17 (December 16 in Chicago) the staged
[experiment test directory](../../../scratchpad/experiments/workflow-counterexamples/test)
had Git tree ID `0b4404feed0d1350b0a2e7e95ca62f18f5fed252`. Use the files in that tree
with the dependencies at `c46ee6a8fd0f907618d8b6fd7a0ee65274896ad5`. Run
`WORKFLOW_TRIAL=search bun run beep scratch test workflow-counterexamples`.
Use the same command with a reported schedule key in place of `search` for a fresh replay.

The unchanged runner accepted 315 schedules per adapter under the sequential model, with
126 of 126 independent progress checks on each. The separate final-message check flagged
21 memory and 24 engine schedules. Each adapter returned 189 reads during an action.
The old source produced two winners on both adapters. Counts describe these runs only.

The search reports two winners, concurrent admission or no legal serial order as violations.
It leaves progress timeouts inconclusive and reports finality and read observations separately.
The generator covers one to three sends, up to two runs and one fault. It holds the first
publish or notification, or runs sequentially. A second send after an injected failure may
replay the failure or retry. The difference between those policies was visible in calibration
with `AA-none-notify-final`. No blind result has informed those choices.

## Restoring the exact search files

Start with the [trial commit](https://github.com/beep-effect/inventory-import/tree/b694a9fddf1ab903ee9998b18ebdcc390d77d484/scratchpad/experiments/workflow-counterexamples/test) before the complexity refactor.
Export its files with the command below in a checkout containing that commit.

```sh
git archive b694a9fddf1ab903ee9998b18ebdcc390d77d484:scratchpad/experiments/workflow-counterexamples/test > /tmp/workflow-test.tar
```

Extract the archive into an empty directory. The commit hook split type imports onto separate lines. That
test directory has tree ID `29d7c3c53b54896aeb0ca07c289c39a2a70c370c`. The only
differences are the imports below. For byte-for-byte replay, save this block as
`/tmp/frozen-imports.patch` and run `git apply --no-index --unidiff-zero /tmp/frozen-imports.patch`
inside a disposable copy of the test directory outside the repository. Copy the three files
back into the disposable replay checkout. The resulting directory matched the files used
for both blind runs byte for byte.

```diff
diff --git a/Observe.ts b/Observe.ts
index e24c1b3848..f7042c91b4 100644
--- a/Observe.ts
+++ b/Observe.ts
@@ -22,2 +22 @@ import type { WorkflowSnapshot } from "@beep/workflow/WorkflowSnapshot"
-import type { Observation, Reply, Schedule } from "./Schedules.ts"
-import { decision, target } from "./Schedules.ts"
+import { decision, type Observation, type Reply, type Schedule, target } from "./Schedules.ts"
diff --git a/WorkflowCounterexamples.test.ts b/WorkflowCounterexamples.test.ts
index 23718307a8..6b62342ad8 100644
--- a/WorkflowCounterexamples.test.ts
+++ b/WorkflowCounterexamples.test.ts
@@ -11,4 +11,2 @@ import * as O from "effect/Option"
-import type { ObservationError } from "./Observe.ts"
-import { observe } from "./Observe.ts"
-import type { Observation, Schedule } from "./Schedules.ts"
-import { byKey, findings, key, schedules, smaller, target } from "./Schedules.ts"
+import { observe, type ObservationError } from "./Observe.ts"
+import { byKey, findings, key, type Observation, type Schedule, schedules, smaller, target } from "./Schedules.ts"
```
