---
type: History
title: "Step 16: the fold's three long properties side by side"
description: Why the fold test became four files, what keeps each assertion as strong as before, and how long the fold takes after.
from: goals/ci-speed
---

# Step 16, the fold's long properties side by side

`@inventory/catalog-web#fold` took 928 s in run 47050687871: one file, `ReviewModelFold.fold.test.ts`, whose three
seeded properties took 330, 266 and 265 s, one after another, because Vitest runs a file's tests in order. The fold
job's runner has four cores, and Vitest starts three workers there by default (one fewer than the cores). Those
workers waited.

## What changed

- `ReviewModelFold.fold.test.ts` became the helpers (the model in memory under `Story`, the translation of presses, the walk and its tallies), moved by git to
  `packages/catalog/web/test/support/reviewModelFold.ts`, word for word, with `export` on what the tests use.
- Each long property now has a file of its own, with the test that checks its tally:
  - `test/Review/ReviewModelFoldOnePerson.fold.test.ts`: one person on a live screen.
  - `test/Review/ReviewModelFoldTwoPeople.fold.test.ts`: two people, some presses from a screen that is behind.
  - `test/Review/ReviewModelFoldChanged.fold.test.ts`: two people, a step naming a row only when it changed it.
- `test/Review/ReviewModelFold.fold.test.ts` keeps the rule-by-rule examples, the resumed review (63 s) and the counterexamples.

Every test and every count is as before: the same seeds, the same 25 runs and the same timeouts.

Git sees the old file renamed to the support module, so its ledger lines follow it, as each law says to: the
test-asserts line (10 places) and the defaults baseline (3 fallbacks) now name `test/support/reviewModelFold.ts`.
The module-folders line is gone, because no file is out of its module now. The four test files live in
`test/Review/`, as module-folders asks of a new test, and each opens with a JSDoc header. The support module exports
the types of the three schemas the tests use (`Sent`, `Picks`, `Presses`), as schema-types asks.

One assertion changed form and kept its strength. The "changed" property's tally test compared its counts with the
two-people property's run in the same file (`expect(rest).toEqual(twoRest)`). In separate files it cannot read that
run, so both now meet `twoPeopleTally`, a constant in the support file holding every count of the two-people tally:

- The two-people test still asserts each of its 32 counts, with its reason, and now also that the whole tally equals
  the constant.
- The "changed" test asserts its own counts equal the constant, apart from `compared` and `noAnswer`.

The two-people test already pinned every count, so the two passing together means what the one comparison meant.

## Before CI: the workstation

On four pinned cores (`CI=true taskset -c 4-7`, three workers), `vitest run --project fold` passed all four files and
19 tests in 232.36 s. The single file of main (`git show origin/main:...`, run under another name on the same cores) passed
the same 19 tests in 515.49 s. After the files moved under `test/Review/`, the split passed again in 178.07 s.

## Seen on CI

#735 merged as e9bd694a (2026-12-03 08:17 UTC). Its own run, 47064500912 at c05870b4, read with `gh run view
--json jobs` and the `turbo-runs-fold` artifact:

| | Before (23 runs to 2026-12-03 06:31) | 47064500912 |
| --- | --- | ---: |
| `@inventory/catalog-web#fold` | 928 s in run 47050687871 | 330 s |
| "The model against the review region, and a sample of its mutants" | 454 to 1,007 s (median 717) | 384 s |

`@inventory/catalog-domain#mutants:sample` ran beside it in 354 s, so the job now lasts about as long as its longer
task. In that run the search (662 s) and the slow job (665 s) were the longest; the fold no longer sets a run.

One hosted run, beside the workstation's 515 s before and 178 s after on four pinned cores. The fold runs only when a
change reaches the catalog's screens or model, so later runs add readings as they come.
