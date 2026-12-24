---
type: Decision
title: "The five-minute goal's drafts are marked ready once their hosted checks pass"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "For this goal's PRs"
  - "Only #2368, this once"
  - "Run the full local check"
recommended: "For this goal's PRs"
answer: "For this goal's PRs"
decides: goals/five-minute-jobs
---

# The five-minute goal's drafts are marked ready on their hosted checks

## Question

A draft cannot merge. `bun run beep pr ready` runs every CI step on the workstation first, which Benjamin's rule against
local checks forbids, and the Bash hook refuses `gh pr ready`. How do the goal's pull requests stop being drafts?

## Answer

Benjamin chose "For this goal's PRs"; the agent recommended the same.

The agent marks #2368, #2367 and the documentation pull request ready directly, each only after its hosted checks pass
on its current commit. The `hold` label stays until the orchestrator says to queue it, and the merge gate and the queue
check it as before. The answer covers this goal's first stage and changes neither the command nor the hook.

## Options

- **For this goal's PRs.** The hosted checks are the evidence, and nothing runs on the workstation.
- **Only #2368, this once.** The question comes back for each of the other two.
- **Run the full local check.** Every CI step on the workstation for each pull request, against the rule.

## Reversing it

A new answered decision; the command and the hook are as they were.
