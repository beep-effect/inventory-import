---
type: Decision
title: "Only the authentication trial stage runs on GitHub-hosted Ubuntu"
date: 2026-12-16
state: answered
decides: goals/better-auth-plugins#18
chose: benjamin
asked: dialog
options:
  - "Run only the stage job on GitHub-hosted Ubuntu"
  - "Wait for approved Neon connectivity on AWS"
  - "Pause Step 18"
recommended: "Run only the stage job on GitHub-hosted Ubuntu"
answer: "Run only the stage job on GitHub-hosted Ubuntu"
---

# Only the authentication trial stage runs on GitHub-hosted Ubuntu

## Question

The [December 16 trial](../history/2026-12-16-stripe-trial-neon.md) timed out during the Neon migration.
How should the trial connect to PostgreSQL under the [AWS runner decision](../../../decisions/2026-12-15-move-inventory-import-ci-to-aws-self-hosted-runners.md)?

## Answer

Run the `auth-integration` stage job on GitHub-hosted Ubuntu within the existing Actions budget. Keep
provider checks and cleanup on the AWS fleet. Leave the spending limit unchanged.

## Rationale

The stage job needs TCP port 5432 for Neon migrations. The provider checks and teardown use provider
APIs that the fleet can reach. The trial can continue without changing the fleet's network rules.
Waiting for AWS connectivity or pausing the trial would defer the hosted proof.

## How to reverse

Once the fleet has approved PostgreSQL connectivity, move the stage job back to AWS and verify a full trial.
