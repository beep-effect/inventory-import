---
type: Decision
title: "Capture admits guarded workers"
date: 2026-12-05
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Admit guarded workers"
  - "Keep refusing workers"
  - "Walk it under map record"
recommended: "Admit guarded workers"
answer: "Admit guarded workers"
---

# Capture admits guarded workers

I chose; the agent recommended the same.

`map capture` refused every worker target and closed the browser, because a page recorder cannot vouch for a worker's
traffic. The own app's upload reads its file in a dedicated Web Worker, so capture stopped at "Use items_clean.csv"
before anything was sent. The rule predates [the guard intercepts every browser
target](2026-12-05-the-guard-intercepts-every-browser-target.md). Today that guard holds every request a worker sends,
and capture's own transport records each one in its outbound archive.

- Under capture only, a dedicated worker no longer ends the session. It must be one the browser-wide guard attached
  to and paused before it ran, with its WebSocket and peer-connection constructors already refused.
- A shared worker or a service worker still ends the session, and so does a dedicated worker the guard did not hold.
  `map record` keeps refusing every worker.
- Attack cases: a worker's write is refused and never arrives, a worker's read is recorded, and a shared or service
  worker still ends the session.
