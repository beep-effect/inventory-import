---
type: Decision
title: "A guard escape by a second attached client is decided with the trial's result"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Decide with the result"
  - "Go to a local proxy"
  - "Refuse new contexts"
recommended: "Decide with the result"
answer: "Decide with the result"
decides: goals/app-mapping-tools#10
---

# A guard escape by a second attached client is decided with the trial's result

Trial 1 gives `map capture` a loopback debugging endpoint so a driver can act in the guarded browser. Its test also
attaches a second client and checks whether a browser context that client opens is still seen by the guard's routes,
the open question in the brief's "What a route handler cannot close".

I chose; the agent recommended the same. Nothing changes before the result. If the second client's context escapes the
guard, the trial stops, records the escape and brings it back to me with the evidence. I then choose between the
brief's fallback, the guard as a local proxy the browser starts behind, and refusing a new context as a
session-ending refusal, as trial 4 refuses an unobserved worker.
