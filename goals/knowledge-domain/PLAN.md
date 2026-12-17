---
type: Plan
title: Knowledge domain implementation plan
description: Across six groups, 54 ordered tests take the in-memory WorkItem model from contract values through proofs and API verification.
---

# Knowledge domain implementation plan

## Launch

Benjamin approved launch on 2026-12-15 after [kit-description](https://github.com/beep-effect/inventory-import/pull/1928) merged. Step 1 starts from `c555055522`.

## Steps

Follow the [phased plan](../../explorations/federated-knowledge/design/06-build-vendor-and-phased-plan.md)
in order. The [brief](../../explorations/federated-knowledge/BRIEF.md#appetite) estimates about six pull requests.
After launch, see each test fail in hosted CI before implementing the behavior. Check each group against
the [acceptance criteria](SPEC.md#acceptance).

| # | Step | Tests | Status |
| --- | --- | --- | --- |
| 1 | Verify the context generator offers both layers. Create the contract and domain packages and check exports, schemas and catalogs. | 1–8 | done [history](history/2026-12-15-value-checks.md) |
| 2 | Compute proposal and ruling digests. Cover set order, changed inputs and Unicode distinctions. | 9–14 | done [history](history/2026-12-16-digest-checks.md) |
| 3 | Fold versions by valid time and recorded time. Exercise T-17, correction chains and withdrawal. | 15–23 | done [history](history/2026-12-16-historical-answers.md) |
| 4 | Implement the four commands and five events. Exercise permissions, probes, signatures, competing proposals and retries. | 24–43 | done [history](history/2026-12-16-command-stories.md) |
| 5 | Wire the eight reads to in-memory ports. Check evidence access, version history, queue counts, blockers, pulse and review measures. | 44–51 | done [history](history/2026-12-16-read-stories.md) |
| 6 | Check the server and member APIs, prove the transition rules and verify the model against its lock. | 52–54 | done [history](history/2026-12-16-model-verification.md) |

## Closeout

The six implementation pull requests cover scenarios 1–54. The model now distinguishes when a claim
applies from when a reviewer recorded it. A correction can change today's answer without changing what
a reader could have known yesterday.

[PR #2053](https://github.com/beep-effect/inventory-import/pull/2053) merged as `b3c25c3ac8` after
[hosted CI](https://github.com/beep-effect/inventory-import/actions/runs/49940826312) passed. The
[verification history](history/2026-12-16-model-verification.md) records the eight proofs and the limits
of the in-memory search. The pinned sampler could not build valid inputs for this domain, so the search
checks every command ordering through depth three on one proposal. Other stories cover competing proposals.
