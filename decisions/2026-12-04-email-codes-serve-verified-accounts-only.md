---
type: Decision
title: "Sign-in codes serve verified accounts only"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: goals/auth-provider-foundations#5
options:
  - "Keep Better Auth's rule"
  - "Verified accounts only"
recommended: "Keep Better Auth's rule"
answer: "Verified accounts only"
---

# Sign-in codes serve verified accounts only

**Question.** Better Auth's email-code plugin treats an account whose address was never verified (every account made
by sign-up) in a particular way: the first time it signs in by code, its password is deleted, its other sessions end
and its address is marked verified. Seeded approved accounts are verified and are not affected. What should happen to
unverified accounts?

**Answer.** I chose Verified accounts only. The agent recommended Keep Better Auth's rule.

**Rationale.** An unverified account is sent no code and keeps its password and sessions. It can use codes only once
its address is verified some other way. Asking for a code and signing in with one get the same answers as an unknown
address gets, so whether an account exists stays hidden. This sits on top of the
[existing-account decision](2026-12-03-first-email-otp-existing-account.md).

**Reversal.** A later decision can admit unverified accounts, under Better Auth's rule or under a linking rule of its
own.

## Adoption

Benjamin chose “Adopt after CI” for this email sign-in change. Adoption requires a hosted result on the combined PR for the regression that withholds a code from an unverified account, refuses its correct code and preserves its password and existing session. The PostgreSQL trial and hosted deployment retain their [separate acceptance criteria](../goals/auth-provider-foundations/SPEC.md).

The condition was met on combined PR head `346b431aa`. All eight email-code tests passed, including the unverified-account case. Benjamin’s adoption applies to verified-only email sign-in. [Hosted regression](https://github.com/beep-effect/inventory-import/actions/runs/47292956512/job/144906610374)
