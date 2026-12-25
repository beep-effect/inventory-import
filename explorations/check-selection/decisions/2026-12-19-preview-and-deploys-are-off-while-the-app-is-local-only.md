---
type: Decision
title: The preview and the deploys are off while the app is local-only
date: 2026-12-19
state: answered
chose: benjamin
asked: dialog
options:
  - "Turn off Preview and deploys"
  - "Gate ignores Preview"
  - "Hold those PRs to Dec 24"
recommended: "Turn off Preview and deploys"
answer: "Turn off Preview and deploys"
superseded_by:
  - "decisions/2026-12-24-no-deployments-until-further-notice#production stays as it was, and how to deploy again"
---

# The preview and the deploys are off while the app is local-only

## Question

The app has been local-only since 2026-12-18, with its Cloudflare accounts spun down, so the pull request's preview
fails on every change that touches the app. The merge gate (`bun run beep pr merge`) counts every job of a pull
request's run, not only the ones `main` requires, so it refused #2168 and #2163 on that red alone, and would refuse
every later change to the app. How should the gate be unblocked?

## Answer

Benjamin chose to turn off the preview and the deploys (the agent recommended the same). The preview job in
`fleet-ci.yml`, and the preview's removal and the staging deploy in `fleet-deploy.yml`, start on no event while the
app is local-only: each job's condition begins `false &&`. Production stays as it was: it deploys only from a release
branch, and a release is Benjamin's.

The gate is unchanged and still counts every job. The preview starts only on a pull request, never in the merge
queue, so the merge-queue census of `goals/ci-plan` (December 16 to 23) is untouched. To deploy again, remove the
`false &&` from the three conditions and their copies in `packages/tooling/tool/cli/test/DeployWorkflow.test.ts`.

The other options: let `PrMerge.rules.ts` skip the preview while local-only, leaving it red on every pull request; or
hold every pull request that starts a preview until December 24.
