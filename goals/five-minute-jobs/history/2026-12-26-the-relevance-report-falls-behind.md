---
type: History
title: "The relevance report falls behind"
description: "Why the nightly relevance report was unfinished on its first two scheduled nights and further from done on the second, what made a read slow, and what a night can read after the mend."
---

# The relevance report falls behind

[The report in short steps](2026-12-25-the-relevance-report-in-short-steps.md) left one question to the first nights:
whether four steps are enough. They were not. Every step ended in time, and the report was not printed on either night.

| Scheduled night | Run | Kept times read | Runs left at the end |
| --- | --- | ---: | ---: |
| 25 December | 51772080330 | 126 | 271 |
| 26 December | 51932562763 | 58 | 414 |

Between the two nights the runs left grew by about 200, and the second night read 58. At that rate no report would ever
be printed.

## What made a read slow

One run keeps the times of 28 jobs: 74 MB of JSON, of which the root laws' file is 38 MB. The files name about 440,000
inputs. The report resolved each of those paths from the root, to keep the few that the pull request changed. On a
workstation, for run 51968066726:

| Part of one read | Before | After |
| --- | ---: | ---: |
| Reading and decoding the files | 0.57 s | 0.56 s |
| Finding the changed paths | 1.30 s | 0.19 s |

That work holds the process, so eight downloads at once did not help. The download itself took 13 seconds, or under two
seconds a run with eight at once.

Now a path is resolved only when its file name is that of a changed file. For the 28 files of that run and four real
lists of changed paths (184, 156, 138 and 16), the facts are the same as before in all 112 cases, with 18,487 paths
kept. So the facts already kept stay good, and `runTimesVersion` does not change.

## What a night can read now

Not measured on a hosted runner yet. The next limit is GitHub's: a run costs about 17 calls, and four steps, each
taking at most half of the calls that remain, may make about 4,700 of the 5,000 an hour. That is about 275 runs a night,
against about 200 added on a busy day. So the report should catch up over several nights, and not by Monday 28 December.

If the nights show that this is too little, the merged artifact described in
[the report in short steps](2026-12-25-the-relevance-report-in-short-steps.md#one-artifact-a-run-not-built) is the next
step. It changes `fleet-ci.yml`, so it waits until the measured week ends.
