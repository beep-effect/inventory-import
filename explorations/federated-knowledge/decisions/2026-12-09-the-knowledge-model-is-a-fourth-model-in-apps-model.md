---
type: Decision
title: "The knowledge model is a fourth model in apps/model"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Fourth model in apps/model"
  - "Its own model Worker"
  - "Inside apps/knowledge"
recommended: "Fourth model in apps/model"
answer: "Fourth model in apps/model"
governs:
  - apps/model/src/Knowledge.host.ts
---

# The knowledge model is a fourth model in apps/model

I chose; the agent recommended the same.

## Question

Where does the knowledge model run? `apps/model` already hosts three models (Usage, Usernames, Catalog) and keeps command receipts forever.

## Answer

In `apps/model`, as its fourth model. `apps/knowledge` becomes a screens Worker that reaches it over a service binding.

## Rationale

It inherits the runtime and the receipts kept forever, and goal 2 can prove the CLI surface before `apps/knowledge` exists, as I decided. Its own Worker is one more deploy that must set receipt retention itself. Inside `apps/knowledge` the host would arrive with the app, against that order. Not checked: whether a model registered later inherits the forever retention ([report 07](../research/07-the-lanes-merged-and-checked.md), section 4.3).

## How to reverse

A new decision that moves the model to its own Worker; the streams move with their Durable Object namespace, which is a migration.
