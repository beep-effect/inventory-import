---
type: History
title: "One download for a checkout"
description: "Why checkouts held jobs for ten minutes and more on 25 December, what a slow connection does to git's limits, and which jobs still take the whole history."
---

# One download for a checkout

The push run 51747320682 of `main` had one job stand in `actions/checkout` for 620 seconds. The other 37 jobs of that
run checked out in 8 to 22 seconds, most of them in the same half minute. The job ran again on its own and checked out
in 9 seconds.

Between midnight and 09:00 UTC on 25 December ten checkouts of `ci.yml` took 170 seconds or more, of about 3,700. They
were in 9 of 128 runs.

## What was wrong

Any download can be slow, and git's limit did not end a slow one. Six of the ten were in jobs that checked out with
`filter: blob:none`, and four in jobs that take the whole history without it:

| Job, run | Seconds | How it ended |
| --- | ---: | --- |
| Without the filter | | |
| The code and the schemas, 51743493553 | 1,798 | The job's 30-minute limit |
| The plan of a merge group, 51756046135 | 898 | The job's 15-minute limit, which put #2399 out of the queue |
| The shared parse and the scratchpad, 51756506771 | 898 | The job's 15-minute limit |
| The ledgers and the configs, 51756186683 | 368 | The run was cancelled |
| With the filter | | |
| The app's slow tests, the second set, 51743493553 | 665 | Finished |
| Other workspaces, 51747320682 | 620 | Finished |
| Drivers, 51733665870 | 476 | Finished |
| The other models' search and the proofs, 51740146148 | 320 | Cancelled |
| Browser accounts and the CLI's third set, 51742387900 | 236 | Finished |
| The app's slow tests, the third set, 51746102272 | 170 | Finished |

Two jobs of the nights' own workflows, without the filter, took 302 and 356.

The filter makes it worse. It is two downloads: the commits first, then the files, which git asks for while it writes
the tree. `actions/checkout` tries the first again and never the second, and all six were in the second. So the filter
goes. That is half a cure. The plan and the laws take every commit as before, and had the three longest waits. For
them the limit below is the whole cure.

The limit #2390 set, one byte a second for 30 seconds, was on in the job that took 620 and in the last three without
the filter. The first of those ran before it. It did nothing, because the connection was slow and not silent. In the
job of 620 about 119 MB in 617 seconds is about 190 kB a second. That is worked out from the size and the time. No one
saw a connection, and the logs of the jobs without the filter say nothing after `git fetch` began.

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
| One commit | 8 to 14 | 1 |
| 50 commits deep | 10 to 12 | 1 |
| Every commit and file | 13 to 18 | 1 |

Four of the five jobs derive the run's plan again, and the fifth compares the domains with `HEAD^1`. They fetch 50
commits deep. `main` is made of merges and git counts the depth along each parent, so that is about 1,000 commits. No
job keeps the filter.

The first proof of that was wrong. It printed the plan from 1,021 commits, 50 deep, and from all 15,008, on a checkout
of `main`, and the two were the same. The jobs also compare the plan with the workflow file on `origin/main`, and a
checkout 50 deep fetches no other branch. The whole check, run from the branch's own workflow (run 51751355220),
refused all 34 jobs that derive the plan. This pull request's own run would have passed, because it uses the workflow
of `main`, and the next one would have failed. So those jobs fetch `main` 50 deep too, three tries at most. One commit
would not do: on a push the tip of `main` is the commit under test, and it would lose its parent.

The plan, the laws, the night's report, the preview, the Fallow audit and the similar code review take everything, as
before. The laws compare their ledgers with a merge base, and the plan reads each commit a pull request adds. In that
same run the whole history took 13 to 49 seconds to check out, and 50 deep 4 to 11.

## The limit

A connection under 1,000,000 bytes a second for 45 seconds is given up. The slowest healthy download seen, the whole
history in 48 seconds, still brought about 13 million bytes a second.

If all three tries are that slow the job is red, where before it was late. For the plan job of a merge group that puts
the pull request out of the queue. It did so before too, after 15 minutes. Now it takes about three.
