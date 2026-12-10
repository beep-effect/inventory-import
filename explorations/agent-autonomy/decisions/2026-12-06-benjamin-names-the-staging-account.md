---
type: Decision
title: Benjamin creates or names the staging Cloudflare account
date: 2026-12-06
state: answered
chose: benjamin
asked: dialog
decides: goals/consoles-as-code#4
options:
  - "You create or name it"
  - "Reuse production's account"
  - "Skip staging for now"
recommended: "You create or name it"
answer: "You create or name it"
---

# Benjamin creates or names the staging Cloudflare account

## Question

The staging stack needs a Cloudflare account and an Access policy in front of it. Which account?

## Answer

I chose to create or name the account myself; the agent recommended the same. Creating an account and choosing its
plan are mine. Once I name it, the agent writes the staging stack and its Access policy as code and applies them
there. Until then the staging part of step 4 waits on me.

## How to reverse

Put staging in production's account with its own Worker, D1 and Access application.
