---
type: Decision
title: "A stored email the kit refuses is an accepted risk; no stage is counted before step 3"
date: 2026-12-03
state: answered
---

Asked by dialog on 2026-12-03, for step 2 of the goal [`redacted-audit`](../../../goals/redacted-audit/PLAN.md). I
chose; the agent recommended the same.

- Question: whether step 3 waits for a count of the deployed stages' stored emails. Every stored account came
  through Better Auth's sign-up (better-auth 1.7.29: `z.email()` of zod 4.6.7, then `toLowerCase()`), or is one of
  the five seeded test accounts. Zod accepts three shapes the kit's `Email` refuses: a domain label ending in `-`
  (`dana@ab-.test`), a label over 63 characters, an address over 254. The browser's email box refuses all three, so
  only a direct call to the API could have stored one. After step 3, such a person's session would fail to decode.
  No stage's `user` table can be read from the development guest.
- Answer: "Accept, record it (Recommended)". Step 3 goes ahead without a count; the step's history names the shapes
  and says no stage was read.
- Rejected: a read-only count of each stage's `user` emails the kit refuses, by someone with stage access, before
  step 3 merges.
- Reverse: a count is taken before the next deploy of a stage, and any such account is named to Benjamin.

## Widened, 2026-12-03 (step 3)

Asked again by dialog for step 3, once its reader found the effect wider: one stored email the kit refuses fails the
whole organization's People list (each `Person` row is decoded), the test-accounts offer (`AccountRow`) and the model
Worker's session (`AuthSession`), not only that person's sign-in. I chose "Accept, record wider (Recommended)": the
same three shapes, unreachable through the screens; no code for it. Rejected: decoding such an email as "Not set";
counting a stage before step 3 merges. New accounts can no longer take these shapes:
[sign-up refuses an email the kit refuses, even when open](2026-12-03-sign-up-refuses-an-email-the-kit-refuses-even-when-open.md).
