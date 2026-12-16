---
type: Decision
title: The production HTTPS redirect is added as code, and Benjamin approves its apply
date: 2026-12-06
state: answered
chose: benjamin
asked: dialog
decides: goals/consoles-as-code#4
options:
  - "I add it, you approve the apply"
  - "Leave it as is"
recommended: "I add it, you approve the apply"
answer: "I add it, you approve the apply"
governs:
  - packages/infra/src/Inventory.stack.ts#httpsRedirect
---

# The production HTTPS redirect is added as code, and Benjamin approves its apply

## Question

Production does not redirect plain HTTP to HTTPS. Should the redirect go into the production stack as code?

## Answer

I chose to have the agent add the redirect rule to the stack in a pull request; the agent recommended the same. The
production apply stays mine: the agent asks me before it runs. Visitors are only redirected to the HTTPS address.

## How to reverse

Remove the rule from the stack and apply it again, with my approval.
