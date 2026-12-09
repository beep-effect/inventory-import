---
type: Decision
title: "A target may list ignored sockets"
date: 2026-12-05
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Target lists ignored sockets"
  - "Keep the rule"
recommended: "Target lists ignored sockets"
answer: "Target lists ignored sockets"
---

# A target may list ignored sockets

I chose; the agent recommended the same.

Capture ends a session when the same request is refused three times. Vite's hot-reload WebSocket retries on its own,
so every capture against the own app's dev server ended during sign-in
([trial record](../../../goals/app-mapping-tools/history/2026-12-05-trial-7.md)).

- A target may list WebSocket paths in `capture.ignoredSockets`. The field is in the target's schema, with its
  annotation.
- A socket on one of the target's hosts at a listed path is still refused and still logged in the refusal receipt.
  Only the stop's count skips it.
- Vite's path is listed in the own app's development capture target only, never in a target for a deployed app.
