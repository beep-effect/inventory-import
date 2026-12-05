---
type: History
title: "Step 3: the hook joins the budget"
description: What changed for a push and for a check beside it, the choices made (one push is one run, the sharing before the ceiling, the budget decides), each hook step's width before and after, and what was measured on the host and what was not.
date: 2026-12-04
---

# Step 3, the hook joins the budget

Before this step the pre-push hook took no part in the host's budget. Its steps ran with a home inside the push's
clone, so they read no budget file and counted their runs in a folder nobody else reads. Every step named an exact
`--concurrency`, which the runner never divides, and ten steps called turbo directly, past the runner. Two
pushes at once each started ten root laws per lane, twenty at once, beside every check, and no check saw them.

## What changed for a push

A push is now one check run among the host's, from the start of the hook to its end. The hook writes one file under
`~/.cache/beep/host-runs/` when it starts, removes it when it ends, and tells each step two paths: that file
(`BEEP_HOST_RUN`) and the budget file it read (`BEEP_HOST_BUDGET`). A step still runs with the clone's own `HOME`, which
keeps wrangler's dev registry and Alchemy's state apart from other checkouts. Its runner, finding the push's run still
going, counts itself as the push and writes no file of its own. `ci preflight` and `pr ready`'s preflight do the same.

Every turbo step goes through the check's runner: `check laws`, `check packages`, and `check run -- turbo run ...` for
catalog web, the two slow halves, prove, verify, fold, mutants, build, the reasoner and the remaining tasks. A step
names ceilings in place of exact widths (`BEEP_TURBO_CEILING`, `BEEP_VITEST_CEILING`). The runner now puts its own
words before turbo's `--`, so the slow halves' `-- --no-cache` still reaches vitest and nothing of the runner's does.
The steps, their order and their refusals are what they were. A step's first line says where it is counted and its
ceilings, for example `LOCAL CI root laws: bun run --silent beep check laws --shard root. Counted among the host's
check runs as /home/<u>/.cache/beep/host-runs/<pid>-<id> (this push); takes its part of the host's widths, at most 10
tasks at once and 1 test worker.`

Routing prove, verify, fold, mutants, build and the reasoner through the runner adds `--continue` and the runner's
failure summary to them. A failing push now runs their remaining tasks before it fails. What the draft path allows is
unchanged: a draft that was refused before is refused still. Only the laws and packages steps, which went through the
runner before, are marked `draftable`, and only they are kept as a draft exception, when they exit 1 on the prospective
merge and on untouched main with the same diagnostic. Catalog web, the slow halves, the model steps, the bundle, the
reasoner and the remaining tasks now print the runner's summary too, but a draft still refuses them by name, as it did
when they printed none. Whether a draft may carry them is a question for Benjamin, not a side effect of this step.

