---
type: History
title: How a review row stands after decisions
description: The review row projection separates cell edits, rival decisions, rechecking and the status shown to the person.
---

# Review row standing

The opening [coverage measurement](2026-12-04-first-cleanup.md) put the review draft's `build` at
46 cyclomatic, 70 cognitive and 46.0 measured CRAP. All 344 fast tests in the review package passed in that
measurement. The first cleanup and complexity gate subsequently merged in [PR 1200](https://github.com/beep-effect/inventory-import/pull/1200).

The next batch starts at `6c7d0882`. In [Standing.rules.ts](../../../packages/review/src/Draft/Standing.rules.ts),
cell changes apply in order: rule fixes, accepted proposals, then values the person typed. Rival resolution keeps
the first unresolved problem and the first kept rival independently. A typed value reaches the caller's recheck
before the row gets its final status. Rows already stored return before these steps. The public `viewRows`
entry point and the untouched-row cache still serve the same callers.

Use the hosted Fallow audit and review-package tests to verify the change. The after-change CRAP score still
requires a coverage map for this revision. An estimate from the PR audit cannot close that measurement.
