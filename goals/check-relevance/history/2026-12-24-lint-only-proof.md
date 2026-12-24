---
type: History
title: A lint-only change skipped both caller suites and selected zero domains
description: The December 24 experiment on PR 2356 ran lint and five root-law jobs. Only the deliberate hold failed.
---

# A lint-only change skipped both caller suites and selected zero domains

[PR #2356](https://github.com/beep-effect/inventory-import/pull/2356) added one comment to `.oxlintrc.json`.
[Run 51638302242](https://github.com/beep-effect/inventory-import/actions/runs/51638302242) tested head
`840c950870` against main at `a198c6e6be` on December 24. The [earlier replay](2026-12-15-step-2-root-settings.md)
found zero failing jobs that the selector would have skipped.

The [verification job](https://github.com/beep-effect/inventory-import/actions/runs/51638302242/job/159615528730)
skipped both “Compare deployed read callers and rollback replies” and “Exercise the registered reads with isolated
tenants”. Its log reported `verification: 0 of 2 enrolled packages selected`. The [December 21 run](2026-12-21-lint-settings-run.md)
had run both suites and checked both domains.

Lint and five root-law jobs ran because they read the setting. No package test, build or proof ran. The plan
gave reasons for leaving out proofs, model search, mutants, slow tests, journeys, documentation laws and Fallow.
Only `Fleet / Not held` failed, as intended. The experiment closed without merging.

The [December 16–23 readings](2026-12-24-relevance-readings.md) missed both targets. Irrelevant work cost
17.0% of billed minutes against a 10% limit. The median documents-only change cost 35 billed minutes against a
5-minute limit. The fresh seven-day measurement remains open.
