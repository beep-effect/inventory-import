---
type: History
title: "The relevance report in short steps"
description: "How the nightly relevance report is read in four steps under 180 seconds each, how a night that did not finish it shows without blocking merges, what a night can read, and how one artifact a run would cut the calls."
---

# The relevance report in short steps

Built from the decision
[The relevance report is read in short steps](../../../explorations/ci-sharding/decisions/2026-12-24-the-relevance-report-is-read-in-short-steps.md).
Nothing here has run on GitHub yet: the times are estimates until a night has run it.

## What changed

- **A limit on the whole time.** `ci relevance-weekly --within 180` replaces `--budget 800`. The limit covers the
  listing, the jobs, the kept turbo times and the report's own computation. Reads start in the first 85% of the time, so
  those running can end; any still running at the end are stopped. Each run is kept as its read ends, as before. A step
  may use half of the GitHub calls that remain when it starts.
- **One listing a night.** The first step lists the window and keeps it in
  `~/.cache/beep/ci-relevance/<owner>/<name>/night.json`, with the workflow run and the window it was asked for. Another
  run or window does not read it. The window's end is the first step's, so every step reports on the same seven days.
- **Counted before it is listed.** A window GitHub counts at 1,000 runs or more is cut in halves by counting calls, one
  each. Before, ten pages were read and thrown away each time a window was too large. Every census gains this.
- **A version on the kept facts.** Each file of kept turbo times names the version of the computation that made it
  (`runTimesVersion`). Files written before this count as version 1 and are still used.
- **Four steps.** The matrix `step: [1, 2, 3, 4]` of the job `relevance` in `fleet-ci.yml` is the only place that says
  how many there are.

## Why the order of the steps does not matter

GitHub does not promise the order of a matrix. With `max-parallel: 1` only one step runs at a time, and each does the
same thing: restore the newest cache of this run, read what is left, save. Whichever runs first lists the window. Four
jobs joined by `needs` would say the same with the job written out four times.

## How an unfinished night shows

The merge gate reads every job of the night on main and refuses merges on a failed one. A job past its time limit is
cancelled, and the gate then passes the whole night over. So the report cannot use a red job:

- Every step of the reading jobs may fail (`continue-on-error`) and has its own limit; the limits add up to 17 minutes
  and the job's is 20.
- `Weekly CI relevance` runs only when a step said it printed the report. Otherwise it is skipped, which shows grey.
- `Weekly CI relevance is UNFINISHED` runs only on the other nights, and puts an error and a line in the run's summary.
  The job itself passes.

A step that is killed sets no output, since GitHub does not set an empty one, so a report an earlier step printed still
counts.

A restore of the cache that fails or runs out of its two minutes ends that step's work: it reads and saves nothing, and
the next step starts from the last good cache. Otherwise a nearly empty cache would be the newest, and every later step
and night would start from it. The cache action hides a failed download: it logs the error, says no cache was found and succeeds.
So a step whose restore brought nothing looks for the cache again without downloading it, and works from an empty folder
only when that finds none. A cache service that answers neither time still looks like a first night.

## What a night can read

An estimate, from the merges on main and two earlier measurements. Main merged 241 pull requests in the seven days from
17 to 24 December. A first read costs about 30 calls for each ([the first report](../../check-relevance/history/2026-12-09-step-0-report.md):
53 pull requests, 1,629 calls). Four downloads at once made about 1.5 calls a second
([the rehearsal](../../check-relevance/history/2026-12-15-step-5-weekly-report.md)). Four steps with about 150 seconds
of reading each then make about 900 calls, a little under what an average day adds (about 1,000). A cold start takes several nights, and a
night after a busy day may not finish. The first nights will show whether four is enough.

## One artifact a run, not built

Each job that keeps turbo's times uploads its own artifact, so reading one run costs a call to list them and one for
each. One artifact holding them all would cost two calls a run.

No new job is needed. The two required-name jobs, `check` and `proofs`, already wait for the jobs that upload. Each could
run `actions/upload-artifact/merge` over the `turbo-runs-*` of the jobs it waits for as its last step (not tried, nor
checked at the version the workflow pins), giving two merged artifacts a run and three calls. Getting to one artifact and two calls would need one of them to wait for the other, which would delay a required
name.

It would cost:

- a download and an upload in both required jobs on every CI run, a few seconds each (not measured), on the path a pull
  request waits for;
- a step that may fail without failing its job, and a reader that falls back to the separate artifacts for runs without
  the merged one, and for a run whose required job was skipped or cancelled;
- nothing saved on runs made before it lands, so the reader needs both ways for at least 14 days.
