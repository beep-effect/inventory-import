---
type: Decision
title: "Sign-up refuses an email the kit refuses, even when sign-up is open"
date: 2026-12-03
state: answered
---

Asked by dialog on 2026-12-03, for step 3 of the goal [`redacted-audit`](../../../goals/redacted-audit/PLAN.md). I
chose; the agent recommended the same.

- Question: whether Better Auth's sign-up hook refuses an email the kit's `Email` refuses when `SIGN_UP` is `open`.
  Today the hook (`AuthOptions.config.ts`) decodes the email only under an invited rule, so on an open stage a direct
  call to the API could store `dana@ab-.test`, which zod takes and the kit refuses. Once emails are the kit's, that
  one row fails the organization's People list, the test-accounts offer and the model Worker's session.
- Answer: "Refuse everywhere (Recommended)". The hook decodes the email by the kit's rule whatever `SIGN_UP` says, and
  refuses one it does not read with "Email was not accepted. Check it and try again." No stored row changes; the
  sign-up form already refuses these shapes, so only direct API calls are affected.
- Rejected: leaving open sign-up to zod's rule.
- Reverse: the hook decodes the email only under an invited rule again.
