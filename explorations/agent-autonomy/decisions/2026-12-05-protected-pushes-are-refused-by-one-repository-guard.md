---
type: Decision
title: "Tag and release pushes are refused by one guard in this repository"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/standing-authority#2
options:
  - "Fix the repo hook + pre-push"
  - "Rely on GitHub rulesets"
  - "Fix each harness separately"
recommended: "Fix the repo hook + pre-push"
answer: "Fix the repo hook + pre-push"
---

# Tag and release pushes are refused by one guard in this repository

## Question

The runtime proof, with every protected case run as a dry run, found three gaps: the repository's Claude Bash hook let a tag pushed by bare name through, the lefthook pre-push publication step let the release-branch and tag dry runs through, and Grok Build in T3 ran raw protected pushes without asking. How are they closed?

## Answer

I chose one guard in this repository; the agent recommended the same. The Claude Bash hook and the pre-push publication step refuse tag and `release/*` refspecs whatever the harness, so every runtime is covered at once. The change lands through a pull request and CI.

## How to reverse

Rely on GitHub's rulesets alone, or patch each harness's own rules.
