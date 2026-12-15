---
type: Decision
title: "Staging an upload is one decision written over Upload and Import together"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "One decision, both records"
  - "Two commands in turn"
recommended: "One decision, both records"
answer: "One decision, both records"
decides: goals/alchemy-domain-uptake#5
---

# Staging an upload is one decision written over Upload and Import together

## Question

Finishing an upload makes it an import (catalog-38). Is that one decision written across the `Upload` record and the
`Import` record, or two commands the handler sends one after the other (`FinishUpload`, then `StageImport`)?

## Answer

One decision, both records. Benjamin chose; the agent recommended the same. `StageImport` becomes a `Domain.Decision`
reading `Upload` and `Import`: both change in one write or neither does. It leaves `Import`'s own commands, so its
rules move from `Import.*` to `StageImport.*` in the verify lock, relocked once on purpose. `FinishUpload` is not
built. The sentence a person reads when the upload is gone stays `UploadNotFound`'s.

## Rationale

Two commands in turn can fail between them and leave the model holding a finished upload with no import, which a
retry would have to repair. One decision cannot.

- **Rejected — Two commands in turn:** smaller change and no relock, but not atomic.

## How to reverse

Record a new decision that splits the decision into `FinishUpload` on `Upload` and `StageImport` on `Import`.
