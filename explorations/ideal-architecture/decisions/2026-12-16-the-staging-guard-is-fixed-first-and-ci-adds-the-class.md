---
type: Decision
title: "The staging guard is fixed first, and CI adds the new class"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Fix the guard, CI deploys"
  - "One-off deploy, then the fix"
  - "One-off deploy only"
recommended: "Fix the guard, CI deploys"
answer: "Fix the guard, CI deploys"
---

# The staging guard is fixed first, and CI adds the new class

I chose; the agent recommended the same.

## Question

Hosting the access model on the model's Worker adds a fourth Durable Object class, `Access.Domain`. Staging's deploy
guard refuses every change to the set of classes, so each deploy fails and staging stays on an older version. How
should staging get the class?

## Answer

Fix the guard, CI deploys. The guard learns to accept a new class while it still checks that the existing stores keep
their IDs. The normal staging deploy then adds the class with CI's own settings.

## Rationale

The fix is wanted in any case, since another hosted model is planned. A deploy from a workstation would run without
the ID checks, and a missing setting there could disconnect PostgreSQL from the model's Worker. Staging stays out of
date until the fix merges.

Rejected: a one-off deploy from a workstation with the Worker's guard off, followed by the fix or alone.

## How to reverse

A new decision. The class itself cannot be rolled back once staging has it: Cloudflare refuses a rollback past a class
change, and removing the class deletes its records.
