---
type: History
title: December 16 to 23 CI readings before the fresh week
description: Both targets were missed across eight UTC dates and on the three days matched to the baseline. December 16 accounts for 128 of the 130 matched pull requests.
---

# December 16 to 23 CI readings

**Both targets were missed.** Across all eight dates, 17.0% of billed minutes were irrelevant and the median
documents-only change cost 35 billed minutes. The limits are 10% and 5 minutes. The three matched days missed
both limits too. The goal's “after” week still needs seven fresh, undisturbed days with both the CI cache fix
and this change on main.

## Days matched to the baseline

Each date is two weeks after the corresponding [baseline day](2026-12-15-step-0-before-baseline.md).
December 16 accounts for **128 of the 130 pull requests** and all 28 documents-only changes in the matched
days. December 23 had no merges. The combined reading mostly describes one day.

| December 2026 (UTC) | Merged (docs) | PR min | Queue min | Push min | Billed min | Cancelled | Planning | Whole tree | Irrelevant min | Share | Docs median / p90 (min) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2, 6, 9 (baseline) | 205 (62) | 29,576 | 18,079 | 6,956 | 54,611 | 9,336 | 398 | 2,560.9 | 23,450.4 | 42.9% | 152 / 234 |
| 16 | 128 (28) | 47,604 | 13,731 | 4,937 | 66,272 | 31,424 | 1,457 | 1,857.6 | 9,621.6 | 14.5% | 30 / 108 |
| 20 | 2 (0) | 1,275 | 274 | 139 | 1,688 | 1,029 | 37 | 45.5 | 129.7 | 7.7% | — |
| 23 | 0 (0) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | — | — |
| 16, 20, 23 | 130 (28) | 48,879 | 14,005 | 5,076 | 67,960 | 32,453 | 1,494 | 1,903.1 | 9,751.3 | 14.35% | 30 / 108 |
| 16–23 (all dates) | 328 (88) | 106,320 | 35,924 | 12,102 | 154,346 | 62,254 | 3,586 | 5,109.4 | 26,171.1 | 17.0% | 35 / 104 |

Cancelled and planning minutes are included in billed minutes. Whole-tree work counts as reached.
The combined share divides total irrelevant minutes by total billed minutes. The median and p90 use nearest
ranks across individual documents-only pull requests. A dash means there was no denominator or no sample.

## Where the 26,171.1 irrelevant minutes went

| Cause across all eight dates | Minutes |
| --- | ---: |
| No cache result | 12,308.0 |
| Forced run | 10,856.5 |
| Task inputs wider than the change | 1,910.6 |
| Job the change did not reach | 1,096.0 |

All 328 pull requests had at least one unmapped job name. For 183, some reached jobs lacked retained times.
The separate task reading covered 359 judged runs and found 380.9 of 1,393 task minutes unreached (27.3%).
With 283 runs missing Turbo summaries, this is a lower bound. The billed-minute target applies to the table above.

## Method and timing

On December 24, revision `5003bfbffa` ran the report with its default lookback and a shared persistent cache.

```sh
bun run beep ci relevance --since 2026-12-16T00:00:00Z --until 2026-12-24T00:00:00Z --budget 1500
```

The end is exclusive. Three more runs used the same options from midnight to the next midnight UTC on
December 16, 20 and 23 separately. Interrupted reads resumed from cache. The finished interval used 1,714
job reads and 881 run-time records.

[PR #2329](https://github.com/beep-effect/inventory-import/pull/2329) landed the saved-caller narrowing on
December 24 at 09:54 UTC, after the interval closed. Pull requests skip those tests only when the plan can rule
out an effect on the app and its dependencies. The merge queue always runs both suites. No check moves to
another stage in this change. The domain selector now ignores a lint-only root setting unless a case explicitly
reads it. A fresh [lint-only run](2026-12-21-lint-settings-run.md) still needs to show that neither caller suite
runs and no domain is selected. The queue must still check every domain.
