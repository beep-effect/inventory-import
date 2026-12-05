---
type: Decision
title: "The model Worker resolves the session from the forwarded cookie"
date: 2026-11-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Forward the cookie and page-member header"
  - "Trust the member resolved by the site"
recommended: "Forward the cookie and page-member header"
answer: "Forward the cookie and page-member header"
governs:
  - apps/model/test/support/signIn.ts
---

The site forwards the person's cookie and page-member header over the service binding. The model resolves the
session before handling the call. Tests use a cookie issued by the site to exercise the two session services together.

[Original choice](../DECISIONS.md#2026-11-26--move-2-second-round-who-asks-staging-what-a-call-keeps-the-count)
