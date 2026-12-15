---
type: History
title: Reading a loop proposal after its observation period
description: How loop-settle reads the prediction, waits for thirty days after the actual merge and reports rework, explicit reverts and red main separately.
---

# Reading a loop proposal after its observation period

[Step 4](../PLAN.md) follows [the proposal](2026-12-04-loop-proposal.md).
Run `bun run beep agents loop-settle beep-effect/inventory-import` from an enrolled clone. The command
fetches main and reads proposals labelled `agent-loop` in every state. It writes no session or outcome
record and cannot publish or merge a proposal.

The proposal and report share the sentence that names the expected measure and observation day.
The later of that UTC day and thirty days after the actual merge controls eligibility. Missing or
ambiguous predictions, open and closed requests, an open window and unavailable outcomes stay distinct.
Only a first-parent commit linked to that exact pull request can supply an observation.

The report reconstructs the merge row with the same reader as the scheduled sweep. It uses the
[rework rule](../../../explorations/agent-metrics/decisions/2026-12-03-held-up-is-rework-within-thirty-days.md)
and the main checks from the rates command. The rework response must match the repository, merge and
pinned main tip. A missing or incomplete reading stays unknown. The report counts explicit reverts
on that history separately. A green pull request check says nothing about a failing main check.

The report says whether the targeted failure occurred on the proposal's own merge. One merge cannot
demonstrate a change in the overall rate. Read `bun run beep agents rates beep-effect/inventory-import`
on the machine holding the Witness generation for the separate rates and coverage. Retain only aggregates.

## First reading

On December 15 the live command found zero labelled proposals. Zero could be judged. The earlier
[weekly read](2026-12-15-weekly-rework-budget.md) stopped before assessment. Step 4 still needs
the first qualifying proposal and its actual follow-up.

Five focused tests passed with
`bun run --cwd packages/tooling/tool/agent-record test LoopSettlement.test.ts`.
They use an invented forge, history and clock. Cases include waiting for each boundary, missing and
unrelated rows, a mismatched main tip, conflicting predictions, main failing after a passing pull
request, an explicit revert and unmerged requests. The report omitted a planted marker in the body.

At `e20e1551ee` the aggregate counted unjudged proposals but individual lines could omit
“not yet judged”. Three tests failed when they required this wording for incomplete observations.
Each line now gives the verdict and the reason. One case checks every field in the encoded
observation. A missing rework reading leaves the mark absent while a known red main and a known
absence of a revert survive. Proposal text stays out of the encoding as well as the printed report.
