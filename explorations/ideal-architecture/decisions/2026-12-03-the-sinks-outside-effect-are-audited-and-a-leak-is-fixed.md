---
type: Decision
title: "The four sinks outside Effect are audited by redacted-audit, and a traced leak of a secret or an email is fixed there"
date: 2026-12-03
state: answered
---

Asked by dialog on 2026-12-03, for the goal [`redacted-audit`](../../../goals/redacted-audit/SPEC.md). I chose; the
agent recommended the same.

- Question: whether four sinks no `Redacted` type reaches belong to the goal: Cloudflare's invocation logs and
  traces (turned on in `Inventory.stack.ts`); Better Auth's logger, which writes through `console` in the Worker
  because none is set; the deploy workflow printing the Alchemy plan into the public Actions log, where the
  preview's access emails are opened for the Access policy; review progress and assistant prompts left in browser
  storage after sign-out.
- Answer: "Audit all four, fix what is a leak (Recommended)". Step 1 reads each to the end and gives it a verdict.
  A traced leak of a secret or an email is fixed in the goal. What would change a product behaviour (erasing saved
  progress at sign-out) comes back to me as its own question, with what the person would lose.
- Rejected: verdicts only; out of scope.
- Reverse: the four are named in the goal's Non-goals.
