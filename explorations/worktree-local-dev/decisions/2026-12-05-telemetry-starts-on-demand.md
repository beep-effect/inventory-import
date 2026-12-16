---
type: Decision
title: A worktree starts its own telemetry on demand
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - Start on demand
  - Start with dev
recommended: Start on demand
answer: Start on demand
---

# A worktree starts its own telemetry on demand

## Question

What should happen to private telemetry when an agent starts an ordinary worktree dev session?

## Answer

Benjamin chose “Start on demand.” Ordinary development works without Docker. One explicit command starts the checkout’s Grafana and collector and wires its app to that collector.

## Rationale

Starting telemetry with every app would make traces immediately available, but each active checkout would require Docker and consume the resources of an LGTM container.

## How to reverse

Change the default startup command and its documented Docker requirement.
