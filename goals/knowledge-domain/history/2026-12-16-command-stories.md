---
type: History
title: Submission and review stories
description: Hosted failure evidence for the twenty command and separation scenarios.
---

# Submission and review stories

The [hosted package job](https://github.com/beep-effect/inventory-import/actions/runs/49762217261/job/153302157508)
on `46a2a72956` reported 20 failures across the two new story files and 28 existing tests passing.
Tests 24 through 43 shared the unimplemented story entry point. The run also identified assertions
that needed to bind the yielded observation before calling the matcher.

[PR #2017](https://github.com/beep-effect/inventory-import/pull/2017) connects the stories to a fresh
in-memory model per scenario. The model owns command receipts and the history of the step.

All 36 checks passed on `c9200fb358` in [hosted CI](https://github.com/beep-effect/inventory-import/actions/runs/49780283181).
The queue merged the command stories as `09272ff1bf`. The [read stories](2026-12-16-read-stories.md)
also check which competing proposals remain in the queue after a ruling.
