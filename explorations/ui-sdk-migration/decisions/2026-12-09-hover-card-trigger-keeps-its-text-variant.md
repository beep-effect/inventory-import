---
type: Decision
title: "HoverCardTrigger keeps its text variant"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep, add to contract"
  - "Drop it"
recommended: "Keep, add to contract"
answer: "Keep, add to contract"
decides: goals/ui-sdk-migration#19
---

# HoverCardTrigger keeps its text variant

## Question

While fixing the pull request's checks, `HoverCardTrigger` gained `variant="text"`: a trigger drawn as text, cut to one
line, with the focus ring a keyboard user sees. `CutText` uses it. It was not in `CONTRACT.md`. Keep it and add it to
the contract, or drop it and style `CutText` with a plain wrapper?

## Answer

Keep, add to contract.

## Rationale

I chose; the agent recommended the same. A variant is the design lint's own way to style a trigger, and the contract
lists it from now on.

## How to reverse it

A new answered decision in this folder that supersedes this one.
