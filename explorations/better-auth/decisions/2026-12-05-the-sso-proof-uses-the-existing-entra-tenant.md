---
type: Decision
title: "The SSO proof uses the existing Entra tenant"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "The existing Entra tenant"
  - "A new free Okta developer org"
  - "A test provider on the stage"
recommended: "The existing Entra tenant"
answer: "The existing Entra tenant"
decides: goals/better-auth-plugins#13
---

# The SSO proof uses the existing Entra tenant

**Question.** The SSO proof needs a real identity provider with one synthetic test person in it. Which one?

**Answer.** Benjamin chose The existing Entra tenant, as recommended.

**Rationale.** One synthetic test user and two enterprise applications, one OIDC and one SAML, are added to the tenant already held in 1Password and removed after the receipt. This is Benjamin's word for adding and later removing that one synthetic account in his tenant, and for nothing else there.

**Reversal.** Remove the user and both applications; a later proof can use another provider.
