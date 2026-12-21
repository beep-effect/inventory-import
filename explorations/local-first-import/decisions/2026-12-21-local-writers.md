---
type: Decision
title: "Serialize Electric changes and user edits through one Effect client in a worker"
date: 2026-12-21
state: answered
chose: benjamin
asked: dialog
options:
  - "Use Electric’s ShapeStream and one database worker with a single Effect and Drizzle transaction path. This kept edits atomic in the trial, and we own sync checkpoints and recovery."
  - "Put Electric’s plugin in a separate PGlite database and keep drafts in another. This isolates transactions but doubles database startup and requires joining data across stores."
  - "Try both in a browser before choosing. Make the first milestone a comparison of recovery, resource use and multi-tab behavior."
recommended: "Use Electric’s ShapeStream and one database worker with a single Effect and Drizzle transaction path. This kept edits atomic in the trial, and we own sync checkpoints and recovery."
answer: "Use Electric’s ShapeStream and one database worker with a single Effect and Drizzle transaction path. This kept edits atomic in the trial, and we own sync checkpoints and recovery."
---

# Serialize Electric changes and user edits through one Effect client in a worker

## Question

How should Electric updates and edits share PGlite? In five isolated tests with simulated incoming data, the sync plugin committed a draft whose queued action rolled back. Sending both writes through one Effect client prevented that in all five runs.

## Answer

Benjamin chose Electric’s `ShapeStream` with one database worker and one transaction path through Drizzle and Effect SQL. The application owns sync checkpoints, recovery and refetch. The agent recommended the same.

## Rationale

In five isolated trials a native plugin transaction on the same PGlite instance left a failed edit behind without its queued action. Feeding incoming changes through the same Effect client kept the two writes atomic. The input was a synthetic Shape response. Browser leadership, restart and live replication still need proof.

A separate plugin database isolates writers at the cost of a second engine and cross-store reads. Comparing both in a browser before deciding would defer the transaction rule. Keep the failed-interleaving case as a regression test. A single tab or worker alone is insufficient if the writers have independent transaction managers.

The owner applies each accepted batch and its handle and offset in one transaction, separately from each local edit and its pending action. Network requests stay outside both transactions. Tabs talk to the owner through typed requests. A replacement owner must resume only committed work.

## Reverse

Reconsider an isolated database or an integrated plugin after it passes the rollback, recovery and resource tests. Migrate pending work before switching owners.
