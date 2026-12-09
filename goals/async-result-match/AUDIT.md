---
type: Research
title: AsyncResult guard audit
description: Every AsyncResult state guard in owned non-test source at the base, each migrated to a matcher or kept with its reason.
---

# AsyncResult guard audit

The base is `origin/main` at `182f7353f`. The census is
`rg -n "AsyncResult\.(isFailure|isSuccess|isInitial)\(|\.waiting\b"` over owned `.ts` and `.tsx` files, excluding
`test/`, `scratchpad/`, `.repos/` and `node_modules`: 70 guard calls in 30 files. The scope is the
[approved decision](../../explorations/traits/decisions/2026-12-09-match-async-results-approved.md): a chain over two
or more states of one result is migrated, and a lone single-state check keeps its guard.

The tables are filled by steps 2 to 4 of the [plan](PLAN.md).
