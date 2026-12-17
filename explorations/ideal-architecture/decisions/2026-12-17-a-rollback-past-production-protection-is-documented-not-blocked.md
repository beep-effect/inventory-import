---
type: Decision
title: "A rollback past production's storage protection is documented, not blocked"
date: 2026-12-17
state: answered
chose: benjamin
asked: chat
options:
  - "Document it"
  - "Block it in code"
recommended: "Document it"
answer: "Document it"
---

# A rollback past production's storage protection is documented, not blocked

I chose; the agent recommended the same. My words: "just document it for now".

## Question

Production's database and model Worker carry `RemovalPolicy.protect` in the deployed code. A rollback to a release
built before that deploys without it: Alchemy records `destroy` on both resources, and the Worker provider uploads the
model Worker without its check against deleting a Durable Object class. Should a rollback that drops the protection
be refused in code (the production plan check, or the provider keeping the saved policy), or only documented?

## Answer

Document it. `docs/operations.md` says a rollback to a release older than the protection removes it, and that its
plan is reviewed for each of production's four classes before it is approved.

## Rationale

A forward release already keeps the protection. A rollback is a deliberate act Benjamin approves, with its plan
shown, so a written rule covers it for now. Refusing it in code means changing the patched Alchemy CLI or the
plan check, which is more work than the risk asks for today.

Rejected: blocking it in code.

## How to reverse

A new decision to enforce it: the production plan check refuses a plan whose model Worker or database loses
`protect`, or the provider keeps a saved `protect` against the declaration.
