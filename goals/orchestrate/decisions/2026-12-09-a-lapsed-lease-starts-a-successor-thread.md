---
type: Decision
title: "When the lease lapses, the timer starts a successor thread that claims the role"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "The timer starts a successor thread"
  - "The next session that asks is told to claim"
  - "The timer tells Benjamin only"
recommended: "The timer starts a successor thread"
answer: "The timer starts a successor thread"
decides: goals/orchestrate#8
---

# When the lease lapses, the timer starts a successor thread that claims the role

**Question.** A lease that lapses frees the role
([decision](2026-12-09-a-lease-lapses-after-two-missed-sweeps.md)), but freeing it does not fill it. When the timer
finds the lease lapsed, what does it do?

**Answer.** The timer starts a successor thread. Benjamin chose it; the agent recommended the same.

**Rationale.** The options offered:

- *The timer starts a successor thread* (recommended): `sweep --deliver` starts one T3 thread on DankStation with
  `/orchestrate` and the lapsed record, on the account account-pool's order gives next, and that thread claims. One
  successor at a time: the timer starts none while a claim it started is younger than one sweep.
- *The next session that asks is told to claim*: `who` says the lease lapsed and the first owner session to report
  claims. No new thread, but an owner session in the middle of its own goal becomes the orchestrator.
- *The timer tells Benjamin only*: a notification and nothing else; nothing is routed until he starts one.

**Reverse.** A new decision; step 8 changes what `sweep --deliver` does on a lapsed record.
