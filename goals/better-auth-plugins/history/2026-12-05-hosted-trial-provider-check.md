---
type: History
title: "Provider checks for the hosted authentication trial"
description: "How the main-only Actions environment is configured and how it checks the two trial provider accounts."
---

# Provider checks for the hosted authentication trial

The repository's trial environment has its own Alchemy stack and state. Supply the preview account identifier and deployment token, `AUTH_INTEGRATION_NEON_ORG` and the trial's `NEON_API_KEY` through the operator's secret references. Review the plan before applying it from the preview profile.

```sh
bunx alchemy plan packages/infra/src/AuthTrialWorkflow.stack.ts --stage auth-integration --profile inventory-preview
bunx alchemy deploy packages/infra/src/AuthTrialWorkflow.stack.ts --stage auth-integration --profile inventory-preview
```

Verify that the environment's deployment policy admits the `main` branch. Dispatch `auth-integration.yml` from that branch. Its provider check uses Distilled to compare the account IDs and verify the free Neon plan. The run records whether the credentials could read both accounts. The deployment, sign-in, usage and teardown receipts are collected during the plugin proof.
