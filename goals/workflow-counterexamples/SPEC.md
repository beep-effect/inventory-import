---
type: Goal
title: Finding workflow counterexamples
description: Test whether an agent and a bounded search can find a hidden behavioral change, accept a legal control and uncover a missing rule.
status: active
from: explorations/behavioral-counterexamples
---

# Finding workflow counterexamples

**Launch on hold.** Benjamin [approved the brief and asked to seed this goal without starting it](../../explorations/behavioral-counterexamples/decisions/2026-12-16-workflow-counterexamples-brief-matches.md).
All work in the [plan](PLAN.md) awaits an explicit launch.

## Objective

Give an agent a repeatable way to find an assumption that existing tests miss. Have code
generate and shrink examples that expose what the assumption changes for a caller or recipient.
Test that method in [one workflow trial](../../explorations/behavioral-counterexamples/BRIEF.md).

## Non-goals

Leave the production runner, domain policy and existing checks alone. No real messages, second
domain, new shared package, required search in CI or retained archive of generated histories.

## Constraints

- Use the [search procedure](../../explorations/behavioral-counterexamples/research/02-what-the-checks-can-miss.md)
  on both in-memory runners. Start with one decision per run, at most two runs, three submissions
  and one injected failure per case. Record the actual limits and coverage.
- Capture entry and release at action boundaries. Check the independent recipient, both callers
  and stored history against a rule with a source. Give an unrelated run a chance to progress.
- Freeze the method before an independent setter supplies the hidden change and legal control.
  Keep the key separate until the search returns its verdicts. Preserve what each side knew.
- Stop after one blind trial and its replays. A miss, an exposed answer or an inconclusive result
  stays in the record. Leave unmet criteria open. Do not tune on the revealed answer and count
  the rerun as discovery.
- Keep search on demand. Use the [scratchpad](../../docs/scratchpad.md) for the experiment.
  The commands below name the proposed experiment. Record the exact revision and commands
  for each replay so another agent can repeat it after the experiment ends.

## Acceptance

- [ ] With `bun run beep scratch test workflow-counterexamples` on the recorded fixtures,
      reproduce the [two public cases](../../explorations/behavioral-counterexamples/research/01-two-workflow-histories.md).
      Show the race before and after the repair. Distinguish conflicting final messages from
      a provisional approval followed by a final denial. Remove overlap from the failure case.
- [ ] Run the same frozen search against the blind pair. Record the command and inputs in
      a dated report. Replay the minimized failure with `bun run beep scratch test workflow-counterexamples`
      on fresh instances with and without the hidden change. It must identify the violated rule,
      accept the valid control and expose no answer to the search author before the verdict.
- [ ] Replay an example for a previously unstated assumption with the same test command.
      Present Benjamin with two plausible readings and their observable consequences. Record
      the question and its disposition. The public message rule is already settled.
- [ ] Run `bun run beep scratch check` and the focused replays. Record search, shrinking and
      replay times, compute cost, misses, false alarms and untested schedules. Keep the short
      replays and a procedure naming the inputs a second domain would supply. Check the report
      and its links with `bun run beep docs check`.

## Decisions

[Workflow first](../../explorations/behavioral-counterexamples/decisions/2026-12-16-workflow-first.md)
sets the scope. [Missing rules](../../explorations/behavioral-counterexamples/decisions/2026-12-16-missing-rules.md)
and [final messages](../../explorations/behavioral-counterexamples/decisions/2026-12-16-final-messages.md)
govern verdicts. [Discovery](../../explorations/behavioral-counterexamples/decisions/2026-12-16-test-discovery.md)
sets the bar for success. [One experiment](../../explorations/behavioral-counterexamples/decisions/2026-12-16-one-experiment.md)
limits the work.
