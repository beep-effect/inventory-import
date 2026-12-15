---
type: Decision
title: "The models' Apis sign their receipts with one key the stack keeps"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
options:
  - "Shared ReceiptKey"
  - "Fix the test only"
  - "Split it out"
recommended: "Shared ReceiptKey"
answer: "Shared ReceiptKey"
---

I chose a shared ReceiptKey. The agent recommended the same.

Alchemy's domain refuses a read at once when `validate` refuses the key's current state and none of the read's
`atLeast` receipts was signed by a `Domain.ReceiptKey` the reading Api holds (Alchemy #2906). The models had no key, so
a member reading an import's status right after the catalog's server Api staged it was answered "not found" whenever
the view had not yet caught up. The ModelWorker test that stages an import and reads it at once won that race by
timing until the Alchemy pin moved to `f01970b`, whose Apis run one RPC dispatcher each; the app had the same race.

1. Every model's Apis, member and server, sign and check receipts with one key: `modelsOn` takes it as `receipts`
   and puts it in each built model's context.
2. The deployed model Worker reads it from its `RECEIPT_KEY` setting. The stack makes it with
   `Alchemy.Random("ReceiptKey", { bytes: 32 })` on the first deploy and keeps it in its state, as it keeps the
   sign-in secret, so every isolate signs with the same key.
3. A host whose Apis all run in one process (the tests, the site's in-process models) builds a random key of its own
   (`processReceiptKey`).

No stored record changes. A receipt signed before a key exists, or under another stage's key, is unsigned to the
Worker, and a read sent with it is judged as before.
