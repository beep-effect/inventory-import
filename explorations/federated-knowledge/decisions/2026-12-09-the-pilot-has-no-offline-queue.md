---
type: Decision
title: "The pilot has no offline queue"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "No offline queue"
  - "Local submit-intent queue"
  - "Queue plus offline reads"
recommended: "No offline queue"
answer: "No offline queue"
superseded_by:
  - "explorations/federated-knowledge/decisions/2026-12-10-a-synced-folder-is-a-guarded-read-cache#that the pilot keeps no local copy to read"
---

# The pilot has no offline queue

I chose; the agent recommended the same.

## Question

Does the pilot include a local offline queue for proposals, as requirement P-01 of the product requirements asks? A session on a laptop with no network calls propose.

## Answer

No. The call fails and says so. P-01 and its offline latency target leave the pilot.

## Rationale

Nobody showed that one of my machines works disconnected, Alchemy ships no sync engine, and an offline copy can be cleaned up only by a cooperating client, never revoked after a withdrawal ([report 07](../research/07-the-lanes-merged-and-checked.md), sections 4.3 and 5; [the Kimi lane](../research/06-lane-kimi-local-first-and-retrieval.md)).

## How to reverse

A new decision that adds a queue of exact submit intents in local SQLite, later, when a machine is shown to work disconnected.
