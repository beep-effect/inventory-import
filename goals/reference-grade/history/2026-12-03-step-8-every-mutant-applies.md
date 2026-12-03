---
type: History
title: The nightly proofs' failure of 2026-11-30, found and kept from coming back
description: Step 8's first lane. 26 of the catalog's mutants no longer applied after their code moved, and only the nightly applied every mutant; now every run applies them all, the sample on each pull request included.
from: goals/reference-grade
---

# The nightly proofs' failure of 2026-11-30

## Found

Run [46517835350](https://github.com/kriegcloud/inventory-import/actions/runs/46517835350), on 395f2419, passed four
of its five jobs. "Every mutant of the model but the slow one" failed: 26 of catalog-domain's mutants did not apply.
`872d0282c` had moved each decide's opening into `openImport`, `openSeenImport` and `openRowReview`, and the
`ItemsWritten` event and `MarkItemsWritten` had started writing their fields one per line. `mutants.json` still named
the old text, so the runner could not find each one's old text exactly once after its anchors (`markwritten-f-plan`,
`row-opening`, `undo-own` and 23 more).

## Fixed

ecdf7ba1 (2026-12-01, "move the nightly's mutants to where each decide now opens") rewrote the 26 where their code now
lives. The nightly of 2026-12-02 (run 46820978362) passed every job.

## Kept from coming back

The cause was where the check ran, not the 26 entries. A pull request ran `mutants:sample`, which applied only its 6
mutants. Every other mutant was applied first by the night's run, after the change that broke it had merged.

The runner (`packages/tooling/tool/cli/src/commands/Mutants/Mutants.task.ts`) now applies every mutant of the file
to the package's text on every run. A mutant the run does not take but that no longer applies fails the run, with the
line `FAIL <key>: does not apply, and this run does not take it`, and is never run. This costs one read and a string
search per mutant, and no test run. A mutant left out to be run apart (`--except`, as the nightly runs `row-open`) is
checked by its own run.

Seen here: `bun run beep mutants packages/usage/domain --sample` ran its 6 and applied all 39 in 7 s, every one as
recorded. The pull request's run of `mutants:sample` does the same for catalog-domain's mutants.

Tests: `test/Mutants.test.ts` has a new case: a sample run whose file holds a stale mutant it does not take fails on
that mutant without running it, and passes when the mutant is left out to be run apart. The shared fixture no longer
carries the stale mutant; only the tests about it do.

Not changed: `mutants patches` (PatchMutants) has its own runner and no sample on pull requests.
