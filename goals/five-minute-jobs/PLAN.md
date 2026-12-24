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
   request runs. It waits for #2354, which changes the same workflow file.
2. **The tests, the browser journeys and the model's jobs in named sets**: three or four sets of the app's slow tests,
   weighed again once `WriteLimits.slow.test.ts` is quicker, `Attack.slow.test.ts` apart, two sets of the fold, and the
   workers of the CLI's second set.
3. **The documentation**: one process for every package's documentation checks, one for the generated files, and a site
   that reads only what it publishes.
4. **The jobs outside `ci.yml`**: the Fallow push, the hold and the reference point.

The promises law moves to tsrs in the first pull request if its planted violations hold there, otherwise in the third.

## Log

- 2026-12-24. Opened. #2352 and #2353 landed the same afternoon, so the work starts on top of them.
- 2026-12-24. Benjamin answered the second round: one process for the documentation of every package and one for their
  generated files, a site that reads only what it publishes, tsrs for the promises law, and one night on main. Each is a
  file in `explorations/ci-sharding/decisions/`.
- 2026-12-24. The hosted run 51649449782 of #2364 read the first change: the companion links job took 157 seconds, 111
  of them the law, against a median of 327 before.
