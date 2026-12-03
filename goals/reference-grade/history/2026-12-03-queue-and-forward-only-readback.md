---
type: History
title: "Merge queue and reference branch on December 3"
description: "The effective main rules, the declared merge queue and the latest observed forward move of the reference branch."
---

# Merge queue and reference branch on December 3

The repository is public and belongs to the beep-effect organization. The stack declares a merge queue on main with merge method `MERGE` (commit `c794147ad`). The CI workflow accepts `merge_group`. GitHub's GraphQL query for main's merge queue returned null. The active [main ruleset](https://github.com/beep-effect/inventory-import/rules/28105025) requires pull requests and status checks and refuses deletion and rewrites. Deployment and the proof with two conflicting pull requests still wait for [Benjamin's decision on timing](../../../explorations/ideal-architecture/decisions/2026-11-30-the-merge-queue-waits-for-the-move-to-beep-effect.md).

GitHub's [rule suite 5554003577](https://api.github.com/repos/beep-effect/inventory-import/rulesets/rule-suites/5554003577) recorded a passing update of `reference` from `b3f2bec6` to `55ba3096` by `github-actions[bot]`. The remote branch agreed. The [reference ruleset](https://github.com/beep-effect/inventory-import/rules/28639534) was active with deletion and non-fast-forward rules and zero bypass actors. The query for failed suites on that branch returned none. Evidence of a refused rewrite remains open. The [earlier CI runs](../PLAN.md#step-4-the-reference-point) cover a successful move and a skipped move.
