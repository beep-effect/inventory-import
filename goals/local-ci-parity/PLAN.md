---
type: Plan
title: Local publication checks plan
description: The repository-owned publication gate, its verification and the documentation that explains its evidence.
---

# Plan

| Step | Work | Status |
| --- | --- | --- |
| 1 | Install the pinned pre-push adapter and preserve the documentation hooks | done |
| 2 | Check the pushed commits on a prospective merge using the selected CI tasks | done |
| 3 | Record the shared-failure draft exception and recheck before promotion | done |
| 4 | Verify real Git transport, the taxonomy negative control, and the two slow shards | done [evidence](history/2026-12-03-publication.md) |
| 5 | Record the decisions, publication guide and approved evidence trait | done |

## Closing note

The gate caught a documentation registration failure that passed on each side of the merge. The slow-test run also exposed an assumption about Vitest timing history: hosted halves use separate checkouts. The local halves now ignore prior timings so the second half cannot skip files the first half left for it.
