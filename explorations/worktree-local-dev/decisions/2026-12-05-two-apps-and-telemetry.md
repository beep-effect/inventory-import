---
type: Decision
title: The first goal covers both apps, local previews and telemetry
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - Both apps and telemetry
  - Inventory and telemetry
  - Service framework first
recommended: Both apps and telemetry
answer: Both apps and telemetry
---

# The first goal covers both apps, local previews and telemetry

## Question

How much should the first implementation goal deliver before the local-development default is usable?

## Answer

Benjamin chose “Both apps and telemetry.” Prove Inventory and private Grafana concurrently in two worktrees, give Taxonomy and local previews named URLs, and document how to add the next Docker service.

## Rationale

Deferring Taxonomy would leave two different defaults. Building a general service framework before seeing a second Docker dependency would commit the project to an abstraction with one example.

## How to reverse

A later decision can split the rollout or extend the implementation when a second dependency supplies its requirements.
