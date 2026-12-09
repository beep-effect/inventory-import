---
type: Decision
title: "guardBrowser refuses a browser launched before the lock"
date: 2026-12-05
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Refuse unlocked browsers"
  - "Keep and document"
  - "Intercept first"
recommended: "Refuse unlocked browsers"
answer: "Refuse unlocked browsers"
---

# guardBrowser refuses a browser launched before the lock

I chose; the agent recommended the same.

After the fifth review's install race was fixed, the guard installs only on contexts created offline. `guardBrowser`
can still be called on a non-persistent browser before it has any Playwright context. Chrome's own default context
there cannot be launched offline, so a page made in it through a DevTools session saved before the lock could send
until the guard's request interception started. `map test` does not use this path: it guards each context, created
offline.

- `guardBrowser` guards only a browser that a client already locked made. Any other browser is closed, refused with a
  named reason, and nothing is locked.
- Attack case: a browser launched before the lock, with a DevTools session saved, is refused with that reason, and
  nothing it sends reaches the server.
- The runtime-lock case, whose premise is a browser launched before the lock, now uses the lock alone
  (`guardClient`): each context the spec makes is guarded as it is made.
