---
type: History
title: "check-relevance step 4, the plan allocates the preview and the Fallow jobs"
description: "How the preview and the two Fallow jobs started, what a documents-only pull request started, the three rows the plan allocates, the jobs moved into ci.yml and started by the plan, the replay of their rules, and what a real pull request has to show."
---

# Step 4: the preview and the Fallow audit allocated by the plan

Built on 2026-12-09 on the branch `check-relevance/step-4-plan-allocates-preview-and-fallow`, from `origin/main`
`eeff4916c`, with `main` merged in at `70f722919` (#1495, the similar-code verdicts moved to
`.fallow-similar-code-verdicts.json`). The step stays `doing` until a real documents-only pull request and its merge
group are read. Two decisions of Benjamin's settle the wiring:
[the jobs move into ci.yml](../../../explorations/check-selection/decisions/2026-12-09-the-preview-and-the-fallow-jobs-move-into-ci.md)
and [a documents-only change skips the similar code review with no runner](../../../explorations/check-selection/decisions/2026-12-09-a-documents-only-change-skips-the-similar-code-review-with-no-runner.md).

## What was found

**How the two workflows start today.** `deploy.yml` starts on `pull_request` (opened, synchronize, reopened,
closed) and on CI's `workflow_run`. Its job "Preview" runs on every pull request from this repository; it installs,
asks `check profile preview HEAD^1`, and skips its plan, its guard and its deploy when the answer is `run=false`. Its
job "Remove the preview" runs on every pull request that closes, whether a preview was made or not. `fallow.yml`
starts on `pull_request`, `merge_group`, a push to `main`, a schedule and by hand. Its job "Fallow audit" runs on a
pull request and "Fallow similar code review" on a pull request and a merge group; each installs, asks
`check profile fallow HEAD^1` and skips its work on `run=false`. Ruleset 28105025 (`main`) requires three names, from
any source: "Check, test and build", "Proofs and search of the model" and "Fallow similar code review". "Preview" and
"Fallow audit" are not required.

**What a documents-only pull request starts.** #1487 changed one file under `goals/`. Its opening push started 11
runners besides the hold check: the plan (37 s), the five root-law runners (43 to 206 s), the two required names
(2 to 3 s each), "Preview" (38 s), "Fallow audit" (37 s) and "Fallow similar code review" (30 s); the three empty
matrix rows took none. The hold check took two more ("Not held", one cancelled after 2 s). Its close started "Remove
the preview" (33 s), for a preview that was never made. The three jobs of this step are 3 of the 11, each a billed
minute, and the removal a fourth. The rest of the gap to one runner is check-selection's (the root laws on a
documents change) and ci-plan's (the two required names).

**The rules, in the plan's own terms.** "Changes the app" is the profile rule `preview`: the change reaches
`@inventory/app`, `@inventory/model-app` or `@beep/infra` through the workspace graph. "Changes code" is the rule
`fallow`, `EveryCodeChange`: any path that is not a document. A document is Markdown in `docs/`, `goals/`,
`explorations/`, `decisions/` or `.agents/`, or at the root; so nothing under `packages/`, `apps/` or `.fallow/`, no
`.ts`, `.tsx` or `.js` file, `.fallowrc.jsonc` and no workflow is ever one. The plan asks the same two rules the jobs
ask today, so where the plan leaves a job out the job's own step already skipped its work.

