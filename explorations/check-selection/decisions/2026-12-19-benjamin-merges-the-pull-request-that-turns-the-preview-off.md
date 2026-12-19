---
type: Decision
title: Benjamin merges the pull request that turns the preview off
date: 2026-12-19
state: answered
chose: benjamin
asked: dialog
options:
  - "You merge #2171 in GitHub"
  - "Orchestrator merges it once"
  - "Gate allows a turned-off job"
recommended: "You merge #2171 in GitHub"
answer: "You merge #2171 in GitHub"
---

# Benjamin merges the pull request that turns the preview off

## Question

#2171 turns the preview job off
([the decision](2026-12-19-preview-and-deploys-are-off-while-the-app-is-local-only.md)), but CI's workflow calls
`fleet-ci.yml` as it is on `main`, so #2171's own run started the preview, and it failed. The merge gate counts every
job, so it refuses the one pull request that ends the red. How should #2171 land?

## Answer

Benjamin chose to merge #2171 himself on GitHub, once, when `main` is green and every check of #2171 but the preview
has passed (the agent recommended the same). The merge queue still checks it. The gate is unchanged, and every pull
request after it runs without the preview.

The other options: the orchestrator merges it once outside the gate; or the gate learns to pass a red job that the
pull request names and turns off, a lasting rule later pull requests could use.
