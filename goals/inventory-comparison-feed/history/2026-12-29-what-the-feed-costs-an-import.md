---
type: History
title: "What the feed costs an import"
description: "Import time, rows written to D1, outbox size and the time of a first sync, before the change log's triggers and after the whole feed."
---

# What the feed costs an import

Before is `536f4d85af`, the last commit of `main` before the change log's triggers. After is `e757994ccb`, the revision of the
[20 runs of the earlier drills](2026-12-29-twenty-runs-of-the-feed-journey.md#the-20-runs-of-the-earlier-drills).

| Measure | Before | After |
| --- | ---: | ---: |
| Import of the sample, from Confirm to its result | median 32.8 s, 23.7 to 54.9 | median 26.8 s, 24.2 to 31.5 |
| Rows written to D1 for one item created | 8 | 12 |
| Rows written to D1 for one item edited | 5 | 9 |
| Rows written to D1 for one item removed | 5 | 9 |
| Outbox entries after a relay pass | no outbox | 0 |
| First sync, on screen | no feed | median 5.7 s, 0.7 to 6.8 |

## Import time

Six imports of the messy sample on each revision, through `bun run beep app journey import-sample --repeatable` on a local
app. The time runs from the picture before Confirm to the picture of the result. Each import stored 155 items and its
counts add up to the 200 rows. The revisions took turns, three imports at a time, so that other work on the machine
weighed on both.

| Turn | Revision | Started (UTC) | Imports | Load before each |
| ---: | --- | --- | --- | --- |
| 1 | before | 05:20:04 | 54.9, 31.9 and 38.9 s | 34, 36, 37 |
| 2 | after | 05:23:28 | 30.3, 27.6 and 31.5 s | 41, 43, 37 |
| 3 | before | 05:26:22 | 24.8, 33.8 and 23.7 s | 29, 24, 23 |
| 4 | after | 05:28:50 | 24.8, 25.9 and 24.2 s | 21, 16, 24 |

These numbers show no slowdown. They do not show that the import became faster, because imports on one revision differ by
more than the two medians do. The machine's load matters more than the revision: four earlier imports on
`e757994ccb` at a load of 51 to 82 took 47.8 to 58.1 s. The database was empty at the first import on the revision
before, and held earlier imports on the one after.

## Rows written

They come from [the measurement of step 3](2026-12-29-what-the-change-log-costs.md), which wrote 2,000 items with and
without the triggers. They were not measured again.

## Outbox

Every run of [the journey](2026-12-29-twenty-runs-of-the-feed-journey.md) counted the entries in the local D1: 1 after an
import of one item, 0 after its relay pass and 0 at the end. A pass prunes in parts of at most 500
entries and goes on until a part is short, so one pass also empties the outbox of a larger import. The journey did not try one.

## First sync

The journey takes the time from choosing the file to the first verified comparison on screen. The copy held one item.

Over the 20 runs of the earlier drills it took 720 to 6,798 ms, with a median of 5,718 ms. Eight runs took 1.7 s or less and
twelve took 4.7 s or more. Over [the 20 runs that count](2026-12-29-twenty-runs-of-the-feed-journey.md#the-20-runs) it took 645 to
7,781 ms. Eleven took 1.1 s or less and nine took 6.2 s or more, so their median of 1,018 ms says little.

The two groups come from the page, not from the feed. In three diagnostic runs at `1cebe67cf2` every read answered 200, and the
browser read the source's position 0.3 to 0.5 s after its first request. When that was before the file was chosen, the
comparison came in 602 ms. When it was about 0.27 s after, the page had already asked once and showed the result at a later
question, after 7,799 and 6,782 ms. It asks every ten seconds
([`Comparing.data.ts`](../../../apps/inventory/src/web/Offline/Comparing.data.ts)).

## Not measured

- A hosted D1, and a first sync of a large inventory.
- A quiet machine. Other agents were working on it.
