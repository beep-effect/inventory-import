---
type: Decision
title: "The tell runs every minute, GraphQL only, with a floor on the core quota"
date: 2026-12-10
state: answered
decides: goals/back-pressure#5
chose: orchestrator
asked: delegated
options:
  - "Every minute"
  - "Every two minutes"
recommended: "Every minute"
answer: "Every minute"
---

# The tell runs every minute, GraphQL only, with a floor on the core quota

The SPEC says no session asks GitHub more often than every two minutes. `orchestrator tell` is run by a timer on the
role holder's machine, not by a session. It asks once a minute, so that a red job's refusal can reach its owner within
a minute of the job ending, as the acceptance line asks. The agent recommended a minute. At two minutes the rule is
kept to the letter, but in the worst case a refusal arrives two minutes after the job ends.

The orchestrator chose every minute, on a condition. The per-minute poll stays GraphQL only: one query a pass. Without
the check runs' steps it costs 6 points a page of twenty-five pull requests (GitHub's `rateLimit(dryRun: true)`), about
360 points an hour a page of the 5,000; with the steps it cost 53, which two pages a minute would have spent. The shared REST core quota is what starves the gates, so the REST reads of logs are skipped
while fewer than 3,000 core calls are left (`TELL_CORE_FLOOR`). The jobs not read then wait for a later pass.
