---
type: Decision
title: "The Entra SSO proof signs in with Benjamin's existing tenant account"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "My existing tenant account"
  - "I'll add a test user"
  - "Hold the Entra proofs"
recommended: "My existing tenant account"
answer: "My existing tenant account"
decides: goals/better-auth-plugins#13
---

# The Entra SSO proof signs in with Benjamin's existing tenant account

**Question.** Which Entra account signs in to the integration stage for the OIDC and SAML single sign-on proofs?

**Answer.** I chose "My existing tenant account"; the agent recommended the same. The offered label named the account's
address; it is replaced here by a stand-in, and the address is held in the AUTH_INTEGRATION_ENTRA_MEMBER environment
secret. The account is one of my own work accounts in the Entra tenant the SSO apps are registered in. It is assigned
to the SAML enterprise app; the OIDC app is single-tenant, so it needs no assignment. Its email domain becomes
Prairie's verified domain on the integration stage only, held in the `AUTH_INTEGRATION_ENTRA_DOMAIN` environment
secret. I sign in by hand once per proof, once through OIDC and once through SAML. `trial --prepare` seeds the member
as a verified member of Prairie with no password.

**Not chosen.** "I'll add a test user" would add a user to the tenant for the proofs alone. "Hold the Entra proofs"
would leave step 13's Entra rows unproved.
