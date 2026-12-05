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

## Hosted account readback

On December 5 the Alchemy plan created the GitHub environment, two secret bindings and two variables. GitHub reported one permitted deployment branch, `main`. The preview Cloudflare credential and a dedicated key for the free Neon organization were supplied through secret references.

The [hosted account check](https://github.com/beep-effect/inventory-import/actions/runs/47507186709/job/145634038259) passed on `6d12c2f6e209205bf88a8db1a50cdf6721274345`. The Actions job took 30 seconds. Distilled read the configured Cloudflare account and Neon organization and checked the plan. This provider read allocated no trial project or Workers. The environment and credential bindings remain available for the stage proof. A billed amount was unavailable.
