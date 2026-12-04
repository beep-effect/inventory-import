---
type: History
title: "Step 1: the recorder"
description: What a check's record holds and where it is kept, how its CPU and memory are measured and what each number leaves out, what the sampler costs, the first real record, what was not run yet, and that CI records too.
date: 2026-12-04
---

# Step 1, the recorder

Before this step nothing kept what a check cost: no wall time, no CPU time, no peak memory. Now every
`bun run check`, `check:changed`, `check run`, `check laws`, `check packages`, `check types`, `check proofs`,
`ci preflight` and pre-push hook (the push, and each of its steps as a run inside it) leaves a record, and
`bun run beep check history` prints the records.

## What a record holds and where it is

A run appends two lines to `~/.cache/beep/check-records/<host>.ndjson` (`XDG_CACHE_HOME` in place of `~/.cache` when it
is set): a `Started` line when it starts and an `Ended` line when it ends, an interrupted run included. Each line is
one write to a file opened for appending, so two runs that end at once never mix their lines. Past 8 MiB the file is
moved to an archive beside it, and three archives are kept.

The `Started` line holds the run's id, the recording process's pid and its start time (field 22 of its stat), the
host, whether it ran on CI, a label (`BEEP_CHECK_LABEL`), what ran and the words it was given, the worktree and
commit, how many other check runs the host's budget counted beside it (the budget counts run files under `$HOME`, and
a hook step's checks run with the clone's own HOME, so a push's checks are not among them; history's Overlap column
counts them), and the host's load at the start. The `Ended`
line holds how the run ended (passed, failed with its exit code, stopped or interrupted), its CPU, its memory, the
host at its worst (the least memory available at a sample), the most other check runs at a sample, and for each turbo
run it made the tasks asked for, the widths and where each came from, and the task and replay counts. The run prints one line at its end:
`Recorded <id>: <wall>, <CPU> of CPU, the most memory at one of <s> samples <private> private (<resident> resident) in
<n> processes; the host had <available> available at least.` A run that ended before a sample fell while it ran says
instead that its memory was seen only at its start and end: the first sample falls before its children start and the
last after they end, so a run under 2 s showed only the CLI (a reviewer's `check types` of 2 s recorded 109.8 MiB
resident in 1 process, where `/usr/bin/time` measured a 306 MiB process in the same run).

A run is shown as going only while a process with its pid and that same start time lives, so a reused pid is not
taken for a live run. Recording never changes a check: a record that cannot be written is one sentence on standard
error, and the check's value, exit code and output are as before. `BEEP_CHECK_RECORD=0` turns recording off. A hook
step's own check never records itself: the hook passes it the recording that measures it, or `BEEP_CHECK_RECORD=0`
when the push is not recorded.

## How CPU and memory are measured

CPU comes from the recording process's own counters, `utime + stime + cutime + cstime`, read when the run starts and
when it ends. The kernel adds a child's CPU to its parent's when the parent reaps it, so the number is the exact total
of the process and every descendant reaped by the end, short-lived ones included. It does not count a descendant whose
parent exited without waiting for it: that process is reaped by pid 1 or the `systemd --user` subreaper, and its CPU
goes there. It counts the sampler's own CPU, since the sampler runs in the recording process. It assumes 100 clock
ticks a second, which is what this host and every x86-64 and arm64 kernel use.

Memory comes from sampling `/proc` every 2 seconds. At each sample the tree is found by parent, and each member's
memory is read. `peakAnon` is the most, at one sample, of `RssAnon` summed over the tree: the private memory, and the
number to use. `peakResident` is the most of `VmRSS` summed: an upper bound, since a shared file page counts once per
process that maps it. `largestProcess` is the largest `VmHWM` of one process seen at a sample, the recording process
included, and that is its peak since it began, not since the run began. A descendant reparented out of the tree is
kept by its pid and start time while it lives, and counted in `leftRunning` if it is still alive at the end. A process
that lives and ends between two samples is missed, and so is a peak that rises and falls between two samples: the
memory figures are the most seen at a sample, at most the tree's true peak, never above it.

## What the sampler costs

Each sample reads every process's stat file on the host to find the tree, so its cost follows the host's process
count, not the check's.

- In a test process with one window open for 60 seconds, on a host with about 1,400 processes, it used 5,743 ms of
  CPU over 31 samples: about 185 ms a sample, 9.6% of one core. With no window open the process used 53 ms in 20
  seconds.
- In the CLI itself, during `check run -- sh -c 'sleep 63'` on about 1,220 processes, the process used 1,310 ms of CPU
  in 60 seconds while recording and 60 ms with `BEEP_CHECK_RECORD=0`: about 1.25 seconds of CPU a minute, 2.2% of one
  core.
- A reviewer timed ten scans of the process table on 1,232 processes: 49 ms of CPU and 37 ms of wall time a scan.
- Memory, as a reviewer measured it with `/usr/bin/time`: over a 40-second `check run -- bash -c 'sleep 40'` the CLI's
  maximum resident size was 101,320 KiB recording and 69,984 KiB with `BEEP_CHECK_RECORD=0`, and a `check run -- true`
  reached 133,912 KiB recording and 71,664 KiB without. A recorded process holds about 30 MiB more, and about 60 MiB
  more at the peak of a short run.

A `check:changed` spends about 1,600 seconds of CPU, so the sampler adds under 5 seconds to it. That cost is inside
the run's own CPU number, and each check running at once pays it again.

## The first real record

The first recorded run was a `bun run check:changed -- --concurrency=4` in this lane's worktree at commit `2d7b01e5`.
It printed `Recorded mx8xmf5y-mbs6hz: 3m 39s, 1,674 s of CPU, at most 6.6 GiB private (7 GiB resident) in 22
processes; the host had 81.5 GiB available at least.` (the line's wording then; "at most" is now "the most memory at
one of <s> samples", since a sample can miss a peak). A later `check:changed` of 474 tasks recorded 3m 35s, 1,631 s of
CPU and 9.1 GiB private (9.5 GiB resident) in 21 processes at its heaviest sample. `/usr/bin/time` around the same run gave
1,491.96 s user and 139.63 s system, 1,631.6 s in all, and a maximum resident size of 5,521,652 KiB, where the record's
largest process (tsrs) was 5,252,404 KiB, 5% lower.

## What was not run

- The baseline. Benjamin decided ten runs each of a warm `bun run check` and a one-file `check:changed`, and three of
  each push case, in quiet hours with other sessions' checks held. `bun run beep check baseline` is built and tested
  on fixtures; none of its runs has been made.
- A real push through the hook, recorded as a push with its steps. It is tested only on a fixture tree.
- Two checks at once, and the `beside` and overlap counts they would show.
- A double fork during a real recorded run: the tracking of a reparented descendant is tested only on a fixture
  `/proc`.

## CI records too

Benjamin decided on 2026-12-04, in dialog: "A check on CI records too, one line a job". A check on GitHub's runner
records as one on the workstation does, into the runner's cache home, and its job log ends with the one `Recorded`
line. The file goes with the runner when the job ends, so the line in the log is what stays. No workflow file changed.
