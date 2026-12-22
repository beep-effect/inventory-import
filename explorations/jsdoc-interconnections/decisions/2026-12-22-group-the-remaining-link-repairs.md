---
type: Decision
title: "Group the remaining link repairs into eleven pull requests"
date: 2026-12-22
state: answered
chose: orchestrator
asked: delegated
decides: goals/doc-link-sweep
options:
  - "One pull request per package"
  - "Eleven grouped pull requests"
recommended: "Eleven grouped pull requests"
answer: "Eleven grouped pull requests"
---

# Group the remaining link repairs into eleven pull requests

## Question

After the table-schema pilot, how should we publish the remaining packages and root files?

## Answer

The orchestrator chose the recommended [four lanes and five waves](../../../goals/doc-link-sweep/history/2026-12-22-review-lanes.md).
Publish each occupied lane in a wave as one pull request. Wait for the wave to merge before starting the next.
Within a group, commit shared definitions before their consumers. Keep the CLI slices in one pull request.

Give each owner a single fixer and keep its receipts separate. Two independent readers still check every
edited block. Reread corrections and escalate after three unresolved rounds. The regression gate stays in
place until the final workspace inventory reaches zero.

## Why

On 2026-12-22 Benjamin asked to spend less compute on the merge queue. Grouping 67 owners into eleven
pull requests reduces repeated queue checks. A failed check can delay every package in its group, so finish
each file before review and check the whole group before publishing.

## How to reverse

Record a new decision and split unpublished groups by owner. Keep the paired receipts for unchanged inputs.
