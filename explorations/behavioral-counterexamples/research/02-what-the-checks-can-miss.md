---
type: Research
title: How to look for a rule the tests missed
description: What existing checks establish, how a search could vary a schedule and how to tell discovery from replay.
---

# How to look for a rule the tests missed

Start with a concrete question. If a customer reads "Approved", what else could the system
have told another customer about the same request? Work backwards to the observations an agent
would need. Then look for code that could separate them in time.

## Read each check for what it lets through

| Existing evidence | What could still pass? |
| --- | --- |
| [Generated sequences for step](../../../packages/foundation/modeling/workflow/test/Step.property.test.ts) exercise the pure reducer. | Two sends each decide correctly on the same stale snapshot. Neither call to the reducer sees the other. |
| [Service comparisons](../../../goals/verification-evidence/history/2026-12-15-service-agreement.md) check explicit expectations as well as differences between runners. | A mistake in shared code gives both runners identical replies and histories on a schedule the examples never try. |
| [Workflow enrollment](../../../packages/foundation/modeling/workflow/test/verification.json) names a recovery test. | The engine remembers a failed action on resume. A different event can still follow a successful action in a failed submission. |
| The [history mutant](../../../packages/foundation/modeling/workflow/mutants/mutants.json) changes the origin of a step. | A history with the right origin can omit a publication. The mutation answers a question the author thought to ask. |

[The earlier writer trial](../../verification-ladder/research/02-trial-1-a-quint-model-replayed-on-the-writer.md)
replayed model traces against real code and detected two removed waits. Benjamin
[retired the replay](../../verification-ladder/decisions/2026-12-10-the-replay-ends-and-bombadil-stays-on-demand.md)
once ordinary tests covered those waits. The [take-back trial](../../verification-ladder/research/05-trial-4-a-take-back-stopped-midway.md)
found a different problem by reading the model and D1 separately after a hang-up.
A second observer earns its cost when the first can lose evidence of work.

## A search to try

1. Read the request, public contract and decisions before reading the implementation. Write
   down who can observe the change, which operations refer to the same thing and which outcomes
   would surprise each observer. Cite the source for each expectation. Save this first pass.
2. Read the implementation for a reason the expectation might fail. A read followed by an
   awaited action and a write suggests two callers using one value. Two writes suggest stopping
   between them. A retry key suggests changing the payload or losing the reply. A lock suggests
   an unrelated request that should still finish. Ask which deliberately wrong implementation
   could pass the current tests.
3. Generate short sequences of public calls over small valid definitions. Vary one identity
   at a time. Compare a repeated command on one run with the same command on another run.
   At an observable boundary, hold an action, issue the next call and release the first.
   Try both orders, a failure on either side of the effect and a run without the fault.
   Record exactly where each fiber reached. A delay alone cannot establish the order.
4. For calls promised to act one at a time, try every sequential order consistent with real
   time. A call that returned before the next started must come first. Let either overlapping
   call win if the contract allows it. Derive legal outcomes from the agreed rules without
   calling the production reducer. Check replies, steps and an independent record of actions.
   Check progress separately. A timeout warrants investigation, and by itself proves no deadlock.
5. Remove calls, states and pauses one at a time while the same observation persists.
   Replay the result on a fresh instance. Keep the revision, inputs, seed if used, order of
   calls and releases, fault, expected result with its source, actual observations and control.
   [Removing the overlap](01-two-workflow-histories.md) changed what we could conclude about
   the second example.

A useful test of the method would withhold the failing sequence. The race is public now.
An agent reading this report could repeat it without discovering anything. Record what the
agent saw, freeze its proposed rules and search before revealing a held-out change, and
include a valid implementation that takes an unusual but legal order. A search that rejects
every order will find every planted mistake.

## How to score a trial

Keep two records. The person or agent setting the challenge writes the hidden change,
the rule it breaks and the reason the control is legal. The search author records the
evidence they saw and the method they froze before receiving the challenge. Compare the
two records after the search gives its verdicts. A branch name, patch, failing test title
or commit message can give away the answer as easily as a reproduction.

| Claim | Evidence that counts | What to report separately |
| --- | --- | --- |
| The method can repeat a known case. | A small schedule gives the historical result and distinguishes the repair or the control. | Which answers were public. |
| It found the hidden change. | An example breaks the designated rule on the changed implementation and passes with the change removed. | Unrelated failures, timeouts and changes to the search after the reveal. |
| It accepts legal behavior. | The same search accepts a valid case and explains which outcomes are allowed. | Legal cases flagged in error, including ones a human had to dismiss. |
| It found a missing rule. | An example admits two plausible readings with different consequences. The agent names what Benjamin must decide. | Previously settled examples, assumptions with no observable consequence and questions the sources already answer. |

Record a miss even if a later attempt succeeds. Count distinct mistakes. Report separately how many
schedules expose the same mistake. Give the limits on calls, schedules and fault sites
beside the result. A clean run covers only the cases it tried.

Time the search to the first useful example, shrinking and fresh replay separately.
[Time to certainty](../../ideal-architecture/decisions/2026-12-16-time-to-certainty.md)
requires an edit and evidence for behavior and compliance, including repairs and reruns.
A search on an unchanged revision has a cost but no edit to start that clock.
