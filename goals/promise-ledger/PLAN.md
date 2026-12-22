---
type: Plan
title: Promise ledger, plan
description: The order of the promise-ledger work, by package from the ledger's own numbers, each step's owner and where it stands.
---

# Plan

[SPEC](SPEC.md) has the objective and the acceptance. Progress shows as `ledgers/promises.json` shrinking: 212 places in
53 files when this goal opened, 203 in 51 once step 1 landed. Each step after step 1 is its own branch from `main`
and its own pull request. Numbers are each package's files and places at 203.

## Order

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 1 | `Locks.browser.ts` as an entry point; `Tab.atoms.ts`, the lock calls of `Draft.atoms.ts` and `Session.atoms.ts` off or lowered; TypeScript's checker as the law's third half; this packet | agent | done |
| 2 | `packages/client` (4 files, 6 places): `Early.browser.ts`, `ApiRuntime.runtime.ts`, `Http.runtime.ts`, its test | agent | done [notes](history/2026-11-29-step-2-client.md) |
| 3 | `packages/access/web` (1, 2), `packages/catalog/contract` (1, 1), `packages/review` (3, 5) | agent | done [notes](history/2026-11-29-step-3-access-contract-review.md) |
| 4 | `packages/catalog/web` (19 files, 61 places): the upload's atoms and worker first, then the screens' handlers, then the tests | agent | done [notes](history/2026-11-29-step-4-catalog-web.md) |
| 5 | `packages/foundation/ui-system/ui` (10 files, 69 places at branch start): grid, toolbar, upload and stepper | agent | done [notes](history/2026-11-29-step-5-vendored-ui.md) |
| 6 | `apps/inventory` `src` (1 file, 2 places) and `test` (5 files, 15 places) | agent | done [notes](history/2026-11-29-step-6-app.md) |
| 7 | `apps/inventory/scripts` (4, 31): taken off as `goals/commands-only` ports each script | agent | done [notes](history/2026-11-29-step-8-close.md#step-7) |
| 8 | Close: the ledger and its reading deleted from `Promises.check.ts`, its tests and documents; `bun run check:full`; the closing note | agent | done [notes](history/2026-11-29-step-8-close.md) |

Not steps, and Benjamin's throughout: a new entry point, a change a person would see, and merging each pull request.

## Closing note

The ledger is gone. The [closing run](history/2026-12-21-closing-evidence.md) failed after the merge.
The standard check passed at `a04ec2c364`.
[Benjamin accepted only the historical merge gap](decisions/2026-12-21-retain-the-failed-closing-run.md).
The [full retry](history/2026-12-21-closing-evidence.md#full-check-on-december-21) passed all 949 tasks.
This closing change takes effect only through the new pull request’s merge gate.

## Choices made along the way

- The checker's half does not count in a listed file (step 1): a listed file is held to the number the names and
  oxlint measured when the ledger was written, since a ledger's number may not rise. It reads the file once the file
  is off the list, so a lane fixes what the checker finds there too.
