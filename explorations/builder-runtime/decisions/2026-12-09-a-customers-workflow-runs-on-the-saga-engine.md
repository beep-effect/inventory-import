---
type: Decision
title: "A customer's workflow runs on the saga engine"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "On the saga engine"
  - "Cloudflare Dynamic Workflows"
  - "The owning object's alarm"
recommended: "On the saga engine"
answer: "On the saga engine"
---

# A customer's workflow runs on the saga engine

I chose; the agent recommended the same.

## Question

For an app builder: where does a workflow that a customer defined run? Its form is
[a schema transition table](2026-12-09-a-customers-workflow-is-a-schema-transition-table.md) run by one fixed
reducer.

Checked on 2026-12-09: a Durable Object holds one alarm at a time. The Dynamic Workflows package is at 0.1.1, with
two releases, both of 2026-04-30.

## Answer

The reducer steps a customer's workflow as an Effect workflow on the same engine as
[the platform's sagas](2026-12-09-sagas-stay-on-alchemys-engine.md). There is one engine to run, test and observe.

## Rationale

Cloudflare Dynamic Workflows would keep a tenant's workflow apart from the platform's sagas, on a package with two
releases. Stepping from the owning object's alarm needs no engine, and an object has one alarm, so two timers on one
record would share it.

## How to reverse

A new decision that names another place. The workflow is data, so it does not change with where it runs.
