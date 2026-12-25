---
type: History
title: "The night's similar-code scan in eight parts"
description: "How the one similar-code scan of the whole repository a night is dealt to eight runners, which vectors a part starts from, and what the change has not shown yet."
---

# The night's similar-code scan in eight parts

Main was scanned twice a night, by `ci.yml` and by Fallow's own nightly. On 2026-12-23 both read the same commit and
listed the same candidates. Fallow's copy is gone. The scan in `ci.yml` is a job of its own, `similar-code-night`, with
one runner for each of eight parts. The job of pull requests and merge groups keeps its name and its steps for them, and
no longer starts at night.

- **The parts.** `ci similar-code-full --part <n>` cuts the same list of source files into the same slices of 48 as the
  whole scan and takes every eighth one. On the commit this was written on, 7,515 files make 157 slices, and the parts
  hold 20, 20, 20, 20, 20, 19, 19 and 19 of them, each slice once.
- **One review for each discovery.** The review that requires a verdict lists every candidate when it passes. It was
  asked second, after one without the requirement. It is now asked first, and the other only when it refuses, to name
  the open pairs. A refusal that leaves no pair open still fails.
- **A red part.** The job `night` waits for the parts and counts them in `NIGHT_RESULTS` in the place of the job they
  replace, so a green night still needs nine results. The merge gate reads the run's red jobs by name, so one red part
  stops merges.

## Which vectors a part starts from

Fallow keeps its vectors in one file, so a runner can restore one copy and never join two. Two copies were possible.

- **The part's own, from last night.** It lacks every function merged since. Between two nights, 1,575 TypeScript files
  changed on main (2026-12-23 to 2026-12-24).
- **Main's newest.** It lacks only functions past Fallow's limit of 10,000 a run, about 800 of the whole repository on
  2026-12-24, so about 100 for a part.

A part restores main's newest. It saves under a key of its own that begins as main's keys do, so main's next push takes
the newest part's vectors in and saves them on. The last scheduled night found all 10,000 vectors in each of its 214
discoveries, because Fallow's copy handed its own on in the same way.

## The first hosted run

[51694437502](https://github.com/beep-effect/inventory-import/actions/runs/51694437502), on 25 December, ran the eight
parts and one undivided scan of the same commit.

- **Nothing is lost.** Both listed the same 4,355 candidates, and the same nine without a verdict.
- **Three parts took over 300 seconds**: 412, 340 and 301. The others took 240 to 288, and the undivided scan 1,609.
- **The time went on vectors main did not have yet.** No full scan of main had run since Fallow 4 landed. In part 8 one
  slice took 172 seconds, and each half of it, with the vectors made, about 4. Each part also spent about 25 seconds on
  the functions its branch had changed.

The scheduled night of 25 December still runs Fallow's own full scan on main and saves every vector where main's next
push and the parts find them. The parts are to be timed again after it. A new major version of Fallow starts from
nothing again, and its first nights will be slow in the same way.

## What was predicted before it

| Job | Seconds | From |
| --- | --- | --- |
| A part, median night | 227 | the measured scans and reviews of ten nights, divided and with one review each, and 50 of setup |
| The slowest part, 2026-12-24 | 256 | the same, for that night's slices |
| The slowest part of the slowest night | 270 | the same |

A part that has to embed 100 functions takes about 36 seconds more, at the 60 minutes #2354 reports for 10,000. The first
nights on Fallow 4 can meet that on every part, which puts the slowest part near or over 300. The scan
stops at eight minutes and fails its part, with its vectors saved, so the night after it starts from them. A limit on the
job alone would cancel the night instead, and the merge gate passes a cancelled night over.
