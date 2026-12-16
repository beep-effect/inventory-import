---
type: Decision
title: "Captures read both spellings of a stream kind"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Read both spellings"
  - "Refuse old captures"
  - "Keep lowercase kinds"
recommended: "Read both spellings"
answer: "Read both spellings"
---

# Captures read both spellings of a stream kind

## Question

The app-map stream kinds became one PascalCase schema, `StreamKind` (`EventSource`, `SocketSent`, `SocketReceived`),
to pass the literal-case law. Captures already on disk say `event-source`, `socket-sent` and `socket-received`. Read
both, refuse the old ones, or keep the lowercase words?

## Answer

Read both. `RecordedStreamKind` in `packages/tooling/tool/app-map/src/Scrub.schema.ts` decodes the old lowercase words
into the PascalCase names; `readManifestInput` and the scrub's stream-row check read through it. New captures are
written in PascalCase. Benjamin first chose "Accept, re-record" in a second dialog, then confirmed this answer when
asked which stands.
