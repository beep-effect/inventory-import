---
type: Decision
title: "Three real waits in app-map's slow browser tests are excepted"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Grant for those three"
  - "Rewrite without waits first"
  - "Keep them failing"
recommended: "Grant for those three"
answer: "Grant for those three"
decides: goals/app-mapping-tools#24
---

# Three real waits in app-map's slow browser tests are excepted

I chose; the agent recommended the same.

## Question

App-map's slow browser tests have three real-time waits: two in `SignInBrowser.slow.test.ts` and one in the
wall-clock test helper. They wait on a real Chrome, so a test clock cannot stand in, and the `waits` law forbids real
waits in tests. Is there an exception for them?

## Answer

Yes, for exactly those three places, each entered in the waits law's ledger with its reason (it waits on a real
browser). Every other test keeps the rule.
