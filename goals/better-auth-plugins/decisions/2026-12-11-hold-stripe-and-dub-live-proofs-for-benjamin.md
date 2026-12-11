---
type: Decision
title: "Hold live Stripe and Dub proofs for Benjamin's return"
date: 2026-12-11
state: answered
chose: orchestrator
asked: delegated
options:
  - "Option 1: Hold live hosted proofs for Steps 18 and 19 until Benjamin returns (~2026-12-14) alongside Step 20 (staging cutover), keeping both doing with landed implementation (OrganizationBilling.config.ts, DubLead.config.ts) and slow-test evidence."
  - "Option 2: Move live Stripe and Dub proofs out of goals/better-auth-plugins now via delegated decision."
recommended: "Option 1: Hold live hosted proofs for Steps 18 and 19 until Benjamin returns (~2026-12-14) alongside Step 20 (staging cutover), keeping both doing with landed implementation (OrganizationBilling.config.ts, DubLead.config.ts) and slow-test evidence."
answer: "Option 1: Hold live hosted proofs for Steps 18 and 19 until Benjamin returns (~2026-12-14) alongside Step 20 (staging cutover), keeping both doing with landed implementation (OrganizationBilling.config.ts, DubLead.config.ts) and slow-test evidence."
decides: goals/better-auth-plugins
---

# Hold live Stripe and Dub proofs for Benjamin's return

**Question.** Steps 18 (`Stripe in test mode`) and 19 (`Dub`) in [PLAN.md](../PLAN.md) have landed plugin configurations and slow tests on `main`, but the `auth-integration` GitHub Actions environment and 1Password agent vaults hold no `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, or `DUB_API_KEY`. Should live proofs for Steps 18 and 19 wait for Benjamin's return or move out of the goal?

**Answer.** Option 1, as recommended, chosen by the orchestrator under Benjamin's delegation while he is away.

**Rationale.** `packages/access/host/src/OrganizationBilling.config.ts`, `packages/access/host/src/DubLead.config.ts`, and their slow tests (`OrganizationBilling.test.ts`, `OrganizationBilling.slow.test.ts`, `DubLead.slow.test.ts`) are already on `main`. Per [Stripe's proof uses Benjamin's account in test mode](../../../explorations/better-auth/decisions/2026-12-05-stripes-proof-uses-benjamins-account-in-test-mode.md), Stripe's test-mode proof uses Benjamin's own account, and the required secrets do not exist in agent vaults or `auth-integration`. Agents do not mint or create Stripe or Dub accounts or keys, so Steps 18 and 19 stay `doing` and wait alongside Step 20 until Benjamin returns (~2026-12-14).

**Reversal.** Resume live proofs once Benjamin supplies the `auth-integration` test-mode secrets or issues a new decision moving either integration out.
