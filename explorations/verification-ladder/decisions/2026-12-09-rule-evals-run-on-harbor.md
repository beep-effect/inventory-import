---
type: Decision
title: "Rule evals run on Harbor"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Harbor"
  - "claude plugin eval"
  - "Our own commands on agent-loop's record"
  - "Decide at agent-loop's replay step"
recommended: "Harbor"
answer: "Harbor"
decides: goals/agent-loop
---

# Rule evals run on Harbor

I chose; the agent recommended the same.

## Question

The [rule evals](2026-12-08-rule-evals-are-designed-here-and-built-in-agent-loop.md) are built as steps of
agent-loop, which has no replay runner yet. Which runner do they use?

## Answer

Harbor, called from a command of the repository's CLI. The pilot is its proof of fit: if it does not fit, the
question comes back to me.

## Rationale

A sceptic confirmed that Harbor's list of agents holds `claude-code`, `codex`, `cursor-cli`, `grok-build` and
`junie`, the five harnesses used here, so one runner measures a rule for each of them, with a task's isolation and
its hidden check already built.

`claude plugin eval --ablation with-without` has the two arms built in and runs Claude Code only. A runner of our
own on agent-loop's record would fit the record exactly and would be a second runner to build and keep.

Not checked: Harbor's fit and cost here. Nothing was installed. It runs each task in a container, which may put
the runs on a hosted runner and not on the workstation.

## How to reverse

A new decision that names another runner. The tasks, the rubric and the prune rule do not depend on the runner.
