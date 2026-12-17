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
| 6 | Check the server and member APIs, prove the transition rules and verify the model against its lock. | 52–54 | doing [history](history/2026-12-16-model-verification.md) |

## Closeout

Record hosted CI results for all 54 tests and `bun run check`. Once the work has merged, close the packet
under the [goal rules](../README.md) and verify that
`bun run beep goals done knowledge-domain` prints `goals/knowledge-domain: complete`.
