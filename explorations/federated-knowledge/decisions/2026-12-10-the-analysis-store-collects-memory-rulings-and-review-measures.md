---
type: Decision
title: "The analysis store first collects memory, rulings and review measures"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Memory, rulings and review measures"
  - "Everything, transcripts too"
  - "Memory only"
recommended: "Memory, rulings and review measures"
answer: "Memory, rulings and review measures"
---

# The analysis store first collects memory, rulings and review measures

I chose; the agent recommended the same.

## Question

What does [the DuckDB analysis store](2026-12-10-agent-memory-is-collected-for-analysis.md) collect in its first
version?

## Answer

Memory versions, every proposal and ruling event, and the review timings (time to a ruling, queue length).
Session transcripts and agent traces are added when a question needs them.

## Rationale

This is enough to answer the two questions I asked: whether a gate helps, and what it costs in a person's
minutes.

## Rejected options

- **Everything, transcripts too**: the largest volume, and transcripts can hold material that must stay out of
  the repository and out of shared stores.
- **Memory only**: cannot answer what review costs.

## How to reverse

A new decision that adds transcripts or traces, naming the question that needs them.
