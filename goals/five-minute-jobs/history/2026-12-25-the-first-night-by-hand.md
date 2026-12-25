---
type: History
title: The first nights by hand
description: What the three nights showed on main after they were cut, and why the similar-code scan made its vectors again
---

The nights were started by hand on main, the first since they were cut:

| Night | Run | Jobs | Over 300 seconds | Not green |
| --- | --- | --- | --- | --- |
| `ci.yml`, at `4dc9e28bbc` | 51725995456 | 54 | similar code part 1 (421), part 2 (400) | similar code part 3 |
| `ci.yml`, at `998db54e15` | 51730212532 | 54 | similar code part 1 (434), part 4 (332) | none |
| Proofs, at `ded1d29e1f` | 51732830202 | 24 | the walks (432) | none |
| Fallow, at `c96a941062` | 51734114827 | 31 | mutation group catalog-17 (362) | the same, cancelled at its limit |

## The similar-code scan

Main's vectors were restored, yet in the first night each part spent 42 to 203 seconds making vectors again. Two limits
of Fallow's explain it:

- **10,000 functions a run.** Fallow reads the files it is asked about first, then the rest in path order. Main's own scan
  of its last five merges never came to the last 821 files, so main held none of their vectors.
- **1,000,000 comparisons a run.** A run that reaches this limit makes vectors only for the functions it compared, no more
  than 1,414 of those it was asked about. Asking about all the missing files at once therefore leaves some out.

Two shapes were tried on hosted runners and dropped:

| Main asks about | Vectors a part made again |
| --- | --- |
| the later half of the files in one run | one slice of part 1 took 151 seconds, one of part 2 119 |
| the later half, 480 files at a time | 38, in one slice of part 5 (parts 1, 2 and 5 were run) |

With the files Fallow left out, 240 at a time (run 51733870176, on `998db54e15`), no part made one. The eight jobs took
132 to 245 seconds. Seven parts listed the pairs of the night at the same commit, id for id. Part 3 differed only by pairs
in `SimilarCode.task.ts`, the file the change edits.

**Main's job had no room for more work.** On 60 pushes it took over 260 seconds four times (263, 271, 301 and 3,033). So
its scan of the last five merges, 27 seconds at the least, made way for one run on the last 48 files. That run stays under
the comparison limit, so it makes a vector for each of the 10,000 functions it reads, and it says how many files it left.
The others ask about 160 files at a time, since the densest 240 hold 1,311 functions.

In that last shape no part made a vector again, and the eight jobs took 128 to 207 seconds (run 51737356128). Main's job
took 76 to 93 seconds in five runs from full vectors (run 51740235189). The first run, which has to make about 1,540, took
816. A push that changes many functions still waits for their vectors, as those of 263 to 301 seconds did.

**One pair had no verdict** in the first night (part 3): a test's polling helper beside the limit on an organization write.
A pair neither of whose functions a pull request changes is found only here. Its verdict came with pull request #2384.

## Three checkouts that stood still

| Job | Silent for | In |
| --- | --- | --- |
| The walks, whose own work took 105 seconds | 301 seconds, then it went on | the fetch |
| Mutation group catalog-17 | 355 seconds, until the job's limit | the fetch |
| "Check, test and build (drivers but github-actions)", run 51733665870 | 471 seconds, then it went on | the files, after the fetch |

They came within half an hour. Of the 2,759 checkouts in the 90 runs of `ci.yml` read before, none took over a minute.
git now drops a connection that sends nothing for 30 seconds. `actions/checkout` then fetches again, twice at most, but it
does not try again for the files that `filter: blob:none` leaves for later. The five jobs with that filter therefore check
out a second time when the first fails. The cut was seen against a silent server on one machine, not yet in a stalled job.

## The relevance report

The four steps took under 200 seconds each and ended by themselves, and the night said `UNFINISHED`, as it should:

| Step | Runs read | Runs left | Calls |
| --- | --- | --- | --- |
| 1 (it also lists the window) | 4 | 562 | 275 |
| 2 | 31 | 531 | 465 |
| 3 | 32 | 499 | 580 |
| 4 | 25 | 474 | 422 |

That is about 120 runs in a night whose listing is kept. The week before had 893 runs of `ci.yml`, 128 a day and 282 on
the busiest, so the rest would hardly have shrunk. Downloads now run eight at once instead of four.

## Pairs the night does not compare

A run reads the files it is asked about and then the first in path order, so two of the last 820 files are compared only
when the same run is asked about both. That holds for 14,152 of their 335,790 pairs of files, 4 in 100. Most of those
files are the repository's own CLI. It has been so since the repository grew past 10,000 functions, and nothing here
changes it. It showed when three new files moved the pieces: 22 pairs came or went whose files nobody had touched.

## Not measured yet

- The scan's eight parts in a night on main, with the vectors main then saves.
- How many runs a step of the relevance report reads with eight downloads at once.
