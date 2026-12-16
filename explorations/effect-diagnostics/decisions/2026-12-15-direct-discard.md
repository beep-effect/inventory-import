---
type: Decision
title: Which discarded Effect cases should the first rule refuse?
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - Direct discard of any Effect returned by sync
  - Atom operations only
  - Follow discarded values across statements too
recommended: Direct discard of any Effect returned by sync
answer: Direct discard of any Effect returned by sync
---

## Question

Which discarded Effect cases should the first rule refuse?

## Answer

Check immediate asVoid and as after Effect.sync in pipe and data-first forms for any proven Effect return. Leave stored and flattened results alone.

## Rationale

Atom-only detection misses logging and persistence. Tracking assignments requires data flow beyond the demonstrated case. Resolving the thunk type leaves ordinary synchronous work legal.

## Revisit

Extend only with fixtures for additional discard paths and controls for deliberate use.
