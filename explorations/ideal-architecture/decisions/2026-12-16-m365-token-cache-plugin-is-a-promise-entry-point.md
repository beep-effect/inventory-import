---
type: Decision
title: "m365's MSAL token-cache plugin is a Promise entry point"
date: 2026-12-16
state: answered
decides: goals/knowledge-substrate-ports#9
chose: benjamin
asked: dialog
options:
  - "Add the entry point"
  - "Drop the persistent token cache"
recommended: "Add the entry point"
answer: "Add the entry point"
---

# m365's MSAL token-cache plugin is a Promise entry point

I chose; the agent recommended the same.

## Question

Wave F, m365: MSAL takes a token-cache plugin whose hooks, `beforeCacheAccess` and `afterCacheAccess`, it calls and
awaits as Promises. The driver's hooks read and save the cache through Effects, so their file runs an Effect as a
Promise, which the Promises law allows only in a file its `promiseEntryPoints` list names. Add the file to that list,
as Better Auth's hooks are, or drop the persistent token cache so that every new process signs in again?

## Answer

Add the entry point. `promiseEntryPoints` gains `packages/drivers/m365/src/internal/msalCachePlugin.ts`, with the
reason that MSAL calls the token-cache plugin hooks and awaits them. m365 keeps upstream's persistent token cache, from
a host-owned store or the optional encrypted file.
