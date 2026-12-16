---
type: Decision
title: "PostgreSQL serves the integration stage, then staging"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Integration, then staging"
  - "Integration stage only"
  - "Every non-production stage"
recommended: "Integration, then staging"
answer: "Integration, then staging"
decides: goals/better-auth-plugins#4
---

# PostgreSQL serves the integration stage, then staging

**Question.** Better Auth's SCIM and SSO need PostgreSQL, and production stays on D1 until a cutover is authorized. Until then, which stages run the new plugins on the PostgreSQL store?

**Answer.** Benjamin chose Integration, then staging, as recommended.

**Rationale.** A plugin with tables is built once, for PostgreSQL. Each is proved on the dedicated `auth-integration` stage, which Alchemy re-creates and removes after each receipt. Staging moves to PostgreSQL before the goal's reconciliation, as the rehearsal of a cutover. Previews and production keep today's sign-in on D1. The store is Neon's free plan through Hyperdrive on the account's existing Workers plan.

**Rejected.** The integration stage alone leaves no standing stage that shows the new sign-in. A Neon branch and Hyperdrive for every pull request's preview adds resources to create and clean per pull request.

**Reversal.** A later decision moves previews, or holds staging on D1. A production cutover has its own decision either way.
