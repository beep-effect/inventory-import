---
type: Decision
title: "Capture carries named read sockets"
date: 2026-12-05
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Carry named read sockets"
  - "List them as ignored"
  - "Keep refusing"
recommended: "Carry named read sockets"
answer: "Carry named read sockets"
---

# Capture carries named read sockets

I chose; the agent recommended the same.

Walked under capture, the own app's import passed sign-in, the upload and the model service's calls, then stopped on
its three live-status sockets (`ImportStatus.watch`, `ImportStatus.events`, `ImportActs.watch` at
`/api/model/catalog/member`): capture carried only GraphQL over a socket
([trial record](../../../goals/app-mapping-tools/history/2026-12-05-trial-7.md)).

- A target lists a socket path and the read tags it may open in `capture.readSockets`, in the target's schema with
  its annotations.
- Capture carries those sockets as reads: the read the address names must be a listed one, the upgrade is judged and
  paced as that read's GET, and every frame the page sends must be one of the listed reads. Nothing is written.
- Attack cases show a frame on that socket that is not a listed read refused.
