---
type: History
title: The early view request, timed on the built app
description: On December 29 I timed the first Review row for web-14 with and without the early request for the import's view. It made no clear difference at 100 ms of added delay and saved about 97 ms at 300 ms, so the line is back.
---

# The early view request, timed on the built app

An import's page needs the import's view and its staged table before it can draw a row. Until December 21
`Preload.browser.ts` asked for both before the app's code had loaded.
[7621887fef](https://github.com/beep-effect/inventory-import/commit/7621887fef) removed the view's request without
timing it. The page still reads that address, and the item says the first screen may not get slower without Benjamin
having said so. On December 29 I timed both versions.

## How it was measured

- I built the app twice from [6dfbe98f16](https://github.com/beep-effect/inventory-import/commit/6dfbe98f16). A is
  `main`. B is `main` with the view's early request. One local preview server served both, and only the page's HTML
  differed between loads.
- Both opened the same import at Review: the sample file, 200 rows, loaded through the app. The browser was headless
  Chromium with a warm cache.
- The number is the time from the start of the page load to the first row drawn.
- Loads ran in blocks of four, A B B A, so a slow minute falls on both. The difference is B minus A per block, with a
  95% interval from resampling the blocks.
- The delay was added in the browser to HTTP requests. It probably did not slow the sockets.

## What it showed

| Added delay | Loads of each | A, median and p95 (ms) | B, median and p95 (ms) | B minus A, mean (ms) | Blocks where B was faster |
| --- | --- | --- | --- | --- | --- |
| none | 24 | 985, 1116 | 996, 1086 | +46 (−32 to 166) | 6 of 12 |
| 100 ms, first set | 24 | 1136, 1240 | 1100, 1179 | −41 (−57 to −25) | 11 of 12 |
| 100 ms, second set | 60 | 1187, 1376 | 1154, 1346 | −18 (−42 to 5) | 19 of 30 |
| 100 ms, third set | 40 | 1077, 1396 | 1066, 1224 | +2 (−34 to 48) | 12 of 20 |
| 300 ms | 40 | 1582, 1704 | 1497, 1620 | −97 (−160 to −53) | 19 of 20 |

The 100 ms sets pooled afterwards give −16 ms (−33 to 3) over 62 blocks. Other work ran on the computer at the start
of the second set.

Neither version asked for more than the other. Each sent one view request and one table request, counted until five
seconds after the first row in three loads of each.

## Why the line is back

Before the third set I wrote down a rule: keep the line if the whole interval at 100 ms lies below zero. **It did
not.** At 100 ms the line shows no reliable gain, and without added delay it shows none.

I kept it on the 300 ms result, which was measured in the same run and which my rule did not cover. There the first
row came about 97 ms sooner in 19 of 20 blocks, because the view's answer arrived before the page's code needed it.
The line adds no request, and leaving it out makes a slow connection slower. That is a judgement made after seeing
the numbers. Someone who holds to the 100 ms rule would leave the line out.

## Seen on screen

I opened B in the T3 preview browser, signed in as Dana Whitfield, a seeded member, and reloaded the import's
address. Review came back with "items_messy.csv", 200 rows read, Needs a decision 24, Cannot import 21, Ready 155 and
All 200. The view and the table were both asked for about 90 ms into the load. The view was read once more at about
900 ms. The page reads it again whenever its window gains focus, which is the likely reason. I did not trace it, and
I did not look at A in that browser.

## Not covered

One computer, one import of 200 rows and simulated delay. No hosted copy, phone or real slow network was measured.
