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
