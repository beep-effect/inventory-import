---
type: Decision
title: "A SIGN_UP entry that is no email stops the deploy, named by its position"
date: 2026-12-03
state: answered
---

Asked by dialog on 2026-12-03, for step 2 of the goal [`redacted-audit`](../../../goals/redacted-audit/PLAN.md). I
chose; the agent recommended the same.

- Question: what an entry of `SIGN_UP` does when the kit's `Email` refuses it. Today any word with an `@` is an
  invitation, so a mistyped entry (`dana@localhost`, `ana@example`) never matches anyone and nothing says so. Once
  `SignUpEmail` is a name over the kit's `Email`, the Worker decodes `SIGN_UP` at start and would refuse the whole
  setting, and sign-in would fail for everyone. `SIGN_UP` is a GitHub secret, so how many entries it holds today was
  not counted.
- Answer: "Stop the deploy (Recommended)". The deploy decodes `SIGN_UP` by the kit's rule before it ships, as it
  already does `PREVIEW_ACCESS`, and stops with a sentence naming which entry, by its position and never by the email,
  is not an email. A Worker never starts with a list it would refuse.
- Rejected: dropping a bad entry and saying how many were dropped, by position (a typed invitation is lost quietly
  in a passing deploy).
- Where: step 3 (`SignUpEmail` over the kit's `Email`) and the stage plan in `packages/infra/src/Stage.schema.ts`.
- Reverse: the deploy passes `SIGN_UP` on unread, and the Worker's decode decides.
