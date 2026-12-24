---
type: History
title: "The second hosted reading of the first pull request"
description: "Every job of one pull request run with the root laws in nine parts, which jobs stay over the ceiling, and why the mutants missed their budget."
---

# The second hosted reading of the first pull request

[Run 51655145879](https://github.com/beep-effect/inventory-import/actions/runs/51655145879) of #2364, at
`ccb056b98d`, on 2026-12-24. It is one run, so it shows no p95. It ran main's workflow with this branch's partition
table, and it was a pull request's run: tasks were not forced, though most missed the cache. Seconds are from the
runner's start to its end. Five jobs failed, on findings and tests that were fixed after it; each had run its work to
the end.

| Over 300 seconds | Seconds | What is planned |
| --- | ---: | --- |
| Documentation laws | 480 | Signatures left unprinted, not in this run; then one process |
| App's slow tests, first half | 454 | Named sets, second pull request |
| App and the longest tests | 431 | The app apart, second pull request |
| App's slow tests, second half | 427 | Named sets, second pull request |
| Mutants of the models | 419 | Two runners, below |
| CLI's second test set (failed) | 352 | Three workers in place of one, not in this run |
| Documentation site | 305 | Read only what is published, third pull request |

| Under 300 seconds | Seconds |
| --- | ---: |
| Two reviewers | 299 |
| Root laws and the schemas, one runner | 295 |
| All but the two longest packages | 294 |
| Promises | 272 |
| Drivers | 271 |
| Ledgers and configs, one runner (failed) | 258 |
| Slow tests and the data grid | 238 |
| Heaviest modeling | 234 |
| CLI and the catalog's domain (failed) | 234 |
| Modeling | 227 |
| Domain verification | 224 |
| Shared parse, scratchpad and tests' configs (failed) | 219 |
| Username and import series | 201 |
| Schema operations | 190 |
| The code's laws | 176 |
| The catalog's screens | 175 |
| Similar code (failed) | 169 |
| Companion links | 152 |

The other jobs took 102 seconds or less.

## The root laws

The parts took 152 to 295 seconds. Before, the five parts took 327 to 387 at the median of forced merge groups. The two
runs differ in kind, so the first forced run gives the comparison and the weights.

## The mutants

Their budget was 200 to 210 seconds, from running the unchanged copies side by side. They took 419. The catalog's
domain alone took 330 seconds, four copies at once and then nine mutants two at a time, while the other workspaces'
samples ran beside it at a load of 10 on four cores. The catalog's domain needs a runner to itself.

## The CLI's second set

Vitest took 300 seconds, 85% of it tests, with one worker on a runner that held nothing else. The table now gives it
three workers. Main's workflow sets the count itself, so this shows only once the new workflow runs.
