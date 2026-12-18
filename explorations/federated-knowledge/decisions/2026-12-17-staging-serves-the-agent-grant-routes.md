---
type: Decision
title: "Staging serves the routes an agent is granted a token by"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/knowledge-surfaces#7
options:
  - "Open them on staging"
  - "Run step 7 on integration"
  - "Session on staging, CLI elsewhere"
recommended: "Open them on staging"
answer: "Open them on staging"
governs:
  - packages/access/host/src/TrialSignIn.route.ts
---

# Staging serves the routes an agent is granted a token by

## Question

Staging runs the PostgreSQL sign-in handler, which served the OAuth, MCP, device-grant and JWT key set routes only
where `AUTH_TRIAL_PLUGIN_ROUTES` is on, and the Worker refuses that switch anywhere but the integration stage. The D1
handler production runs serves those routes. So `bun run beep knowledge propose` could not be granted
`knowledge:propose` on staging: every one of those routes answered 404. How should the staging run proceed?

## Answer

I chose to open them on staging; the agent recommended the same. The PostgreSQL handler always serves the OAuth, MCP
and device-authorization routes, their metadata and the JWT key set, as the D1 handler already does. Admin, the
session token, Agent Auth, Stripe and OpenAPI stay on the integration stage alone. No stored data changes.

## Options not taken

- Run the staging run on the integration stage, where those routes are on: no code change, but not staging, and that
  stage may lack the knowledge model's GitHub settings.
- Propose and rule through a signed-in session on staging and prove the CLI's token on the integration stage: staging
  never sees an agent token.
