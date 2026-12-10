---
type: Decision
title: "A newer push may cancel a preview deploy in flight"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance#4
options:
  - "Accept the cancel"
  - "Preview in its own workflow"
  - "Hold step 4's preview half"
recommended: "Accept the cancel"
answer: "Accept the cancel"
---

# A newer push may cancel a preview deploy in flight

## Question

[The preview moved into ci.yml](2026-12-09-the-preview-and-the-fallow-jobs-move-into-ci.md), and `ci.yml` cancels a
pull request's run in progress when a newer push comes; `deploy.yml` never did, so a preview deploy always ran to its
end. A newer push can now cancel a preview deploy in flight. Is that accepted?

## Answer

Benjamin chose "Accept the cancel"; the agent recommended the same (dialog, 2026-12-09).

The newer run deploys the newer head. Alchemy's stage lease, which a killed deploy stops refreshing, expires after 60
seconds (`LEASE_TTL_MS` in `alchemy/lib/State/BucketState.js`); a deploy that comes sooner fails at once and is run
again, and the next deploy reconciles a half-applied one. It holds for previews only: staging and production deploy
from `deploy.yml`, which no newer push cancels.

## Rationale

A preview is the pull request's own stage, and the newer head is the one worth deploying: the newer run's plan job and
install take longer than the lease's minute.

## Rejected

- "Preview in its own workflow": the preview's deploy stays out of the cancelled run, but a workflow of its own
  starts a runner on every pull request again, which the move into ci.yml was made to end.
- "Hold step 4's preview half": the preview keeps its runner on every pull request until another way is found.

## How to reverse it

A new decision; the preview moves back to a workflow of its own, or `ci.yml` stops cancelling a pull request's run in
progress.
