---
type: History
title: "The required names over recorded runs"
description: "From 27 to 29 December both required names were answered within 15 minutes at p95 on every event, with main green. The runs since the plan's last change are three pushes short of 20."
---

# The required names over recorded runs

The verdict asks for a census in which `main` was green, over at least 20 answered runs of each event, with the required
names answered within 900 seconds at p95. The time runs from a run being made to the name's answer, first attempts only.

`bun run beep ci census --since 2026-12-27T12:08:55Z`, taken at 14:10 UTC on 29 December. None of the 47 pushes to `main`
failed. The window starts when #2482 landed, which places each change in the plan once.

| Event | Completed | Check, test and build, p50 / p95 | Proofs and search of the model, p50 / p95 |
| --- | ---: | ---: | ---: |
| pull_request | 84 | 341 / 498 s | 299 / 485 s |
| merge_group | 58 | 337 / 555 s | 256 / 476 s |
| push | 47 | 325 / 602 s | 128 / 258 s |

The same census from 11:59:32 UTC on 29 December, when the plan's table last changed (`fbfa23dbde`). None of the 17
pushes failed.

| Event | Completed | Check, test and build, p50 / p95 | Proofs and search of the model, p50 / p95 |
| --- | ---: | ---: | ---: |
| pull_request | 24 | 414 / 704 s | 311 / 508 s |
| merge_group | 22 | 334 / 664 s | 254 / 520 s |
| push | 17 | 323 / 605 s | 130 / 403 s |

Three of the merge groups in the first table and two in the second were cancelled.

Every number is under 900 seconds, so the overflow question is not asked. The longer window has its 20 runs of each
event. The window since the table changed needs three more pushes, and the verdict is written when they are there.
