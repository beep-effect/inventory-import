---
type: Research
title: "What a push does not replay after its merge group"
description: "On the push after a forced merge group, the shared cache replays every task whose cache is on. The minutes that remain are tasks with the cache off, a second ledger pass that only a push runs, and the docs site's build."
---

# What a push does not replay after its merge group

Read from hosted runs of `ci.yml`. The pair the plan names is pull request #1390, commit `1287bbd55`: merge group run
[47611530144](https://github.com/beep-effect/inventory-import/actions/runs/47611530144) (forced, `--force` on both
jobs) and the queue's push run [47613314222](https://github.com/beep-effect/inventory-import/actions/runs/47613314222)
(no `--force`, remote cache read-only). Task seconds come from the `turbo-runs-laws` and `turbo-runs-rest` artifacts
of those two runs. Two later green pairs, same commit on the group and the push, are read at step duration:
#1401 (`37d0671f`, group [47652240609](https://github.com/beep-effect/inventory-import/actions/runs/47652240609), push
[47653669165](https://github.com/beep-effect/inventory-import/actions/runs/47653669165)) and #1412 (`b5aa5a2ab`, group
[48238973684](https://github.com/beep-effect/inventory-import/actions/runs/48238973684), push
[48241360994](https://github.com/beep-effect/inventory-import/actions/runs/48241360994)). The morning of 2026-12-09
had a run of red pushes; those runs are not in these figures.

The group and the push are one commit, so a task's files are the same. A task whose cache is on replayed. Turbo's
summary on the push records a hit as `HIT` from `REMOTE`. A task whose cache is off is logged as `cache bypass,
force executing` and recorded as `MISS` with nothing stored. No cached task missed. Nothing in the environment made
a stored hash differ between the group and the push.

## Check, test and build (all but the two longest)

Job work: 720 s forced, 319 s on the push. Setup is checkout, Node, Bun and `bun install`.

| Step | Forced | Push | Turbo task | Why the push still did it |
| --- | --- | --- | --- | --- |
| Setup | 24 s | 25 s | no | A fresh runner. Install is not a turbo task. |
| The shared cache | 0 s | 0 s | no | Writes the token and the mode. The push is `local:rw,remote:r`. |
| Check, test and build | 648 s | 257 s | yes, `beep check packages` at concurrency 2 | 224 of 226 tasks hit. The two misses are below. |
| Install Chromium for the static reference | 24 s | 16 s | no | `bun run --cwd apps/docs browser:install`. Outside turbo. |
| Read the static reference and load its graphs | 13 s | 12 s | no | `bun run --cwd apps/docs test:reference`. Outside turbo. |
| Keep the static reference screenshots | 1 s | 0 s | no | An artifact upload. |
| Record Website startup CPU | 4 s | 4 s | no | `bun run beep app build startup`. Outside turbo. |
| Keep turbo's times | 2 s | 0 s | no | An artifact upload. |

Turbo's own clock: 647 s forced, 0 of 226 cached; 256 s on the push, 224 of 226 cached.

| Task | Forced | Push | Why it ran on the push |
| --- | --- | --- | --- |
| `@inventory/docs#build` | 340 s | 246 s | `cache: false` in `apps/docs/turbo.json`. The script is `bun run model:write && vite build`. The push log says the whole-repo model was written in 229561 ms, then Vite in 14.8 s. The file gives no reason the cache is off. The task does not wait for the cached `docs:model` tasks. |
| `@inventory/patches#patches:installed` | under 1 s | 0.2 s | `cache: false` in `packages/patches/turbo.json`: it checks `node_modules`, which no hash stores, so a stored pass could replay a result from before `bun install`. |

The other 224 tasks, including `@inventory/app#test` at 128 s and `@inventory/app#build` at 60 s on the forced run,
were remote hits on the push. The push's 319 s is the docs build, the install, Chromium, the reference read and the
startup sample.

On the two later pushes the same shape holds, at step resolution (task logs of those runs were not read): the check
step 190 s (#1401) and 237 s (#1412), Chromium 15 s and 27 s, the reference read 8 s and 10 s, startup 3 s and 4 s.
The forced check step was 659 s on #1412. Job work: #1401 group 662 s and push 245 s; #1412 group 732 s and push 310 s.

## The root laws

Job work: 832 s forced, 525 s on the push. `check laws` starts two turbo runs at once (`CheckLaws.command.ts`):
`promises:check` and `ledger-laws:check` in one, every other root law in the other, ten tasks at once.

| Step | Forced | Push | Turbo task | Why the push still did it |
| --- | --- | --- | --- | --- |
| Setup | 23 s | 26 s | no | A fresh runner. |
| Base of the bans' ledgers | skipped | 2 s | no | Push only. `beep ci ledger-base` names an earlier passing push. |
| The shared cache | 1 s | 0 s | no | The push reads. |
| Run the selected laws | 802 s | 386 s | yes, `beep check laws --shard root` | Two runs, below. The push's command has no `--force`. The group's does. |
| The bans' ledgers against the last passing push | skipped | 106 s | yes, `bunx turbo run` of 27 ban laws, concurrency 2 | Push only, and only when a base was named. `LEDGER_BASE` is set for this step alone. |
| Keep turbo's times | 1 s | 1 s | no | An artifact upload. |

The scratchpad install and the documentation-ledger step were skipped on both runs (no scratchpad lock; this job is
the root shard).

### The lane of the other laws

Turbo clock 801 s forced (0 of 47 cached) and 212 s on the push (33 of 47 cached). The push's misses, longest first:

| Task | Forced | Push | Why the cache is off |
| --- | --- | --- | --- |
| `configs:check` | 432 s | 202 s | The file inventory follows git's index, which turbo does not hash. |
| `logging-privacy:check` | 237 s | 87 s | `cache: false`. The comment names the files it reads and does not say why a hash of them would be wrong. |
| `switch:check` | 77 s | 43 s | `cache: false`. The comment says git selects the files, and lists the same kind of inputs as `try:check`, which does cache. |
| `internals:check` | 68 s | 41 s | `cache: false`, with file inputs and no comment that the result depends on git. |
| `locale-format:check` | (in the lane) | 35 s | Its ledger is held against main. It runs outside `ledger-laws`. |
| `plural-helpers:check` | | 34 s | Same: a ledger against main, outside `ledger-laws`. |
| `schema-messages:check` | | 29 s | Same. |
| `direction-classes:check` | | 18 s | Same. |
| `scratch:check` | 15 s | 15 s | `cache: false` and no comment. |
| `private-paths:check` | | 11 s | "Every text file git would commit can change this answer." |
| `patches:check` | | 6 s | It reads `node_modules`. About a second when it is not waiting behind other tasks. |
| `alchemy:check` | | 5 s | The comment says it is about a second, so it runs every time. |
| `tracked-ignored:check` | | 2 s | What is tracked lives in git's index (`git rm --cached` changes nothing on disk). |
| `patches:installed` | under 1 s | 0.8 s | The same uncached install check as in the other job. |

On the push this lane's wall is `configs:check` at 202 s. That sits inside the other lane's 386 s, so it does not
lengthen the step.

These forced tasks replayed, and they are why the lane takes 801 s when the group forces it:

| Task | Forced | On the push |
| --- | --- | --- |
| `scratch-tests:check` | 701 s | remote hit |
| `schema-operations:check` | 287 s | remote hit |
| `tags:check` | 211 s | remote hit |
| `patches:prove` | 176 s | remote hit |
| `identity:check` | 144 s | remote hit |
| `ontology-terms:check` | 129 s | remote hit |
| `model-inputs:check` | 125 s | remote hit |
| `imports:check` | 105 s | remote hit |
| `collections:check` | 103 s | remote hit |

`docs:check` took 52 s forced and was a remote hit on this push. #1401 has since turned its cache off. See below.

### The lane of the two longest laws

Turbo clock 782 s forced (0 of 3 cached) and 386 s on the push (1 of 3 cached).

| Task | Forced | Push | Why |
| --- | --- | --- | --- |
| `ledger-laws:check` | 781 s | 384 s | `cache: false`. One process runs the laws whose ledger is compared with main. Main is not a file turbo hashes. On the push, promises was a hit, so this task had the runner. On the group it shared the runner with promises. |
| `promises:check` | 628 s | remote hit | Cache is on. The 628 s is beside `ledger-laws` on a forced run. A comment in `CheckLaws.command.ts` records 182 to 192 s from an earlier layout. This run did not measure it alone. |
| `patches:installed` | under 1 s | 0.9 s | Uncached install check. |

The push's laws step is this lane: 386 s.

### The second ledger pass

The push then runs 27 ban laws again with `LEDGER_BASE` set, concurrency 2: 105 s of turbo clock, 106 s of step,
2 of 27 cached (`promises:check` and `silenced:check`, already hits). The other 25 are the same `cache: false`
tasks. `LEDGER_BASE` is a pass-through variable, so it is not part of a hash; the tasks would not replay a stored
result anyway, because they store none. The group's run of those laws is the default base inside `ledger-laws`.
This step is the comparison with an earlier passing push, which the default base misses when a push in between
failed. It does not run on a merge group.

Later pushes, steps only: #1401 laws step 357 s then this pass 104 s (job 493 s; the group was 828 s). #1412 laws
step 422 s then this pass 136 s (job 675 s, of which checkout and install were 42 s and 38 s). The group's laws
step on #1412 was 1042 s, job 1082 s, still inside the 30 minute stopgap.

## What #1401 changed

#1401 (`37d0671f`, "four cached laws name every file they read") edits only
`packages/tooling/tool/cli/turbo.json`. Four laws gained inputs:

- `collections:check` names the kit's `vendor.json` files.
- `imports:check` names `scripts/*.{mjs,ts}`.
- `model-inputs:check` names each package's `mutants/mutants.json`.
- `docs:check` names the app's manifest and the agent-record and app-map CLI sources, and is now `cache: false`,
  because it reads decisions and plans against main.

The first three already replayed on #1390. Wider inputs do not split a merge group from the push of the same
commit. They stop a hit when one of those files changes. `docs:check` was a hit on the #1390 push (52 s when the
group forced it) and now runs on every push. The later pairs still show a laws step of 357 s and 422 s plus a
ledger pass of about two minutes, so the replay gap is the uncached laws, not a missing input list.

## What step 4 should cut

Eight minutes is 480 s. The push of #1390 is over that in the root laws (525 s) and under it in this half of the
package check (319 s). The merge group is over it in both (832 s and 720 s), and #1412's group ran the root laws
for 1082 s. A forced run re-executes the tasks that replay, so a cut that only turns the cache on does not bring
a merge group under eight minutes. The ceiling is the group's longest task once the tasks no longer share a
runner. Weights below are this pair's, not a week.

In order of the seconds a push of this shape still spends, then the forced tasks that set the timeout:

1. **`ledger-laws:check`, 384 s on the push and 781 s forced.** Its own partition. That is the whole of the push's
   laws step. Files: `packages/tooling/tool/cli/src/commands/Check/CiPartition.schema.ts` (a laws partition today
   names the whole root shard or the documentation shard, and cannot name one task),
   `packages/tooling/tool/cli/src/commands/Check/CiPartitions.data.ts`, and `CheckLaws.command.ts` if the two turbo
   runs are to follow the table. 384 s fits under eight minutes. 781 s does not, and that figure shares the runner
   with `promises:check`. A run of this task alone is the measurement that says whether the forced job is under
   the ceiling or the task itself has to be cut.

2. **`@inventory/docs#build`, 246 s on the push and 340 s forced.** Its own partition, with the three steps that
   exist for the reference (Chromium 16 to 27 s, the reference read 8 to 13 s, startup 4 s). Files:
   `CiPartitions.data.ts` (those steps are the `StaticReference` and `StartupCpu` extras of `rest-others` today)
   and, while `ci.yml` still lists jobs by hand, the `others` half of `rest` in `.github/workflows/ci.yml`. The
   push's package step then keeps the install and the replay. The forced half that remains is a graph at
   concurrency 2 whose longest other task here was `@inventory/app#test` at 128 s; the wall of that graph without
   the docs build was not computed. Turning the cache on in `apps/docs/turbo.json` would drop the push's 246 s and
   would leave the group's 340 s in place, and the file does not say the cache is off for a reason a hash can fix.
   The build also ignores the cached `docs:model` tasks and writes the model again (`apps/docs/package.json`,
   `model:write`). Pointing the build at that task is a separate change to the script, and it shortens the forced
   run only if the model is not built twice.

3. **The bans' ledger step, 106 s, 104 s and 136 s on the three pushes, and absent from every group.** It is the
   piece that puts the #1390 push over eight minutes once `ledger-laws` has used 384 s (384 + 106 + setup is the
   525 s job). Give it a partition of its own, or run it on the runner that holds the short uncached laws, so it
   leaves the `ledger-laws` job. Files: the step "The bans' ledgers against the last passing push" in
   `.github/workflows/ci.yml`, and the root partition in `CiPartitions.data.ts`, whose comment already names this
   pass. It has to keep running: it is the comparison the default base does not make.

4. **`configs:check`, 202 s on the push and 432 s forced, plus the smaller uncached laws in the table above.** On
   this push, 202 s is hidden under `ledger-laws`. On a group it is the second longest task of the 47-law lane.
   One partition for the laws whose cache stays off, concurrency 10, after `configs` has been timed on a runner
   that is not also running `scratch-tests`. Files: the same schema and table as the first cut.

5. **`scratch-tests:check`, 701 s forced, a remote hit on the push.** It does not explain the replay gap. It does
   keep a forced root-laws job over eight minutes, and over fifteen, while it shares that job. Its own partition.
   701 s is already over eight minutes in this measurement, so moving it whole does not meet the ceiling; the
   scratchpad's tests have to be cut the way `SLOW_SHARD` cuts the app. Per-file times were not in the summary.
   Files: `CiPartitions.data.ts`, and the `scratch-tests:check` task in
   `packages/tooling/tool/cli/turbo.json` if the cut is more than one turbo task.

6. **`promises:check`, 628 s forced, a remote hit on the push.** Same as the scratchpad tests: replay works, and
   the forced job does not fit the ceiling while this shares a runner with `ledger-laws`. Its own partition. The
   628 s is the shared run. The older note of 182 to 192 s is a different layout. Files: `CiPartitions.data.ts`.
   `CheckLaws.command.ts` already starts it beside `ledger-laws`; the split is a separate job, not a separate
   turbo run on one runner.

After those leave one job, the forced root-laws step is no longer the 802 s and 1042 s that the 30 minute timeout
is there to cover. The timeout comes down with that cut, to whatever the longest remaining job measures, and not
before a run has shown that job.

The CLI with the catalog's domain is outside this report. On #1390 it went from 632 s forced to 44 s on the push,
which is a replay. The half that stays long on a push is the one above.

## What was not determined

- The week, and any p95. Three green pairs.
- Task-level hits on #1401 and #1412. Those runs were read as step durations.
- `ledger-laws`, `promises:check` and `scratch-tests:check` timed alone. Each forced figure shares a runner.
- The critical path of the 226 package tasks with the docs build removed.
- Why `logging-privacy:check`, `internals:check`, `switch:check` and `scratch:check` set `cache: false`. Their
  comments do not name an unhashable input.
- Why `@inventory/docs#build` sets `cache: false`.
- How much of `ledger-laws` is which law. The summary is one task. The "passed in" lines inside it are the
  combined task's own log, flushed together, and were not used as a split.
