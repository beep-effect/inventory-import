---
type: Decision
title: "Where a repository has no CI, the orchestrator's read stands in for the gate"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Agent merges after reading the diff"
  - "I review and merge these"
  - "Docs-only yes, code no"
recommended: "Agent merges after reading the diff"
answer: "Agent merges after reading the diff"
decides: explorations/agent-autonomy
---

[Merging through the gate when green](2026-12-04-agents-merge-through-the-gate-when-green.md) covers a repository
with checks. The AI hub and DankStation Ops run no pipeline, and dankserver has a reviewer bot only.

I chose; the agent recommended the same. In a repository with no CI, the orchestrating agent reads the whole diff
of a request an agent opened, merges it and tells me after. The hard stops and each repository's own limits on
production hosts still hold.
