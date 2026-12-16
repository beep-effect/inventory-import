---
type: History
title: Outcome rates before the first loop proposal
description: Coverage, rework, failing main checks and unknown outcomes for the December 16 Witness reading on dankserver.
---

# Outcome rates before the first loop proposal

[Step 6](../PLAN.md) remains open. On December 16 the settlement reader found zero pull
requests labelled `agent-loop`. It had no prediction to judge. Rework, explicit reverts and
failing checks on main each had zero judged and zero unknown proposal outcomes.

## What the readers observed

I ran these read-only commands on dankserver from 10:22:29 to 10:44:39 UTC on December 16, 2026.
Both exited successfully. The published Witness directory stayed the same at the two readings.
Its modification time was 09:24:17 UTC. Only aggregate results are recorded here.

```sh
bun run beep agents loop-settle beep-effect/inventory-import
bun run beep agents rates beep-effect/inventory-import
```

The [reader revision](https://github.com/beep-effect/inventory-import/commit/4d8bb06b6e6de11b317be5825396961cf40f68b0)
ran in a separate checkout. The [main revision](https://github.com/beep-effect/inventory-import/commit/745d67c282304745a142017063dbc8e89183e5fd)
had 2,180 first-parent commits. Of these, 197 had session Git evidence and another 555 had
only a claim from the pull request opener. The [rates command](../../../packages/tooling/tool/agent-record/src/OutcomeRates.task.ts)
could attribute 69 commits to a unique Claude Code session with Git evidence. The other
2,111 stayed outside the rates. These counts describe commits, not distinct sessions.

## Outcomes by recorded model and effort

Each fraction counts observed failures over judged commits. The unknown counts have separate
columns because a commit can have evidence for one outcome and lack it for the other.

| Recorded model | Effort | Commits | Rework | Unknown rework | Red main | Unknown main |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `<synthetic>` | Unknown | 2 | 2/2 | 0 | 1/2 | 0 |
| `claude-fable-5-2` | Medium | 2 | 1/1 | 1 | 0/2 | 0 |
| `claude-haiku-5-5` | Medium | 2 | 2/2 | 0 | 0/1 | 1 |
| `claude-opus-5-5` | High | 34 | 33/33 | 1 | 5/25 | 9 |
| `claude-opus-5-5` | Medium | 29 | 27/27 | 2 | 4/23 | 6 |
| All rows | | 69 | 65/65 | 4 | 10/53 | 16 |

The first row preserves the literal model label returned by the reader. Excluding that row
leaves 67 commits, with rework on 63 of 63 judged and red main on 9 of 51 judged. Neither
total establishes a difference between models or a change caused by agent guidance.

The [rework reader](../../../packages/tooling/tool/cli/src/commands/Docs/Rework.task.ts)
can observe a rewrite before thirty days have elapsed. A negative result requires the full
window and readable history. This gives early positive observations more opportunity to enter
the denominator. The 65/65 figure cannot estimate the eventual rate for all 69 commits.
A failed check establishes red main. Without a failure, a clean verdict requires at least
one success and all remaining checks successful or skipped.

## Follow-up

The [weekly review](../../agent-loop/history/2026-12-15-weekly-rework-budget.md) still needs
a qualifying pattern. The timer showed December 20 at 03:20 UTC as its next run. These two
reads did not start a review or publish a proposal. After a qualifying proposal merges,
apply the [settlement rule](../../agent-loop/history/2026-12-15-settlement.md) on the later
of the predicted day and thirty days after merge. Reread coverage and rates alongside
that proposal's own outcomes.
