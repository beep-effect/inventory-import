---
type: Decision
title: "Cloudflare's invocation logs stay on until one live log is read for a cookie or an email"
date: 2026-12-03
state: answered
---

Asked by dialog on 2026-12-03, for the goal [`redacted-audit`](../../../goals/redacted-audit/SPEC.md), step 1
(ledger row A2). I chose; the agent recommended the same.

- Question: Cloudflare's invocation log keeps each request's headers in a redacted view, and which headers that view
  hides cannot be read in the installed code. If it keeps the session cookie, or on a preview the Access header
  naming the visitor's email, a secret and an email sit in Workers Logs for every signed-in request. I chose
  per-request invocation logs in `alchemy-uptake` step 8.
- Answer: "Read one live log first (Recommended)". Step 7 signs in on a deployed preview and reads one invocation log
  through Cloudflare's telemetry API. Only if a cookie or an email shows in the clear does it turn invocation logs
  off (console lines and traces stay) and record that. Until a preview deploys, the row stays open.
- Separate, and settled by [the span decision](../../observability/decisions/2026-11-29-spans-redact-search.md):
  the query string is taken out of Cloudflare's logs and traces with `observability.redactQueryString` (ledger row
  A1).
- Rejected: turning the logs off now (it reverses a choice without knowing whether anything leaks); leaving them
  unread.
- Reverse: the logs are turned off, or the read is dropped and the row recorded as unverified.
