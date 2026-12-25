---
type: History
title: "The pairs the night never compared"
description: "Why the nightly scan for similar functions left most pairs among the last files out, how a second round compares them, what it found, and why the measured window starts after it."
---

# The pairs the night never compared

Fallow reads at most 10,000 functions in one run: the slice it is asked about first, then the rest in path order. The
repository holds more, so each run leaves the last 800 to 900 files out. Two of those files were compared only when one
slice held both. When this was counted, with 820 files left out, that held for 14,152 of their 335,790 pairs, 4 in 100.
The other 96 were never compared by the night. Most of these files are this repository's own CLI. It had been so since
the repository grew past the limit. The commit that adds the second round says 4% were missed, which has it backwards.

A slice among the last files is now compared a second time, with those files alone. A configuration hides the others,
so the run stays under the limit. `ci similar-code-full` writes the result beside the first, as `last-NNN.json`, and
the same review reads both.

## What it found

Eight pairs, each read by hand. Seven are alike in shape and differ in what they answer, and have a verdict that says
so.

The eighth was a real copy: two laws each had a function for the property a destructured name reads. It was going to
wait until 9 January 2027, while the edit hook's trial kept one of the files still. The trial's list of 25 December no
longer names that file, so both laws use one function now.

## What it costs

Three hosted runs of all eight parts, seconds for the whole job:

| Run | Fastest | Slowest |
| --- | ---: | ---: |
| 51745079879 | 136 | 260 |
| 51747354634 | 160 | 278 |
| 51761536765, with the shared function and the shorter checkout | 162 | 237 |

Four discoveries are reviewed at once, where one part had spent 25 of its 260 seconds on them in turn. The slowest of
the 24 jobs left 22 seconds. If a night passes 300, the scan is cut in more parts.

All eight parts of the last run are green: no pair is without a verdict.

## The measured window starts after this

The night's second round alone would not restart the window: a pull request's review runs the same command, and gains
only that a scan cut in halves has them reviewed at once. This change also
[moves two laws](2026-12-25-the-laws-and-the-models-checks-dealt-again.md#two-more-laws-moved), so two law jobs do other
work than before. The window starts when `main`'s push run for this change has ended. The nights are read on their own.