**The replay.** `bun run beep check replay --last 50`, from this branch: 50 merged pull requests (#1443 to #1491), 474
commits, 173 with checks.

| Rule | Runs | Red | Would be skipped | Of those, red |
| --- | --- | --- | --- | --- |
| `preview` ("Preview") | 114 | 13 | 24 | 0 |
| `fallow` ("Fallow audit") | 161 | 21 | 25 | 0 |

No job the profile would skip was red. The replay sets the `fallow` rule beside "Fallow audit" only; "Fallow similar
code review" asks the same rule and was not replayed by name.

## What was built

- **Schema** (`CiPartition.schema.ts`): `StartedJob`, a job of its own a pull request starts beside the check's
  matrices (`preview`, `audit`, `similar-code-review`, the job ids in their workflows); the work case
  `PartitionWork.Started`; the reach case `PartitionReach.PullRequests`, a profile rule on a pull request and no other
  event; the reason `LeftOutReason.PullRequestsOnly`; the required name `Itself`, a job whose own name the rule
  requires.
- **Table** (`CiPartitions.data.ts`): three rows. "Preview" (`preview`, the `preview` rule, pull requests only),
  "Fallow audit" (`fallow-audit`, the `fallow` rule, pull requests only) and "Fallow similar code review"
  (`similar-code-review`, the `fallow` rule, required by itself). A merge group allocates the similar code review as
  every partition, on the group's whole change, and leaves the other two out as starting on a pull request alone.
  Their weights are the longest of six runs on code pull requests (81, 80 and 972 s), not a census.
- **Rules** (`CiPlan.rules.ts`): `planFor` leaves a pull-request-only row out of a merge group and a push; `jobOf`
  is none for a started job, so no matrix holds one; `startedFor` lists the started jobs a plan allocates.
- **Command** (`CiPlan.task.ts`): `ci plan --github` writes them as the output `started`, beside `jobs`, and
  `ci plan --verify <id>` checks a started row as any other.
- **The table's law** counts the three rows and holds no unit of work for them (`ci-partitions:check`: "the 23
  partitions of CiPartitions.data.ts hold each of the 241 units of CI's work once").

The similar code review's reach is `GroupChange` on the `fallow` rule, which skips it by the plan on a pull request
and a merge group whose whole change is documents only; `PartitionReach.cases.Every.make({})` would run it on every
change.

## The workflows

- **`ci.yml`**: the plan job exposes `started`. Three jobs follow the reasoner, each `needs: plan`, named as before
  and deriving the plan again (`ci plan --verify <row>`) before its work:
  - "Preview" (`preview`): moved from `deploy.yml` with its environment, secrets, concurrency group, 45 minutes, the
    plan it shows and the database check before the deploy; it starts when `started` lists `preview` and the plan
    job succeeded. Its own profile step is gone: the plan replaced it.
  - "Fallow audit" (`audit`) and "Fallow similar code review" (`similar-code-review`): moved from `fallow.yml` with
    their permissions, steps and the two fallow settings; each starts when `started` lists it, or when the plan job
    failed or was cancelled on its own (`!cancelled()` and `needs.plan.result != 'success'`). The review runs on a
    pull request and a merge group. Its steps read `REVIEW`, the same condition, so the short-runner fallback is
    its `if` losing the allocation and nothing else.
- **`deploy.yml`** starts on a pull request's close (`types: [closed]`) and on CI's completed run: the removal,
  staging and production, unchanged. The deploy jobs' 45-minute note moved to staging's job.
- **`fallow.yml`** starts on a push to `main`, the schedule and by hand: the badge and the nightly jobs.
- The pre-push plan's fingerprints of the three files are written again (`PrePushWorkflows.data.ts`), read against
  the hook's plan, which still runs the audit and the review by the same profile rules.

## When the plan job fails

- **Preview**: not started. It needs the plan to succeed, and "Check, test and build" fails on that plan, so nothing
  merges.
- **Fallow audit**: started in full, its plan check skipped, as a change the plan cannot read runs everything.
- **Fallow similar code review**: started in full the same way, so a review a broken plan left out cannot pass the
  required check unrun. When the whole run is cancelled by a newer push, none of the three starts, as before.

## What is new for a merge group and a closed pull request

- **The similar code review in a merge group.** The plan reads a merge group's whole change for this one row (its
  reach `GroupChange`), from the main the group was built on: `GROUP_BASE`, set once in `ci.yml` from
  `merge_group.base_sha`, so every `ci plan` of the run reads the same change. `HEAD^1` would not do: in a group it
  is the entry ahead in the queue, so a documents pull request queued behind a code one would read as documents
  only. A group that holds any code runs the review in full; a group whose whole change is documents only skips it
  with no runner, as the job's own profile step did (in the last ten groups the review took 30 to 43 s on eight and
  951 and 952 s on two). Every other row of a merge group runs whatever the change until check-selection's
  merge-group selection (its step 1): one row only, as Benjamin's answer covers.
- **A preview deploy in flight is cancelled by a newer push**, since `ci.yml` cancels a pull request's run in
  progress and `deploy.yml` did not. Benjamin accepted it
  ([decision](../../../explorations/check-selection/decisions/2026-12-09-a-newer-push-may-cancel-a-preview-deploy-in-flight.md)):
  Alchemy's stage lease, which a killed deploy stops refreshing, expires after 60 s (`LEASE_TTL_MS` in
  `alchemy/lib/State/BucketState.js`), a deploy that comes sooner fails at once and is run again, and the next deploy
  reconciles a half-applied one. Previews only.
- **"Remove the preview"** still starts on every closed pull request. A closed pull request's run cannot read the
  plan without a runner, and asking whether the stage exists takes the same install the removal does (33 s on
  #1487), so nothing cheaper was found. A documents-only pull request's close therefore still bills one minute.

## The night

After `main` gained the nightly run of everything (`schedule`, or `workflow_dispatch` when asked for again), the plan
of a night allocates every partition but the preview and the Fallow audit, which start on a pull request alone: the
preview is a deploy of a pull request, and the audit reads a pull request's diff. The similar code review is
allocated at night as on a push, and its job still starts on a pull request and a merge group only.

So `ci.yml`'s night backs none of the three. When the plan leaves the similar code review out of a pull request, the
only run over the whole tree is `fallow.yml`'s own nightly discovery ("Fallow similar code"), which keeps its JSON
and never fails (`continue-on-error`), so a candidate it finds reaches no gate: the merge gate reads `ci.yml`'s night
and push run only. The Fallow audit has no nightly run at all. Both are left to check-selection's step 2.

## What was checked

- The CLI's type check (`bun run check` in `packages/tooling/tool/cli`): passes.
- `test/CiPlan.test.ts` (27 cases): a documents-only pull request starts none of the three; a change to one package
  of the CLI starts the audit and the similar code review and not the preview; a change to the app starts all three;
  a push starts the similar code review alone and says why the other two are left out; a documents-only merge group
  leaves the review out with its reason ("documents only (2 changed files), which reach no package task"); a group
  of one documents change and one code change runs it; a group whose change cannot be read runs it.
  `test/DeployWorkflow.test.ts` reads the preview from `ci.yml` beside `deploy.yml`'s jobs and holds every pin it
  held, with the preview's condition, its `needs` and its plan check new. `test/CheckProfile.test.ts` holds that the
  three jobs start from `started`, derive the plan again, and that `deploy.yml` and `fallow.yml` ask no profile and
  start on no opened pull request or merge group. `test/CheckReplay.test.ts`: passes.
- `bun run beep ci plan origin/main` on this branch: 23 of 23 allocated, a change to the plan's own files running
  every row.

## Not checked

- Any of it in a real run: the `started` output, the three jobs' conditions, the documents-only count, and the
  required "Fallow similar code review" reported as skipped on a pull request and taken by the merge queue. Each is
  read on a real pull request after the push.
