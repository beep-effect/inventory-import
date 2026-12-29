---
type: History
title: "A stalled checkout is given up sooner"
description: "Why one job passed 300 seconds after the count of runs began on 29 December, how often a checkout stalls, how a 15-second limit was tested, and the reading before it."
---

# A stalled checkout is given up sooner

The count of runs that closes this goal began at `fbfa23dbde`, 11:59:32 UTC on 29 December. Its first reading found
one job over the ceiling and one close to it. Both had lost their time in `actions/checkout`:

| Job, run | Job | Checkout | Stalls |
| --- | ---: | ---: | ---: |
| Two reviewers on one draft, 52515990651 | 307 s | 125 s | 2 |
| A sample of the other models' mutants, 52526273323 | 293 s | 67 s | 1 |

Without the stalls the first would have taken about 190 seconds.

Git now gives up on such a connection after 15 seconds instead of 45. The change is meant to alter how long jobs take,
so the count starts again when it lands, as the goal's first criterion asks.

## The reading before it

`bun run beep ci census --ceiling 300 --since 2026-12-29T11:59:32Z`, taken at 14:10:11 UTC, first attempts only:

| Event | Completed | Answered | Failed | Cancelled |
| --- | ---: | ---: | ---: | ---: |
| pull_request | 24 | 24 | 2 | 0 |
| merge_group | 22 | 20 | 2 | 2 |
| push | 17 | 17 | 0 | 0 |

The census failed on two lines. The pushes were three short of 20 answered runs, and "Two reviewers on one draft" took
307 seconds at p95 over 10 runs. No other job was over 300. These were at 270 or more:

| Event | Job | Runs | Work p95 |
| --- | --- | ---: | ---: |
| pull_request | Two reviewers on one draft | 10 | 307 s |
| pull_request | A sample of the other models' mutants | 14 | 293 s |
| pull_request | Check, test and build of the CLI, the first of three sets of tests | 16 | 282 s |
| merge_group | Check, test and build (other workspaces) | 11 | 277 s |
| merge_group | The root laws, the shared parse, the scratchpad and the tests' configs | 15 | 276 s |

## What a stall is

Git's fetch gets almost nothing from its first second. After 45 seconds the limit of
[25 December](2026-12-25-one-download-for-a-checkout.md) ends it, `actions/checkout` waits 10 to 20 seconds and fetches
again. The log says "Operation too slow. Less than 1000000 bytes/sec transferred the last 45 seconds".

In 116 runs of `ci.yml` from 09:00 to 13:40 UTC on 29 December there were 2,658 checkouts. Half took 11 seconds or less,
95% took 24 or less and 99% took 39 or less. 14 took over 60.

The logs of every checkout of 20 seconds or more, and of 150 shorter ones, hold 12 fetches that were cut. All 12 were
cut 45 or 46 seconds after they began, so each had been slow from the start.

## Why 15 seconds

The limit has to be longer than a healthy fetch stays quiet while GitHub prepares its answer. A workstation measured
the longest time under a million bytes a second:

| Fetch | Fetches | Longest quiet time |
| --- | ---: | ---: |
| 50 commits deep | 6 | 4.8 to 6.4 s |
| The whole history | 5 | 0.8 to 1.0 s |

The hosted logs do not show the quiet time, only how long a fetch took. They give a bound: a fetch that ends within 15
seconds cannot be cut. Of the 127 healthy fetches 50 deep in those logs, 118 ended by then. The other nine took 15 to 44
seconds, and some of them might now be cut and tried again. A fetch of the
whole history takes longer, up to 85 seconds in those logs. On the workstation its bytes came steadily. The logs of the
slow ones cannot show whether theirs did, so one of those might be cut too.

One stall should now cost about 35 seconds instead of 65, and two about 65 instead of 125.

## How the limit was tested

A proxy on a workstation stood before GitHub and shaped the first download of this repository, 50 commits deep. Later
downloads went through untouched. Git ran with the new limit, and a loop tried again after 10 seconds, as the action does:

| First download | What git did |
| --- | --- |
| Stops after 4,000 bytes | Gave up after 15.4 s. The second try finished in 26 s |
| 0.3 million bytes a second | Gave up after 15.4 s. The second try finished in 26 s |
| Silent for 8 seconds, then at full speed | Finished in 31 s, not cut |
| 3 million bytes a second | Finished in 78 s, not cut |
| 1.5 million bytes a second | Finished in 141 s, not cut |

So a stalled fetch is given up, and a slow one that moves faster than the limit is not. A slow one below the limit is
given up too, which is meant: at 0.3 million bytes a second the checkout would take about ten minutes.

The retry on a hosted runner is the action's own. The logs above show it after each of the 12 cuts, and each of those
checkouts finished.

## What it does not mend

- **Three stalls in a row turn the job red**, as before, now after about 75 seconds instead of 165. No checkout in this
  reading stalled three times. If the retries come too soon to escape a stall, red checkouts will show it, and the
  limit goes back up.
- **A connection just above the limit is still slow.** The one at 1.5 million bytes a second took 141 seconds.
- **It has not run on a hosted runner yet.** A pull request runs `main`'s workflow, so the checks of the pull request
  that made this change still had 45 seconds. The first runs after it lands are the first with 15.
