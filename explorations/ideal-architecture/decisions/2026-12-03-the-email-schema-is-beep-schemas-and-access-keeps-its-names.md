---
type: Decision
title: "The email schema is @beep/schema's, vendored; access keeps AccountEmail and SignUpEmail as names over it"
date: 2026-12-03
state: answered
---

Asked by dialog on 2026-12-03, for the goal [`redacted-audit`](../../../goals/redacted-audit/SPEC.md). I chose; the
agent recommended the same. I raised it: the two schemas looked misplaced in access.

- Question: whether the email schema comes from `@beep/schema`. beep-effect's `@beep/schema/Email` has `EmailString`
  (trim, lowercase, RFC 5322, a branded string) and `Email` (the same, Redacted); neither is vendored here.
  `AccountEmail` accepts anything with one `@`, no spaces and at most 254 characters and keeps the case as typed;
  `SignUpEmail` trims and lowercases and checks nothing.
- Answer: "Vendor it; access keeps thin names (Recommended)". A vendor sync brings `Email.ts` and its internal file
  into `@beep/schema`. `AccountEmail` ("the email an account signs in with") and `SignUpEmail` ("the key sign-up
  compares") stay in access as names over the kit's schema, with no check of their own.
- What changes for a person: an email is lowercased when decoded and checked against RFC 5322, so an address accepted
  today could be refused. Before the step is built, the stored and seeded emails that would decode differently are
  counted and brought to me; none is changed without that.
- Rejected: deleting the access names (the contract loses the words that say which email it is); vendoring but
  keeping today's looser rules (two email rules side by side); leaving the schemas hand-rolled in access.
- Reverse: the two files take their own checks back and the kit's `Email` stays for other code.
