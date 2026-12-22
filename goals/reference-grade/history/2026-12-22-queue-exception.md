---
type: History
title: December 22 exception to the queue record
description: How the bypass affects the twenty-push evidence and the independent rating.
---

# December 22 exception to the queue record

The [December 22 drain and cancellations](../../back-pressure/history/2026-12-22-checker-rollout.md#exception-in-the-ci-record)
include 22 merges by admin bypass from 03:09:44 through 03:11:14 UTC. Disclose the
exception and the four cancellation counts in every overlapping reading. None of
the 22 merges qualifies for the [twenty-push criterion](../SPEC.md#acceptance).
A cancelled run proves neither a pass nor a failure. Do not join two shorter
streaks across the interruption.

Keep the earlier recorded result tied to its original commits. For the independent
rating, read `gh run list --branch main --workflow CI --event push` and match
each passing run to a queued merge at the reference point. Verify any new streak
after the bypass separately. The scheduled nightly proof series has its own
workflow and requires its own reading.
