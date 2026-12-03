---
type: Decision
title: "An email with no dot after the @ is refused at the box, by the kit's rule, on every screen"
date: 2026-12-03
state: answered
---

**Question (goal `redacted-audit`, step 2, the email count):** which rule the sign-in, sign-up and Add person boxes
apply once the email schema is `@beep/schema`'s. Today the sign-in and sign-up boxes take what the browser's own
`type="email"` check takes, so `dana@localhost` is sent, and Better Auth refuses it on the server with "the email was
not accepted". Add person looks it up and says "Nobody has signed up with dana@localhost yet." The kit's `Email`
refuses an address with no dot after the `@`. In the repository, one fixture input is of this kind, `dana@localhost`,
in two tests (the question said four; the recount is in the step's history); no stored account can be one, since
Better Auth's sign-up never stores one.

**Answer:** the kit's rule everywhere. I chose; the agent recommended the same (by dialog, 2026-12-03).

**What the person sees:** sign-in and sign-up refuse `dana@localhost` before sending, with the sentence the server's
refusal gives today, one round trip sooner. Add person says "Email was not accepted. Check it and try again." where
it said "Nobody has signed up with dana@localhost yet." Capitals and spaces around an email read as before: every
stored email is already lower case, and Add person's sentence already names the email lower-cased. No stored row
changes.

**Rejected:** keeping the browser's rule at the sign-in and sign-up boxes, with the kit's rule from the server inward
(two email rules side by side, and a refusal that waits for the server).

**Where:** step 3 of [`redacted-audit`](../goals/redacted-audit/PLAN.md): `BrowserEmail` in `SignIn.form.ts` and the
Add person form decode the kit's `Email`; their parity tests change with them.

**Reverse:** the sign-in form takes its browser-parity check back.
