---
type: History
title: "Step 6, the after reading"
description: "29 late refusals of two hours on December 29 against 40 seconds and 3 minutes, 109 calls of one hook version against 5 seconds and 1 GiB, the type server against 2 GiB, and how one-sided the sample is."
---

# Step 6, the after reading

**The number is met.** The median is 1.0 second over every late refusal, against 40 seconds. The 90th percentile is
1.4 seconds over those that can answer before a push, against 3 minutes. The sample is small and one-sided:
24 of its 29 refusals are type errors, and every edit in it came from Claude Code on DankStation.

## The window

```sh
bun run beep check pressure --since 2026-12-29T13:17:22Z --until 2026-12-29T15:16:00Z
```

- **The start** is the merge of [#2529](https://github.com/beep-effect/inventory-import/pull/2529), the last change to
  which late checks answer at the edit. It was chosen by that rule and not by the result. The orchestrator had already read
  the same start once, at 15:14Z, and had seen that it met the number.
- **The end** was fixed before this reading was taken. The reading at 15:17Z and a second one at 15:19Z gave the same
  numbers, with every CI run of the window that had ended read.
- The shared checkout got #2529 at 13:24:22Z, seven minutes after the merge. Two refusals fall in between, both from the
  session that wrote this page.

## The time from the write to the refusal

| | `every` late refusal | `answerable` before a push |
| --- | ---: | ---: |
| Refusals | 29 | 26 |
| With a known write time, all at the edit | 25 | 25 |
| Read only in CI | 4 | 1 |
| Median | **1,028 ms** | 1,004 ms |
| 90th percentile | over 3 minutes (rank 27) | **1,368 ms** (rank 24) |
| Limit | 40 s at the median | 3 min at the 90th percentile |

The goal is judged on the two numbers in bold. Benjamin decided on December 29 that
[the 3 minutes cover only what can answer early](../../../explorations/check-selection/decisions/2026-12-29-the-three-minutes-cover-only-what-can-answer-early.md),
and that the median is still taken over every late check. The Fallow reviews
[stay out of the 3 minutes](../../../explorations/check-selection/decisions/2026-12-29-the-fallow-reviews-stay-out-of-the-three-minutes.md).
A refusal without a known write time counts as over the limit.

The four read only in CI are two Fallow audits, a sample of the other models' mutants, and one build and check of the app.
The last one could have answered before a push, so it counts as too late.

## What the sample does not carry

- **One kind of mistake.** 24 of the 29 are type errors. One is the `literal-aliases` law. No other late law refused
  anything in the window, `tags` included.
- **Four are from the session that wrote this page.** Three were deliberate errors, written to test the type
  server. Without all four, 21 refusals have a known write time. The median is then 1,037 ms over every late refusal, and the
  90th percentile is 1,229 ms over those that can answer early. Both limits hold.
- **A small margin.** One more refusal first read in CI, of a check that can answer early, would leave the 90th percentile
  met. Two more would miss it.
- **CI answers later than the edit.** A mistake written near the end of the window may still be refused in CI after it, so
  the share read only in CI can be too low.
- **Repeats count.** A file refused twice in a row counts twice.

A longer sample points the same way with as little room. From December 25 to 29, before the last of these changes,
617 of 683 refusals that can answer early (90.3%) had a known write time, with nine in ten read within about 7 seconds.

## The edit call

The newest version of the hook with at least 20 calls in the window is `e61886f27acd`.

| Hook version | Calls | Time p95 | Memory p95 | Highest peak |
| --- | ---: | ---: | ---: | ---: |
| `e61886f27acd` | 109 | 1,368 ms | 242 MiB | 336 MiB |
| Limit | at least 20 | 5,000 ms | 1,024 MiB | |

`9c933fb2e931` replaced it at 15:11:47Z and had 6 calls when the window closed, too few to judge (p95 1,389 ms and
162 MiB).

## The type server

Its ceiling is 2 GiB, set as `MemoryMax` on the service. The table lists every server process since 12:36:21Z, the first
one with the code that [replaces the compiler](2026-12-29-the-checker-replaces-its-compiler.md) on the service for good.
The peaks are systemd's.

| Started (UTC) | Ran for | Memory peak | Ended by |
| --- | --- | ---: | --- |
| 12:36:21 | 42 min | 1.7 GiB | a deliberate kill, to test the restart |
| 13:18:12 | 59 min | 1.3 GiB | the refresh |
| 14:19:05 | 2 min | 581 MiB | the refresh |
| 14:20:42 | 52 min | 945 MiB | the provoked restart |
| 15:12:14 | still running at 15:19:28 | 888 MiB | |

None was stopped at the limit. None ran longer than an hour, while the old code took 6 to 9 hours to fill the limit. The
evidence for long use is the [trial of 731 questions](2026-12-29-the-checker-replaces-its-compiler.md#the-trial-on-the-service),
which replaced the compiler twice and peaked at 1.80 GiB.
