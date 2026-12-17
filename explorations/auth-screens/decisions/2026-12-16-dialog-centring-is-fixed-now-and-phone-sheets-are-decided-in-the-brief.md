---
type: Decision
title: "Dialog centring is fixed now; phone sheets are decided with the brief"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Fix now, sheets here"
  - "Fix with sheets in goal"
  - "Centre everywhere"
recommended: "Fix now, sheets here"
answer: "Fix now, sheets here"
---

## Question

Every dialog opens in the top-left corner since the ui-sdk move: Tailwind's reset sets `margin: 0`, and the popup's centring relies on `margin: auto` ([report 09](../research/09-claims-checked.md)). What happens, and is a dialog a bottom sheet on a phone?

## Answer

Benjamin chose "Fix now, sheets here"; the agent recommended the same. The centring is fixed in the kit as its own commit in this exploration's pull request, seen on screen. Whether a dialog is a bottom sheet on a phone is decided with the brief.

## Rationale

- It is a fault of every dialog in the app, with a known cause, and needs no auth decision.
- Rejected, fixing it inside the goal: every dialog stays broken until the goal lands.
- Rejected, never sheets: decided before the brief has weighed it.

## How to reverse

A new decision.
