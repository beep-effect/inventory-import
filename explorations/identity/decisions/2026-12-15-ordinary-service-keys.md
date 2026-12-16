---
type: Decision
title: Use id across equivalent service constructors
date: 2026-12-15
state: answered
decides: goals/identity-keys
chose: benjamin
asked: dialog
options:
  - Keep $I.id for ordinary keys and close enforcement gaps
  - Add dedicated methods per service family
recommended: Keep $I.id for ordinary keys and close enforcement gaps
answer: Keep $I.id for ordinary keys and close enforcement gaps
---

I chose the recommended single spelling for ordinary service keys. Cover every equivalent constructor and
call form, including `Context.Service`, `Context.Reference`, HTTP and RPC middleware. A new verb per family
would give identical keys different spellings. Only [persisted request contexts](2026-12-15-compose-request-context-keys.md)
need a segment. Preserve the library constructors so Effect can still check declarations.
