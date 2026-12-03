---
type: Decision
title: "A sign-up list holds only emails, or a lone open or closed; any other word stops the deploy"
date: 2026-12-03
state: answered
---

Asked by dialog on 2026-12-03, for step 3 of the goal [`redacted-audit`](../../../goals/redacted-audit/PLAN.md). I
chose; the agent recommended the same. It widens
[a SIGN_UP entry that is no email stops the deploy](2026-12-03-a-sign-up-entry-that-is-no-email-stops-the-deploy.md).

- Question: what a word of `SIGN_UP` with no `@` does. Today the Worker drops it silently: `dana, ana@x.test` invites
  only ana, and `open, ana@x.test` invites only ana, with sign-up still by invitation.
- Answer: "Stop on any stray word (Recommended)". The deploy stops on any word other than a lone `open` or `closed`,
  saying which entry, counted from 1 over the words split at commas and spaces as the Worker splits them, and never
  the email: "Production's sign-up list has an entry that is not an email: entry 2 of SIGN_UP." The Worker's decode
  refuses the same list.
- Rejected: stopping only on words with an `@` the kit refuses, and dropping the rest silently.
- Reverse: words with no `@` are dropped again, as before.
