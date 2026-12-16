---
type: History
title: Supported claims and review words
description: Hosted failures and targeted package results for tests 1 through 8.
---

# Supported claims and review words

After [package creation](2026-12-15-package-and-values.md), the
[hosted package job](https://github.com/beep-effect/inventory-import/actions/runs/49635404659/job/152868843765)
on `341040f297` reported separate failures for tests 1 through 8. The export test found the missing
private path guard. Tests 2 through 7 failed to load values and test 8 failed to load the reason catalog.

[Step 1](https://github.com/beep-effect/inventory-import/pull/1938) adds the contract and domain values.
The contract identifies a step by goal and positive row number. The proposal decoder rejects end dates,
empty evidence and unclaimable states. Its review note stays out of the published version. The three
historical inputs require both times. The catalogs cover the seven facets in the plan.

The fast package runs passed all eight numbered tests and both generated identity tests locally.
Test 6 checks generation and round trips for 31 schemas. The next hosted run checks the implementation
and the corrections to the test code. The launch prose lands separately in
[PR #1943](https://github.com/beep-effect/inventory-import/pull/1943).
