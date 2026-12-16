---
type: Decision
title: "The GitHub stack's apply is held for Benjamin"
date: 2026-12-13
state: answered
decides: goals/preview-agent-access#1
chose: orchestrator
asked: delegated
options:
  - "Hold it for me"
  - "Agent applies it now"
  - "Never through the stack"
recommended: "Hold it for me"
answer: "Hold it for me"
---

# The GitHub stack's apply is held for Benjamin

The orchestrator chose; the agent recommended the same. Benjamin delegated the choice while he is away (to about
2026-12-14).

## Question

Step 1 set the agents' Access token id, `PREVIEW_AGENT_TOKEN_ID`, directly on the GitHub `preview` environment, and the
repository's stack (`packages/infra/src/GitHub.stack.ts`) now declares the same secret. Is the stack applied now?

## Answer

No. Benjamin applies it when he is back, after reading its plan; it should declare the same secret with the same
value.

## Rationale

The secret works as set (step 2's [history](../history/2026-12-13-step-2-the-policy-on-a-preview.md)), so nothing
waits on the apply. The apply touches every GitHub environment, ruleset and secret the stack owns, not only this one,
and it is on his list while he is away.

Rejected: an agent applies it now (a change to all the repository's GitHub settings on a delegated call); never
through the stack (leaves a console setting the stack does not know).

## How to reverse

A new decision of Benjamin's to apply it, or to remove the declaration.
