---
type: Decision
title: "The Entra SSO proof signs in with one of Benjamin's own work accounts"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Dedicated test account"
  - "One of my own work accounts"
  - "Hold the Entra proof"
recommended: "Dedicated test account"
answer: "One of my own work accounts"
decides: goals/better-auth-plugins#13
---

# The Entra SSO proof signs in with one of Benjamin's own work accounts

**Question.** Which Entra account signs in to the integration stage for the OIDC and SAML single sign-on proof?

**Answer.** I chose "One of my own work accounts", in the Entra tenant the SSO apps are registered in; I chose against
the recommendation. The account is assigned to the SAML enterprise app; the OIDC app is single-tenant, so it needs no
assignment. Its email domain becomes Prairie's verified domain on the integration stage only. I sign in by hand once
per proof, once through OIDC and once through SAML. The address and the domain are held only in the auth-integration
environment's secrets `AUTH_INTEGRATION_ENTRA_MEMBER` and `AUTH_INTEGRATION_ENTRA_DOMAIN`; `trial --prepare` seeds the
member as a verified member of Prairie with no password.

**Not chosen.** "Dedicated test account" would add a user to the tenant for the proof alone. "Hold the Entra proof"
would leave step 13's Entra rows unproved.
