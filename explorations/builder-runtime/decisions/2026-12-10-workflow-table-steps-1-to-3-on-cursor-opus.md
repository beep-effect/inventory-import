---
type: Decision
title: "workflow-table: steps 1 to 3 on Cursor's Opus lane"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
decides: goals/workflow-table
supersedes:
  - "explorations/builder-runtime/decisions/2026-12-10-workflow-table-steps-1-to-3-on-codex-the-runner-after-dec-13#which lane builds steps 1 to 3"
options:
  - "Steps 1–3 on Cursor Opus"
  - "Codex steps 1–2, rest Dec 13"
  - "Whole goal waits for Dec 13"
recommended: "Steps 1–3 on Cursor Opus"
answer: "Steps 1–3 on Cursor Opus"
---

# workflow-table: steps 1 to 3 on Cursor's Opus lane

## Question

Codex declined a third time, even for steps 1 to 3 alone: it would not write the `WorkflowRunner` contract of step 3.
How do steps 1 to 3 run?

## Answer

Steps 1–3 on Cursor Opus. I chose; the agent recommended the same. A headless `cursor-agent` lane on
`claude-opus-5-5-medium` (the Cursor seat, a pool apart from the capped Claude plan) builds steps 1 to 3 in one pull
request. Steps 0, 4 and 5 still wait for a Claude lane after 2026-12-13, as
[the earlier decision](2026-12-10-workflow-table-steps-1-to-3-on-codex-the-runner-after-dec-13.md) says.
