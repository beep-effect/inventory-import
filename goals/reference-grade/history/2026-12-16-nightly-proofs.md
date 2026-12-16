---
type: History
title: "The December 16 scheduled proofs broke the two-night streak"
description: "The failed jobs, the manual recovery and the first scheduled pass after the allowance rollover repair."
---

# The December 16 scheduled proofs broke the two-night streak

[Run 49713203967](https://github.com/beep-effect/inventory-import/actions/runs/49713203967)
started on the schedule at 03:49 UTC on `6825737f0a8bd4a61b0f35e93ec532398f84e55c`.
Five of six jobs failed after the [two previous scheduled passes](2026-12-15-acceptance.md).
That leaves zero consecutive scheduled passes. A manual recovery can check a repair.
Only scheduled runs count toward seven.

The [isolated slow mutant](https://github.com/beep-effect/inventory-import/actions/runs/49713203967/job/153138508910)
passed. The [other model mutants](https://github.com/beep-effect/inventory-import/actions/runs/49713203967/job/153138508895)
hit the 70-minute step limit at 05:01 UTC. That job produced no final classification.

## Other failures

- [Catalog exploration](https://github.com/beep-effect/inventory-import/actions/runs/49713203967/job/153138508606)
  used seed 20803. The expected list of unread policies contained only `WriteOnConfirm`.
  The explorer also skipped `SuggestOnAsk`, which reads Import state, and `SuggestionDeadline`,
  which calls `PassOutcomeText.encodeEffect`. The assertion reports a change in coverage.
  The orchestrator queued this for alchemy-domain-uptake.
- [Access verification](https://github.com/beep-effect/inventory-import/actions/runs/49713203967/job/153138508922)
  could not read the four reachability checks in `Access.rules.ts` at lines 149, 157, 165 and 173.
  No sequence reached founding, adding a person, changing a role or removing a member.
  [PR #1982](https://github.com/beep-effect/inventory-import/pull/1982) addresses the rules and lock.
- [The story-only mutants](https://github.com/beep-effect/inventory-import/actions/runs/49713203967/job/153138508948)
  reached the 20-minute step limit. Usage contract, Access contract, Review and Catalog contract
  reported 11, 25, 40 and 39 mutants caught by stories. Access domain had no final result in
  the log. The orchestrator queued the timeout for ci-efficiency.
- [Usage](https://github.com/beep-effect/inventory-import/actions/runs/49713203967/job/153138508807)
  ran 41 mutations. Rules caught 15, other proof assertions caught seven, stories caught 16
  and three changes to `CallTaken.evolve` went undetected.

## Where the first call of a later day lands

`TakeCall` closes a counted day before recording the next day's first call. The new
`CallTaken` therefore acts on `Closed`. The mutations still changed the later-day path
from `Counting`, which the command no longer takes.

The local repair targets the comparison in `Closed` for `evolve-sameday`, the initial count
for `evolve-newday-taken` and the event date for `evolve-newday-day`. It keeps all three
expected classifications and their named rules. A separate test applies a Friday event
directly to a full Thursday count to cover replay without an intervening closing event.

Each replacement matched once in the selected branch. The workstation ran no proof
or mutation suite.

## The manual recovery

[Run 49800847287](https://github.com/beep-effect/inventory-import/actions/runs/49800847287)
started by manual dispatch at 12:51 UTC on `d426b57b8239495aba73ede8fc60a44cbff2c06d`.
All 11 jobs passed. The scheduled streak remains at zero.

The nine Step 8 manifests at that commit name 608 mutations. Matching each package and key
against the job logs found exactly one result for each, with no extra results.

- [Usage](https://github.com/beep-effect/inventory-import/actions/runs/49800847287/job/153432315890)
  caught all 41 mutations. Rules caught 18, other proof assertions caught seven and stories caught 16.
  The rule `ANewDayStartsAtOne` caught all three earlier survivors after
  [#1986](https://github.com/beep-effect/inventory-import/pull/1986).
- The four Catalog shards caught 84, 84, 84 and 83 mutations. The separate
  [row-open job](https://github.com/beep-effect/inventory-import/actions/runs/49800847287/job/153432315814)
  caught the last of the 336. Each Access shard caught 54.
- [Stories](https://github.com/beep-effect/inventory-import/actions/runs/49800847287/job/153432315370)
  caught 123 mutations across six packages, including the three Knowledge contract and four
  Knowledge domain mutations added in [#2036](https://github.com/beep-effect/inventory-import/pull/2036).
- [Catalog exploration](https://github.com/beep-effect/inventory-import/actions/runs/49800847287/job/153432315976)
  passed with the same seed, 20803. The [proofs, search and fold](https://github.com/beep-effect/inventory-import/actions/runs/49800847287/job/153432315998)
  also passed. The unread policies listed in the plan remain outside the search.

## The first scheduled pass

[Run 49879050390](https://github.com/beep-effect/inventory-import/actions/runs/49879050390)
started on the schedule at 19:01 UTC on December 16, on
`7d08604c7590a51ca31b9c9746f9fe59a878f610`. All 11 jobs passed on the first attempt.
This starts a new streak of one scheduled pass out of seven.

The logs matched all 608 package and mutation keys at that commit exactly once. The four
Catalog shards and the separate slow case covered 336 mutations, the two Access shards
covered 108 and the story-only packages covered 123. The proofs, search and fold passed.
[Catalog exploration](https://github.com/beep-effect/inventory-import/actions/runs/49879050390/job/153709365787)
passed with seed 20803.

[Usage](https://github.com/beep-effect/inventory-import/actions/runs/49879050390/job/153709365821)
accounted for the remaining 41 mutations. Rules caught 18, other proof assertions caught seven
and stories caught 16. The rule `ANewDayStartsAtOne` caught `evolve-sameday`,
`evolve-newday-taken` and `evolve-newday-day`.
