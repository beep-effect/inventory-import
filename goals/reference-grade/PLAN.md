---
type: Plan
title: "Reference grade, plan"
description: The order of the reference-grade work, from a green main and the reference point CI moves, through the counts that must fall and the generated map, to the walk, the agents' trials and the re-rating, with each step's owner and where it stands.
---

# Plan

[SPEC](SPEC.md) has the measures, the baseline and the acceptance. A step's status is `todo`, `doing`, `done` or
`dropped`, with at most one link (a step that waits links to why). Each step is its own branch from `main` and its
own pull request.

## Order

| # | Step | Measure it moves | Owner | Status |
| --- | --- | --- | --- | --- |
| 0 | Decisions, one round (2026-11-30): a merge queue, decode or prove, close at Alchemy's ceiling ([SPEC](SPEC.md#decisions)) | all | Benjamin | done |
| 1 | This packet | all | agent | done |
| 2 | Why `main` fails: each failing job of the 21 failed runs sorted as a flake, a limit under load or two branches that met, in a table here; each flake fixed or its test rewritten ([the table](#step-2-why-main-failed)) | Trunk health, Test depth | agent | done |
| 3 | The merge queue: `main`'s ruleset in `GitHub.stack.ts` gains it, the workflows run the required checks for the queue's own event, and the live queue refuses a pair of pull requests that pass apart and fail together. | Trunk health, Enforcement | agent under Benjamin's recorded queue decision | done [hosted refusal](history/2026-12-03-queue-fixture-pair.md) |
| 3b | The check at merge, until the queue: `bun run beep pr merge <n>`, its schemas first, which refuses while `main` or the pull request's own run is red, checks the head merged with the current `main` when `main` has moved since that run, and merges at once; CI names the `main` each pull request's run tested; the hook refuses `gh pr merge` ([the design](#step-3b-the-check-at-merge)) | Trunk health, Enforcement | agent | done |
| 4 | The reference point: a `beep ci` command a passing push run of `main` calls to move it, its schemas first, a ruleset that refuses deletion and rewrites, and a line in `README.md` and `docs/reference.md` naming it | Trunk health, Fit to purpose | agent, then Benjamin | done [ruleset refusals](history/2026-12-04-reference-ruleset-refusals.md) |
| 5 | Unchecked values: the rule (decode or prove) written into `docs/standards/schema-first.md`; a law that reads every `disableChecks`, landed with today's 163 places in its ledger; each place where a refusal would come earlier listed first; then the ledger emptied, a package a pull request | Type and schema discipline | agent, Benjamin where a person would see a change | done [evidence](history/2026-12-04-step-5-catalog-web.md) |
| 6 | Defects: a census of the 209 `orDie` and `die` by the kind of file and of failure; the rule proposed to Benjamin from it; the standard, the law and its ledger; the ledger emptied | Type and schema discipline | agent, Benjamin for the rule | done |
| 7 | Checks turned off: the two comments of ours gone, the kit's eight casts added to the list for beep-effect, the vendored components named as the one exception in the law that reads them | Type and schema discipline | agent | done |
| 8 | Mutants: `mutants:sample` in each `*-domain` and `*-contract` package and `@inventory/review`, survivors killed or named; the nightly proofs' failure of 2026-11-30 found and fixed | Test depth | agent | done |
| 9 | "Known wrong or missing": the 18 lines as a table here, each fixed and seen, put to Benjamin, or tied to the goal that owns it | Domain modelling | agent, Benjamin for each acceptance | done [the table](#step-9-known-wrong-or-missing) |
| 10 | The map: a command writes `docs/reference.md` from the module kinds, the laws' registry and the standards' rules; `docs:check` refuses a stale map and a rule with no check and no judge | Documentation, Fit to purpose | agent | done |
| 11 | What another project can take: each law and standard sorted as in the kit, offered to beep-effect or this app's own | Fit to purpose | agent | done |
| 12 | Alchemy, to its ceiling: a command that says whether the newest published release holds every block the code imports, and the way out written in `vendor/alchemy/README.md`; removing the kept files is a later goal that command opens | Dependency risk | agent | done |
| 13 | The walk, in the headless browser at the reference point, written down here | The person's experience | agent | done [reference walk](history/2026-12-04-walk-167afaf9.md) |
| 14 | Three trials inside and one outside, each by a fresh agent in a fresh clone, written down here as they went | Approachability | agent | done [seventh item-field trial passed 2026-12-09](history/2026-12-05-item-field-5.md#seventh-trial-score) |
| 16 | Apply the [standing merge decision](https://github.com/beep-effect/inventory-import/blob/09580b61bf5a0ae521cc4c04bceb5c838d0411cc/explorations/agent-autonomy/decisions/2026-12-04-agents-merge-through-the-gate-when-green.md) and the [standing deploy decision](https://github.com/beep-effect/inventory-import/blob/09580b61bf5a0ae521cc4c04bceb5c838d0411cc/explorations/agent-autonomy/decisions/2026-12-04-agents-deploy-and-configure-all-but-production.md) throughout the plan, including step 3. | Trunk health | agent for gate merges, GitHub stack deploys and approved repository settings. Benjamin for rule changes and acceptance judgments | done |
| 15 | The re-rating, by reviewers in sessions of their own; the closing note | all | reviewers, then agent | todo [the brief](history/2026-12-06-step-15-rerating-brief.md) |

Step 3 needs step 2's table, because a queue that waits for checks stalls every merge while a check fails by chance.
Step 3b needs nothing but step 2's table, and holds until step 3's queue replaces it.
Step 4 needs `main` to pass. Steps 5 to 12 do not depend on one another. Steps 13 to 15 need step 4, and are last
because they read everything the others changed.

Benjamin decides changes to standards and whether to accept a known defect. Step 16 records his later decisions on merge
and deployment ownership. The portfolio owner coordinates these queue submissions. The GitHub stack deployment remains on
hold while its plan proposes replacing the repository and other resources ([issue #1157](https://github.com/beep-effect/inventory-import/issues/1157)).

## Step 2, why `main` failed

Read on 2026-11-30 from `gh run list --branch main --workflow CI --event push` and `gh run view --log-failed`: every
push run of CI on `main` from 2026-11-29 00:00 to 2026-12-01 02:50 UTC that failed, 26 of them (the baseline's 21
counted a shorter window). Each failing job's log was read to the test or the law, and each cause was traced through
`git log` to the pull requests that brought it and the one that fixed it, with `gh pr view` for when each merged and
how its own run ended. A run is named by the pull request whose merge it ran on.

Corrected in step 3's pull request: the first reading took a pull request's checks as they stand now. Read by the
times of its last run against the times of the merges, seven rows first sorted as two branches that met (3, 4, 7, 12,
13, 21, and 24, added) were pull requests merged while their own run, which already held the other side, was red or
still running, and that run failed the same way. They are merged red.

The kinds: a **flake** passes and fails on the same tree; a **limit under load** is a time bound a busy machine
misses; **two branches that met** each passed their own run, made before the other had merged, and `main` failed
once both were in. Two causes fit none of the three and are named as they are: **merged red**, a pull request merged
while its own run was red or before it had finished, and that run failed the same way (a required check was red or
pending, so the admin bypass merged it), and **Node differs**, a test that fails on one of the workstation's Node 26
and CI's Node 22 only.

| # | Job | What failed | Runs on `main` | Kind | Why | Fixed by |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Check, test and build (all but the two longest) | `squash:check`: a `Cause.squash` in `packages/ui/src/SaveFile.ts:36` | #193, #204 | two branches that met | #193 brought the law. The ui package's quality loop had put a `Cause.squash` in `saveCsv`, on `main` when #193 merged and not in its branch | #192 |
| 2 | Check, test and build (all but the two longest) | `dual:check` (a two-value helper in `BundleReport.rules.ts` and `Migrate.test.ts`, two deleted `.mjs` files still in `dual.json`) and `swallow:check` (`apps/inventory/cli/src/App.service.ts:160`) | #216 | two branches that met | The widened dual law and the swallow law (#203) landed beside branches that added places or deleted the ledger's files | #223 |
| 3 | Check, test and build (all but the two longest) | `dual:check`: a two-value helper in `packages/review/test/HeldFile.test.ts:30` | #238, #233 | merged red | #225's last run started 32 minutes after the widened dual law (#208) merged, failed at 22:02, and #225 merged at 22:57 | #222 |
| 4 | Check, test and build (all but the two longest) | `waits:check`: an `Effect.sleep` in `packages/tooling/tool/cli/test/Vitest.test.ts:82` | #230 | merged red | #242 added the sleep; #239's last run, which held it, started two minutes later, and #239 merged 80 s into that run, which failed | #243 |
| 5 | Check, test and build (all but the two longest) | `runs:check`: `packages/client/src/Early.browser.ts:26` runs on Effect's default runtime | #267, #270 | two branches that met | #265 and #267, merged three minutes apart | #268 |
| 6 | Check, test and build (all but the two longest) | `@inventory/client`: `SayError.test.ts:154`, "logged once" | #270, #274 | two branches that met | #270 changed the test's spy while #265 removed what it spied on | #280 |
| 7 | Check, test and build (all but the two longest) | `fn-return:check`: the fn-gen ledger, in `AddressLimit.test.ts`, `Observability.test.ts`, `Reference.test.ts` and catalog-domain's tests | #274, #280, #284 | merged red | #274's ledger was counted before eleven test files on `main` gained `Effect.gen` callbacks. Its last run held them and failed a minute after #274 merged | #283 |
| 8 | Slow tests and the data grid | `@beep/repo-cli`: `CreatePackage.slow.test.ts:288`, the fn-gen ledger missing in the test's own repository | #274, #280 | merged red | #274's own slow job failed the same way | #283 |
| 9 | Check, test and build (all but the two longest) | `@beep/repo-cli`: `PatchMutants.test.ts:145`, the broken fixture read as held, not NOT CODE | #333 | merged red, and Node differs | #310 merged with its run red. On Node 22 a `.js` fixture with no `package.json` is not checked as an ES module; workstations ran Node 26 | #342 |
| 10 | Check, test and build (all but the two longest) | `@beep/repo-cli`: `DeployWorkflow.test.ts:216`, `vars.TELEMETRY_TRACE_SAMPLING_RATE` not in the pinned lists | #324 | merged red | #344 gave staging and production the variable with its own run red on this test | #348, #355 |
| 11 | Slow tests and the data grid | `@inventory/app`: `Stack.slow.test.ts`, `waited <= 75_000` (line 529 then, 782 now) | #159 | limit under load | A wall-clock bound on a read that closes about 70 s after it opens. Locally too, 83 s once at load 30 to 50, with five passing runs on the same head | Not changed: [left to its owner](../../explorations/effect-test-services/decisions/2026-11-30-the-stack-tests-75-second-bound-is-left-to-its-owner.md) (Benjamin, 2026-11-30, in #445) |
| 12 | Slow tests and the data grid | `@inventory/app`: `RichSpans.slow.test.ts:92`, no span named `Imports.finishUpload` | #359 | merged red | #333's span assertions, and #347's staged finish, which no longer made that span. #347's last run held #333 and failed; #347 merged 12 minutes into it | #364 |
| 13 | Slow tests and the data grid | `@inventory/app`: `Stack.slow.test.ts` (line 629 then), a retried finish read 0 Ready, not 25 | #359, #371 | merged red | #347's retry test staged the rows that the file's first test confirms for the same account; it passed alone. #347 merged before its own run, which failed, had finished | #377 |
| 14 | The search of the model | `@inventory/catalog-domain`: `Catalog.verify.test.ts:195`, 149 rules proved, not 148 | #308, #315 | merged red | #308's own search failed: a rule became proved and the count was not raised | #318 |
| 15 | The search of the model | `@inventory/catalog-domain`: "DecideRow has more than 4096 paths", the search stopped at its budget, `ARowBelongsToItsImportsOrganization` only checked | #407, #415, #426, #428, #429, #430 | merged red | #407 made the actor's display name optional, and DecideRow went from 450 paths to 570. Each later merge's own run was red the same way | #418 (fewer paths), #435 |
| 16 | Check, test and build (all but the two longest) | `@inventory/catalog-host`: `WriteCodecs.property.test.ts`, a `Matched` fact with `byName: undefined` | #407, #415 | merged red | #407's optional names admitted an explicit `undefined` that JSON drops. A random property found it on some seeds, so it looked like a flake | #418 |
| 17 | The model against the review region, and a sample of its mutants | `@inventory/catalog-domain` `mutants:sample`: `NOT RUN group-groupdecided-label` | #407, #415 | merged red | #407 changed the text the mutant's window anchors on | #418 |
| 18 | Two reviewers on one draft | `TimeoutError` waiting for the button "Undo: 2 fixes accepted" | #403, #404, #407, #415 | merged red | #403's own run failed it. The in-memory model's deliveries, forked from a request, were dropped once that request answered, so the group's undo never arrived | #426 |
| 19 | The root laws | `atom-names:check` and `words:check`: `packages/catalog/web/src/Imports.atoms.ts`, `internal/leftOver.ts` | #415 | two branches that met | #411 merged 39 s after #408's atom-names law; its last run had started ten minutes before #408 merged (and was red, as `main` was) | #417 |
| 20 | The root laws | `module-folders:check`: `test/MatchWords.test.ts` at the test root | #426 | two branches that met | #422 merged 23 s before #424's law, whose last run had started four minutes before | #427 |
| 24 | The model against the review region, and a sample of its mutants (under the required "Proofs and search of the model") | `@inventory/catalog-web` `fold`: `ReviewModelFold.fold.test.ts`, "a member resumes the same review from a generated stream cursor" (seed 20261130), the expected `ActCounted` with no `actorName` | #439 (each later push run, to #448, was cancelled by the next) | merged red | #435 made every press carry the presser's name. Its own run failed this property at 02:51, 27 minutes after #435 merged at 02:24; #443 merged past it too, with its own run red on this job | Being fixed by the package quality loop's owner (`fix/catalog-web-fold-presser-name`) |
| 25 | Check and test the catalog's screens | `@inventory/catalog-web` `check`: TS1117, an object literal with two properties named `byName`, in `ReviewModelFold.fold.test.ts:1017` | #452 | two branches that met | #451 and #452 each fixed row 24 by adding `byName` to the same `GroupDecided.Event.make`, on different lines, so git merged them without a conflict. They merged 14 s apart, 03:32:06 and 03:32:20 on 2026-12-01, each before its own run had finished; #452's run had started before #451 merged | #455 |

The baseline names three more that no failed push run shows:

| # | Where | What failed | Kind | Why | Fixed by |
| --- | --- | --- | --- | --- | --- |
| 21 | `bun run check` in `packages/catalog/domain` at `29c0ac0c` (its push run was cancelled) | `TakeBackHosted.test.ts(61,26)`, an actor with no name | merged red | #435 made the presser's name required while #433 added the hosted take-back test. #435's last run started two minutes after #433 merged, and #435 merged 36 s into it; it failed | #436 |
| 22 | The workstation only | `@beep/repo-cli` tests that start processes (`HookCommand`, `PrHook`, `PushHook`, `Ending`, `OxlintReport`) at their 30 s limit | limit under load | Seen at load averages of 77 to 280, many sessions' checks on one machine; never on CI. The six files ran 136 tests in 2.75 s at load 30 on 2026-11-30 | Not changed |
| 23 | The workstation only | `@inventory/catalog-web`: `DraftModel.test.ts`, "the live press atom saves a command ..." | Node differs | Node 26 has `navigator.locks` and Node 22 has none. With locks, the tab's id (`thisTab`) is settled on the page's runtime after the test's `world.drain` has returned, so the press is not sent yet | This step: the test stubs a browser without Web Locks |

What it says for the next steps: no failure on CI was a flake. Of the 21 causes on CI (rows 1 to 20 and 24), six
were two branches that met (1, 2, 5, 6, 19, 20), which a merge queue refuses because it tests each pull request
merged with the ones ahead of it. Fourteen were merged red, which nothing but waiting for the pull request's own run
would have stopped, and which the queue refuses as long as the merge goes through it and not through the admin
bypass. One (row 11) is a time bound a busy runner can miss: in the queue it would send a pull request back once, not
turn `main` red. A job that is red on `main` stays red across the merges after it: row 24 has been red since #439, and #443 merged past it. Row 25 came after the count: two branches that met, the kind step 3b's merge check catches.

## Step 3, the merge queue waits

GitHub offers a merge queue only in repositories owned by an organization, and `kriegcloud` is a personal account.
Benjamin chose on 2026-11-30 to move the repository into the beep-effect organization, and to leave the admin bypass
and `main`'s rule until his goals are done
([decision](../../explorations/ideal-architecture/decisions/2026-11-30-the-merge-queue-waits-for-the-move-to-beep-effect.md)).
Under that decision the queue waited for the move. The following was the pre-move checklist. The hosted receipts below
record what happened after the move.

- `packages/infra/src/GitHub.stack.ts`: `repository.owner` becomes `beep-effect` (and `repository.repository` if
  the name changes); `main`'s ruleset gains `mergeQueue` (merge method `MERGE`, as `gh pr merge --merge` is today);
  the stack's test says both; Benjamin deploys it.
- `packages/tooling/tool/cli/src/commands/Infra/InfraSetup.rules.ts`: `gitHubRepository`.
- Each clone's `origin`, and the README's and `docs/operations.md`'s links to `kriegcloud/inventory-import`.
- `deploy.yml`, its environments and their secrets: GitHub moves them with the repository; each environment's
  branch rule, the turbo cache's write environment and the repository's variables are read back after the move.
- The rulesets: moved with the repository; the stack's next deploy is compared with them.
- `bun run beep pr open`, `pr body` and the hook that refuses `gh pr create`: they name no owner today; checked
  against the new remote.
- Then the queue's proof: a pair of pull requests that pass apart and fail together, refused.

The move and queue are live. [The refusal receipt](history/2026-12-03-queue-fixture-pair.md) names the independently
passing fixture heads, the combined failure and the queue's removal record. Cleanup also passed through the queue.
[The push CI record](history/2026-12-04-live-queue-merge-runs.md) names the exact merge-group and main push runs
that qualify for the streak, plus the runs that ended each earlier sequence.

## Step 3b, the check at merge

The queue waits for the move (step 3), and Benjamin asked for assurance before then that `main` will not go red. A
check when a pull request is opened or pushed tests the tree its CI run already tests: it would have stopped none of
the 20 causes in step 2's table that were not a limit. `main` goes red at the merge, so the check is there. He chose
it on 2026-11-30
([decision](../../explorations/ideal-architecture/decisions/2026-11-30-pull-requests-merge-through-a-check-at-merge.md)).

`bun run beep pr merge <n>`, in this order:

1. `main`: its last finished push run of CI (a cancelled one is passed over). While a job of it is red, the merge is
   refused, unless the pull request's body names that job on a line `Mends main: <job>`.
2. The pull request's own run of CI on its head: refused while any job of it is red, counting every job and not only
   the two the rule requires (rows 18 and 24 failed under them); while it runs, `--wait` waits for it.
3. The `main` that run tested, which the run names in a step of `rest` ("The main this run tested, <sha>"). When it
   is the current `main`, nothing runs locally. When `main` has moved, or the run names none, the head is merged into
   the current `main` in a scratch worktree (`.claude/worktrees/pr-merge-<n>`), and `check changed --base <that main>`
   runs there at `--concurrency=2`: every task the difference reaches, both sides. A conflict or a red task refuses.
4. `main` read again: moved meanwhile, step 3 again (three times at most); unmoved, `gh pr merge --merge
   --match-head-commit <head>` at once, never `--auto`, which merges later on a `main` nobody checked.

What it catches of step 2's table: the fourteen merged red, at step 2; the six met pairs and row 25, at step 3, since
`main` had moved on before each second merge. What stays open: two merges within the seconds between the last read
and the merge, and a merge made without the command (the hook refuses an agent's `gh pr merge`; Benjamin's own merges
go through it by his choice). The queue closes both.

What was done: [#456](https://github.com/kriegcloud/inventory-import/pull/456), merged 2026-12-01 as `b45e4f1d`.
The command, its schemas (`PrMerge.schema.ts`) and its verdict (`PrMerge.rules.ts`); `ci tested-main` and the step
of `rest` that names the `main` a run tested; `check changed --base`; the hook's refusal of `gh pr merge`; the line
in `CLAUDE.md` on how a merge is asked for. What was checked there: the type-check, `PrMerge.property.test.ts` (the
verdict merges only on a `main` it may land on, a run with every job passed, tested on the current `main`) and
`PrMerge.test.ts`, which tells each case as a story, row 25's pair among them. Every agent's merge since has gone
through it, since the hook refuses the other way. Not checked: a merge of Benjamin's own, outside the hook. What stays
open is said above, and closes with step 3's queue.

## Step 4, the reference point

The reference point is the branch `reference`, Benjamin's choice of 2026-12-01
([decision](../../explorations/ideal-architecture/decisions/2026-12-01-the-reference-point-is-the-branch-reference.md)).
[docs/reference.md](../../docs/reference.md) says where to read it and what moves it; `README.md` points there.

- `bun run beep ci reference <commit>`: its schemas first (`ReferenceFacts`, what git said; `ReferenceMove`, what a
  passing run does), its rule (`referenceMove` in `Ci.rules.ts`), then the step. It moves the branch forward to the
  commit, makes it the first time, keeps it where it is when it already holds the commit, and refuses a commit
  `main`'s history does not hold and a branch moved off `main`. The push is never forced.
- `.github/workflows/reference.yml`: one job, run only when CI's push run of `main` in this repository concluded
  `success`, the one job of ours that may write.
- The ruleset "reference point" in `GitHub.stack.ts` refuses deletion and rewrites, with no bypass. A writer may
  fast-forward the branch. Benjamin chose this after GitHub refused the Actions bypass
  ([decision](../../explorations/ideal-architecture/decisions/2026-12-03-the-reference-point-moves-forward-only.md)).

What was checked: `Ci.test.ts` runs the command against a real git with a bare origin, every case above, the older
run that passes second among them; `ReferenceWorkflow.test.ts` reads the workflow as GitHub parses it (its trigger,
its condition, its permissions, every step); `StackDeclarations.test.ts` reads the ruleset.

Seen on GitHub, 2026-12-01, after #479 merged (`a8daa7df`):

| Run of `reference.yml` | For CI's push run of | That run | What it did |
| --- | --- | --- | --- |
| [46605837363](https://github.com/kriegcloud/inventory-import/actions/runs/46605837363) | `a8daa7df` (#479's merge) | passed | "The reference point starts at a8daa7df…": `git ls-remote origin refs/heads/reference` reads `a8daa7df` |
| four runs, 08:09 to 08:10 UTC | `a91edecc`, `6a1c34ad`, `ccbbba7d`, `0c792ed4` | cancelled by the next push | skipped: nothing moved |
| [46603707390](https://github.com/kriegcloud/inventory-import/actions/runs/46603707390) | `65e1a984`, merged before #479 | passed | failed: `Unknown subcommand "reference"`. The job checked out the commit CI checked and ran that commit's CLI, which had no such command |

The last row is a defect of #479's workflow, fixed in the follow-up: the job checks out `main` as the workflow runs it,
so the command is always `main`'s, and the commit it is given is looked up in that history.

On 2026-12-03 [push CI](https://github.com/beep-effect/inventory-import/actions/runs/47166698386) passed on
`a4014770`. The [reference job](https://github.com/beep-effect/inventory-import/actions/runs/47168484020/job/144475051874)
recorded the move from `3f4415b6` to that commit. Later the [main push run](https://github.com/beep-effect/inventory-import/actions/runs/47168418180)
failed at `1fc6ed0e`. Its [reference run](https://github.com/beep-effect/inventory-import/actions/runs/47169963590)
skipped the move. The remote branch still pointed to `a4014770`.

GitHub lists [ruleset 28639534](https://github.com/beep-effect/inventory-import/rules/28639534) as active on
`refs/heads/reference`, with both rules and no bypass. GitHub's rule suite 5549311098 recorded
`github-actions[bot]` advancing the branch from `3f4415b6` to `a4014770`. Both rules passed. The rule-suite
query for failures on this ref returned none. A forward push by a writer is permitted by the decision above.

On December 4, [the cancelled #1051 push](https://github.com/beep-effect/inventory-import/actions/runs/47310150153)
was followed by [a skipped reference job](https://github.com/beep-effect/inventory-import/actions/runs/47313311353/job/144973913314).
The [next passing push](https://github.com/beep-effect/inventory-import/actions/runs/47313609568) produced
[rule suite 5567424621](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5567424621).
GitHub recorded the Actions bot moving the ref from `630f6a44bd6e5899ecb16eecb70fe0a510a54460` to
`99621e87e8f2c550b74a5c85481934d175c4a105`. The cancelled push's commit is between them on main's first-parent
history, and the ref moved directly over it. Both rules passed on the forward update. The failed-suites readback
still returned no denied change on the live ref. Benjamin chose a matched isolated fixture to exercise each
denial. GitHub [recorded both refusals](history/2026-12-04-reference-ruleset-refusals.md) and the fixture ref
remained at its expected tip after each attempt.

## Step 5, unchecked values

The rule is SF-11 of [schema-first.md](../../docs/standards/schema-first.md): a value typed as a schema's class is
decoded or proved, and the unchecked constructor stays only inside a schema's decode, Benjamin's choice of 2026-12-01
of where the law draws that line
([decision](../../explorations/ideal-architecture/decisions/2026-12-01-an-unchecked-constructor-stays-only-inside-a-schemas-decode.md)).
`bun run beep laws unchecked` reads every property named `disableChecks` in code under `apps/` and `packages/` that is not
a test, from the syntax tree, and refuses each outside the `decode` of `S.decodeTo`, `S.decode` or a
`SchemaTransformation`.

Its ledger landed with the places of 2026-12-01: 214 in 67 files, against the baseline's 163 of 2026-11-30.
`catalog/web` grew from 46 to 100. Two places already sit inside a decode, `DraftStore.adapter.ts`'s two row codecs, and
are not counted.

| Package | Files | Places |
| --- | ---: | ---: |
| `catalog/web` | 22 | 100 |
| `catalog/domain` | 17 | 46 |
| `catalog/host` | 13 | 42 |
| `foundation/modeling/xlsx` | 3 | 13 |
| `access/host` | 3 | 4 |
| `catalog/contract`, `review`, `tooling/tool/cli` | 2 each | 2 each |
| `access/domain`, `foundation/ui-system/form`, `infra` | 1 each | 1 each |

Then the ledger is emptied a package a pull request, in the lanes [schema-and-unions](../schema-and-unions/PLAN.md)
opens after its `unions:check` lands, one lane clearing both ledgers for its package
([decision](../../explorations/ideal-architecture/decisions/2026-11-30-the-disablechecks-law-lands-before-unions-check.md)).
Ahead of each, the places where a refusal now comes earlier than the check it reached before are listed here, each
with that check; one a person would see is put to Benjamin.

The schema-and-unions lanes are all done (2026-12-02) and left the ledgers as they were, so this goal empties them,
a package a pull request. Each package's note is in [history/](history/), named `<date>-step-5-<package>.md`.

## Step 6, defects

The census, at `main` e11164a9 (2026-12-01), is [defects-census.md](defects-census.md): 222 matches of `Effect.orDie`
or `Effect.die` in code that is not a test (209 at the baseline of 2026-11-30), of which 16 only name the words in a
comment or a string. The 206 places, in 75 files, each read where it stands:

| Failure made a defect | Places | A person sees it | Only a developer or CI | In the background |
| --- | ---: | ---: | ---: | ---: |
| `storage`: a database error reading or writing | 73 | 70 | 0 | 3 |
| `invariant`: a case right code rules out | 29 | 22 | 3 | 4 |
| `encode`: encoding our own value | 29 | 12 | 15 | 2 |
| `external`: the model's Worker, a platform call, the file system | 19 | 12 | 7 | 0 |
| `config`: a setting missing or wrong at start | 15 | 4 | 11 | 0 |
| `stored-decode`: a stored row that no longer decodes | 12 | 5 | 5 | 2 |
| `own-decode`: decoding a value our own code just made | 12 | 10 | 2 | 0 |
| `rejection`: a refusal the domain declares | 6 | 1 | 1 | 4 |
| `input-decode`: data from outside | 6 | 5 | 1 | 0 |
| `never`: an error that cannot happen | 3 | 2 | 1 | 0 |
| `timeout` | 2 | 0 | 0 | 2 |

By kind of file: 96 in adapters and their internal modules (73 of them `storage`, all of `catalog-host`'s 58 and
`access-host`'s 15), 25 in services (14 `external`, 8 of them calls to the model's Worker in `Models.service.ts`), 18
in the CLI's checks, tasks, commands and the stacks (11 `encode`, 7 `config`), 11 in sagas, a view and a projection
(4 `rejection`, 4 `invariant`, 2 `timeout`, 1 `own-decode`), 10 in the in-memory stores, and 46 elsewhere (atoms,
rules, handlers, routes, layers, runtimes).

The rule, decided for Benjamin by the orchestrator on 2026-12-01 (he had delegated the night's decisions), as
recommended: a failure is a defect only where right code or a good deploy rules it out, a broken invariant, encoding or
decoding our own value, a setting at start
([decision](../../explorations/ideal-architecture/decisions/2026-12-01-a-failure-may-be-a-defect-only-where-right-code-or-a-good-deploy-rules-it-out.md)).
Every other failure a person can meet becomes a typed failure the screen words through `sayError`. An allowed defect is
named at its place, the error caught by its tag and answered with `Effect.die(Invariant.make({ message }))`, never
`Effect.orDie` ([decision](../../explorations/ideal-architecture/decisions/2026-12-01-a-defect-is-named-at-its-place.md)).
The standard is [errors.md](../../docs/standards/errors.md), "A failure is a defect only where right code or a good
deploy rules it out".

`bun run beep laws or-die` refuses `Effect.orDie` and `Effect.orDieWith` in code under `apps/` and `packages/` that is not a
test, read from the syntax tree. Its ledger landed with the places of 2026-12-01, 158 in 56 files:

| Package | Files | Places |
| --- | ---: | ---: |
| `catalog/host` | 19 | 67 |
| `access/host` | 6 | 19 |
| `catalog/domain` | 8 | 18 |
| `apps/inventory` | 7 | 12 |
| `tooling/tool/cli` | 5 | 11 |
| `catalog/web` | 1 | 7 |
| `infra` | 3 | 7 |
| `ontology` | 1 | 6 |
| `apps/model` | 2 | 5 |
| `drivers/better-auth` | 1 | 3 |
| `access/web`, `drivers/d1`, `drivers/openrouter` | 1 each | 1 each |

Then the ledger is emptied a package a pull request, each place rewritten by its kind in the census: a typed failure
with its words where a person can meet it, seen on screen where a person does; a named defect where right code or a
good deploy rules it out; the `never` ones removed. The 47 places that are an `Effect.die` already name what broke
(`die:check`); the 8 of them whose kind the rule does not allow (6 `external`, 1 `input-decode`, 1 `rejection`) are
rewritten in their package's pull request too.

Emptied so far:

- `tooling/tool/cli`, 11 places, all the CLI encoding a value it made (a request to oxlint, the provenance footer, the
  Effect plugin's options, a vendored package's files): each catches its `SchemaError` and dies with the CLI's own
  `Unencodable` (`src/Cli.errors.ts`), saying which value, as the kernel's `Invariant` is out of the tooling's reach.
  Only a developer meets these, so nothing was looked at on screen.
- `apps/inventory`, 11 of its 12 places. Named at the place, each with the kernel's `Invariant`: the 403 and the 429
  bodies, whether the browser's telemetry is on, and the upload's field columns, each encoded from a value the app made;
  the model route's path parameters, each a string or absent; the request a page sends the model's Worker, a web
  `Request` in a Worker; the CLI's own module address and its own `package.json`. Removed, as `never`: the OTLP
  exporters' build and the CLI's trim of what a dev server said. Typed: the CLI's write to standard error fails the
  command with `CommandFailed`. The one left is the allowance's take (`Models.service.ts`, `ModelAllowanceOverUsage`):
  when the usage model cannot count, the askers are to answer by their rules
  ([decision](../../decisions/2026-12-01-when-the-ai-calls-cannot-be-counted-the-rules-answer.md)), built with the
  catalog's ports. So are the six `Effect.die` of the model's Worker failing on the catalog's Apis
  ([decision](../../explorations/ideal-architecture/decisions/2026-12-01-the-model-workers-faults-are-typed-in-the-catalog-lane.md)):
  in `StageUploadOverCatalog` the staging's send, in `ImportCommandsOverCatalog` the read of an import's last change
  (`lastChange`) and the sends of Confirm, Take back, Reopen and Remove. No sentence a person reads changed; the
  places a person can meet stay as they were, so the walk on `bun run dev` only checked that nothing else did.
- `apps/model`, 5 places. Named with the kernel's `Invariant`: the sweep's expiry cutoff and a page of expiring
  plans, each encoded from a value the sweep made, and the site's sign-in secret this Worker reads (a setting that
  cannot be read, or one too short, is the deploy's). Typed: a step's recorded result is read back from what the run
  stored, which a deploy since may no longer read; the sweep then stops with a Warn line ("Confirm plan sweep stopped:
  a step's recorded result no longer reads; the next run sweeps again") instead of dying, and the next hour's run
  starts afresh. Nobody but the logs meets it, so nothing was looked at on screen. The sweep's own retries and its
  handling of a candidate's failure are part 18 of quality-shortlist-build, untouched here.
- `drivers/d1`, 1 place: the test layer's release of its D1 proxy. A finalizer cannot fail and the tests it ends have
  run, so a dispose that fails is dropped by name at Warn ("The D1 test proxy could not be disposed"), never made a
  defect. Only the tests meet it, so nothing was looked at on screen.
- `drivers/better-auth`, 3 places, and its hook's `Effect.die`. Named with the driver's own `BetterAuthInvariant` (the
  kernel is out of its reach): the options it gave Better Auth reading back, and a Worker's /api/auth request being a
  web request. Typed: a Better Auth handler that rejects (its database failing, say) is answered as an empty 503 and
  logged with the cause, which the sign-in form says as it said the 500 before ("Something went wrong. Try again."). A
  hook's refusal now fails with Better Auth's own `APIError("FORBIDDEN")` rather than dying with it; the Promise
  rejects with the same error, so Better Auth answers the same 403.
- `drivers/openrouter`, 1 place: token totals the provider sent that are not counts are a malformed reply,
  `ModelUnavailable` with `badAnswer`, as decided for malformed replies
  ([decision](../../decisions/2026-12-01-when-ai-cannot-answer-the-person-is-told-at-once.md)).
- `access/web`, 1 place: the slug's words read from an organization's name. Every name reads as a stem
  ("organization" when it has no letter or digit), so the decode is named with the kernel's `Invariant` rather than
  removed, which keeps the schema the slug is read through.
- `access/host`, 18 of its 19 places. Typed: every read and write of `MemberDirectory`, `PeopleStore` and
  `AuditTrailStore`, and Better Auth's session read in the session lookup and the session answer, fail with the
  kernel's `StorageUnavailable` (503, `packages/kernel/src/Storage.errors.ts`), a read as "read" and a `PeopleStore`
  batch as "write" ([decision](../../explorations/ideal-architecture/decisions/2026-12-01-a-storage-failure-is-one-kernel-refusal.md)).
  The ports, the handlers, the access contract's endpoints, the system status, the `/api/v1` `Identity` middleware and
  both models' `Session` middlewares declare it, and `sayError` says it: "The records could not be reached", then
  "Nothing could be loaded just now." or "Nothing was saved."
  ([decision](../../decisions/2026-12-01-when-the-records-cannot-be-reached-the-person-is-told-what-was-not-done.md)).
  Named at the place: a request or stored rows a Schema refuses, and the cross-site 403's encode, each `Invariant`; a
  sign-in request whose method or origin cannot be read is refused as from another site. The one left is
  `SessionLookup.memberNow` (the kernel port answers no failure; catalog's guarded reads call it), for the catalog
  lane, as is the test header lookup's twin of it. Checked by tests, not on screen.
- `infra`, 7 places, with part 17 of quality-shortlist-build in the same pull request
  ([decision](../../explorations/ideal-architecture/decisions/2026-12-01-infras-defects-lane-builds-quality-shortlist-part-17.md)).
  Typed until the stack: the plan rules' refusals (`refusedDies` is gone; each is `Effect.fromResult`), `InfraStage`'s
  unknown stage, personal stage and `NotOnThisMachine` (the census's `rejection`), 1Password refusing
  (`SecretReferencesError`, now with words that name the step) and a references file that is there but cannot be read
  (`ReferenceFileUnreadable`: only a file that is not there counts as absent). Each stack hands them to Alchemy as a
  `ConfigError` with the refusal's words whole (`refusalsAsConfig`, at each `Alchemy.Stack`). The process settings the
  references entry reads stay `ConfigError`, and an unreadable `.dev.vars` is one, naming the file. The flag's text is
  the flag schema's encode as a plain function, as it cannot fail. Only an operator or a developer meets these, so
  nothing was looked at on screen; nothing was deployed, and the refusals are checked by tests only.
- `ontology`, 6 places, all in `ReasonMachine.service.ts`, done with part 20's finding on the machine's failures
  ([decision](../../explorations/ideal-architecture/decisions/2026-12-01-ontologys-defects-lane-builds-the-machines-typed-failures.md)).
  Typed: no cache folder (`CacheFolderUnset`, the machine is not built) and a run's work folder or document not
  written (`WorkFileNotWritten`, ROBOT not started), each a refusal of gate 9 with its sentence; the pin's decoding
  error stays typed through the machine's layer, and the `reason` command says each as a refusal. Named with the
  kernel's `Invariant`: a Java probe's version that does not read (both decodes are total) and the process's
  environment not read for `JAVA_HOME`. Seen in a terminal: `bun src/bin.main.ts reason` with neither `HOME` nor
  `XDG_CACHE_HOME` set prints the refusal's sentence and exits 1, where `main` printed "the reasoner stopped" with
  the bare `ConfigError`.

- `catalog/host`, part 1: 9 of its 67 places, those no port change reaches
  ([decision](../../explorations/ideal-architecture/decisions/2026-12-01-catalog-hosts-defects-lane-splits-at-its-ports.md)).
  Named with the kernel's `Invariant` (`src/internal/ownValue.ts`): a model question as OpenRouter's prompt, at
  `askModel` and `Answerer.ask`; the file's headings encoded for storage; a filter's and a search's lists of values
  encoded for SQL; an import's stored choices, column moves and taken-back matches read back. Removed, as `never`:
  `beginUpload`'s decode of the upload key, which the port hands it already read. The question the model's prompt
  refuses is tested at both entry points (it dies named, and nothing is sent). Only a developer meets these, so
  nothing was looked at on screen. The 58 left are all storage, and wait for part 2 with the ports.
- `catalog/host`, part 2: its 58 storage places, and `catalog/domain`'s 18. Typed: every store method's SQL failing
  is the kernel's `StorageUnavailable` (a read as "read", a method that writes as "write", as one D1 batch saves
  nothing of itself), said once by `storageRefused` (`packages/catalog/host/src/internal/storage.ts`) with the driver's
  error logged at Warn beside it and never on the wire. The 11 catalog storage ports declare it, and so do the
  handlers, the queries' and the stream's rejects, the confirm and take-back commands, and `apps/inventory`'s and
  `apps/model`'s callers; every catalog endpoint carries it through the `/api/v1` `Identity` middleware, and `sayError`
  says it as the access context does: "The records could not be reached", then "Nothing could be loaded just now. Try
  again in a moment." or "Nothing was saved. Try again in a moment." Named at the place, each with `Invariant`: a
  statement D1 could not encode, rows it could not decode, a request or stored rows our own Schema refuses, a count
  with no row; in `catalog/domain` our own values that fail their Schema (`ownValue`, the domain's twin of the
  host's) and a saga step's failure (`stepDefect`, the step and the failure's tag). Where no person waits (the
  `DraftRows`, `ImportBatches` and `ItemRows` projections, the two sagas' reads), the refusal stays a defect named by
  itself, as the runtime gives the batch or the step again
  ([decision](../../explorations/ideal-architecture/decisions/2026-12-01-a-storage-refusal-where-no-person-waits-stays-a-named-defect.md)).
  The confirm-plan sweep turns the refusal into its retried step. Checked by tests: a store over a D1 that fails
  answers the refusal (`MatchRetry`, `Suggestions`, `UploadTiming`), and the open imports' list over a database
  that fails every statement answers it through the app (`StorageRefused.slow.test.ts`). Not seen on screen: no
  stored row was broken by hand to reach it, and the words are the access context's, unchanged. Catalog's lock did
  not change.

- The catalog lane, part 3: `apps/inventory`'s last place and its six `Effect.die`, and `access/host`'s last place.
  Typed: `SessionLookup.memberNow` answers the kernel's `StorageUnavailable` ("read") where the member directory
  cannot be read, and the catalog's guarded reads that call it declare it (`ImportStatus` and `AllowanceToday`
  views reject it). The model's Worker failing on the catalog's Apis, unreachable or with a fault, is the records not
  reached, "write" for the staging's send and the sends of Confirm, Take back, Reopen and Remove, "read" for
  `lastChange`, with the failure logged at Warn beside it ("The catalog model's Worker failed"); a refusal the Worker
  answered passes through as it was made
  ([decision](../../explorations/ideal-architecture/decisions/2026-12-01-the-model-workers-faults-are-the-records-not-reached.md)).
  Where a person read "Something went wrong on our side", they read "The records could not be reached", then
  "Nothing was saved. Try again in a moment." (a send) or "Nothing could be loaded just now. Try again in a moment."
  (the read). The allowance's take that cannot count answers a third allowance answer, `uncounted`
  ([decision](../../decisions/2026-12-01-when-the-ai-calls-cannot-be-counted-the-rules-answer.md)): the model is not
  asked, the suggestions and the table assistant answer by their rules with the sentence "The AI calls could not be
  counted just now, so the model was not asked. Try again in a moment.", and the check that the key works refuses
  with it (`ModelCallsUncounted`, 503). The usage model refusing the asker's session, a signed-in asker not
  permitted, and the asker's own organization with no allowance are named with `Invariant`. Checked by tests: the
  gateway over a binding that cannot be reached or answers 500 answers `uncounted` and logs it, the staging's send
  over the same bindings refuses with a write (`ModelGateway.test.ts`), the suggestions and the assistant answer by
  their rules with the sentence (`Suggestions.test.ts`, catalog/domain's `Endpoints.test.ts`). Not seen on screen: the
  model's Worker runs in the same local runtime under `bun run dev`, so its failure cannot be provoked without changing
  code. Both packages' ledger files are gone.

- `catalog/web`, 7 places, all in `Upload.atoms.ts`, and `read.ts`'s one `Effect.die`: each named with the kernel's
  `Invariant`, and seen on screen ([its note](history/2026-12-03-step-6-catalog-web.md)).

Nothing is left: no package holds a `ledgers/or-die.json`, so `bun run beep laws or-die` refuses every `Effect.orDie` and
`Effect.orDieWith` in code under `apps/` and `packages/` that is not a test.

## Step 7, checks turned off

`bun run beep laws silenced` refuses every comment that turns a linter's rule off (`oxlint-disable`
or `eslint-disable`) or the compiler's (`@ts-ignore`, `@ts-nocheck`) in code under `apps/` and `packages/`, tests
included; `@ts-expect-error` passes, as a test of the types. The one folder it leaves out, by name, is the components
copied into `packages/foundation/ui-system/ui/src/components/` (its 20 comments stay as their registry wrote them).
It read 1,987 files on 2026-12-01 and found none.

- The two comments of ours are gone. `PlanCheck.check.ts` builds its colour-code pattern from
  `String.fromCharCode(27)`, so no control character is written in a regular expression. `Form.component.tsx`'s
  import of `useSelector` is let through by an `overrides` entry of `@inventory/form`'s `.oxlintrc.json`
  ([decision](../../explorations/ideal-architecture/decisions/2026-12-01-the-form-reads-tanstacks-store-by-an-override.md),
  delegated to the orchestrator the night of 2026-12-01). Two more that the census of 2026-11-30 left out, as it read
  no test, went the same way: `@inventory/review`'s two tests that import `@tanstack/store`.
  `LintOverrides.test.ts` holds each restated list equal to the atoms rule's but for its one exception.
- The kit's eight `as unknown as` (`Id.ts` 3, `LiteralKit.schema.ts` 4, `Predicate.ts` 1) are rows of
  [package-quality-loop's list for beep-effect](../package-quality-loop/beep-effect.md), "The kit's casts". The
  copied components' seven stay, as oxlint's assertion ban lets them.

## Step 9, known wrong or missing

The 18 lines of `DECISIONS.md`'s "Known wrong or missing", in its order: six lines, the seven of "A review that saves
as you decide", and the five sentences of "For whoever changes the code". Each was read against `main` d662a41e
(2026-12-03) in the code, the tests and the history, with nothing run; the history is
[2026-12-03-step-9-audit.md](history/2026-12-03-step-9-audit.md). "By reading" means not reproduced. A line is
closed when it is fixed and seen, accepted by Benjamin, or owned by a goal that is done; one owned by a goal still
active stays open with its owner named.

For rows 7, 9 and 10 the table links the job that observed the failure. The refreshed drafts for rows 7 and 9
now also include the respective repairs: [row 7](https://github.com/beep-effect/inventory-import/commit/f5e34666a31b98f47dc461b12abf1abb709a019b) and [row 9](https://github.com/beep-effect/inventory-import/commit/7a368d55d27bf06303f63f529234bb08b8ff1b55).
Their later runs test the combined changes. The repair PRs in the table carry the changes to main.

On December 9 Benjamin accepted each of the 18 lines by dialog, in rounds of four: 13 as fixed, 3 and 14 and 15 as
accepted as written, and 6 and 17 as carried by alchemy-domain-uptake. Each answer is its own decision,
`decisions/2026-12-09-step-9-line-<nn>-*.md`, for example [line 1](decisions/2026-12-09-step-9-line-01-accepted.md)
and [line 6](decisions/2026-12-09-step-9-line-06-confirmed.md).

| # | The line | Where it stands on `main` | What is done with it | Status |
| --- | --- | --- | --- | --- |
| 1 | A weak name guess's panel is never seen on screen; a test covers the rule | The rule `Fix.weakGuess` has its test; nothing tests that a row offers the guess, and no gallery state shows the panel | Fix: a review gallery state with a low-rated guess, looked at, and a test on the row's answer | done [history](history/2026-12-03-step-9-line-1.md) |
| 2 | Activity, People and past imports keep search, sort and filters only until a refresh; phone cards cannot be sorted | True: only Items passes `urlState`; the phone toolbar has no sort | Fix: `ListTable` takes the address and a phone sort, People first; past imports after ui-grammar step 12, Activity after its step 13 | done [Activity and past imports](history/2026-12-03-step-9-line-2-activity.md) |
| 3 | "Why flagged?" has no tick box for picking rows one at a time | True: it reads the rows the view narrows to | Accepted as is by Benjamin, no tick box | done [decision](decisions/2026-12-03-why-flagged-keeps-no-tick-box.md) |
| 4 | On a phone the result's grey line is cut to one line | True: `PageHeaderLine` truncates | Fix: the line wraps on a narrow screen, looked at at 375 px | done [history](history/2026-12-03-step-9-line-4.md) |
| 5 | A filter typed on Items, then a click to another page within ⅓ s, is written into that page's address | True by reading: the guard compares the filters, not the page | Fix: the guard compares the page too, with a test of leaving the page, looked at | done [history](history/2026-12-03-step-9-line-5.md) |
| 6 | A take-back restores at most ten replaces of one item in turn; no test of two rows replacing one SKU | The cap of ten is in D1's take-back; the model's saga has none. Two rows of one SKU now both wait, so the second half no longer happens | Owned: [alchemy-domain-uptake](../alchemy-domain-uptake/PLAN.md) layer 5, the D1 path removed | done: accepted as carried [decision](decisions/2026-12-09-rows-6-and-17-close-carried-by-alchemy-domain-uptake.md) |
| 7 | A waiting row is held as decided by someone else when nobody decided it | In the [hosted comparison](https://github.com/beep-effect/inventory-import/actions/runs/47499467646/job/145610850349), Dana put the row back and Ana’s queue cleared. When Dana instead rematched SKU, the send finished but Ana’s command stayed Held with MatchedSince for matching 2. Review showed a later decision on row 2 even though no colleague decision was saved. One pending command still held Import. On the [refreshed comparison](https://github.com/beep-effect/inventory-import/actions/runs/47501998264/job/145617888813) at `9854e471`, rematching again left the command queued and the put-back control passed. | On [repair #1242](https://github.com/beep-effect/inventory-import/pull/1242) at `d33b81f9`, the [catalog job](https://github.com/beep-effect/inventory-import/actions/runs/47501051276/job/145615838539) passed both original cases through the final host reads, all 14 draft model tests and all 503 fast tests. The compiler flagged the recovery expression. After the [one-line correction](https://github.com/beep-effect/inventory-import/commit/296daa695288c63ea8464e156a0d3fe6ef0807a1), the [catalog job](https://github.com/beep-effect/inventory-import/actions/runs/47502587330/job/145621828660) passed with the same 14 draft model tests and 503 fast tests. The repair merged at `631ba6f2`. Its [merge-group catalog job](https://github.com/beep-effect/inventory-import/actions/runs/47516816341/job/145664093954) passed 24 draft model tests and 518 fast tests. On the first main push at `631ba6f2`, the [catalog job](https://github.com/beep-effect/inventory-import/actions/runs/47519366755/job/145672015563) passed the same 24 draft model tests and all 518 fast tests. All 15 jobs in the [first main push run](https://github.com/beep-effect/inventory-import/actions/runs/47519366755) passed. | done |
| 8 | A left-out row whose answer was lost is sent again over a colleague's put-back | The [hosted Save again test](https://github.com/beep-effect/inventory-import/actions/runs/47496573231/job/145600925859) returned the original receipt, kept the row included, cleared the saved command and counted two acts. | [Regression #1229](https://github.com/beep-effect/inventory-import/pull/1229) merged at `b34ee0c8`. The [queue run](https://github.com/beep-effect/inventory-import/actions/runs/47503214195) passed on that commit. GitHub pushed the batch to main at `be7b6627`, two first-parent commits later. All 15 jobs passed on the first [main push run](https://github.com/beep-effect/inventory-import/actions/runs/47506474360). The [catalog job](https://github.com/beep-effect/inventory-import/actions/runs/47506474360/job/145631777980) ran all 13 draft model tests and all 502 fast tests. | done |
| 9 | An accept unticked and ticked again behind a colleague's rematch is dropped without a word | The [hosted test](https://github.com/beep-effect/inventory-import/actions/runs/47497139464/job/145602665509) saw the take-back name row 2. Ana unticked and reticked SKU on the new matching while her first reply was outstanding. After the queue settled, her stored row had no accepted SKU. The test stopped before reading the held line. | On repair head `d3c281dd`, the [same hosted test](https://github.com/beep-effect/inventory-import/actions/runs/47499875326/job/145611679923) found SKU accepted and no held line. The [two-reviewer journey](https://github.com/beep-effect/inventory-import/actions/runs/47499875326/job/145611679781) passed. After the documentation examples were corrected at `4d13014a`, the [catalog job](https://github.com/beep-effect/inventory-import/actions/runs/47501857913/job/145618584083) passed all 20 draft model tests and 513 fast tests. [Repair #1237](https://github.com/beep-effect/inventory-import/pull/1237) merged at `d1686936`. Its [merge-group catalog job](https://github.com/beep-effect/inventory-import/actions/runs/47513746762/job/145654592359) passed all 22 draft model tests and 516 fast tests. The [first main push](https://github.com/beep-effect/inventory-import/actions/runs/47515766785) passed all 15 jobs on the merge commit. Its [catalog job](https://github.com/beep-effect/inventory-import/actions/runs/47515766785/job/145660842040) passed all 22 draft model tests and 516 fast tests. | done |
| 10 | "Keep this tab's" beside a closed tab's decision keeps nothing | [Hosted regression](https://github.com/beep-effect/inventory-import/actions/runs/47496874185/job/145601868220) at `ddc1f9cb`: Review offered “Keep this tab's” and “Keep theirs”. After another refusal, only Dismiss remained. The closed tab’s command ID disappeared from storage. The [refreshed comparison](https://github.com/beep-effect/inventory-import/actions/runs/47501743859/job/145617107026) at `41debb72` again showed only Dismiss. | The [unchanged comparison](https://github.com/beep-effect/inventory-import/actions/runs/47497981192/job/145605329779) passed on repair head `70457d43`. It allowed the local choice to be absent. On repair head `2d935d1e`, the [stronger hosted test](https://github.com/beep-effect/inventory-import/actions/runs/47498773238/job/145608975178) pressed “Keep this tab's”, received a second refusal, then found both choices offered and both original command IDs still stored. [Repair #1236](https://github.com/beep-effect/inventory-import/pull/1236) merged at `451752d8`. The [queue’s catalog job](https://github.com/beep-effect/inventory-import/actions/runs/47506698101/job/145632487747) passed all 14 draft model tests, including the two-refusal case, and all 503 fast tests. All 15 jobs passed on the first [main push run](https://github.com/beep-effect/inventory-import/actions/runs/47508582090) for that commit. The [catalog job](https://github.com/beep-effect/inventory-import/actions/runs/47508582090/job/145638405901) passed the same 14 draft model tests and 503 fast tests. | done |
| 11 | A save on its way at a reload lands over a newer decision | With the first reply lost, replay returned the original receipt and left Dana’s newer edit in place. With first delivery delayed until after the new page’s edit, the command was held and the new value stayed. | [#1226](https://github.com/beep-effect/inventory-import/pull/1226) merged at `47d3f021`. The [queue’s catalog job](https://github.com/beep-effect/inventory-import/actions/runs/47499438735/job/145609908083) ran both cases and all 12 draft model tests passed. | done. All 15 jobs passed on the first [main CI run](https://github.com/beep-effect/inventory-import/actions/runs/47500602899). |
| 12 | With rows waiting, Import asks "Import 155 items?" and then says nothing was imported | True: the dialog opens before the waiting rows are known | Fix after ui-grammar step 12: with rows waiting, Import goes to them | done [browser receipt](history/2026-12-04-hosted-readback.md#a-waiting-row-stops-import) |
| 13 | A refusal that arrives before the reopened import is read is dropped without a word | The [current screen](https://github.com/beep-effect/inventory-import/blob/c6b6867381fb81fef24136eb85e89094e7a46ca6/packages/catalog/web/src/Review/ReviewBody.component.tsx#L216) holds Confirm while acts wait. Its [request](https://github.com/beep-effect/inventory-import/blob/c6b6867381fb81fef24136eb85e89094e7a46ca6/packages/catalog/web/src/Review/ReviewConfirm.atoms.ts#L206) sends empty decision changes. The [HTTP handler](https://github.com/beep-effect/inventory-import/blob/c6b6867381fb81fef24136eb85e89094e7a46ca6/packages/catalog/domain/src/Import/Imports.handler.ts#L831) still accepts changes from older clients. | The [hosted test](https://github.com/beep-effect/inventory-import/actions/runs/47498692106/job/145607916888) found the original command ID and decoded its DecidedSince refusal naming Dana before the first reopened read arrived. After the read, “Use mine” restored Ana’s choice and emptied the queue. All 15 jobs in the [PR run](https://github.com/beep-effect/inventory-import/actions/runs/47500719309) passed at `90d9e9f0`. [Regression #1233](https://github.com/beep-effect/inventory-import/pull/1233) now includes #1229 as a parent at `b8f8797d`. All 15 jobs in the [hosted run](https://github.com/beep-effect/inventory-import/actions/runs/47504953285) passed on that commit. The [catalog job](https://github.com/beep-effect/inventory-import/actions/runs/47504953285/job/145627024655) passed all 14 draft model tests and all 503 fast tests. After #1236 landed, both branches had appended a different regression to the same file. Commit `b237128b` merges main at `a439443c` and retains both test bodies. On that commit, the [combined catalog job](https://github.com/beep-effect/inventory-import/actions/runs/47510555689/job/145644596784) passed both regressions in the same run, all 15 draft model tests and all 504 fast tests. After #1237 landed, commit `9c59fcb2` resolved the two import conflicts. The [combined catalog job](https://github.com/beep-effect/inventory-import/actions/runs/47515834565/job/145662036192) passed all 23 draft model tests, including the rematch and reopened-read cases, and all 517 fast tests. After #1242 landed, commit `a9719392` kept both waiting-row cases and the reopened-read test from their respective parents. The [combined catalog job](https://github.com/beep-effect/inventory-import/actions/runs/47519504801/job/145672448072) passed all 25 draft model tests and all 519 fast tests. All 16 jobs passed on the first attempt in the [PR run](https://github.com/beep-effect/inventory-import/actions/runs/47519504801). #1233 landed at `b6bc5097` by temporary bypass. On that merge commit, the [catalog job](https://github.com/beep-effect/inventory-import/actions/runs/47521081222/job/145677359246) passed all 25 draft model tests and all 659 fast tests. All 15 jobs passed on the first attempt in the [main push run](https://github.com/beep-effect/inventory-import/actions/runs/47521081222). | done |
| 14 | A file built to kill the parser still kills `tags:check`, `refs:check` and `try:check` | True; the check fails, never passes | Accepted as written by Benjamin: it fails closed | done [decision](decisions/2026-12-03-the-scan-checks-stay-as-written.md) |
| 15 | `try:check` misses a `try` in a few doc-comment examples | True; `no-try.md` names the shapes | Accepted as written by Benjamin: the code missed never runs | done [decision](decisions/2026-12-03-the-scan-checks-stay-as-written.md) |
| 16 | No test fails without the browser-storage guard in the review's kept store and the sign-in writes | Partly fixed: one guarded module, `@beep/browser` Storage, with its tests; a refused read of the kept store is tested, a refused write is not | Fix: a kept-store test where the write is refused | done [history](history/2026-12-03-step-9-line-16.md) |
| 17 | The kept form of a held row is a tagged union built by hand | Mostly moot: `OlderHold` is only read from older pages' saves, and no code builds it | Owned, by Benjamin's answer: alchemy-domain-uptake web-20 removes it | done: accepted as carried [decision](decisions/2026-12-09-rows-6-and-17-close-carried-by-alchemy-domain-uptake.md), [earlier](decisions/2026-12-03-the-old-held-row-form-goes-with-web-20.md) |
| 18 | Nothing fails when the held-confirm line is removed | True by reading: tests check the atom and the sentence, not that the line is drawn | Fix after ui-grammar step 12: a screen test that renders the line | done [history](history/2026-12-03-step-9-line-18.md) |

## What waits on other goals

| Waits for | What it gives this goal | Where it stands |
| --- | --- | --- |
| [alchemy-domain-uptake](../alchemy-domain-uptake/PLAN.md) | The review's acts on the model, so the bridge "D1 wins and it is logged" is gone and nothing at the reference point is half moved | Move 3 is open. [#1105](https://github.com/beep-effect/inventory-import/pull/1105) removed the retired mapping endpoint. [#1139](https://github.com/beep-effect/inventory-import/pull/1139) landed the Drizzle import-store changes at `e7ab01d1`. [#1145](https://github.com/beep-effect/inventory-import/pull/1145) removed the unused `ImportStore.matchColumn` at `1e02bc8f`. Its [merge-group](https://github.com/beep-effect/inventory-import/actions/runs/47464165876) and [main-push CI](https://github.com/beep-effect/inventory-import/actions/runs/47465660780) passed on their first attempts. The old-import notice [#1158](https://github.com/beep-effect/inventory-import/pull/1158) merged at `a7bbf4af`. Its [merge group](https://github.com/beep-effect/inventory-import/actions/runs/47471982673) passed, and [CI on the resulting main push](https://github.com/beep-effect/inventory-import/actions/runs/47472749100) passed on its first attempt. [#1159](https://github.com/beep-effect/inventory-import/pull/1159) merged at `0d2c05f8` after its [merge group](https://github.com/beep-effect/inventory-import/actions/runs/47472961673) passed. [Main CI](https://github.com/beep-effect/inventory-import/actions/runs/47473740895) passed on the first attempt and the [reference workflow](https://github.com/beep-effect/inventory-import/actions/runs/47473816361) promoted that commit. At that revision, `ReviewBody` reads the live review and sends decisions through the act queue. [#1184](https://github.com/beep-effect/inventory-import/pull/1184) and [#1189](https://github.com/beep-effect/inventory-import/pull/1189) removed the old draft machine and the row-save endpoint. Both changes are in the promoted revision `5ad93a5b`. [#1207](https://github.com/beep-effect/inventory-import/pull/1207) removed `ImportStore.decide` from the port, memory store and D1 adapter. A colleague’s row decision now goes through `DecideRow`. [Main CI](https://github.com/beep-effect/inventory-import/actions/runs/47506965159) passed on the merge commit `6d12c2f6`. The [owning plan](../alchemy-domain-uptake/PLAN.md#move-3-after-the-december-3-audit) keeps Move 3 open, including the take-back work in row 6 and the saved-form work in row 17. |
| [repository-acceptance](../repository-acceptance/PLAN.md) | The two reviewers' journey and the staging import with its take-back. Step 9 names the cases this journey and the uptake settle. | [#1101](https://github.com/beep-effect/inventory-import/pull/1101) records the independent step 6 re-rating. [#1199](https://github.com/beep-effect/inventory-import/pull/1199) records the fresh-clone quick start and staging journey on `bde4b2ac`. The independent read reconciled 155 imported items and 45 excluded rows. Take-back returned HTTP 409 on the first attempt, then HTTP 200 on retry and restored the empty baseline. The [independent review](https://github.com/beep-effect/inventory-import/blob/8e751af5a3c4189fd3b2dc9d5d2862e78348af85/goals/repository-acceptance/history/2026-12-05-step-7-independent-rating.md) landed in [#1215](https://github.com/beep-effect/inventory-import/pull/1215) at `8e751af5`. It scores four measures at 10 and release confidence at 9.5. The first 409 left all 155 items in place and the screen gave no reason. Its exact refusal tag is unknown. Benjamin chose [“Wait and explain”](https://github.com/beep-effect/inventory-import/blob/26d35b2b60232d34814a2cdc7c87f20f96b2a15b/goals/repository-acceptance/decisions/2026-12-05-wait-and-explain-take-back.md). [PR #1219](https://github.com/beep-effect/inventory-import/pull/1219) merged at [`ead92516`](https://github.com/beep-effect/inventory-import/commit/ead92516456581a30a29d8a30565420e6ac8b90d). It waits for item writes before enabling Take back and shows the server’s reason if it refuses. The [staging job](https://github.com/beep-effect/inventory-import/actions/runs/47501480270/job/145616275255) checked out the full merge commit and successfully ran the staging deployment. Benjamin chose the staging owner for the check. The [owner’s receipt](https://github.com/beep-effect/inventory-import/blob/d7ff5da8675cf1c61a4969652b129a28ef39cec2/goals/repository-acceptance/history/2026-12-05-step-7-after-wait-and-explain.md) reconciles all 200 rows: 155 stored and 45 excluded. Take back stayed disabled throughout the 90-second wait and at a later read. The browser sent zero take-back requests. The final inventory retained the same 155 items against a baseline of zero. The [independent Step 7 rating](https://github.com/beep-effect/inventory-import/blob/14f160f53ab56fade8524b2b93d7fdb43ceb4d78/goals/repository-acceptance/history/2026-12-05-step-7-independent-rerating.md) gave this revision 9/10 for release confidence and 10/10 for each of the other four measures, for a weighted 9.85/10. Step 7 requires all five measures to reach 10. [Repair #1246](https://github.com/beep-effect/inventory-import/pull/1246) reads a successful snapshot while its stream stays open and checks the snapshot’s confirm and write markers. At `856a05cf`, the [hosted catalog job](https://github.com/beep-effect/inventory-import/actions/runs/47503805239/job/145627029675) passed all five Take back availability tests and all 502 fast tests. The repair merged at `7c39c817`. Its [queue run](https://github.com/beep-effect/inventory-import/actions/runs/47508534459) passed all 15 jobs, including the [five availability tests](https://github.com/beep-effect/inventory-import/actions/runs/47508534459/job/145638251875). All 15 jobs passed on the first [main push run](https://github.com/beep-effect/inventory-import/actions/runs/47511019649) for `96a00c8d`, whose first parent is the repair. The [staging job](https://github.com/beep-effect/inventory-import/actions/runs/47514179171/job/145655903633) checked this same commit. Its cutover guard stopped the job before planning or deployment. At 11:40:15 UTC the Step 7 operator read the served bundle (HTTP 200, SHA-256 `a70843016f0abd46f6a8839958bd63c1f86eadde6abc23579fadc0f21bdec9f3`). The bundle still returned Checking whenever the stream was waiting. The operator preserved the existing 155-item import for the retest. The [staging cutover plan](https://github.com/beep-effect/inventory-import/blob/96a00c8d07f6e34cf888e242d1fe7c52ee5bd376/goals/security-audit/PLAN.md#staging-cutover) requires continuity of the existing records before activation. Step 7 awaits deployment of the repair and a staging Take back that restores the inventory baseline. |
| [package-quality-loop](../package-quality-loop/PLAN.md) | `catalog-web`, the app and the root's configs through the loop, before the re-rating reads them | done |
| [ci-speed](../ci-speed/PLAN.md) and [ci-cache](../ci-cache/PLAN.md) | A run short enough that waiting for it is not what makes a merge go in early | done |

## Current blocker

The [earlier main-push streak](history/2026-12-04-live-queue-merge-runs.md#twenty-consecutive-green-pushes) reached 22. The [December 5 bypass](history/2026-12-04-live-queue-merge-runs.md#december-5-temporary-bypass) reset the current count to zero at 12:46 UTC. After the drain ended at `bda63a045`, [twenty-two queued pushes passed](history/2026-12-04-live-queue-merge-runs.md#the-count-after-the-drain) in a row by December 9, meeting the twenty. The admin drain of December 9 reset the count by bypass; from `b5aa5a2ab`, [twenty-one main push runs passed](history/2026-12-04-live-queue-merge-runs.md#the-count-after-the-december-9-drain) with every merge through the queue, meeting it again.
The scheduled proof streak reached five nights of seven through December 8, then reset to zero on the [December 9 nightly proof failure](history/2026-12-04-live-queue-merge-runs.md#december-9-nightly-proof-failure) ([run 48431661783](https://github.com/beep-effect/inventory-import/actions/runs/48431661783), [issue #822](https://github.com/beep-effect/inventory-import/issues/822)). After [#1554](https://github.com/beep-effect/inventory-import/pull/1554) fixed the regression, the scheduled runs of [2026-12-11](https://github.com/beep-effect/inventory-import/actions/runs/48692535655) and [2026-12-12](https://github.com/beep-effect/inventory-import/actions/runs/48914557280) passed (two of seven), then the [December 13 run](history/2026-12-04-live-queue-merge-runs.md#december-13-nightly-proof-failure) ([run 49045005305](https://github.com/beep-effect/inventory-import/actions/runs/49045005305)) failed on `row-same-matching` (3,600 s timeout), resetting the streak to zero of seven; [#1755](https://github.com/beep-effect/inventory-import/pull/1755) fixed `RowState.onItsMatching` (`669fb3caa4`, verified by dispatched [run 49053671997](https://github.com/beep-effect/inventory-import/actions/runs/49053671997)), and the scheduled runs of [2026-12-13 23:55 UTC](https://github.com/beep-effect/inventory-import/actions/runs/49181698384) and [2026-12-15 05:24 UTC](https://github.com/beep-effect/inventory-import/actions/runs/49470695520) passed (two of seven), then the [December 16 run](history/2026-12-04-live-queue-merge-runs.md#december-16-nightly-proof-failure) ([run 49713203967](https://github.com/beep-effect/inventory-import/actions/runs/49713203967)) failed five of six jobs (`Catalog.explore.test.ts`, three `CallTaken` usage mutants, `Access.verify.test.ts`, and both mutant timeouts; open fixes [#1982](https://github.com/beep-effect/inventory-import/pull/1982), [#1986](https://github.com/beep-effect/inventory-import/pull/1986), [#1987](https://github.com/beep-effect/inventory-import/pull/1987), [#1989](https://github.com/beep-effect/inventory-import/pull/1989)), resetting the streak to zero of seven. The [fifth item-field trial](history/2026-12-05-item-field-5.md) passed hosted CI and identified five refusals. Both diagnostic fixes reached the reference at `a4b45153`. The fresh [item-field trial](https://github.com/beep-effect/inventory-import/pull/1265) passed [hosted CI](https://github.com/beep-effect/inventory-import/actions/runs/47516376014) at `72473e78`. The [final sixth-trial score](history/2026-12-05-item-field-5.md#sixth-trial-score) keeps diagnostic acceptance open. Two messages for one missing fixture field left the evaluator to infer the edit. [Repair #1286](https://github.com/beep-effect/inventory-import/pull/1286) addresses both and landed at `68280b3c`. Both diagnostic test files passed. The root laws refused the fixture helper’s calling form. [The correction in #1296](https://github.com/beep-effect/inventory-import/pull/1296) landed at `3b9d4e0f`. The [seventh trial](history/2026-12-05-item-field-5.md#seventh-trial-score), run fresh as 7b at `aeb222ff1`, passed [hosted CI](https://github.com/beep-effect/inventory-import/actions/runs/48262959129) at `9eac782`, and each of its ten refusals named the edit or the command. The review-rule and context-package trials
passed at the recorded pin. Benjamin accepted step 9 rows 6 and 17 as carried by alchemy-domain-uptake, and chose that the re-rating does not
wait for the staging Take back ([rows](decisions/2026-12-09-rows-6-and-17-close-carried-by-alchemy-domain-uptake.md), [re-rating](decisions/2026-12-09-the-re-rating-does-not-wait-for-staging-take-back.md)); it runs after the seventh proof night. Staging import reconciled all 200 rows, but Take back stayed disabled and the inventory remained 155 above baseline. The [staging job for `742e49ec`](https://github.com/beep-effect/inventory-import/actions/runs/47522123696/job/145680582797) finished successfully with its “Deploy staging” step skipped. The repaired flow still awaits a deployed revision and a return to baseline on the existing import. Two rows in step 9 remain open (6 and 17), both with the Alchemy domain uptake owner.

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
