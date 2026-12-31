---
type: Decision
title: "A prepared browser may finish its draft when offline import is off"
date: 2026-12-31
state: answered
chose: orchestrator
asked: delegated
options:
  - "Finish that draft"
  - "Lock it at once"
recommended: "Finish that draft"
answer: "Finish that draft"
decides: goals/offline-import-readiness#8
---

# A prepared browser may finish its draft when offline import is off

**Question.** When offline import is switched off while somebody still has unsent work saved in their browser, what may they do with it?

**Answer.** They may open, send or delete that draft, and take no new file. No other browser can be prepared. Benjamin was asked by dialog on 2026-12-31, did not answer within an hour, and can still change it.

**Rationale.** Locking at once would leave changes the person made without a connection where they can neither send nor read them. Letting them finish ends the use of the feature without losing work, because no new file starts.

**Consequence.** The setting has two values, off and on. One function on the server, `offlineRights`, says what a member may do, so the other answer changes one place. It would also have to release the hold that a saved draft puts on the online import.

**Reversal.** A new decision that names "Lock it at once". The function changes, and the hold on the online import goes.
