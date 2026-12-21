---
type: Decision
title: "Scope the Shape at the application and publish only verified comparisons"
date: 2026-12-21
state: answered
chose: orchestrator
asked: delegated
options:
  - "Authorize a fixed Shape on each request and pair the committed cursor with a verified source position"
  - "Trust a client-selected organization filter and a live connection indicator"
  - "Treat the first snapshot as complete and repair changed rows later"
recommended: "Authorize a fixed Shape on each request and pair the committed cursor with a verified source position"
answer: "Authorize a fixed Shape on each request and pair the committed cursor with a verified source position"
---

# Scope the Shape at the application and publish only verified comparisons

## Question

When can the browser say an inventory copy covers the operator’s organization?

## Answer

Under [Benjamin’s delegation](../CAPTURE.md), the agent chose the first option. Use a same-origin proxy that checks access and sets scope and fields on every read. Only report a complete copy after committing the Shape through up-to-date, verifying its generation, count and canonical content against the stored local rows and matching an authorized D1 source cut. Store the verified time separately from the cursor. On refetch invalidate only the replica and its checkpoint.

## Rationale

The [live refetch](../research/03-inventory-feed.md) first replayed an old cost. A client filter does not authorize access. Electric can have delivered everything from PostgreSQL while the D1 relay is behind. Store the handle, offset and accepted changes in one transaction. Stop a failed stream, invalidate its callbacks and restart from committed state. Preserve draft and pending work.

Bound long polls and check delayed responses against the current membership. Missing or uncertain coverage follows [provisional Review](../../../decisions/2026-12-21-offline-provisional-review.md). Only the application’s authoritative read allows a new Confirm.

## Reverse

A different transport must pass two-organization isolation, failed checkpoint, refetch, revoked access and lag tests. Invalidate old cursors and backfill the replacement before switching comparisons.
