---
type: Decision
title: "Confirm the GitHub stack's apply stays held for Benjamin"
date: 2026-12-14
state: answered
decides: goals/preview-agent-access#1
chose: benjamin
asked: dialog
options:
  - "Hold it for me"
  - "Agent applies it now"
  - "Never through the stack"
recommended: "Hold it for me"
answer: "Hold it for me"
confirms:
  - "goals/preview-agent-access/decisions/2026-12-13-the-github-stack-apply-is-held-for-benjamin"
---

# Confirm the GitHub stack's apply stays held for Benjamin

I chose; the agent recommended the same. It confirms the orchestrator's delegated choice of 2026-12-13.

## Question

`PREVIEW_AGENT_TOKEN_ID` is set by hand on the GitHub `preview` environment, and `packages/infra/src/GitHub.stack.ts`
now declares the same secret. The apply has never run. What should happen to it?

## Answer

Hold it for me. The GitHub stack apply stays held for me to review and run myself.

## Rationale

The secret already works on `preview`, so nothing waits on applying the stack. Applying `GitHub.stack.ts` touches every
GitHub environment, ruleset and secret the stack manages, so I want to review its plan and run the apply myself rather
than letting an agent run it or removing the declaration from the stack.

## How to reverse

Record a new decision to apply the GitHub stack or remove the `PREVIEW_AGENT_TOKEN_ID` declaration.
