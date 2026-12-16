---
type: Decision
title: Stale GitHub stack records are removed and the live resources re-adopted
date: 2026-12-06
state: answered
chose: benjamin
asked: dialog
decides: goals/consoles-as-code#3
options:
  - "State rm, then re-adopt"
  - "Leave #1157 open"
  - "Recreate the resources"
recommended: "State rm, then re-adopt"
answer: "State rm, then re-adopt"
---

# Stale GitHub stack records are removed and the live resources re-adopted

## Question

The GitHub stack's Alchemy state holds stale replacement records (issue #1157), so its next apply would try to
recreate resources that already exist. How are they cleared?

## Answer

I chose to remove the stale records with `alchemy state rm` and re-adopt the live resources; the agent recommended the
same. Nothing on GitHub is deleted: only the stack's own bookkeeping changes.

## How to reverse

Restore the state from before the removal and let the apply replace the resources, which needs my approval because it
deletes live settings.
