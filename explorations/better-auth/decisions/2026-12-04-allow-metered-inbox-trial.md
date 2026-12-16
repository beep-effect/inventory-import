---
type: Decision
title: "Use the existing Cloudflare subscription for one inbox trial"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Run on existing plan"
  - "Wait for free capacity"
recommended: "Run on existing plan"
answer: "Run on existing plan"
supersedes:
  - "explorations/better-auth/decisions/2026-12-04-free-capacity-hosted-trial#zero incremental spend for the hosted inbox trial"
decides: goals/auth-provider-foundations#6
---

# Use the existing Cloudflare subscription for one inbox trial

Benjamin authorized metered usage on the existing Workers Paid subscription for one dedicated inbox trial, including deployment, repeat apply, sign-in and teardown. The operator records the billing evidence available. The free Neon organization and included Resend capacity serve this trial.
