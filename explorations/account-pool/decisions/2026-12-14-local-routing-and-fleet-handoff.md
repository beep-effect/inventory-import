---
type: Decision
title: "Prove launches here and hand off fleet work"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
options:
  - "Inventory-import plus a documented fleet handoff. Prove local routing and leave live failover unchanged"
  - "Inventory-import only. Exclude fleet planning and leave live failover unchanged"
  - "End to end. Include beep-effect doctrine and enrollment, T3 changes as needed, and Antigravity and failover proof on all five machines"
recommended: "Inventory-import plus a documented fleet handoff. Prove local routing and leave live failover unchanged"
answer: "Inventory-import plus a documented fleet handoff. Prove local routing and leave live failover unchanged"
decides: goals/agent-routing
---

# Prove launches here and hand off fleet work

## Question

Which repositories and machines must the migration cover?

## Answer

Migrate inventory-import’s launch defaults, skills and guidance. Document what beep-effect and the T3 Code fork would need to change across the five machines. Leave live settings, enrollment, remote installations and both external repositories untouched.

## Rationale

A local-only change without a handoff could make the guides promise recovery the server cannot deliver. End-to-end rollout would couple this goal to fleet access and a separate release.

## How to reverse

Open a separately authorized rollout with enrollment, server behavior and rollback proof for each host.
