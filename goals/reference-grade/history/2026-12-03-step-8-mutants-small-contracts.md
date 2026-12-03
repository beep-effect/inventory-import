---
type: History
title: "Step 8: mutants of the usage and access contracts"
description: The mutants of @inventory/usage-contract (11) and @inventory/access-contract (25), each held by a test only since no proof reads a contract; the 13 survivors of the first runs and the tests that killed each; the wall times; and the gap left in the inputs law.
from: goals/reference-grade
---

# Step 8: mutants of the usage and access contracts, 2026-12-03

The two smallest contracts get `mutants:sample` and `mutants`, on top of the [story-only
mutants](2026-12-03-step-8-story-only-mutants.md) (#770): neither package has a proof, so every mutant runs the
package's test files alone and is kept as `expect: "story"`. Each package's `mutants/README.md` lists what is mutated
and why some things are not.

## Counts and times

Measured on the workstation, two at a time (`--jobs 2`), node 22 through the mise shims.

| Package | Mutants | Sample | `--all` wall | `--sample` wall | First run | Final run |
| --- | --- | --- | --- | --- | --- | --- |
| `@inventory/usage-contract` | 11 | 4 | 4 s (load 65) | 2 s | 6 story, 5 neither | 11 story |
| `@inventory/access-contract` | 25 | 5 | 15 s (load 63) | 3 s | 17 story, 8 neither | 25 story |

None ran out of time, none failed to apply, none gave no result. Through turbo (`bunx turbo run mutants:sample` with
both filters) the two samples ran in 4.3 s.

## Survivors, and what killed each

Every survivor was killed by a test; none was dropped.

Usage contract, in `test/AllowanceAnswer.test.ts`:

- `uncounted-sentence` (the "Try again in a moment." of the sentence a person reads when the calls could not be
  counted dropped): a test of the exact sentence, beside the used-up sentence's.
- `usedup-status`, `uncounted-status` (429 and 503 each made 500): a test that reads each refusal's `httpApiStatus`.
  A client tells a used day from a pause in counting by it.
- `uncounted-answer`, `uncounted-kind` (an uncounted answer made a used-up one; the uncounted case dropped from the
  union): a decode and encode of an uncounted answer with its reason. No test touched that case before.

Access contract:

- `members-identity`, `people-identity`, `activity-identity` (the `Identity` middleware dropped from the members list,
  the People group and the audit trail): a new `test/AccessGroups.test.ts` reads, on every endpoint of the three
  groups, whether it asks for a signed-in member (all but the session).
- `add-forbidden`, `setrole-lastadmin`, `notfound-status`, `lastadmin-status` (a refusal dropped from an endpoint, or
  its status made 400): the same file reads each People endpoint's refusals' statuses, as the catalog contract's
  `SharedSchemas.test.ts` does.
- `problem-already-member` ("already a member" dropped from the reasons a person is not added): a decode of each of
  the two reasons in `test/AccessContract.test.ts`.

No source file changed.

## Checks

- `bun run beep mutants packages/<context>/contract --all --jobs 2` and `--sample` exit 0 for both.
- `bun run beep laws model-inputs` passes. It does not read these two packages: it holds only workspaces whose
  `beep.layer` is `domain` (`ModelInputs.check.ts`), so the inputs of the two new `turbo.json` files are held by hand.
  The tests import the contract by its own name and import nothing relative in the package except the identity
  composer (`src/**`), so the walk would find nothing more than `src/**`, the test files and `mutants/**`.
- The nightly workflow runs the mutants of the two domain packages only. These two run all their mutants in
  `bun run proofs:nightly`, not on GitHub's nightly.
