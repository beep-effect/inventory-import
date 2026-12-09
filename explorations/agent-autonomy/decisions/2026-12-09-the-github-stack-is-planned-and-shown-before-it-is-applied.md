---
type: Decision
title: The GitHub stack is planned and shown to Benjamin before it is applied
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/consoles-as-code#3
options:
  - "Plan it, show me first"
  - "Apply it now"
  - "Keep holding"
recommended: "Plan it, show me first"
answer: "Plan it, show me first"
---

# The GitHub stack is planned and shown to Benjamin before it is applied

## Question

`packages/infra/src/GitHub.stack.ts` declares the repository's environments, rulesets, branch settings and cache
settings. It is on `main` and has never been applied. Should the agent apply it now?

## Answer

I chose to see the plan first; the agent recommended the same. The agent runs a dry-run plan of the GitHub stack and
shows me what it would create, change or delete. Nothing is applied until I approve that plan.

## How to reverse

Apply the stack without a shown plan, or keep holding it.
