---
type: History
title: "The night's mutants judged on their record"
description: "How the nightly mutant jobs read recorded evidence first, where the first weights and the number of parts come from, what the night keeps and gives up, and the hosted runs still to make."
---

# The night's mutants judged on their record

Built on [the decision](../../../explorations/ci-sharding/decisions/2026-12-24-a-mutant-is-judged-on-its-recorded-evidence-first.md).
No test, type check or mutant was run while it was written.

## The first two hosted times

On 25 December, before the fixes of its review, job start to job end:

- `group-groupdecided-patch` alone took 139 seconds
  ([51690406046](https://github.com/beep-effect/inventory-import/actions/runs/51690406046)). Beside three others and with
  every file it had taken 357 to 606.
- Part 1 of 13 of the catalog's took 165 seconds, where 164 was worked out
  ([51690410045](https://github.com/beep-effect/inventory-import/actions/runs/51690410045)).

## The first run that judged every mutant both ways

[51691895502](https://github.com/beep-effect/inventory-import/actions/runs/51691895502), on 25 December: all 617 mutants
of the nine packages, on their record and with every file. 14 verdicts differed, and each in the one way expected, `same`
on the record and `improvement` with every file: 13 of the catalog's (`begin-already`, `discard-by` and eleven of
`StageImport`'s) and `evolve-newday-day` of the usage model's. None was weaker.

`mutants record --raise` wrote what the run saw: those 14 are recorded as held by the rule they break, every mutant kept
by a story names the test file it fails in, and every other mutant has its measured seconds. The catalog's come to 4,534,
of which `group-groupdecided-patch` takes 125. The second run,
[51694622147](https://github.com/beep-effect/inventory-import/actions/runs/51694622147), read those records and found no
difference among the 617. Its times are the ones on record.

## What the review found

Three readers, and three more who tried to refute them. Fixed:

- Five places the type check or a law would have refused.
- A part of an empty choice passed with nothing run. It fails now.
- `mutants record` followed a link inside a mutant's copy without end. It follows none now.
- A green night closed the issue of a failed turn of the rotation, whose mutants it had not run. That issue is now one of
  its own, `proofs-rotation`, which a person closes once the turn passes.
- One package's failure cost the packages after it their turn.

## Where the first weights come from

`seconds` on each mutant in the packages' `mutants.json` is an estimate, worked out from the log of the scheduled run of
24 December ([51618101973](https://github.com/beep-effect/inventory-import/actions/runs/51618101973)), which ran every
file, four copies at once.

- **Kept by a rule.** The proof's time in an uncontended run on the workstation, times 1.5, plus 4 seconds to start.
  Where the night's whole run of a mutant took over 1.6 times the median of its proof's mutants, the excess is added:
  that is the prover working on a counterexample. The access model's proof times were guessed.
- **Kept by a story.** 9 seconds in the catalog's domain, 5 in the access model's, 4 elsewhere.

`changerole-role` and `remove-nothing` name a mutant in two packages, and the log does not say which of its lines is
whose, so each took the first. A comparing run replaces every value it measures.

## The number of parts

| Job | Weight in seconds | Parts | Largest part, four at once | With unchanged copies (25 or 10) and setup (35) |
| --- | --- | --- | --- | --- |
| The catalog's, without the slow one | 4,798 | 13 | 104 | 164 |
| The access model's | 895 | 2 | about 112 | 157 |
| The usage model's | 266 | 1 | 67 | 112 |
| The story-only packages' | 492 | 2 | about 62 | 121 |

All estimated. A mutant job's p95 has been 1.68 times its median, so 180 seconds is the most a job may plan for and
still end inside 300. Twelve parts put the catalog's largest at 112, eleven at 124: 172 and 184 with the same additions.
Thirteen leaves room for a start slower than guessed. The number is the length of one list in
`fleet-proofs-nightly.yml`, and the timed part decides whether it changes.

The night is 23 jobs at once, the proofs and the walks included, and then the closing one.

## The part with every file

The catalog's mutants go round in 55 nights, about six or seven a night, and the other eight packages' in 12, about 23.
By the 24th's times that is roughly 150 seconds a job. The night `group-groupdecided-patch` comes up (turn 14 of 55 with
these weights) is longer: every file took it 357 to 606 seconds over five nights.

A turn is cut from the weights of the day. When mutants are added or weights are written again in the middle of a
round, the cuts move, and a mutant near one can wait for the next round.

## What the night keeps and gives up

Kept:

- Every mutant is judged every night, and one nothing notices fails it.
- A verdict of the evidence alone counts only when it is the one on record, by the rules named there or by a failing
  story. Every other end, out of time and no result included, is judged again on every file.
- An unchanged copy passes each file before a verdict reads it, in either step. A file that fails unchanged stops the
  run.
- Every mutant of the package must still apply, those of the other parts included.
- The samples run every file. `--sample` refuses the other ways of judging.

Given up until a mutant's turn comes round:

- A mutant that also stops an unrelated test file from loading is not seen.
- A mutant kept by a story that a rule has come to hold is not printed as an improvement. Fourteen were on the 24th.
- A story file that fails unchanged is seen only by a run that reads it: the part with every file reads them all, each
  night.

## Still to run

The dispatches need the branch pushed. `part` and `slow` time the jobs as the night runs them. `compare` judges every
mutant both ways, and fails on any verdict that differs. **It is expected to fail once**, on the improvements above:
their evidence says `same` and every file says `improvement`. `mutants record --raise` records those as held by the rule
that was violated, as `packages/usage/domain/mutants/README.md` says was done before.
