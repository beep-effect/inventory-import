---
type: History
title: "check-relevance step 4, the plan allocates the preview and the Fallow jobs"
description: "How the preview and the two Fallow jobs start today, what a documents-only pull request starts, the three rows the plan now allocates and prints, the replay of their rules, and the two questions that hold the workflows."
---

# Step 4: the preview and the Fallow audit allocated by the plan

Built on 2026-12-09 on the branch `check-relevance/step-4-plan-allocates-preview-and-fallow`, from `origin/main`
`eeff4916c`. The step stays `doing`: the plan allocates and prints the three jobs, and no workflow reads it yet. How
a job of another workflow is started by the plan, and whether the required similar code review may be skipped, are
Benjamin's (below).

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
- **Command** (`CiPlan.task.ts`): `ci plan --github` writes them as the output `started`, beside `jobs`. `ci.yml`'s
  plan job does not expose it yet, and `ci plan --verify <id>` checks a started row as any other.
- **The table's law** counts the three rows and holds no unit of work for them (`ci-partitions:check`: "the 23
  partitions of CiPartitions.data.ts hold each of the 241 units of CI's work once").

The similar code review's reach is the one line that sets either answer to the question below: `profiled("fallow")`
skips it by the plan, `PartitionReach.cases.Every.make({})` runs it on every change.

## Not built, and why

- **No workflow reads the plan's `started` output.** A workflow file starts a runner for every job it decides on,
  so `deploy.yml` and `fallow.yml` cannot read `ci.yml`'s plan without one: the job has to move into `ci.yml`, or
  be called from it, which renames its check. Which is Benjamin's (below). Until then each job keeps its own
  profile step and its runner.
- **The preview's removal** stays on every closed pull request. Whether it can know no preview was made is for the
  wiring's answer.

## What was checked

- The CLI's type check (`bun run check` in `packages/tooling/tool/cli`): passes.
- `test/CiPlan.test.ts` (24 cases, 2 new): a documents-only pull request starts none of the three; a change to one
  package of the CLI starts the audit and the similar code review and not the preview; a change to the app starts
  all three; a merge group and a push start the similar code review alone and say why the other two are left out.
  `test/CheckProfile.test.ts`, `test/CheckReplay.test.ts`, `test/DeployWorkflow.test.ts`: pass.
- `bun run beep ci plan origin/main` on this branch: 23 of 23 allocated, a change to the plan's own files running
  every row.

## Not checked

- The plan's `started` output in a real run of `ci.yml`: seen only after a push.
- The documents-only count after the wiring, and the required name reporting when the plan leaves it out: both wait
  for the wiring and a real pull request.
