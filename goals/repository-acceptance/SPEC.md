---
type: Goal
title: Close the five deductions in the inventory importer review
description: Demonstrate trustworthy collaborative undo, reproducible Alchemy maintenance, working onboarding and a reconciled import on staging.
status: active
from: explorations/repository-acceptance
---

# Repository acceptance

## Objective

Earn 10/10 on each of the five measures used to rate `48456a40`. The [baseline](../../explorations/repository-acceptance/README.md) and [signed brief](../../explorations/repository-acceptance/BRIEF.md) fix the scope. Attach evidence to the [plan](PLAN.md) as each check passes.

## Non-goals

Move 3 of [Alchemy domain uptake](../alchemy-domain-uptake/PLAN.md) owns the behavior change on its current schedule. Production rollout, a second undo implementation and a permanent dependency change for the rehearsal fall outside this goal.

## Constraints

Use independently authenticated sessions and one freshly imported draft for the collaborative case. Use a disposable checkout for the repin and a dedicated staging organization for the hosted import. Retain revision, run link, observations and discrepancies. Keep credentials out of records. Reuse evidence on the closing revision where it applies, and rerun checks whose inputs have changed.

## Acceptance

- [ ] **Architecture and maintainability, 25%.** Trace group accept, row edit and group undo from the normal review screen to the Move 3 model and back to the refreshed row. Cite the shipped call sites and passing comparison for this sequence. Reconcile the former exception in the [fold test](../../packages/catalog/web/test/Review/ReviewModelFold.fold.test.ts) and the matching passage in [Verify](../../docs/verify.md) with the implementation.
- [ ] **Verification, 25%.** In the browser regression, reviewer A accepts a group covering at least two rows, reviewer B changes one covered row, then A undoes the group. On both screens after reload, assert B's edited value and the accepted fix still appear on that row, the app identifies whose change stayed, and the untouched row loses the group fix. Record a failing regression control and a passing run. Show the CI job selects changes to review, persistence, authentication and their shared dependencies, including a transitive change, and skips an unrelated change.
- [ ] **Reproducibility and onboarding, 20%.** In a fresh clone use the pinned tools, run `bun install --frozen-lockfile` and `bun run dev`, then load the shipped messy sample. In a disposable checkout execute the signed pin rehearsal. Record candidate and starting commits, actual outcome, recovery to the starting tracked bytes, a working frozen install after recovery, and how `bun run beep patches prove` identifies a patch for retirement. [Maintenance procedure](../../vendor/alchemy/README.md)
- [ ] **Release confidence, 15%.** Verify the candidate revision completed the staging deploy step. In the dedicated organization, record the initial inventory and verify the sample SKUs are absent. Use the browser to import the 200-row sample as supplied. Reconcile 155 imported and 45 left out with the source, the result and an independent read of persisted items. Take the import back and compare the final inventory IDs and values to the baseline. Attach the deploy and browser evidence for that revision.
- [ ] **Documentation and standards, 15%.** From the root README, locate both shipped CSVs in `apps/inventory/public/samples/`. Follow the quick start in a fresh checkout and compare the documented review with the screen showing 200 rows, 20 fixed values, 24 needing a decision, 21 unable to import and 155 ready. Record any correction and run `bun run beep docs check`.
- [ ] **Final rating.** Name the candidate SHA, the passing `bun run check:full` and hosted CI runs, the evidence for each metric and any remaining deduction. Close only when all five earn 10 individually. A rounded weighted score cannot close an outstanding row.

## Decisions

Benjamin approved [ownership, release evidence, maintenance rehearsal, regression cadence and graduation](../../explorations/repository-acceptance/DECISIONS.md). The [collaborative undo rule](../../explorations/alchemy-domain/DECISIONS.md) remains the product authority.
