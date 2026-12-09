---
type: Decision
title: "A ruleset lets only the merge queue create or push to gh-readonly-queue branches, before the cache-write environment admits them"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Ruleset, then policy"
  - "Add the policy as is"
  - "Hold step 2"
recommended: "Ruleset, then policy"
answer: "Ruleset, then policy"
decides: goals/ci-plan#2
---

# Only the merge queue creates its branches

## Question

For the merge group to write the shared cache, the `turbo-cache-write` environment must admit
`gh-readonly-queue/main/*` ([decision](2026-12-05-the-merge-group-forces-and-writes.md)). The lane building it could
not establish that only GitHub's merge queue can create such a branch: GitHub's documentation does not say so, and
one community report says people with write access could push to them. How is the environment to admit those refs?

## Answer

Benjamin chose "Ruleset, then policy"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **Ruleset, then policy.** First a ruleset that lets only the GitHub Merge Queue app create or push to a branch under
  `gh-readonly-queue/`, then the environment's branch policy. Two settings changed through the API and read back into
  the pull request, and both declared in the stack.
- **Add the policy as is.** Anyone with write access could create such a branch and write to the shared cache; today
  that takes a push to `main`.
- **Hold step 2.** Nothing live changes, and main's push keeps forcing and writing.

Recommended: the first.

The rule covers a push to an existing queue branch as well as its creation: a commit pushed onto one could carry a
workflow that runs with the write token, which is the route the choice closes (the agent's reading of the answer,
when the lane building it asked on 2026-12-05).

## Reversing it

The environment's policy is removed first, then the ruleset; the workflow's expressions go back to a push to `main`.
