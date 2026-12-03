---
type: Decision
title: "A machine is quiet after 48 hours with no receipt for a harness it enrolled"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "48 hours"
  - "24 hours"
  - "7 days"
recommended: "48 hours"
answer: "48 hours"
---

Question: how long without any receipt from an enrolled machine and harness before the Worker sends the notice? A run that found nothing new still sends an idle receipt, which never counts as quiet. [The ingest Worker watches for silence](2026-12-03-the-ingest-worker-watches-for-silence.md) left the threshold open.

Answer: 48 hours. "I chose; the agent recommended the same."

Rationale: two missed daily runs is a real stop, and a day's lag still catches an outage like the month beep-effect's stack went unseen. Rejected: 24 hours (a machine shut down for a day off would trigger it); 7 days (a stop goes unseen for up to a week).

Not settled by this: whether the threshold differs per machine.
