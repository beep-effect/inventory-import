---
type: History
title: "The weekly relevance report planned instead of reading"
description: "On the third scheduled night three of the report's four steps read no run: each spent its time on the plans of the week's pull requests. What the time was, and what mended it."
---

# The weekly relevance report planned instead of reading

[The report falls behind](2026-12-26-the-relevance-report-falls-behind.md) left the third night to show whether the
quicker read was enough. It was not, and the read was not the reason.

| Night of 27 December, run 52094495545 | Seconds of the job | Runs read | Runs left | Calls |
| --- | ---: | ---: | ---: | ---: |
| Step 1 | 266 | killed (exit code 137) | – | – |
| Step 2 | 216 | 0 | 479 | 0 |
| Step 3 | 226 | 0 | 479 | 0 |
| Step 4 | 206 | 39 | 440 | 672 |

## Where the time went

To know which kept times it wants, a step works out the plan of every pull request merged in its window, over again in
every step. That is one stretch of computation, so the step's limit of 180 seconds cannot stop it in the middle. It
took about as long as the limit, and nothing was left to read with. In the first step, which lists the window as well,
the shell's own limit of 205 seconds killed it.

The plans of the 256 merges into `main` of the last seven days, on one workstation:

| Code | Seconds |
| --- | ---: |
| Before | 227.7 |
| A glob is made an expression once (#2481) | 62.0 |
| A change is placed once and each job judged once for a plan | 24.5 |

The three printed the same parts for all 256 merges. The last two were also compared whole, with every reason and
task: the same.

A plan has 44 parts. Each asked for its job's profile, and that placed every changed file again, though the parts share
about ten jobs and a file's place does not depend on the job.

## What a night can read now

Not measured on a hosted runner yet. The limit should again be GitHub's calls, about 275 runs a night by the earlier
page's reckoning, against about 200 added on a busy day. With 440 left, the report catches up over several nights at
best. If the next two nights do not bring the number down, the merged artifact of
[the report in short steps](2026-12-25-the-relevance-report-in-short-steps.md#one-artifact-a-run-not-built) is next.
