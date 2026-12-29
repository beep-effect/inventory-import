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
| 2 | Why `main` fails: each failing job of the 21 failed runs sorted as a flake, a limit under load or two branches that met, in a table here; each flake fixed or its test rewritten ([the table](#step-2-why-main-failed)) | Trunk health, Test depth | agent | done [twenty pushes](history/2026-12-15-acceptance.md) |
| 3 | The merge queue: `main`'s ruleset in `GitHub.stack.ts` gains it, the workflows run the required checks for the queue's own event, and a pair of pull requests that pass apart and fail together is shown refused; the stack's deploy is his. Waits for the repository's move to an organization and for his goals to be done | Trunk health, Enforcement | agent, then Benjamin | done [hosted refusal](history/2026-12-03-queue-fixture-pair.md) |
| 3b | The check at merge, until the queue: `bun run beep pr merge <n>`, its schemas first, which refuses while `main` or the pull request's own run is red, checks the head merged with the current `main` when `main` has moved since that run, and merges at once; CI names the `main` each pull request's run tested; the hook refuses `gh pr merge` ([the design](#step-3b-the-check-at-merge)) | Trunk health, Enforcement | agent | done |
| 4 | The reference point: a `beep ci` command a passing push run of `main` calls to move it, its schemas first, a ruleset that refuses deletion and rewrites, and a line in `README.md` and `docs/reference.md` naming it | Trunk health, Fit to purpose | agent, then Benjamin | done [effective rules and runs](history/2026-12-15-forward-only.md) |
| 5 | Unchecked values: the rule (decode or prove) written into `docs/standards/schema-first.md`; a law that reads every `disableChecks`, landed with today's 163 places in its ledger; each place where a refusal would come earlier listed first; then the ledger emptied, a package a pull request | Type and schema discipline | agent, Benjamin where a person would see a change | done [ledger readback](history/2026-12-15-unchecked.md) |
| 6 | Defects: a census of the 209 `orDie` and `die` by the kind of file and of failure; the rule proposed to Benjamin from it; the standard, the law and its ledger; the ledger emptied | Type and schema discipline | agent, Benjamin for the rule | done |
| 7 | Checks turned off: the two comments of ours gone, the kit's eight casts added to the list for beep-effect, the vendored components named as the one exception in the law that reads them | Type and schema discipline | agent | done |
| 8 | Mutants: `mutants:sample` in each `*-domain` and `*-contract` package and `@inventory/review`, survivors killed or named; the nightly proofs' failure of 2026-11-30 found and fixed | Test depth | agent | done |
| 9 | "Known wrong or missing": the 18 lines as a table here, each fixed and seen, put to Benjamin, or tied to the goal that owns it | Domain modelling | agent, Benjamin for each acceptance | done [the table](#step-9-known-wrong-or-missing) |
| 10 | The map: a command writes `docs/reference.md` from the module kinds, the laws' registry and the standards' rules; `docs:check` refuses a stale map and a rule with no check and no judge | Documentation, Fit to purpose | agent | done |
| 11 | What another project can take: each law and standard sorted as in the kit, offered to beep-effect or this app's own | Fit to purpose | agent | done |
| 12 | Alchemy, to its ceiling: a command that says whether the newest published release holds every block the code imports, and the way out written in `vendor/alchemy/README.md`; removing the kept files is no goal's work since [December 29](../../explorations/ideal-architecture/decisions/2026-12-29-alchemy-off-the-pin-is-removed.md) | Dependency risk | agent | done |
| 13 | The walk, in the headless browser at the reference point, written down here | The person's experience | agent | done [December 15 walk](history/2026-12-15-walk-9b1febab28.md) |
| 14 | Three trials inside and one outside, each by a fresh agent in a fresh clone, written down here as they went | Approachability | agent | done [inside trials](history/2026-12-15-inside-trials.md) |
| 16 | Apply the [standing merge decision](https://github.com/beep-effect/inventory-import/blob/09580b61bf5a0ae521cc4c04bceb5c838d0411cc/explorations/agent-autonomy/decisions/2026-12-04-agents-merge-through-the-gate-when-green.md) and the [standing deploy decision](https://github.com/beep-effect/inventory-import/blob/09580b61bf5a0ae521cc4c04bceb5c838d0411cc/explorations/agent-autonomy/decisions/2026-12-04-agents-deploy-and-configure-all-but-production.md) throughout the plan, including step 3. | Trunk health | agent for gate merges, GitHub stack deploys and approved repository settings. Benjamin for rule changes and acceptance judgments | done |
| 15 | The re-rating, by reviewers in sessions of their own; the closing note | all | reviewers, then agent | todo |

Step 3 needs step 2's table, because a queue that waits for checks stalls every merge while a check fails by chance.
Step 3b needs nothing but step 2's table, and holds until step 3's queue replaces it.
Step 4 needs `main` to pass. Steps 5 to 12 do not depend on one another. Steps 13 to 15 need step 4, and are last
because they read everything the others changed.

Not steps, and Benjamin's throughout: a change to `main`'s rules or to a rule of a standard, and accepting a line of
"Known wrong or missing" as it is. Agents merge their own green pull requests and apply decided repository settings
([constraints](SPEC.md#constraints)). Nobody deploys the GitHub stack, and no step waits for a deploy.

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

This section is the plan of 2026-11-30, kept as written. Nothing in it is waited for now: the repository is in
beep-effect, the queue is on `main`, and it [refused the planted pair](history/2026-12-03-queue-fixture-pair.md).

GitHub offers a merge queue only in repositories owned by an organization, and `kriegcloud` is a personal account.
Benjamin chose on 2026-11-30 to move the repository into the beep-effect organization, and to leave the admin bypass
and `main`'s rule until his goals are done
([decision](../../explorations/ideal-architecture/decisions/2026-11-30-the-merge-queue-waits-for-the-move-to-beep-effect.md)).
The move is his. What works before and after it is in: `ci.yml` runs for `merge_group`, and its test says so. The
queue itself waits.

What changes once he says the move is done:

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
query for failures on this ref returned none. The [December 15 readback](history/2026-12-15-forward-only.md) verifies the effective rules. A live rejection remains unobserved. A forward push by a writer is
permitted by the decision above.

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

| # | The line | Where it stands on `main` | What is done with it | Status |
| --- | --- | --- | --- | --- |
| 1 | A weak name guess's panel is never seen on screen; a test covers the rule | The rule `Fix.weakGuess` has its test; nothing tests that a row offers the guess, and no gallery state shows the panel | Fix: a review gallery state with a low-rated guess, looked at, and a test on the row's answer | done [history](history/2026-12-03-step-9-line-1.md) |
| 2 | Activity, People and past imports keep search, sort and filters only until a refresh; phone cards cannot be sorted | True: only Items passes `urlState`; the phone toolbar has no sort | Fix: `ListTable` takes the address and a phone sort, [People](history/2026-12-03-step-9-line-2.md) first; past imports after ui-grammar step 12, Activity after its step 13 | done [Activity and past imports](history/2026-12-03-step-9-line-2-activity.md) |
| 3 | "Why flagged?" has no tick box for picking rows one at a time | True: it reads the rows the view narrows to | Accepted as is by Benjamin, no tick box | done [decision](decisions/2026-12-03-why-flagged-keeps-no-tick-box.md) |
| 4 | On a phone the result's grey line is cut to one line | True: `PageHeaderLine` truncates | Fix: the line wraps on a narrow screen, looked at at 375 px | done [history](history/2026-12-03-step-9-line-4.md) |
| 5 | A filter typed on Items, then a click to another page within ⅓ s, is written into that page's address | True by reading: the guard compares the filters, not the page | Fix: the guard compares the page too, with a test of leaving the page, looked at | done [history](history/2026-12-03-step-9-line-5.md) |
| 6 | A take-back restores at most ten replaces of one item in turn; no test of two rows replacing one SKU | The cap of ten is in D1's take-back; the model's saga has none. Two rows of one SKU now both wait, so the second half no longer happens. **On December 29:** Gone with D1's take-back. [The saga](../../packages/catalog/domain/src/Item/TakeBackItems.saga.ts) has no limit, by reading, and [a test](../../packages/catalog/domain/test/TakeBackItems.test.ts) takes back two replaces of one item. The test of twelve was removed on December 26 (`89c389c33e`). A test past ten is owed before the re-rating | Owned, and that goal is done: [alchemy-domain-uptake](../alchemy-domain-uptake/PLAN.md) layer 5, the D1 path removed | done [restore test](history/2026-12-20-step-9-restore-depth.md) |
| 7 | A waiting row is held as decided by someone else when nobody decided it | True by reading; two neighbouring causes fixed (`c0de1987`, `91aada7b`). **On December 29:** Fixed. [DraftModel.test.ts](../../packages/catalog/web/test/Draft/DraftModel.test.ts): "settles a waiting row after a colleague's …" | Owned, and that goal is done: alchemy-domain-uptake move 3 (the per-tab queue), then the case run again | done [two reviewers](history/2026-12-20-step-9-two-reviewers.md) |
| 8 | A left-out row whose answer was lost is sent again over a colleague's put-back | True by reading in D1; the model refuses a press decided since. **On December 29:** Fixed. [DraftModel.test.ts](../../packages/catalog/web/test/Draft/DraftModel.test.ts): "Save again keeps a row included …" | Owned, and that goal is done: alchemy-domain-uptake move 3 | done [two reviewers](history/2026-12-20-step-9-two-reviewers.md) |
| 9 | An accept unticked and ticked again behind a colleague's rematch is dropped without a word | True by reading. **On December 29:** Fixed. [DraftModel.test.ts](../../packages/catalog/web/test/Draft/DraftModel.test.ts): "a fresh untick and retick survive …" | Owned, and that goal is done: alchemy-domain-uptake move 3 | done [two reviewers](history/2026-12-20-step-9-two-reviewers.md) |
| 10 | "Keep this tab's" beside a closed tab's decision keeps nothing | True: still offered on a refused side. **On December 29:** Fixed. [DraftModel.test.ts](../../packages/catalog/web/test/Draft/DraftModel.test.ts): "a refused choice in this tab leaves …" | Owned, and that goal is done: alchemy-domain-uptake move 3 | done [two reviewers](history/2026-12-20-step-9-two-reviewers.md) |
| 11 | A save on its way at a reload lands over a newer decision | True by reading. **On December 29:** Fixed. [DraftModel.test.ts](../../packages/catalog/web/test/Draft/DraftModel.test.ts): "a save first delivered after a reload is held …" | Owned, and that goal is done: alchemy-domain-uptake move 3, the commands' ids and ordered queue | done [two reviewers](history/2026-12-20-step-9-two-reviewers.md) |
| 12 | With rows waiting, Import asks "Import 155 items?" and then says nothing was imported | True: the dialog opens before the waiting rows are known | Fix after ui-grammar step 12: with rows waiting, Import goes to them | done [browser proof](history/2026-12-15-waiting-row.md) |
| 13 | A refusal that arrives before the reopened import is read is dropped without a word | True: still open in `881bd4e7`. **On December 29:** Fixed. [DraftModel.test.ts](../../packages/catalog/web/test/Draft/DraftModel.test.ts): "a save refused before the reopened read arrives …" | Owned, and that goal is done: alchemy-domain-uptake move 3 | done [two reviewers](history/2026-12-20-step-9-two-reviewers.md) |
| 14 | A file built to kill the parser still kills `tags:check`, `refs:check` and `try:check` | True; the check fails, never passes | Accepted as written by Benjamin: it fails closed | done [decision](decisions/2026-12-03-the-scan-checks-stay-as-written.md) |
| 15 | `try:check` misses a `try` in a few doc-comment examples | True; `no-try.md` names the shapes | Accepted as written by Benjamin: the code missed never runs | done [decision](decisions/2026-12-03-the-scan-checks-stay-as-written.md) |
| 16 | No test fails without the browser-storage guard in the review's kept store and the sign-in writes | Partly fixed: one guarded module, `@beep/browser` Storage, with its tests; a refused read of the kept store is tested, a refused write is not | Fix: a kept-store test where the write is refused | done [history](history/2026-12-03-step-9-line-16.md) |
| 17 | The kept form of a held row is a tagged union built by hand | Mostly moot: `OlderHold` is only read from older pages' saves, and no code builds it | Removed in `1156c03d22` after web-20. The waiting row still loads without the old held row | done [decision](decisions/2026-12-03-the-old-held-row-form-goes-with-web-20.md) |
| 18 | Nothing fails when the held-confirm line is removed | True by reading: tests check the atom and the sentence, not that the line is drawn | Fix after ui-grammar step 12: a screen test that renders the line | done [history](history/2026-12-03-step-9-line-18.md) |

### December 21 review of the 18 findings

At `96f2ceebec`, Benjamin had accepted rows 3, 14 and 15 as written. The other 15 have direct
evidence of the fixes. In particular, the [twelve replacements](history/2026-12-20-step-9-restore-depth.md)
and [six two-reviewer cases](history/2026-12-20-step-9-two-reviewers.md) cover rows 6–11 and 13.
The second refusal in row 10 was injected. The two-reviewer checks controlled delivery in a local browser.

For row 17, Benjamin chose removal after web-20. Commit `1156c03d22` removed the old held-row types
and their reader. All eight [stored waiting tests](../../packages/catalog/web/test/Draft/StoredWaiting.test.ts)
passed on December 21. Given an older save with waiting row 9 and held row 7, the reader restored only
row 9. This settles the finding independently of the remaining Alchemy work.

### December 29 reconciliation with the Alchemy adoption

alchemy-domain-uptake is done, so rows 6–11 and 13 were [read again at `681825b0c2`](history/2026-12-29-step-9-rows-on-main.md).
Rows 7–11 and 13 are held by the tests they had on December 20. For row 6 the test of twelve replacements was removed
with the D1 path. What is left tests two, so nothing on `main` tests past the ten the finding was about. That test is owed
before the re-rating. The browser check with two reviewers was not repeated.

## What waits on other goals

The re-rating waits for the first five. The commit under review should hold no half-moved goal. Where each stands was
read at `6b557a82a2` on December 29.

| Waits for | What it gives this goal | Where it stands |
| --- | --- | --- |
| [inventory-comparison-feed](../inventory-comparison-feed/PLAN.md) | The offline review's copy of the stored items, finished. Nothing half moved at the commit under review | active. Steps 5 and 8 are `todo` |
| [offline-import-sharing](../offline-import-sharing/PLAN.md) | A draft made offline becomes one shared import. Nothing half moved at the commit under review | active. Step 1 is done, 2 to 8 are `todo` |
| [offline-import-readiness](../offline-import-readiness/PLAN.md) | A real file opened offline, and the limits measured. Nothing half moved at the commit under review | active. Steps 1 and 2 are done, 3 to 9 are `todo` |
| [check-relevance](../check-relevance/PLAN.md) | Settled rules for which checks a change starts, and the reading that judges them | active. Step 6, the reading after, is `todo` |
| [five-minute-jobs](../five-minute-jobs/PLAN.md) | Settled CI jobs, each p95 at most 300 seconds, and the census that judges them | active. Steps 2 and 3 are `doing`, 4 is `todo` |
| [alchemy-domain-uptake](../alchemy-domain-uptake/PLAN.md) | The review's acts on the model, so the bridge "D1 wins and it is logged" is gone and nothing at the reference point is half moved | done, 2026-12-29 |
| [repository-acceptance](../repository-acceptance/PLAN.md#closing-review-december-15) | The two reviewers' journey and the staging import with its take-back | Completion gate passed on December 16 |
| [package-quality-loop](../package-quality-loop/PLAN.md#the-end-acceptance-on-main) | The package reviews before the re-rating | Completion gate passed on December 16 |
| [ci-speed](../ci-speed/PLAN.md#closing-note) | The median longest job fell to 380 seconds against a 420-second target | Closed with an exception. Three November 29 pushes failed the full check. |
| [ci-cache](../ci-cache/PLAN.md#closing-note) | The documents-only run replayed 24 of 28 laws | Closed with two evidence gaps. The cross-team request and replay after a local check remain unverified. |

[person-session](../person-session/PLAN.md) was [dropped](../../explorations/ideal-architecture/decisions/2026-12-29-nine-goals-are-finished-and-four-are-dropped.md)
on December 29 without a recorded session, so this goal no longer waits for it.


## Current blocker

The five active goals at the top of [What waits on other goals](#what-waits-on-other-goals): inventory-comparison-feed,
offline-import-sharing, offline-import-readiness, check-relevance and five-minute-jobs. The re-rating starts when all
five are done, whenever that is.

One test is owed before it too: a take-back of one item replaced more than ten times. The test of twelve was removed on
December 26 (`89c389c33e`), and Step 9 row 6 has [what is left](history/2026-12-29-step-9-rows-on-main.md#row-6-the-twelve-replacement-test-is-gone).

Two earlier blockers ended on December 29.

- **The proofs.** [Twenty full runs](history/2026-12-29-twenty-proof-runs.md), started back to back, all passed. No
  [night is waited for](../../explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date.md) any more.
- **The Alchemy adoption.** The goal is done and [its Step 9 rows are reconciled](#december-29-reconciliation-with-the-alchemy-adoption).

### The proofs before December 29

At `2743357d84` on December 16, the completion gates for ci-speed and ci-cache still reported the
unchecked criteria above. Their closing notes preserve the limits of the evidence.

The [December 18 and 19 scheduled proofs](history/2026-12-19-nightly-proofs.md) passed.
All 11 jobs passed on the [December 20 scheduled run](https://github.com/beep-effect/inventory-import/actions/runs/50638865495)
at `235680fd21`, followed by the [December 21 scheduled pass](https://github.com/beep-effect/inventory-import/actions/runs/50864085697) for four of seven.
The December 22 and 23 nights failed in two Catalog mutant shards, which reset the count. The
[December 24 night](https://github.com/beep-effect/inventory-import/actions/runs/51618101973) passed.

On December 17 Catalog exploration reported a fourth skipped
policy, `TellTheChannel`. [#2135](https://github.com/beep-effect/inventory-import/pull/2135)
aligned the assertion with Verify. The search still skips all four policies.

The [December 16 history](history/2026-12-16-nightly-proofs.md) separates the manual recovery
from the scheduled pass that followed it. These changes addressed that morning's failures.

- [#1982](https://github.com/beep-effect/inventory-import/pull/1982) changed the Access reachability rules and lock.
- [#1986](https://github.com/beep-effect/inventory-import/pull/1986) moved the three Usage rollover mutations to the closed day. The PR checked a sample. The nightly job runs all 41.
- [#1987](https://github.com/beep-effect/inventory-import/pull/1987) aligned the Catalog search with Verify's list of unread policies. At that point the search skipped both suggestion policies and `WriteOnConfirm`.
- [#1989](https://github.com/beep-effect/inventory-import/pull/1989) split Catalog mutations across four jobs and Access mutations across two, and limited the remaining story-only packages to one at a time.

## Step 15 review inputs

The [inputs gathered on December 24](history/2026-12-24-step-15-review-inputs.md) hold the evidence, the reviewer
brief and a marked slot for each input still missing. That page stays as written. Its rule for counting nights
[was replaced on December 29](history/2026-12-29-proof-runs-are-counted-not-nights.md).

| Slot | Where it stands |
| --- | --- |
| 1, the proofs | Filled by [the twenty runs](history/2026-12-29-twenty-proof-runs.md). That page lists the model and mutant changes that came after them, #2554 first |
| 2, the Alchemy reconciliation | Filled by [the seven rows on `main`](history/2026-12-29-step-9-rows-on-main.md) |
| 3 to 9 | Open. They need the pinned commit or the reviewers |

Two things on that page need care. Its mutant counts are from December 24: on December 29 the access domain has 93, the
catalog domain 351 and the catalog contract 38, and the other packages are unchanged. Its command to count them prints
the number of the file's sections. Use `jq '.mutants | length' packages/catalog/domain/mutants/mutants.json`.

When the five goals under [Current blocker](#current-blocker) are done and the test owed there is on `main`, pin the reference commit and its passing push.
First judge whether the model and mutant changes since the twenty runs call for the proofs to run again.
Give independent reviewers in separate sessions the
[same ten measures](SPEC.md#objective), the baseline and this plan. Exclude authors of this goal.
Have each reviewer cite evidence on that commit and identify anything they could not reproduce.
Include the twenty main pushes, merge checks, nightly jobs, rule and mutant coverage, the map,
kit reuse and fresh-agent trials. Check the sample through take-back and a second import at
1440 and 375 px. Record any changed inputs since the earlier trials and walk.

Keep every score below ten open except dependency and platform risk. For that exception,
record the release check, the vendor exit instructions and why the ceiling remains below ten.
The closing note must name the commit, results, exceptions and checks left unverified.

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
