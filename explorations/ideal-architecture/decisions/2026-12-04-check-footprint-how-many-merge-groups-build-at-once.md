---
type: Decision
title: "How many merge groups the queue builds at once"
date: 2026-12-04
state: superseded
chose: benjamin
asked: dialog
options:
  - "Two at once"
  - "Three at once"
  - "Leave five"
recommended: "Two at once"
answer: "Two at once"
decides: goals/check-footprint#11
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-05-check-footprint-build-five-merge-groups-at-once"
---

The merge queue [was switched on after the move](2026-12-03-the-merge-queue-is-switched-on-after-the-move.md) with
GitHub's defaults, which build five groups at once. Each group runs about 15 jobs, so five groups ask for about 75 against
the plan's 60 at once. In the queue's first two and a half hours a job's wait for a runner went from seconds to a
median of 46 to 394 s, and merge groups used about 4,300 of 8,000 runner-minutes
([audit](../../../goals/check-footprint/AUDIT.md), "CI").

Two at once is 30 jobs and leaves half the runners to pull requests; three is 45. Fewer at once means entries
behind them wait for a slot when many are queued. Nothing is checked less. The setting is `mergeQueue` in
`packages/infra/src/GitHub.stack.ts`, and deploying the stack is Benjamin's.

**Answer (Benjamin, 2026-12-04): two at once.** The agent recommended the same. The change to `mergeQueue` and the
deploy of the GitHub stack are the agent's to make
([decision](../../agent-autonomy/decisions/2026-12-04-agents-deploy-and-configure-all-but-production.md)).
