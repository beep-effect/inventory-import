---
type: Decision
title: "Sign-out can read my member ID in each organization"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
decides: goals/redacted-audit#7
options:
  - "Allow the optional member ID"
  - "Keep the session response unchanged and clear organizations this browser can identify"
recommended: "Allow the optional member ID"
answer: "Allow the optional member ID"
---

I chose to let each organization choice in the session response include my own member ID. Sign-out uses it
to find and erase the browser progress I kept in an organization I switched away from. The field is optional
so the app can read older session responses. This is the exception to the audit's HTTP contract freeze.

[Sign-out storage decision](2026-12-03-sign-out-erases-what-the-browser-kept-and-asks-if-something-is-unsent.md).
