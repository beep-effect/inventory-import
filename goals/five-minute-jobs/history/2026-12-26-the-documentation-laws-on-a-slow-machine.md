---
type: History
title: "The documentation laws on a slow machine"
description: "Why the documentation laws' job passed 300 seconds on the first day of the measured week, and two changes that take about 9% off its pass without changing a finding."
---

# The documentation laws on a slow machine

The measured week began at 15:46 UTC on 26 December. By 23:00 the job "The documentation laws" had answered 21 times.
One merge group took 313 seconds and one pull request 300. Both drew a slow machine: the pass alone took 264 and 234.
A push took 485, of which GitHub's own setup was 186 (73 to check out, 113 to install Node); such a stall came in 2 of
595 jobs.

The runs before noon had a median of 239 seconds and the runs after 16:20 one of 245. The pass had also become slower
by some seconds when it began to let parsed files go between groups, which cut its memory.

## What changed

**An installed package's declarations are parsed once, without their comments.** 41,874 files were parsed, 29,307 of
them installed declarations, for 12,874 different files. Two projects that read one such file in the same mode now
share it, and its comments are skipped. They are read, by a second parse, when a dual takes its signatures from an
installed package. No file here does that today; a test does.

**What a property binds is asked only for a member that is read.** The pass asked the compiler what each object
holding a dual was written for. That took 32 seconds, mostly for a few files asked again in several programs, and now
takes 8.
[An earlier try](2026-12-25-what-the-documentation-pass-spends.md#what-did-not-help) gained 2% at most. This one gains
about 7 seconds of 217.

## What it saves

One workstation, four processors, old and new in turn:

| Pair | Before | After | Memory before | Memory after |
| --- | ---: | ---: | ---: | ---: |
| 1 | 230.3 s | 210.5 s | 10.5 GB | 9.9 GB |
| 2 | 215.7 s | 209.1 s | 10.6 GB | 9.7 GB |
| 3 | 229.2 s | 197.2 s | 10.6 GB | 8.9 GB |
| Mean | 225.0 s | 205.6 s | 10.6 GB | 9.5 GB |

If a hosted runner gains the same 9%, the merge group of 313 seconds would have taken about 290, and the pull request of
300 about 280. Not measured on a hosted runner.

## Nothing is checked less

The old and the new code read the same workspace twice: as it is, and with mistakes planted in 160 files (a missing, an
unknown and a repeated category, a broken link, a calling form not named). The seven laws printed the same words both
times: no place on the clean workspace, the same 552 lines on the other. The models of 119 packages are the same. The
CLI's own differs because its source did.

## What did not help

- A larger memory for Bun's collector: 220 and 229 seconds against 227 and 221.
- Node in place of Bun: about 5% faster with half the memory, too little to move the CLI's runtime for.
