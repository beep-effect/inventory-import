---
type: Decision
title: "Old captures with lowercase stream kinds are re-recorded"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Accept, re-record"
  - "Read both spellings"
recommended: "Accept, re-record"
answer: "Accept, re-record"
---

# Old captures with lowercase stream kinds are re-recorded

## Question

The app-map stream kinds became one PascalCase schema, `StreamKind` (`EventSource`, `SocketSent`, `SocketReceived`),
to pass the literal-case law. Captures already on disk say `event-source`, `socket-sent` and `socket-received`, and
`readManifestInput` now refuses them. Read both spellings, or keep the one new spelling?

## Answer

Keep the one new spelling. Captures are disposable: any capture still needed is recorded again.
