---
type: History
title: Enrolling workflow and interrupted take-back
description: How the two pilots select their cases, what the temporary package demonstrates and what still requires a hosted run.
---

# Enrolling workflow and interrupted take-back

[Step 2](../PLAN.md) starts at `99e850a7ad`. The [guide](../../../docs/standards/new-packages.md#verifying-a-domain)
describes the enrollment format and the command to run from a new package's generated README.
The [registry](../../../verification/domains.json) includes both pilots.

- Workflow checks ordered history, the refusal of a route through an ending state and an action
  interrupted by a defect. The `history-origin` control writes the destination into the history's
  origin. The two-step path must expose the wrong origin.
- Catalog checks the Import proof, a busy draft and recovery that preserves an edited SKU. The
  existing `reopen-still-taken-back` control removes the walk guard. Its proof must still catch
  `NothingReopensOrConfirmsWhileItemsAreTakenBack`. The D1 recovery test covers the gap between
  writes separately.

## Local fixture evidence

The focused command was `bun run --cwd packages/tooling/tool/cli test CheckVerification.test.ts CreatePackage.test.ts -t 'enrolls a generated|identifies the package|skipped case|CI skips unrelated|hide a domain|previews and writes the same shell for pricing domain'`.
Six tests passed. The fixture generated a pricing domain, applied the mutation in a copy and read
the changed source with a test runner stand-in. It rejected a missing requirement, deleted file,
skipped test, surviving fault and dropped enrollment. A surviving fault left the registry unchanged.
A detected fault let the new domain enroll. The selection test skipped an unrelated package and
ran on a dependency, test or checker edit.

A single real workflow test confirmed that Vitest writes the JSON report to a file and prints its
path. The checker gives each test file a fresh report path and verifies the exact file, case and result.
The fixture does not establish a pass for either pilot. Hosted CI runs the real cases and mutations
with `bun run beep check verification --base HEAD^1` on this change. The unrestricted command runs
on the merge group and main.

## A baseline failure in the four-level package

[Hosted verification on c639d09](https://github.com/beep-effect/inventory-import/actions/runs/49604967997/job/152759353349)
stopped before applying the workflow mutant. Replicating zero padding folders returned one, so the copy's
relative import missed the root Vitest configuration. The runner now adds one folder for each path segment
beyond the fourth. The focused regression passed with
`bun run --cwd packages/tooling/tool/cli test:second Mutants.test.ts -t 'keeps a four-deep'`.
It resolves the shared configuration path from copies at depths four and five. Hosted verification still
has to run the unchanged baseline and catch both faults.

## Hosted pilot result

[CI on d9259c5](https://github.com/beep-effect/inventory-import/actions/runs/49608389883) selected both
enrolled domains with `bun run beep check verification --base HEAD^1`. Workflow passed all three
obligations and caught `history-origin` at 17:57:51 UTC. Catalog passed all three and caught
`reopen-still-taken-back` at 17:59:55 UTC. Both unchanged baselines therefore passed first.

[The ledger checks](https://github.com/beep-effect/inventory-import/actions/runs/49608389883/job/152772060538)
separately refused two comments naming paths and a test narrowing a failure by hand. The generated-package
test now requires the error to identify `drop-price`. The focused enrollment case passed again after the fix.

## Duplicate case names

At `063cd7b515` a skipped refusal could borrow a pass from a different suite in the same file with
the same test title. The new fixture failed against that revision. The runner now requires exactly
one matching case and reports the package, obligation, title and file on a collision. Both a skipped
case paired with a pass and two passing cases with the same name are ambiguous.

`bun run --cwd packages/tooling/tool/cli test CheckVerification.test.ts -t 'same title|skipped case'`
passed both focused tests with the fixture runner. Hosted verification runs the real pilot suites.

## Full run and landing

[The queue job](https://github.com/beep-effect/inventory-import/actions/runs/49642704838/job/152895227992)
ran `bun run beep check verification` on `055e2e5e743dbb586afa534ffcd4273ece10bab6`,
tree `f41190df337889ad6a52fa3ba407d0eca736b2f3`. Both packages passed their invariant,
refusal and recovery checks. The workflow runner caught `history-origin` and the catalog runner
caught `reopen-still-taken-back`. The [fixture results](2026-12-15-service-agreement.md#hosted-counterexamples-and-their-limits)
cover the missing obligation, deleted test, surviving fault and CI selection.

[PR 1910](https://github.com/beep-effect/inventory-import/pull/1910) landed at
`90529aa0c4dd4cc7f21e5a4d5a00acd7e85e18cb`, tree `fd05daf8cabeec27dc92078575c1f03e1bf7c6a0`.
The registry and pilot manifests match the queue run. The trees differ. The
[push to main](https://github.com/beep-effect/inventory-import/actions/runs/49661129184)
failed in planning and skipped domain verification. The queue job demonstrates the checker.
Steps 4 and 5 still need full verification on main for the enrolled acceptance items.
