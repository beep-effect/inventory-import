---
type: Decision
title: "Route successors, documentation, weekly replay and domain work"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
options:
  - "Migrate successor and both loops with equivalent safeguards. Route domain work before launch and retain Fable medium only inside Claude. Replace conflicting model rulings"
  - "Migrate successor and domain dispatch only. Keep both loops on their existing subscription pins and preserve their rulings"
  - "Migrate successor, docs loop and domain dispatch. Keep the private weekly loop on its existing Opus subscription pin"
recommended: "Migrate successor and both loops with equivalent safeguards. Route domain work before launch and retain Fable medium only inside Claude. Replace conflicting model rulings"
answer: "Migrate successor and both loops with equivalent safeguards. Route domain work before launch and retain Fable medium only inside Claude. Replace conflicting model rulings"
decides: goals/agent-routing
governs:
  - packages/tooling/tool/agent-record/src/WeeklyLoop.task.ts
  - packages/tooling/tool/cli/src/commands/Docs/DocLoopFix.task.ts
supersedes:
  - "explorations/documentation/decisions/2026-12-03-the-loop-is-a-stale-queue-and-a-command-per-package#verifier and fixer model choices"
  - "explorations/documentation/decisions/2026-12-05-the-loop-fixer-runs-on-opus-on-the-anthropic-subscription"
  - "explorations/agent-metrics/decisions/2026-12-05-the-loop-runs-claude-opus#Claude-only model and harness choice"
---

# Route successors, documentation, weekly replay and domain work

## Question

Which automation and domain defaults should migrate?

## Answer

Select the successor provider and model together. Apply the ladder to the documentation lens, verifier and fixer and to private weekly assessment, subject to equivalent isolation and subscription requirements. Choose the domain provider before dispatch. Keep Fable medium as the Claude-native domain configuration.

## Rationale

Leaving either loop pinned would keep a quota workaround as a permanent default. Switching a model string alone cannot change a Claude subprocess into a Codex runner. Preserve the workstation queue, validation, file and tool limits, credential isolation and publication boundaries.

## How to reverse

Restore a specific pin by a new decision naming the affected job and the reason for its exception.
