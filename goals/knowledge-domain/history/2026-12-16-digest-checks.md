---
type: History
title: Claim and ruling digests
description: The hosted failures for tests 9 through 14 before digest implementation.
---

# Claim and ruling digests

The [hosted domain job](https://github.com/beep-effect/inventory-import/actions/runs/49714738673/job/153144557282)
on `4877688fe5` in [PR #1974](https://github.com/beep-effect/inventory-import/pull/1974) reported
each of tests 9 through 14 failing at the two digest placeholders. Tests 9 through 13 reached the
proposal placeholder and test 14 reached the ruling placeholder.

The same job found two calls that required an already branded proposal. The digest now takes the
claim fields so a sender can compute it before constructing a proposal. Test 14 also checks the
acceptance digest against an independently hashed canonical JSON example.
