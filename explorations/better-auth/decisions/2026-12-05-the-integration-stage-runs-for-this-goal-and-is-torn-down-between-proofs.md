---
type: Decision
title: "The integration stage runs for this goal and is torn down between proofs"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, torn down between proofs"
  - "Yes, standing until the goal closes"
  - "Ask me before each run"
recommended: "Yes, torn down between proofs"
answer: "Yes, torn down between proofs"
decides: goals/better-auth-plugins#4
---

# The integration stage runs for this goal and is torn down between proofs

**Question.** The foundations trials each had a one-time approval for metered use of the existing Cloudflare preview subscription. May the dedicated `auth-integration` stage run once per plugin proof for this goal?

**Answer.** Benjamin chose Yes, torn down between proofs, as recommended.

**Rationale.** The stage is deployed from GitHub Actions when a slice is ready, its receipt is recorded, and every resource is removed with a provider readback. Usage stays inside the existing subscription's metering and the free tiers of Neon and Resend. No plan is bought or changed, and each run records what it used.

**Reversal.** A later decision can keep the stage standing, or require a word before each run.
