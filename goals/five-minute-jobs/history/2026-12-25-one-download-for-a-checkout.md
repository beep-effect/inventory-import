---
type: History
title: "One download for a checkout"
description: "Why a checkout held a job for ten minutes on 25 December, what a slow connection does to git's limits, and which jobs still take the whole history."
---

# One download for a checkout

The push run 51747320682 of `main` had one job stand in `actions/checkout` for 620 seconds. The other 37 jobs of that
run checked out in 8 to 22 seconds, most of them in the same half minute. The job ran again on its own and checked out
in 9 seconds. On 25 December 6 of about 1,230 checkouts took more than 170 seconds, about one run in six.

## What was wrong

Five jobs checked out with `filter: blob:none`. That is two downloads: the commits first, then the files, which git
asks for while it writes the tree. `actions/checkout` tries the first again and never the second. All six slow
checkouts were in the second.

The limit #2390 set, one byte a second for 30 seconds, was on in the job that took 620. It did nothing, because the
connection was slow and not silent: about 119 MB in 617 seconds is about 190 kB a second. That is worked out from the
size and the time. No one saw the connection.

An earlier explanation, that GitHub's keepalive bytes hold the limit off, is wrong. A local server that sends only
those is cut off after 36 seconds, six times of six.

## A slow connection, made on purpose

Run 51750102265 put a proxy before GitHub. It held the first long connection to 150 kB a second and left the next ones
alone.

| Limit, bytes a second for 30 seconds | What happened |
| ---: | --- |
| 1 | Still in the first download when the step was stopped after 4 minutes |
| 1,000 | The same |
| 1,000,000 | Given up after 31 seconds, tried again after 11, done 50 seconds after it began |

In both jobs that were stopped, a git process outlived its step until the runner cleaned up. So no step's time limit is
used for this: git ends its own connection, and there is nothing left to stop.

A second connection is faster only when the slowness belongs to the first. The proxy assumes that. The evidence for it
on GitHub is the run above: 37 other connections and the rerun were at normal speed.

## Four ways to check out

Six hosted runs of each, run 51749549478, the whole step in seconds:

| Checkout | Seconds | Downloads |
| --- | ---: | ---: |
| Every commit, `filter: blob:none` | 9 to 12 | 2 |
| One commit | 5 to 14 | 1 |
| 50 commits | 10 to 12 | 1 |
| Every commit and file | 13 to 18 | 1 |

The five jobs read history for one thing: they derive the run's plan again. The plan printed from 50 commits and from
all 15,008 is the same, byte for byte, for a pull request, a merge group and a push. They take 50 commits. No job keeps
the filter.

The plan, the laws and the night's report take everything, as before. The laws compare their ledgers with a merge base,
and the plan reads each commit a pull request adds. None of their 134 checkouts read here was slow.

## The limit

A connection under 1,000,000 bytes a second for 45 seconds is given up. In 475 healthy checkouts the longest wait
between two lines of the log was 11 seconds with the filter and 29 with the whole history. That is the whole download,
so no healthy one lasts 45 seconds.

If all three tries are that slow the job is red, where before it was late.
