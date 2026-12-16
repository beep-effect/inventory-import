---
type: History
title: Take-back retries on a persistent preview
description: How the take-back journey recovered its own import and checked the right Activity row on two successive runs.
---

# Take-back retries on a persistent preview

[Step 3](2026-12-13-step-3-the-journeys-take-a-preview.md) found that a failed run could leave the sample in the
database and an earlier Activity row could satisfy the next run. [Pull request 1927](https://github.com/beep-effect/inventory-import/pull/1927)
merged as `54986fb3c1`. Each run uploads a named copy of the sample with fresh SKUs. Activity must name that file
and report the expected removal count.

## What the runs showed

On the pull request preview, a forced screenshot failure stopped the journey after confirmation. The first retry
read 29 items during recovery and 27 after its own take-back. The Result had arrived while removals were still
in progress. The journey now saves the starting count before confirmation and reloads the separate Items tab
up to 15 times, two seconds apart, to check the expected count.

After repeating the forced failure, the retry and the next clean run shared the same preview database.

| Run | Items at start | After import | After take-back | File named in Activity |
| --- | --- | --- | --- | --- |
| Retry | 0 | 155 | 0 | `take-back-67dc01fd-10b3-4dc8-b23d-c32cd1c8ee10.csv` |
| Clean repeat | 0 | 155 | 0 | `take-back-2e04137b-f309-458c-a449-8fc889302d8b.csv` |

Both Activity rows reported 155 removals. A separate local run started with 155 existing items, reached 310
and returned to 155. A receipt naming the wrong file was refused before any reversal.

## Recovery limits

Retry on the same origin with the same evidence folder. The receipt identifies the import and the run. The
journey uses the application's take-back endpoint only for a single confirmation that created items, all still
removable. It retains the receipt if the starting count does not return. Keep other writers idle during the run.
The ordinary `import-sample` journey still expects a fresh sample. The forced screenshot failure exercised the
browser runner and did not test whether a deployed Worker stops when a client disconnects.
