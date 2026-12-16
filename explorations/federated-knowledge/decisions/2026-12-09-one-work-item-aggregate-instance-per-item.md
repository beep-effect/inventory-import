---
type: Decision
title: "One WorkItem aggregate instance per item"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "One instance per item"
  - "One instance per scope"
  - "Two aggregates and Decision"
recommended: "One instance per item"
answer: "One instance per item"
---

# One WorkItem aggregate instance per item

I chose; the agent recommended the same.

## Question

When I accept proposal P2 on `goals/x#3`, the proposal's status and the new publication version must commit together. What is the consistency boundary of one acceptance?

## Answer

One aggregate instance per work item. It holds that item's proposals and its publication, and an acceptance commits in its one Durable Object. Lists across items come from a View; there is no scope-wide order. The documents' Journal, CommandReceipt, OutboxEntry, ProjectionCheckpoint and event position are not built.

## Rationale

The sceptics confirmed from the installed source that one instance commits events, state, receipt and outbox atomically ([report 07](../research/07-the-lanes-merged-and-checked.md), section 4.1). One instance for a whole scope puts every write on one writer and makes splitting a scope a migration. Two aggregates joined by a `Domain.Decision`, as the documents have it, has the weakest retry behaviour that was checked: a resend skips decide with no reuse check, and a lost race fails after about 20 seconds.

## How to reverse

A new decision, taken before goal 1's aggregate is written; after it, a change of boundary is a migration of streams. A goal 1 fixture that asks `ListOpenBlockers` at a cutoff is the test that would show a scope order is needed.
