---
type: Decision
title: "Fresh sign-in stays with the account that asked"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: explorations/auth-screens
options:
  - "Add server checks in PR 1"
  - "Keep the scope screen-only and hold the affected paths for a separate host fix"
recommended: "Add server checks in PR 1"
answer: "Add server checks in PR 1"
---

**Decision**

[The prompt in place](2026-12-16-a-fresh-sign-in-is-asked-in-place.md) originally called for screen code only.
A second tab can switch accounts between the browser's identity check and the next request. Better Auth can
replace a remembered session before the browser sees which account supplied a passkey.

**Answer**

Benjamin chose to add server checks in the first pull request. The server must reject a different account before
it changes a session, restores the organization or retries the action. Keep the prompt over the original page.
The existing freshness window still applies.

**Why**

A check after the response cannot undo a replaced session. Holding these paths for a separate host fix would
leave the person unable to finish the action.

**Reverse**

A new decision naming how the other accounts stay signed in and unchanged.
