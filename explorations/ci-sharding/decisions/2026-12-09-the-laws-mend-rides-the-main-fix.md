---
type: Decision
title: "The mend of step 3a's two root-law failures is cherry-picked into the pull request that repairs main"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Cherry-pick into your main-fix PR"
  - "I push it as its own PR now"
  - "Hold it until main is green"
recommended: "Cherry-pick into your main-fix PR"
answer: "Cherry-pick into your main-fix PR"
decides: goals/ci-plan#3a
---

Step 3a (#1391) was merged by the drain as 16a7ca79c while its run was red, so `main` failed two root laws:
`misused-spread:check` on two spreads of a class instance in `packages/tooling/tool/cli/test/CiPlan.test.ts`, and
`docs:check` on the order of two entries in `docs/laws.md`.

The mend is one commit, d5af20095 on the local branch `fix/ci-plan-laws-mend`. Pushes were frozen while `main` was
repaired in one pull request, so the choice was how the commit reaches `main`.

Benjamin chose that the pull request repairing `main` takes the commit, so `main` goes green in one merge and
nothing else is pushed meanwhile. If that pull request lands without it, the branch is pushed as its own pull
request once `main` is green.
