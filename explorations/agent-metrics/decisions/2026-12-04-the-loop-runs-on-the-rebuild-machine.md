---
type: Decision
title: "The loop runs on the rebuild machine, from a systemd timer"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: goals/agent-loop#1
options:
  - "Rebuild machine, systemd timer"
  - "T3 scheduled task"
  - "GitHub Actions schedule"
recommended: "Rebuild machine, systemd timer"
answer: "Rebuild machine, systemd timer"
---

I chose the rebuild machine: a user systemd timer starts one headless agent session there. The agent recommended the
same. In the same dialog I said this goal begins.

It is the machine I chose for [the outcome sweep](2026-12-03-the-rebuild-machine-runs-the-outcome-sweep.md). It
already has the enrolled checkout and the R2 read credential. A user unit survives a restart of the T3 app, and no
server is kept running.

Rejected:

- A T3 scheduled task. It is easy to watch in T3, but a T3 restart ended background work on 2026-12-04.
- A GitHub Actions schedule. CI would hold a credential to session data, beside a public repository's logs.
