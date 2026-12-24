---
type: Decision
title: "A release branch runs the CI steps it was cut with"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "Its own copy"
  - "Main keeps the old steps too"
  - "Stop patching 0.8 and 0.9"
recommended: "Its own copy"
answer: "Its own copy"
supersedes:
  - "decisions/2026-12-15-move-inventory-import-ci-to-aws-self-hosted-runners#a release branch calling main's copy of fleet-ci.yml"
---

# A release branch runs the CI steps it was cut with

## Question

A release branch runs its own CLI, and its CI steps came from `main`'s `fleet-ci.yml`. #2364 made those steps call
`ci work`, which releases 0.8 and 0.9 do not have, so a patch on either could not pass CI and could not reach production.
No patch was planned. CodeRabbit found it on #2364. Where should a release branch take its CI steps from?

## Answer

Benjamin chose "Its own copy"; the agent recommended the same.

A push to a `release/**` branch calls the `fleet-ci.yml` of that branch. Every other run still calls `main`'s copy.
The guard that refuses a release, and the deploy itself, still come from `main`. Releases 0.8 and 0.9 take the
change to `ci.yml` with their next patch, as [the release guide](../../../docs/releasing.md) says. Release 0.7 holds its
whole workflow already.

## Options

- **Its own copy.** A branch's tools and steps always match, and a change on `main` cannot break it. A repair of CI on
  `main` reaches a release branch only when someone carries it over.
- **Main keeps the old steps too.** A second, older copy of the steps for 0.8 and 0.9. The same break returns with the
  next change of `main`'s steps after a release is cut, and each needs one more copy.
- **Stop patching 0.8 and 0.9.** No code now, and the next release branch can break the same way.

## Reversing it

Remove the job `release` from `ci.yml` and the condition on the job `fleet`, and read `origin/main` for release branches in
`WorkflowCoverage.rules.ts`. A branch that already holds the change keeps its own copy until it picks the removal.
