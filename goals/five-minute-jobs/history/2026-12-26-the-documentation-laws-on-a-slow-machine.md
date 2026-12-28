---
type: History
title: "The documentation laws on a slow machine"
description: "Why the documentation laws' job passed 300 seconds on the first day of the measured week, and the cheaper work that takes about 40% off its pass without changing what a law says."
---

# The documentation laws on a slow machine

The measured week began at 15:46 UTC on 26 December. By 23:00 the job "The documentation laws" had answered 21 times.
One merge group took 313 seconds and one pull request 300. Both drew a slow machine: the pass alone took 264 and 234.
A push took 485, of which GitHub's own setup was 186 (73 to check out, 113 to install Node); such a stall came in 2 of
595 jobs.

The runs before noon had a median of 239 seconds and the runs after 16:20 one of 245. The pass had also become slower
by some seconds when it began to let parsed files go between groups, which cut its memory.

## What the time went to

A trace of the pass named each question it put to the compiler, who asked it and about what. Two kinds took more than
half of its time.

- **46 seconds for 7,160 dotted links**, most of them `{@link Row.Encoded}`. The compiler worked out the whole type of
  the schema to answer, and then answered wrongly: it gave the `Encoded` property that every schema inherits from
  Effect, not the type written beside the schema.
- **70 seconds for the types of about 7,000 constants and classes**, to learn one thing of each: a schema, a function
  or neither. One stack took 7 seconds, one command 4.

## What changed

**A dotted link is looked up in what its owner exports.** About 6,300 links now point at this repository's own
file where they pointed at `effect/dist/Schema.d.ts`. Four links to a namespace's member resolve to that member's
record, where they resolved to its owner's. No other link changed.

**The form of a value is read from the function that makes it.** `Layer.mergeAll(…)` declares that it returns a layer,
whatever it is given. The whole type is worked out only where the declaration leaves the form open. A review found six
ways of writing a value that this read wrongly, none of them in use here; each is now left to the whole type, and a
test holds the two readings against each other.

**An installed package's declarations are parsed once, without their comments.** 41,874 files were parsed, 29,307 of
them installed declarations, for 12,874 different files. Two projects that read one such file in the same mode now
share it. Its comments are read, by a second parse, when a dual takes its signatures from an installed package. No file
here does that today; a test does.

**What a property binds is asked only for a member that is read.** The pass asked the compiler what each object
holding a dual was written for. That took 32 seconds and now takes 8.
[An earlier try](2026-12-25-what-the-documentation-pass-spends.md#what-did-not-help) gained 2% at most. This one gains
about 7 seconds of 217.

## What it saves on one workstation

Four processors, the whole pass with nothing replayed:

| | Before | After |
| --- | --- | --- |
| Time | 230, 216 and 229 s | 136 and 137 s |
| Most memory | 10.5 to 10.6 GB | 6.8 and 7.6 GB |

The two parsing changes alone took it to 211, 209 and 197 seconds.

## What it saves on hosted runners

The same job was run again on both versions between 01:04 and 03:08 UTC on 27 December, every task forced and none
taken from a cache:

| | Main's code | The change, at `b07714657f` |
| --- | ---: | ---: |
| Runs | 10 | 9 |
| Median of the job | 254 s | 174 s |
| Slowest | 293 s | 189 s |
| Median of the laws alone | 181 s | 116 s |
| Median of the setup and the rest | 60 s | 50 s |

The bar to land it was a median of 219 seconds.

## Runs to leave out of the week

The census lists a run by the time it was created and reads each of its attempts, so these reruns count in the week
that began on 26 December. They were made to measure and are not to be read as its answers:

- run 52035413092, attempts 2 to 5, and run 52035854303, attempts 2 to 5: main's code;
- run 52044980998, attempts 2 to 9, and run 52050752012, attempts 2 and 3: the change. The second is of its last
  version, which took 185, 135 and 153 seconds.

That week ends early. The job above passed 300 seconds in it, and a second one, the checks of the app's companions and
github-actions, came to 296 in a merge group with more tests on the way. A new week begins when both are mended and
merged.

## Nothing is checked less

The old and the new code read the same workspace twice: as it is, and with mistakes planted in 160 files (a missing, an
unknown and a repeated category, a broken link, a calling form not named). The seven laws printed the same words both
times: no place on the clean workspace, the same 552 lines on the other. The models of 119 packages are the same but
for the targets of the links above; the CLI's own also differs because its source did. No form, role or signature
changed. The companion law and the documentation site's model give the same counts.

The compiler prints an inferred union in the order it first met its members, and it is now asked in another order. On
the site's pages 9 signatures of 21,073 records list the same members in another order. The laws read a printed
signature only to count its parameters, so an order can neither fail a check nor pass one.

## What did not help

- A larger memory for Bun's collector: 220 and 229 seconds against 227 and 221.
- Node 22 in place of Bun: 235 and 236 seconds against 214 and 213, and 211 with a larger young generation. It took
  7.0 GB where Bun took 10.7. Too little to move the CLI's runtime for.
- Compiling a package's projects only until each of its files is held: about 4 seconds. The hash of its inputs is
  worked out in a second place too, and the two would no longer agree.
