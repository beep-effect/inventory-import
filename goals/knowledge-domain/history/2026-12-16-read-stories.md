---
type: History
title: Reading the review queue and publication history
description: The read scenarios and the command boundaries they exercise.
---

# Reading the review queue and publication history

Tests 44 through 51 start from the [command stories](2026-12-16-command-stories.md).
The first run uses a placeholder for the in-memory reads so hosted CI can show each missing behavior.

Two additional stories check the command inputs to those reads. Accepting a claim must
[close matching proposals](../../../explorations/federated-knowledge/decisions/2026-12-09-accepting-a-proposal-closes-matching-pending-proposals.md)
and leave a claim about another pull request pending. A
[future start](../../../explorations/federated-knowledge/decisions/2026-12-09-a-proposal-starting-later-than-submit-time-is-refused.md)
must be refused before it reaches the queue.

The [hosted test job](https://github.com/beep-effect/inventory-import/actions/runs/49788210393/job/153390804004)
on `cb2c5dc92a` reported each of 44 through 51 failing at the placeholder. The command tests also
showed an acceptance without the matching rejection and a future start recorded as committed.

## A signature covers one submission

On 2026-12-16 Benjamin approved adding `proposalId` to the
[accept and reject challenges](../../../explorations/federated-knowledge/design/01-architecture.md#what-is-signed).
Two proposers can submit the same claim at the same head. The reviewer chooses whose submission to
publish or return, and accepting one can close the other. The claim digest stays the same across
those submissions. The ruling digest now differs. Withdrawals still identify the step by `item`.

[Hosted CI](https://github.com/beep-effect/inventory-import/actions/runs/49809618986) passed on
`ff63d5a094`, including the eight read stories and the command regressions.
[PR #2034](https://github.com/beep-effect/inventory-import/pull/2034) merged as `38e7080634`.