A step's record keeps its ceilings, and `check history` says them as maxima: `turbo at most 10 (BEEP_TURBO_CEILING),
vitest at most 1 (BEEP_VITEST_CEILING)`. The step's own runner records nothing inside the push's recording and starts
no sampler of its own, so the width it chose within them is printed in its `Check width` line, not kept. A step with
no ceilings, the reasoner, is recorded as `turbo default, vitest default`, though its runner gives it the budget's
part. `check history` also says a run alone as `alone on the host` and names the turbo runs its part was split
between, so a lone `check laws` reads `turbo 3 (alone on the host, split between 2 turbo runs)`.

`BEEP_HOST_RUN` is taken only when it names a file called `<pid>-<random>` in a folder called `host-runs`. Any other
value is said and passed over, and the run counts itself under its own home: a reader removes every file in the runs
folder that no longer counts, so a value naming some other folder would have emptied that folder.

## What changed for a check beside a push

A check started beside a push now counts it, so it takes a smaller part than when the push was invisible: beside one
push, a `bun run check` on the workstation's budget file (turbo 4, vitest 4) gets three tasks with two workers each
instead of four with four. `check laws` alone counted itself twice before, once per turbo run; it now joins once and
its two turbo runs split its part, so a lone `check laws` is as wide as before and no longer makes a second check
beside it narrower than it should be. The `Beside` count step 1's records keep, which left out the hook's steps, now
includes a push.

## Choices made

- One push is one run. The hook joins once, before it fetches main, and every step is counted as it, including steps
  that start no turbo (two reviewers, the data grid, fallow, wrangler). The recorder already records a push as one run
  with its steps as parts; the run file and the record now describe the same run.
- The sharing comes before the ceiling. The runner's widths come from one pipeline, `runWidths`: the widths of a run
  alone, then its part beside the other runs and between its own turbo runs, then the ceilings. A run gets the lower of
  its ceiling and its part. Dividing the ceiling too would cut a step that asks for little, such as two tasks and one
  worker, a second time, below its fair part. The ceiling is the last stage today; a stage that derives from the final
  widths, such as step 4's thread counts, goes after it there.
- A width a caller names, CI's `--concurrency`, still bypasses the sharing and the ceilings, so CI's widths are
  unchanged. A test pins them with both ceilings and a budget path set.
- Benjamin's answer on the root laws' width, on 2026-12-04, in dialog: "The budget decides". The hook never runs wider
  than the budget file says, alone or beside other runs: a ceiling only lowers. A lone push's root laws go from ten
  tasks at once per lane to three per lane on the workstation's budget file.

## Each step's width, before and after

Widths are turbo's tasks at once by each vitest run's workers, on the workstation's budget file (turbo 4, vitest 4,
48 CPUs). "Alone" is the push with no other check run on the host; "beside one" is the push and one other check run.
After is computed by the runner's own `runWidths` from each step's ceilings in the plan, and pinned in
`packages/tooling/tool/cli/test/PrePushPlan.test.ts`. Before is what each step named, which nothing divided.

| Step | Before, alone | Before, beside one | After, alone | After, beside one |
| --- | --- | --- | --- | --- |
| CI documentation laws | 2x1 | 2x1 | 2x1 | 2x1 |
| CI root laws, each of its two turbo runs | 10x1 | 10x1 | 3x1 | 2x1 |
| CI packages (CLI and catalog domain) | 2x1 | 2x1 | 2x1 | 2x1 |
| CI packages (other workspaces) | 2x1 | 2x1 | 2x1 | 2x1 |
| CI catalog web | 2x1 | 2x1 | 2x1 | 2x1 |
| CI slow tests (1/2) and (2/2) | 2x2 | 2x2 | 2x2 | 2x2 |
| CI model proofs, search, fold, mutants | 2 x vitest's default | 2 x vitest's default | 2x4 | 2x2 |
| Preview production bundle | 2 | 2 | 2x4 | 2x2 |
| CI vocabulary reasoner (one task) | turbo's default | turbo's default | 4x4 | 3x2 |
| Remaining workstation check tasks (a push that changes documents) | 2x1 | 2x1 | 2x1 | 2x1 |
| CI data grid, two reviewers, fallow, wrangler | no turbo | no turbo | no turbo | no turbo |

Two pushes at once each count the other: each push's root laws run 2x1 per lane, four laws at once a push, where they
ran twenty.

## What was measured

On the host, in the lane's worktree, at 2e78f7dd1 and after:

- Turbo's hash does not move. `turbo run check --filter=@beep/identity --dry=json`, once with
  `BEEP_TURBO_CEILING=10 BEEP_VITEST_CEILING=1 VITEST_MAX_WORKERS=1 --concurrency=10` and once with `2`, `4`, `4`,
  `2`, both with `BEEP_HOST_BUDGET` and `BEEP_HOST_RUN` set: `@beep/identity#check` hashed `8090cfd0771e2815` both
  times, with `hashOfExternalDependencies` `d151f5da717f1074` both times. No `turbo.json` names a `BEEP_` variable.
- `check laws` joins once. `bun run beep check laws --shard root -- --dry=json`, beside one other agent's check:
  both `Check width` lines read `turbo runs 2 tasks at once (this run's part, 2 check runs share this host, split
  between 2 turbo runs of it), each vitest run 2 workers (...)` and both were counted as the one file
  `.../host-runs/922458-50mq17`.
- A step's environment as the hook gives it. A stand-in turbo held run A going; then `check run -- turbo run check`
  with `HOME` in the worktree's `.scratch/clone-home`, `BEEP_HOST_BUDGET` the real budget file, `BEEP_HOST_RUN` A's
  file, the ceilings 10 and 1 and `BEEP_CHECK_RECORDED_BY` set printed `Check width: turbo runs 3 tasks at once (this
  run's part, 2 check runs share this host), each vitest run 1 workers (at most 1 by BEEP_VITEST_CEILING). Counted as
  .../host-runs/938501-pw1u63.` (A's file). While it ran the folder held only A's file and another agent's; the
  records file had 28 lines before and after; the clone home held only bun's transpiler cache, no `.cache`.
- A killed run. Run A2 was counted as `954506-sn8acs`; after `kill -9` of its process the file stayed. The next
  `check run` counted three runs (two other agents' and its own) and, when it ended, the folder held only the two other
  agents' files: it had removed A2's.

## What was not measured

- A real push or `ci preflight` (34 minutes and the whole workstation): not run in this lane. The branch owner's push is
  the first, and its log is read then: every `LOCAL` line should name the push's file, the root laws' `Check width`
  lines should read three tasks split between two turbo runs, and the clone's home should hold no `beep/host-runs`.
- Two pushes at once, and a push beside `bun run check`: not run.
- The wall time of the root laws at three tasks a lane against ten (estimated at 45 to 70 s more on an idle host), and
  of the model steps at four workers against vitest's own default: not measured. Step 1's records give each step's wall
  time once a push has run, but keep its ceilings, not the width it ran at: the width is read from the step's
  `Check width` line in the push's log.
- CI's logs: CI's widths are pinned by a test and no workflow changed; the pull request's laws and rest jobs are the
  proof.

## Hosted preflight receipt, December 5

The preflight on `e2a7b6666` ran all selected steps. All 19 step announcements named the same host-run file,
`/home/runner/.cache/beep/host-runs/3116-hyqhso`. The root laws announced a ceiling of ten Turbo tasks and one
Vitest worker. The runner selected two tasks and one worker and named the same host-run file. The full preflight
passed. Its separate cache-manifest comparison failed and is tracked in step 7. The workstation concurrency and
swap measurements belong to step 13. [Hosted preflight log](https://github.com/beep-effect/inventory-import/actions/runs/47509227755)
