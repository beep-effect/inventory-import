---
type: Decision
title: "Merge the packet and launch implementation separately"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
options:
  - "Approve and merge the decisions and goal packet only. Leave implementation for a separate launch"
  - "Approve and merge the packet, then execute the local migration through its acceptance checks"
  - "Open the packet PR for review and stop before merge"
recommended: "Approve and merge the decisions and goal packet only. Leave implementation for a separate launch"
answer: "Approve and merge the decisions and goal packet only. Leave implementation for a separate launch"
decides: goals/agent-routing
---

# Merge the packet and launch implementation separately

## Question

Does the migration match Benjamin’s request and where should this session stop?

## Answer

Benjamin approved the local migration as specified. Merge the decisions and [packet](../../../goals/agent-routing/SPEC.md) only. Leave the migration active for a separate launch.

## Rationale

A reviewed policy can land before changes to scheduled jobs. Immediate execution would cross the chosen boundary. Stopping at an open pull request would leave the approved decisions off main.

## How to reverse

Benjamin can launch the implementation under the [goal procedure](../../../goals/README.md#running-a-goal-with-goal).
