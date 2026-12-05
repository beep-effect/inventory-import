---
type: Decision
title: "Where main has a merge queue, the queue checks the merge with main, not the workstation"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Queue directly, and fix the gate"
  - "Queue directly, gate unchanged"
  - "Keep the gate's local recheck"
  - "Hold my merges"
recommended: "Queue directly, and fix the gate"
answer: "Queue directly, and fix the gate"
decides: goals/check-footprint
---

I chose that a green pull request goes into GitHub's merge queue at its exact head without a check on the
workstation first, and that `bun run beep pr merge` is changed to do so wherever main has a merge queue. The
agent recommended the same.

The gate has checked the head merged with main on the workstation whenever main had moved since the pull
request's CI run: 491 turbo tasks and about 7 minutes, measured on pull request 1096 on 2026-12-04. The merge
queue then runs CI on that same merge again before it lands, so the workstation's check bought nothing the queue
does not give, and it cost every session seven minutes of the machine for each merge.

What the gate still refuses is unchanged: a red main (unless the pull request mends it), a pull request whose own
run is red or still running, and a head other than the one named.

Until the gate is changed, the session that owns `goals/check-footprint` queues its own green pull requests with
GitHub's enqueue call and the expected head.

Turned down: queueing directly without changing the gate, which leaves every other session paying the check;
keeping the local recheck; and holding merges until local checks are allowed again.
