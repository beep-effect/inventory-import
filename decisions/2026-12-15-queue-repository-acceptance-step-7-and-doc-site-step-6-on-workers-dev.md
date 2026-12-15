---
type: Decision
title: "Queue repository-acceptance Step 7 after staging activation and verify doc-site Step 6 on workers.dev first"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Queue repository-acceptance Step 7 after #1932 activates staging, and verify doc-site Step 6 on staging workers.dev first (no DNS writes) -- Closes repository-acceptance cleanly and proves apps/docs in the staging stack without touching beep-effect.com DNS records."
  - "Queue both after #1932 and restore DOCS_PUBLIC_HOSTNAME (docs-staging.beep-effect.com) with its staging DNS record -- Uses the hostname previously authorized after #1087 so doc-site Step 6 closes end-to-end on docs-staging.beep-effect.com."
  - "Queue repository-acceptance Step 7 only and hold doc-site Step 6 -- Focus isolated staging on closing repository-acceptance first and revisit doc-site hostname deployment later."
  - "Hold both until consoles-as-code and better-auth-api Step 12 finish -- Avoid overlapping work on isolated staging until those close."
recommended: "Queue repository-acceptance Step 7 after #1932 activates staging, and verify doc-site Step 6 on staging workers.dev first (no DNS writes) -- Closes repository-acceptance cleanly and proves apps/docs in the staging stack without touching beep-effect.com DNS records."
answer: "Queue repository-acceptance Step 7 after #1932 activates staging, and verify doc-site Step 6 on staging workers.dev first (no DNS writes) -- Closes repository-acceptance cleanly and proves apps/docs in the staging stack without touching beep-effect.com DNS records."
---

# Queue `repository-acceptance` Step 7 after staging activation and verify `doc-site` Step 6 on `workers.dev` first

I chose; the agent recommended the same.

## Question

Once PR #1932 merges and activates isolated staging with the retained 30,000 ms CPU limit, both [goals/repository-acceptance](../goals/repository-acceptance/PLAN.md) Step 7 (closing rerun) and [goals/doc-site](../goals/doc-site/PLAN.md) Step 6 (its single remaining unchecked box, where `DOCS_PUBLIC_HOSTNAME` was unset during the PostgreSQL cutover to avoid live DNS writes) unblock. How should both run?

## Answer

Queue repository-acceptance Step 7 after #1932 activates staging, and verify doc-site Step 6 on staging workers.dev first (no DNS writes) -- Closes repository-acceptance cleanly and proves apps/docs in the staging stack without touching beep-effect.com DNS records.

## Rationale

Waiting for #1932's merge and staging activation avoids competing deployments against `staging-remediation`, closes `repository-acceptance` Step 7 against the activated Postgres-backed staging stack, and verifies `apps/docs` in staging on `workers.dev` first while strictly respecting the hard stop on DNS writes.

- **Rejected — Restore `DOCS_PUBLIC_HOSTNAME` (`docs-staging.beep-effect.com`) with its staging DNS record right now:** Introduces DNS changes before proving the staging `apps/docs` deploy cleanly on `workers.dev`.
- **Rejected — Queue `repository-acceptance` Step 7 only and hold `doc-site` Step 6:** Unnecessarily leaves `doc-site`'s sole remaining acceptance criterion open when it can be proved without DNS writes.
- **Rejected — Hold both until `consoles-as-code` and `better-auth-api` Step 12 finish:** Delays closing `repository-acceptance` and proving `doc-site` longer than needed once `#1932` activates staging.

## How to reverse

Record a new decision authorizing `DOCS_PUBLIC_HOSTNAME` DNS setup for `docs-staging.beep-effect.com`, or adjust the staging deployment queue in [goals/doc-site](../goals/doc-site/PLAN.md) and [goals/repository-acceptance](../goals/repository-acceptance/PLAN.md).
