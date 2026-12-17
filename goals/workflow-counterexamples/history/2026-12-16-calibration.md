---
type: History
title: The public workflow cases on both runners
description: The frozen search reproduced the old race and the sequential publication conflict while the repaired runner let independent work finish.
---

# The public workflow cases on both runners

The [baseline](2026-12-16-baseline.md) establishes what the ordinary tests see.
For this trial use the [frozen files](2026-12-16-blind-protocol.md) and base checkout named there.
In an installed disposable checkout, run these commands from the root. Restore only the runner
between searches. The old and new workflow source directories differ in that one file.

```sh
runner=packages/foundation/modeling/workflow/src/WorkflowRunner.ts
git restore --source=34ac12f7c533dca9c60c737790a11760e8edbcab --worktree -- "$runner"
/usr/bin/time -v env WORKFLOW_TRIAL=search bun run beep scratch test workflow-counterexamples
git restore --source=c46ee6a8fd0f907618d8b6fd7a0ee65274896ad5 --worktree -- "$runner"
/usr/bin/time -v env WORKFLOW_TRIAL=search bun run beep scratch test workflow-counterexamples
WORKFLOW_TRIAL=report bun run beep scratch test workflow-counterexamples
```

We ran the repaired case first in the trial checkout and the historical case in an isolated
checkout with byte-identical search files. Each process made 315 fresh fixtures per adapter,
plus shrinking and replays. We ran the focused tests on the repaired runner. Report mode
prints observations and search mode prints verdicts. A successful process exit alone tells
us only that the search ran.

## The race

| Runner | Two winners | No legal order | Overlapping admissions | Independent runs progressed |
| --- | ---: | ---: | ---: | ---: |
| Old memory | 46 | 70 | 126 | 126/126 |
| Old engine | 60 | 68 | 36 | 126/126 |
| Repaired memory | 0 | 0 | 0 | 126/126 |
| Repaired engine | 0 | 0 | 0 | 126/126 |

Columns overlap. One schedule can demonstrate several symptoms. Counts can change with
scheduling. The gates control action entry and release. Other fiber switches can vary.

On memory, `ADD-notify-none-final` shrank to `AD-notify-none-final`. Denial finished
during the hold, then approval finished. Only approval survived in the snapshot.
On the engine, `ADA-notify-none-final` shrank to two successful approvals
(`AA-notify-none-final`). For opposing decisions the shortest witness the reducer
retained was `ADd-notify-none-final`. Waiting for the other run's denial gave the first
run's denial time to finish before release. Both final messages reached the first recipient.
The first run kept only approval. Shrinking is greedy. Removing a call can change the timing.

On the repair, `AD-notify-none-final` gave one approval and a refusal.
In `Aa-notify-none-final` the second run finished before release on both adapters.

## The independent recipient

Both adapters reduced `ADD-notify-notify-final` to `AD-none-notify-final` in five
attempts. Approval published and notification failed. Denial then finished. Only denial
appeared in history. Changing the first message to provisional
(`AD-none-notify-provisional`) made the two deliveries legal under the
[pilot rule](../../../explorations/behavioral-counterexamples/decisions/2026-12-16-final-messages.md).
The repaired runner had 21 conflicting histories in memory and 24 on the engine.
The difference prompted the same-event replay below.

## A second approval after a failed notification

Run `WORKFLOW_TRIAL=AA-none-notify-final bun run beep scratch test workflow-counterexamples`.
Both submissions use the same run, name and payload. The first publishes then fails in notify.
The second starts after the first exits. There is no caller-supplied request ID.

| Adapter | Second caller | Deliveries | Stored state |
| --- | --- | --- | --- |
| Memory | Finished | approve twice | Approved with one step |
| Engine | Failed | approve once | Draft with no steps |

The engine reuses the stored failure. The memory runner starts a new attempt.
The existing rule on opposed messages says nothing about repeated identical messages.
The search permits both retry policies and the replay exposes the cost of each.
This question came from comparing the public runs before opening the blind key.

## Measured costs

| Case | Search ms | First example ms | Shrink ms | Fresh replay ms |
| --- | ---: | ---: | ---: | ---: |
| Old memory, two winners | 145 | 19 | 0.98 | 0.50 |
| Old engine, two winners | 14866 | 527 | 1411.09 | 201.74 |
| Repaired memory, conflicting finals | 173 | 87 | 1.21 | 0.48 |
| Repaired engine, conflicting finals | 18262 | 6522 | 2216.02 | 403.01 |

First example includes the batch of up to twelve fixtures containing it. Search excludes
shrinking and replay. The whole historical command took 26.29 seconds wall, 2.17 user and
0.29 system CPU seconds with peak RSS 169300 KiB. The repaired command took 23.96 seconds
wall, 2.26 user and 0.23 system CPU seconds with peak RSS 175668 KiB. These are single
observations on a shared host. They measure discovery and replay. No repair was timed.
