---
type: Plan
title: Knowledge domain implementation plan
description: Across six groups, 54 ordered tests take the in-memory WorkItem model from contract values through proofs and API verification.
---

# Knowledge domain implementation plan

## Current blocker

Implementation has not started. Launch waits for an active goal slot under the
[brief's no-gos](../../explorations/federated-knowledge/BRIEF.md#no-gos).
Benjamin's [2026-12-15 confirmation](../../explorations/federated-knowledge/decisions/2026-12-15-benjamin-confirms-the-twelve-choices-and-the-packet-graduates.md)
settled all twelve delegated choices and approved graduation. This packet records the work ahead.

## Steps

Follow the [phased plan](../../explorations/federated-knowledge/design/06-build-vendor-and-phased-plan.md)
in order. The [brief](../../explorations/federated-knowledge/BRIEF.md#appetite) estimates about six pull requests.
After launch, see each test fail in hosted CI before implementing the behavior. Check each group against
the [acceptance criteria](SPEC.md#acceptance).

| # | Step | Tests | Status |
| --- | --- | --- | --- |
| 1 | Verify the context generator offers both layers. Create the contract and domain packages and check exports, schemas and catalogs. | 1–8 | doing [history](history/2026-12-15-value-checks.md) |
| 2 | Compute proposal and ruling digests. Cover set order, changed inputs and Unicode distinctions. | 9–14 | todo |
| 3 | Fold versions by valid time and recorded time. Exercise T-17, correction chains and withdrawal. | 15–23 | todo |
| 4 | Implement the four commands and five events. Exercise permissions, probes, signatures, competing proposals and retries. | 24–43 | todo |
| 5 | Wire the eight reads to in-memory ports. Check evidence access, version history, queue counts, blockers, pulse and review measures. | 44–51 | todo |
| 6 | Check the server and member APIs, prove the transition rules and verify the model against its lock. | 52–54 | todo |

## Closeout

Record hosted CI results for all 54 tests and `bun run check`. Once the work has merged, close the packet
under the [goal rules](../README.md) and verify that
`bun run beep goals done knowledge-domain` prints `goals/knowledge-domain: complete`.
