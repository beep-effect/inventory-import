---
type: Decision
title: "Google and Microsoft open a verified account only"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Verified to verified"
  - "Link from settings only"
  - "Providers may create accounts"
recommended: "Verified to verified"
answer: "Verified to verified"
decides: goals/better-auth-plugins#9
---

# Google and Microsoft open a verified account only

**Question.** When someone signs in with Google or Microsoft and an Inventory account already has that email address, what happens?

**Answer.** I chose Verified to verified. The agent recommended the same.

**Rationale.** When the provider says the address is verified and the Inventory account's address is verified, the same account opens, with its memberships, drafts and attribution. An unverified Inventory account is refused and told to sign in with its password. Google and Microsoft never create an account: sign-up stays as `SIGN_UP` says.

**Reversal.** A later decision can require a person to connect a provider from their account page first, or let a provider create accounts where sign-up allows it.
