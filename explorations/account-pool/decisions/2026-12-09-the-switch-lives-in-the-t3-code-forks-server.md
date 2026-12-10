---
type: Decision
title: "The automatic switch lives in the T3 Code fork's server"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "In the T3 Code fork's server"
  - "A timer process outside T3 Code"
  - "Manual tonight, automatic later"
recommended: "In the T3 Code fork's server"
answer: "In the T3 Code fork's server"
---

Question: T3 Code has no account rotation. A run that hits a limit ends failed with the class `usage_limit`, and only
the Resume button moves it to another account ([research 03](../research/03-t3-code-instances-and-switching.md)).
Where does the automatic switch live?

Answer: I chose the T3 Code fork's server. The agent recommended the same.

Rationale: the failure class and the reset time exist only inside the server, beside the `UsageLimitRecoveryWorker`
that already resumes a limited thread, and a rule there runs with nobody connected. A timer process outside would
read the word "failed" and a timeline's text through the CLI, and cannot release a queue held behind a limited run.
Switching by hand from the phone was the low-risk option; it leaves threads stalled until I tap. The cost accepted:
a fork change built and installed on every machine before I leave.

Reverse: turn the pool setting off. The fork's rule then does nothing, and the Resume button works as before.
