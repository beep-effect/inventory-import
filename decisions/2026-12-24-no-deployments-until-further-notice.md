---
type: Decision
title: "This repository makes no deployments until further notice"
date: 2026-12-24
state: answered
chose: benjamin
asked: chat
options:
  - "No deployments until further notice"
  - "Only production waits"
recommended: "No deployments until further notice"
answer: "No deployments until further notice"
supersedes:
  - "explorations/agent-autonomy/decisions/2026-12-04-agents-deploy-and-configure-all-but-production#agents deploy staging, previews and the GitHub stack"
  - "explorations/check-selection/decisions/2026-12-19-preview-and-deploys-are-off-while-the-app-is-local-only#production stays as it was, and how to deploy again"
governs:
  - packages/infra/src/internal/deploymentsPaused.ts#DeploymentsPaused
  - packages/infra/src/internal/deploymentsPaused.ts#whileDeploymentsArePaused
  - packages/tooling/tool/cli/src/commands/Infra/Infra.command.ts#infraSetupCommand
---

# This repository makes no deployments until further notice

**Question.** The app's production, staging and previews are torn down. May anything still deploy from this
repository?

**Answer.** No, until I say otherwise. I said it in chat: "make explicit that this repo doesn't do any further
deployments until further notice". No options were put to me; the labels above are the agent's reading of it. It
covers every stage and every stack, production and the GitHub stack included, by an agent, a workflow or a person. It
pauses every earlier leave to deploy, in any page, goal or decision. The app runs on a person's own machine
(`bun run dev`). Changing an account setting through its API is not a deployment and stays as it was.

**What holds it.**

- The four stacks that can reach an account refuse `alchemy deploy` before they open a state store or a provider.
  `alchemy plan` and `alchemy destroy` still run.
- `bun run beep infra setup` refuses every run but `--dry-run`.
- Every job that deploys, removes a stage or clears a release has a condition that begins `false &&`. A test reads
  every workflow and fails on a deploying job that is on.
- The deploy and hosted-trial workflows are disabled on GitHub, and [the deploy tokens are
  revoked](2026-12-24-the-deploy-tokens-are-revoked.md).

It does not hold a checkout older than this decision, `wrangler` run by hand, or Alchemy's commands that never run the
stack (`alchemy state bootstrap`, `alchemy drift --repair`). The rule covers those too; no check does.

**What was there on 2026-12-24.** The site, the model Worker and the database were gone from production and staging,
and both addresses no longer resolved. Three things were left in the accounts: the state store, workflow definitions
with no runs, and [the agent record's Worker](2026-12-24-the-agent-record-worker-keeps-running.md). The state store
still lists 18 production resources that no longer exist.

**Rationale.** The app has run only on a person's own machine since 2026-12-18, yet this repository still told agents
to deploy staging, previews and the GitHub stack, and its production job was still on.

**Reversal.** A new decision of mine that names what may deploy. Then:

1. Clear the 18 stale production records from the state store, or the first production plan is wrong.
2. Take `whileDeploymentsArePaused` off the stacks, and the refusal out of `infraSetupCommand`.
3. Take `false &&` out of the conditions in `fleet-ci.yml`, `fleet-deploy.yml` and `fleet-auth-integration.yml`, and
   out of `packages/tooling/tool/cli/test/DeployWorkflow.test.ts`.
4. Make new deploy tokens, store them in 1Password and in GitHub's environments, and make a new sign-in database for
   staging.
5. Enable the deploy and hosted-trial workflows on GitHub, and set `STAGING_DEPLOY_ENABLED` for staging.
6. Take the standing rule out of `AGENTS.md`, and the notices out of `CLAUDE.md` and `docs/`.
