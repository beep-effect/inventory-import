---
type: History
title: "Closing walk on the messy sample"
description: "What the review, Items, take-back and duplicate import showed in Chromium on a fresh local database."
---

# Closing walk on the messy sample

At main `16d187f5`, the local migration applied 16 migrations to a new database. In Chromium, chose **Use items_messy.csv** and left the questions untouched. **Import 155, skip 45** opened **Import 155 items?** The 200 rows comprised 155 Ready, 24 Needs a decision, 21 Cannot import, zero Left out and zero Already there.

Pressed **Import 155 items**. Result showed Imported 155, Not imported 45, Already there 0, All 200. Opened Items and read **155 items**. Returned to Result, pressed **Take back this import**, then **Take back 155 items**. Result read **removed 155 items**. Opened the same sample and confirmed again. Result showed Imported 155, Not imported 45 and All 200. Opened the sample once more with those items still stored. Review read **200 won't be imported: Needs a decision 24, Cannot import 21, Already there 155**. Items still read **155 items**.

The current state cells of the 22 repository census files hold 622 moved and 413 kept. All 413 kept entries have a reason. The 20 kit entries have their [own list](../../package-quality-loop/beep-effect.md). The [lock decision](../decisions/2026-12-03-close-with-e-g-kept.md) keeps families E, F and G for the later round.

The full-tier rehearsal passed all 311 tasks (204 cached) in 12m40s. It started on `16d187f5` and overlapped the local edits and integration of the packet cutover. It establishes the rehearsal result only. The unions law passed, and no tracked `ledgers/unions.json` remains. The SPEC's text search also matches three occurrences of “open” in the census subject column; each of those rows has state “kept”.
