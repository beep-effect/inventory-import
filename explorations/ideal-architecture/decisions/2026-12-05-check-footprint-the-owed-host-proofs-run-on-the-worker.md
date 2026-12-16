---
type: Decision
title: "The owed host proofs of the hook run on the worker machine"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "tbk-worker, like mine"
  - "One run on DankStation, when idle"
  - "Leave it to step 13"
recommended: "tbk-worker, like mine"
answer: "tbk-worker, like mine"
decides: goals/check-footprint#7
---

I chose that the full preflight step 7 owes (the hook reads the shared cache) runs on the worker machine, as the one
for the steps' short temporary folder already does, one heavy command at a time there. The agent recommended the
same.

Two proofs were owed, each one full `bun run beep ci preflight HEAD` of about 25 minutes. That night the
workstation ran hosted CI only, so that I could use it, and five other sessions' checks and hooked pushes were
already running on it. The worker proves the hook's code path. Whether it has the same shared cache set up as the
workstation was not checked when I was asked; if it has not, that part stays owed to step 13, the goal's closing
measurement. No data of the app is touched.

Turned down: one run on the workstation when it is idle, which measures the machine the goal is about at the cost of
its load; and leaving the proof to step 13, where a break that only a real run of the hook shows would be found
later.
