---
type: History
title: "Two scheduled passes after Catalog exploration skipped TellTheChannel"
description: "The December 17 failure, the four policies outside the search and the December 18 and 19 passes."
---

# Two scheduled passes after Catalog exploration skipped TellTheChannel

The December 17 failure ended the [December 16 streak](2026-12-16-nightly-proofs.md#the-first-scheduled-pass).
All three runs below started on the schedule on `main` and finished on their first attempt.
The manual recovery on December 16 does not count.

| Start (UTC) | Run | Commit | Result | Streak |
| --- | --- | --- | --- | --- |
| 2026-12-17 15:14 | [50085746296](https://github.com/beep-effect/inventory-import/actions/runs/50085746296) | `65aae81d05806e165c4126c548cb4aa6152e7109` | Failed, 10 of 11 jobs passed | 0/7 |
| 2026-12-18 15:09 | [50323203901](https://github.com/beep-effect/inventory-import/actions/runs/50323203901) | `b756606f720cb1741976663f8e6f4d5120016e95` | Passed, 11 of 11 | 1/7 |
| 2026-12-19 14:24 | [50498608117](https://github.com/beep-effect/inventory-import/actions/runs/50498608117) | `24a424e2e6ce38b16b8ce1fcecb6b8bf1482e0fd` | Passed, 11 of 11 | 2/7 |

## Where exploration stopped

[Catalog exploration](https://github.com/beep-effect/inventory-import/actions/runs/50085746296/job/154418194299)
with seed 20804 reported `TellTheChannel` alongside `SuggestOnAsk`, `SuggestionDeadline` and
`WriteOnConfirm`. The assertion expected only the other three.
[PR #2135](https://github.com/beep-effect/inventory-import/pull/2135) sorted the observed names
and checked them against the same four exclusions as Verify. The search still omits the channel
policy. `TellTheChannel.story.test.ts` covers the notices on confirm and take-back.
Exploration passed with seeds [20805](https://github.com/beep-effect/inventory-import/actions/runs/50323203901/job/155231200718)
and [20806](https://github.com/beep-effect/inventory-import/actions/runs/50498608117/job/155816688943).

## What passed on all three nights

Each run matched its workflow's 11 jobs. The proofs, search and fold passed. Each of the
608 mutation keys across nine package manifests at each commit had exactly one result.
The four Catalog shards and the isolated slow case covered 336 mutations, the two Access
shards covered 108, the story-only job covered 123 and Usage covered 41.

December 17 was the first scheduled run with `21b0e21f00`. Stories caught
[`add-write-role`](https://github.com/beep-effect/inventory-import/actions/runs/50085746296/job/154418194506)
and [the other four changed Access cases](https://github.com/beep-effect/inventory-import/actions/runs/50085746296/job/154418194292)
(`remove-admin`, `add-same-role`, `change-member` and `change-nothing`).
All five matched the expected classification on each night.

In Usage on [December 17](https://github.com/beep-effect/inventory-import/actions/runs/50085746296/job/154418194582),
[December 18](https://github.com/beep-effect/inventory-import/actions/runs/50323203901/job/155231200934)
and [December 19](https://github.com/beep-effect/inventory-import/actions/runs/50498608117/job/155816688966),
rules caught 18 mutations, other proof assertions caught seven and stories caught 16.
`ANewDayStartsAtOne` caught `evolve-sameday`, `evolve-newday-taken` and `evolve-newday-day` each night.
