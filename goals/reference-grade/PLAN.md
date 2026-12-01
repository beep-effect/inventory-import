---
type: Plan
title: "Reference grade, plan"
description: The order of the reference-grade work, from a green main and the reference point CI moves, through the counts that must fall and the generated map, to the walk, the agents' trials and the re-rating, with each step's owner and where it stands.
from: explorations/ideal-architecture
---

# Plan

[SPEC](SPEC.md) has the measures, the baseline and the acceptance. A step's status is `todo`, `doing`, `waiting` or
`done`. Each step is its own branch from `main` and its own pull request.

## Order

| # | Step | Measure it moves | Owner | Status |
| --- | --- | --- | --- | --- |
| 0 | Decisions, one round (2026-11-30): a merge queue, decode or prove, close at Alchemy's ceiling ([SPEC](SPEC.md#decisions)) | all | Benjamin | done |
| 1 | This packet | all | agent | done |
| 2 | Why `main` fails: each failing job of the 21 failed runs sorted as a flake, a limit under load or two branches that met, in a table here; each flake fixed or its test rewritten | Trunk health, Test depth | agent | todo |
| 3 | The merge queue: `main`'s ruleset in `GitHub.stack.ts` gains it, the workflows run the required checks for the queue's own event, and a pair of pull requests that pass apart and fail together is shown refused; the stack's deploy is his | Trunk health, Enforcement | agent, then Benjamin | todo |
| 4 | The reference point: a `beep ci` command a passing push run of `main` calls to move it, its schemas first, a ruleset that refuses anyone else's push, and a line in `README.md` and `docs/reference.md` naming it | Trunk health, Fit to purpose | agent, then Benjamin | todo |
| 5 | Unchecked values: the rule (decode or prove) written into `docs/standards/schema-first.md`; a law that reads every `disableChecks`, landed with today's 163 places in its ledger; each place where a refusal would come earlier listed first; then the ledger emptied, a package a pull request | Type and schema discipline | agent, Benjamin where a person would see a change | todo |
| 6 | Defects: a census of the 209 `orDie` and `die` by the kind of file and of failure; the rule proposed to Benjamin from it; the standard, the law and its ledger; the ledger emptied | Type and schema discipline | agent, Benjamin for the rule | todo |
| 7 | Checks turned off: the two comments of ours gone, the kit's eight casts added to the list for beep-effect, the vendored components named as the one exception in the law that reads them | Type and schema discipline | agent | todo |
| 8 | Mutants: `mutants:sample` in each `*-domain` and `*-contract` package and `@inventory/review`, survivors killed or named; the nightly proofs' failure of 2026-11-30 found and fixed | Test depth | agent | todo |
| 9 | "Known wrong or missing": the 18 lines as a table here, each fixed and seen, put to Benjamin, or tied to the goal that owns it | Domain modelling | agent, Benjamin for each acceptance | todo |
| 10 | The map: a command writes `docs/reference.md` from the module kinds, the laws' registry and the standards' rules; `docs:check` refuses a stale map and a rule with no check and no judge | Documentation, Fit to purpose | agent | todo |
| 11 | What another project can take: each law and standard sorted as in the kit, offered to beep-effect or this app's own | Fit to purpose | agent | todo |
| 12 | Alchemy, to its ceiling: a command that says whether the newest published release holds every block the code imports, and the way out written in `vendor/alchemy/README.md`; removing the kept files is a later goal that command opens | Dependency risk | agent | todo |
| 13 | The walk, in the headless browser at the reference point, written down here | The person's experience | agent | todo |
| 14 | Three trials inside and one outside, each by a fresh agent in a fresh clone, written down here as they went | Approachability | agent | todo |
| 15 | The re-rating, by reviewers in sessions of their own; the closing note | all | reviewers, then agent | todo |

Step 3 needs step 2's table, because a queue that waits for checks stalls every merge while a check fails by chance.
Step 4 needs `main` to pass. Steps 5 to 12 do not depend on one another. Steps 13 to 15 need step 4, and are last
because they read everything the others changed.

Not steps, and Benjamin's throughout: merging each pull request, deploying the GitHub stack, a repository setting, a
change to a rule of a standard, and accepting a line of "Known wrong or missing" as it is.

## What waits on other goals

| Waits for | What it gives this goal | Where it stands |
| --- | --- | --- |
| [alchemy-domain-uptake](../alchemy-domain-uptake/PLAN.md) | The review's acts on the model, so the bridge "D1 wins and it is logged" is gone and nothing at the reference point is half moved | active |
| [repository-acceptance](../repository-acceptance/PLAN.md) | The two reviewers' journey passing, and the staging import with its take-back. Seven of the 18 lines are two-tab cases; step 9 says which of them that journey and the uptake settle | active |
| [package-quality-loop](../package-quality-loop/PLAN.md) | `catalog-web`, the app and the root's configs through the loop, before the re-rating reads them | active |
| [ci-speed](../ci-speed/PLAN.md) and [ci-cache](../ci-cache/PLAN.md) | A run short enough that waiting for it is not what makes a merge go in early | active |

## Current blocker

None for steps 2 and 5 to 12. Step 15 cannot close the goal before alchemy-domain-uptake is done.

## Choices made along the way

- **One goal, not a list added to another.** [repository-acceptance](../repository-acceptance/SPEC.md) answers an
  earlier review on five weighted measures of a product. This rating was made without reading it and judges a
  reference, so its measures and its evidence are kept apart; where the two ask for the same thing this plan waits
  for that goal.
- **A law and its ledger before each count is lowered** (steps 5 and 6), so no new place appears while the old ones
  are worked through.
- **The map is written by a command.** The article this repository's vocabulary comes from says meaning read from
  the structure cannot drift and meaning kept beside it does. A page listing what to copy, kept by hand, would be
  the second kind.
- **The measure of approachability is a trial, not a reading.** The session that rated it had found the review's
  rules and the storage in a few reads, and had changed nothing.
