---
type: Plan
title: "five-minute-jobs, plan"
description: The steps and current status of five-minute-jobs.
---

# Plan

The [specification](SPEC.md) gives acceptance. Status is one of `todo`, `doing`, `done`, `dropped`.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | Where each long job's time goes, with a prototype timed for each task that is over the ceiling by itself, and the choices that are Benjamin's | nothing | done |
| 2 | The first stage, in the pull requests below | 1 | doing |
| 3 | The nightly and weekly jobs, with main checked once a night | 2 | todo |
| 4 | The verdict: the census over the ceiling for both stages | 2 and 3 | todo |

Step 2's pull requests land one after another, none stacked on another:

1. **Cheaper work and the root laws in nine parts** (#2364). It needs nothing of main's workflow, which every pull
   request runs. #2354, which changed the same workflow file, has landed and is merged in.
2. **The tests, the browser journeys and the model's jobs in named sets**: three or four sets of the app's slow tests,
   weighed again once `WriteLimits.slow.test.ts` is quicker, `Attack.slow.test.ts` apart, two sets of the fold, and the
   mutants of the catalog's domain on a runner of their own.
3. **The documentation**: one process for every package's documentation checks, one for the generated files, and a site
   that reads only what it publishes.
4. **The jobs outside `ci.yml`**: the Fallow push, whose vectors job is the only one near the ceiling, read
   again now that #2354 has rewritten it. The hold and the reference point need no change, only the census's reading.
   The similar code review needs none either: its p95 is 130 seconds on pull requests and 103 in merge groups.

The promises law is on tsrs in the first pull request, with a test that plants a violation for each half. Hosted CI
answers for it: if one is not refused there, the change moves to the third.

## Log

- 2026-12-24. Opened. #2352 and #2353 landed the same afternoon, so the work starts on top of them.
- 2026-12-24. Benjamin answered the second round: one process for the documentation of every package and one for their
  generated files, a site that reads only what it publishes, tsrs for the promises law, and one night on main. Each is a
  file in `explorations/ci-sharding/decisions/`.
- 2026-12-24. The hosted run 51649449782 of #2364 read the first change: the companion links job took 157 seconds, 111
  of them the law, against a median of 327 before.
- 2026-12-24. The [second hosted reading](history/2026-12-24-the-second-hosted-reading.md) of #2364: every part of the
  root laws ended under 300 seconds, and seven jobs did not. The CLI's second set gets three workers in the first pull
  request.
- 2026-12-24. The jobs outside `ci.yml`, read from their last answered runs, median and p95 in seconds: the reference
  point 53 and 62 (40 runs), the hold 42 and 52 on pull requests (13 runs) and 39 and 50 in merge groups (20 runs), the
  health badge 46 and 52 (20 runs), Fallow's vectors 73 and 301 (79 runs). Four vector runs went over 300. One took
  3,033, the step that embeds every function for Fallow 4, which #2354 removes. The other three took 301, 352 and 400,
  with 250 to 351 of those seconds in the scan.
- 2026-12-24. The promises law asks tsrs instead of TypeScript 7.0, three compilers at once, its three halves side by
  side. A prototype read all 7,480 files on both and found the same 2,560 Promise-typed places and the same 44 raw
  findings, for 316 CPU-seconds against 619. The compiler still chooses each file's project, so the one file that no
  tsconfig holds is read as before.
- 2026-12-24. The [third hosted reading](history/2026-12-24-the-third-hosted-reading.md) of #2364, on the branch's own
  workflow: eight jobs over 300 seconds, each in a later pull request. The mutants fell from 419 to 282 and the promises
  law from 272 to 205. The planted Promises are refused by tsrs's half, run by itself; the whole law's tests wait for the
  next hosted run.
- 2026-12-24. The second pull request's table was reviewed before it is opened. Its row for the attack tests needs the
  image's Chrome, and a pull request runs main's workflow, so that step's condition is in the first pull request.
- 2026-12-24. [How much a runner's speed moves a job](history/2026-12-24-how-much-a-runner-s-speed-moves-a-job.md): over
  100 forced merge groups a step's p95 is 1.37 times its median, so the packing ceiling of 170 holds with nothing to
  spare. The root laws and the schemas took 192 and 291 seconds for the same work, and are weighed again.
- 2026-12-24. The similar code review was blamed on its halving. Its log says the first pass, which embeds the changed
  functions, took 141 of 189 seconds. The job is under the ceiling, so its part of the fourth pull request is dropped.
- 2026-12-24. The second pull request's review is applied to its table. The search has a partition for the catalog's
  model and one for the others, the data table and the config file reader have one of their own, and a change of a
  companion of the app or of the two packages with slow tests beside the grid still runs the browser steps it ran. A
  forced merge group comes to 40 jobs. The weights are derived from earlier layouts, so the next hosted run answers for
  them. The CLI's own checks and its second set of tests stay over the packing ceiling until its tests are in three sets.
- 2026-12-24. The CLI's tests are in three sets. The third holds the files starting with B, G, H and RunGuard, about 57
  seconds of work, and shares a runner with the browser accounts, so a forced merge group stays at 40 jobs. The CLI's
  checks and its second set are weighed at 165, under the packing ceiling. Those weights are derived from the files'
  times in earlier runs, not read from a run of the three sets.
- 2026-12-24. Each of the fold's three long properties is walked in two files, half of its 25 cases in each, and a set
  has one half of each property. What each half does is not read yet: the four tallies in
  `packages/catalog/web/test/support/reviewModelFoldHalves.ts` are zeros, so both fold jobs fail on the first hosted run
  and print them. They are written in from that run before the pull request is merged, and must add up to the whole
  properties' counts, which are unchanged. The fold's two weights still describe the sets before this.
- 2026-12-24. Two comments of `fleet-ci.yml` wait for the next pull request that edits it: the search is two partitions and
  starts nothing ahead, and `patches:prove` runs two vitest processes at a time, one worker each.
- 2026-12-24. The third pull request, the documentation, is built on its branch. The seven documentation laws read every
  package's model in one process after the one TypeScript pass, in place of a task for each package. The generated tests
  of every package are written by one task, `@inventory/patches#generated:write`, whose hash names no package's sources.
  The site's model reads the 2,533 files that packages export, of 4,245. No partition was added: a forced merge group
  stays at 40 jobs.
- 2026-12-24. The CLI's first set of tests holds the examples of its own doc blocks and did not wait for the task that
  writes them, so a run could collect none of them. It waits now. An example that fails there was not run before.
- 2026-12-24. The third pull request's weights are derived, not measured: 160 for the documentation laws and 155 for the
  site, from the parts timed in step 1. The next forced run answers for them, and for the memory of the site's model.
