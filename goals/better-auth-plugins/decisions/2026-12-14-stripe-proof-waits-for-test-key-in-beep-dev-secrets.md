---
type: Decision
title: "Stripe test-mode proof waits for a test secret key or login in beep-dev-secrets"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
decides: goals/better-auth-plugins#18
options:
  - "Add a Stripe test-mode secret key (sk_test_...) or Stripe login to beep-dev-secrets so agents run the live proof"
  - "Credit OrganizationBilling.test.ts and OrganizationBilling.slow.test.ts and close Step 18 without a live Stripe run"
  - "Hold Step 18 open for Benjamin to run manually"
recommended: "Add a Stripe test-mode secret key (sk_test_...) or Stripe login to beep-dev-secrets so agents run the live proof"
answer: "Add a Stripe test-mode secret key (sk_test_...) or Stripe login to beep-dev-secrets so agents run the live proof"
---

# Stripe test-mode proof waits for a test secret key or login in `beep-dev-secrets`

I chose; the agent recommended the same.

## Question

[Step 18](../PLAN.md) (`Stripe in test mode`) already has `packages/access/host/src/OrganizationBilling.config.ts` and
slow tests on `main`, and [Stripe's proof uses Benjamin's account in test mode](../../../explorations/better-auth/decisions/2026-12-05-stripes-proof-uses-benjamins-account-in-test-mode.md)
routes the live run through his account, while [the December 14 delegation](2026-12-14-agents-run-stripe-and-dub-benjamin-runs-the-sign-ins.md)
assumed keys were already stored. Neither the agent 1Password vaults nor `auth-integration` hold a Stripe key or login.
How should Step 18 proceed?

## Answer

Benjamin will add a Stripe test-mode secret key (`sk_test_...`) or Stripe login to `beep-dev-secrets`. Once that item
is stored, agents create a test-mode product/price and webhook endpoint via Stripe's API, wire the `auth-integration`
environment, run the hosted checkout and signed-webhook proof at zero cost, and tear down the temporary test resources.
Step 18 stays `doing` until the key or login is added.

## Rationale

Stripe test mode has no plan cost, unlike Dub's Business gate, so adding a test-mode secret key or login to
`beep-dev-secrets` lets agents complete the full hosted Stripe acceptance check cleanly through the normal API and
webhook entry points.

## How to reverse

Record a new decision to credit `OrganizationBilling.test.ts` and `OrganizationBilling.slow.test.ts` or drop Stripe
from `goals/better-auth-plugins`.
