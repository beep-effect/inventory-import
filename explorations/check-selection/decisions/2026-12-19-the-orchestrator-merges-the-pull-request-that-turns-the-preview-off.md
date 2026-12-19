---
type: Decision
title: The orchestrator merges the pull request that turns the preview off
date: 2026-12-19
state: answered
chose: benjamin
asked: dialog
options:
  - "I'll merge it now"
  - "Orchestrator merges it"
  - "Not yet"
recommended: "I'll merge it now"
answer: "Orchestrator merges it"
---

# The orchestrator merges the pull request that turns the preview off

## Question

#2171 turns the preview off, and its checks passed but the preview, which fails until it lands. Benjamin had chosen to
merge it himself (`2026-12-19-benjamin-merges-the-pull-request-that-turns-the-preview-off`, in #2171), before
`main` is mended (`2026-12-19-the-pull-request-that-turns-the-preview-off-lands-before-main-is-mended`, in #2171).
Will he merge it now?

## Answer

Benjamin chose that the orchestrator merges it, against the recommendation that he press Merge himself. The
orchestrator merges #2171 once, outside the gate, with `gh pr merge --match-head-commit` on its checked head, on his
word for this pull request only. The gate is unchanged for every other pull request.

The other options: he merges it now on GitHub; or it waits, and the pull requests behind it with it.
