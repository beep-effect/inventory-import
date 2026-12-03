---
type: History
title: The grid on the shorter slow shard
description: The two slow runners, the first runner's phases and its longest test file over the ten-run baseline.
date: 2026-12-03
---

# Moving the grid to the shorter shard

In the eight runs where the first slow job was longest, its turbo step took 373 to 480 s, followed by 54 to
68 s for the grid. Vitest reported 255 to 368 s for the 12 WriteLimits tests. One case, confirming 50,000 rows,
took 126 to 168 s. On the same runs the entire second job took 206 to 264 s. In run 47141342420 the logs replayed
the app tests from cache, and in 47143023872 the profile skipped them. Neither counts toward those file timings.

Step 23 assigns the first half (including WriteLimits) its own runner and moves the companion suites and grid to the
second half. Both halves keep two Vitest workers, the same tests, limits and replay rules. The acceptance sample
remains ten completed pull-request runs.

GitHub job and step durations and Vitest file times, in seconds rounded to the nearest second. A dash means the test was replayed or skipped.

| PR CI run | First job | Turbo step | Grid | WriteLimits | 50,000-row confirm | Second job |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [47145610672](https://github.com/beep-effect/inventory-import/actions/runs/47145610672) | 502 | 402 | 68 | 323 | 146 | 259 |
| [47145595000](https://github.com/beep-effect/inventory-import/actions/runs/47145595000) | 551 | 454 | 64 | 368 | 168 | 264 |
| [47144239586](https://github.com/beep-effect/inventory-import/actions/runs/47144239586) | 467 | 376 | 57 | 257 | 128 | 252 |
| [47143818361](https://github.com/beep-effect/inventory-import/actions/runs/47143818361) | 504 | 404 | 64 | 258 | 129 | 219 |
| [47143650021](https://github.com/beep-effect/inventory-import/actions/runs/47143650021) | 510 | 403 | 60 | 255 | 126 | 224 |
| [47143023872](https://github.com/beep-effect/inventory-import/actions/runs/47143023872) | 41 | 0 | 0 | — | — | 35 |
| [47142681053](https://github.com/beep-effect/inventory-import/actions/runs/47142681053) | 458 | 373 | 54 | 285 | 130 | 206 |
| [47141365863](https://github.com/beep-effect/inventory-import/actions/runs/47141365863) | 569 | 480 | 59 | 301 | 149 | 248 |
| [47141342420](https://github.com/beep-effect/inventory-import/actions/runs/47141342420) | 147 | 56 | 56 | — | — | 37 |
| [47141270818](https://github.com/beep-effect/inventory-import/actions/runs/47141270818) | 524 | 405 | 63 | 329 | 168 | 206 |
