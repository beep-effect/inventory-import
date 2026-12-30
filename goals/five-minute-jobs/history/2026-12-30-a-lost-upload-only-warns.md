---
type: History
title: "A lost upload only warns"
description: "One upload of a job's kept times ended red after 134 seconds though the job's work had passed. Counted first, then made a warning with a limit of one minute."
---

# A lost upload only warns

"The app's slow tests, the fourth set" ended red in run 52696989613 on 30 December, though all its tests passed. The
step that keeps turbo's times waited 134 seconds for GitHub's artifact service and failed with `ETIMEDOUT`.

## How often

Counted over the latest attempt of each of the 1,132 runs of `ci.yml` completed from 24 December to 30 December 06:54Z:

| Upload | Succeeded | Median, s | Slowest, s | Failed |
| --- | --- | --- | --- | --- |
| Turbo's times | 23,966 | 1 | 12 | 1 |
| The static reference's screenshots | 876 | 1 | 4 | 0 |
| The import series' evidence | 694 | 2 | 3 | 0 |

One failure in a week is rare. It still costs a rerun, would put a merge group's pull request out of the queue, and would
take a job of 170 seconds or more over the ceiling. The repair is two lines a step.

## What changed

The six steps that keep a file only for a later reader now warn when they fail and are given up after a minute, five
times the slowest that succeeded. Fallow's verdict is left as it was: that step also refuses a missing report.

The merge gate stays safe without the times. A red job that lost them is one whose failed tasks nobody knows, and waits
for its rerun or a green night. A job that passed and lost them proves no task, and the next that kept its own does.

The same change takes away the step that read the API reference by itself. It was kept for branches whose table still
named that journey, and no open pull request had one on 30 December.
