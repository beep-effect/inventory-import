---
type: Decision
title: "The agent slice is an agent inside the product"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "An agent inside the product"
  - "Coding agents as a bounded context"
  - "Both, product first"
recommended: "An agent inside the product"
answer: "An agent inside the product"
---

# The agent slice is an agent inside the product

I chose; the agent recommended the same.

## Question

My list says "agent slice". What is it?

## Answer

A vertical slice, as `party-slice` was, for an AI agent a person of the app talks to: it reads the model, proposes
actions, and the person confirms. It is product domain, so it
[waits for the map's brief](2026-12-08-runtime-research-now-and-the-domain-after-the-brief.md). This packet
researches only what such an agent would run on.

## Rationale

The repository's own agent tooling (the record, the outcomes, the briefings and the loop) is already modelled by
the agent-metrics goals and is not what I meant.

## How to reverse

A new decision that gives the coding agents' tooling a slice of its own.
