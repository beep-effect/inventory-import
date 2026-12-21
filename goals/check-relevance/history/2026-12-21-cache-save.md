---
type: History
title: The nightly relevance job saved its cache after the command timed out
description: The December 21 run saved partial progress on main. It did not finish the weekly report.
---

# The nightly relevance job saved its cache after the command timed out

The [earlier run](https://github.com/beep-effect/inventory-import/actions/runs/50818512544)
ran out of time before the save. [PR #2221](https://github.com/beep-effect/inventory-import/pull/2221)
limited the advisory command to 24 minutes and allowed 30 seconds for it to stop.

On December 21 a manual run of the nightly workflow on main at `fd11af8f56`
ran the [weekly relevance job](https://github.com/beep-effect/inventory-import/actions/runs/50827407654/job/156865537120).
The log and GitHub's cache listing showed the following times in UTC.

| Time | Observation |
| --- | --- |
| 14:57:45 | The runner restored `ci-relevance-cache-50551275708` (1,136,489 bytes) and started the command. |
| 15:22:20 | The command exited 137. The advisory step allowed the job to continue. |
| 15:22:21 | The runner saved `ci-relevance-cache-50827407654`. GitHub listed 1,431,161 bytes on `refs/heads/main`. |
| 15:22:25 | The job finished successfully. |

The save worked. A later run still has to restore the new key and finish the report.
Neither the cache size nor the job result measures the share of irrelevant minutes
or the median cost of a documents-only change.
