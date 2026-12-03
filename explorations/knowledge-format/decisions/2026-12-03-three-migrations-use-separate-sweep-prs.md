---
type: Decision
title: Three knowledge-format migrations use separate sweep pull requests
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - Use separate sweep PRs
  - Use one PR per step
recommended: Use separate sweep PRs
answer: Use separate sweep PRs
reversal: Ask Benjamin for an exception to the sweep standard for a named migration.
---

Question: how should the one-pull-request step convention apply to steps 6 and 7 of [documents-graph](../../../goals/documents-graph/PLAN.md) and step 2 of [terms](../../../goals/terms/PLAN.md), when the [sweep standard](../../../docs/standards/sweeps.md) requires the command to land first?

Answer: “Use separate sweep PRs (Recommended) — land each tested command first, then review its generated changes separately on fresh main.” I chose; the agent recommended the same.

Rationale: reviewers can verify the command and its tests before reviewing the files it writes. Each of these three steps finishes when both pull requests have merged. The alternative was to review the command and its generated changes together as an exception to the sweep standard.
