---
type: Decision
title: "The hook's cache proof runs again once main is green"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Rerun when main is green"
  - "Tick it now"
recommended: "Rerun when main is green"
answer: "Rerun when main is green"
decides: goals/check-footprint#7
---

I chose that the acceptance line on the hook's cache (its receipt says how many tasks it replayed from the shared cache,
and it writes nothing there) stays open until the full preflight runs again on the worker machine, against the same
seeded cache, once main is green, and passes with a replay count from every step. The agent recommended the same.

The run on the worker at main `f2888a7f0` showed both facts for the one step that ran: its receipt said "9 of 144
tasks" replayed, and the cache folder was the same after the push (1,032 files, the same newest file, the same digest
of the list). It stopped in that first step on main's own red documentation laws, so no other step reported.

Turned down: ticking the line on that partial run.
