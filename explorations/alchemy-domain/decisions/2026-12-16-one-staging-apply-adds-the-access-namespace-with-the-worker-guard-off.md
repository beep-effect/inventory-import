---
type: Decision
title: "One staging apply adds the Access namespace with the Worker guard off"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, after the release window"
  - "Yes, now"
  - "No, take Access off staging"
  - "Hold, staging stays red"
recommended: "Yes, after the release window"
answer: "Yes, after the release window"
decides: goals/alchemy-domain-uptake#6
---

# One staging apply adds the Access namespace with the Worker guard off

## Question

Staging's deploy went red when the model Worker began hosting the Access model: the deploy guard refuses any change
of a guarded Worker's Durable Object namespaces, an addition included, and asks for an authorized migration. Is one
staging apply with the model Worker's guard left off authorized?

## Answer

Yes, once, after the v0.8.0 release window closes at 18:00 UTC on 2026-12-16. The agent runs one
`alchemy deploy --stage staging` with the database still retained and the model Worker not. It adds the Access
namespace and removes none. The ordinary guarded deploy is run again afterwards to prove it passes. Production is not
touched: its own release will need the same authorization when it first carries the Access model.

Taking the Access model off staging was not chosen, because staging's People would then differ from the previews'.
