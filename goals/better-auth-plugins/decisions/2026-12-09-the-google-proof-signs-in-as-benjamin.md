---
type: Decision
title: "The Google proof signs in with one of Benjamin's own accounts"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Dedicated test account"
  - "One of my own accounts"
  - "Hold the Google proof"
recommended: "Dedicated test account"
answer: "One of my own accounts"
decides: goals/better-auth-plugins#9
---

# The Google proof signs in with one of Benjamin's own accounts

**Question.** Which Google account signs in to the integration stage for the Google proof?

**Answer.** I chose "One of my own accounts"; I chose against the recommendation. Agents cannot create a Google
account: Google asks for phone verification and a CAPTCHA. My address is held only as the auth-integration
environment's secret `AUTH_INTEGRATION_GOOGLE_MEMBER`, which `trial --prepare` seeds as a verified member of Prairie
with no password, and it is added as a test user on the consent screen, which stays in Testing. I sign in by hand
once. The Google rows are proved once, by hand, and are not repeatable in CI.

**Not chosen.** "Dedicated test account" was recommended, but no agent can create one. "Hold the Google proof" would
leave step 9's Google rows unproved.
