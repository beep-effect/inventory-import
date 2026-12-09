---
type: Decision
title: "One kit, two renderers"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "One kit, two renderers"
  - "Two separate kits"
  - "Move to effect/ui, React retires"
recommended: "One kit, two renderers"
answer: "One kit, two renderers"
---

# One kit, two renderers

I chose; the agent recommended the same.

## Question

My list says "ui-effect & ui-react". The repository has one screen kit, on React
(`packages/foundation/ui-system`), and two apps on Effect's own `effect/ui` (the taxonomy browser and the planned
documentation site). What do the two names stand for?

## Answer

The screen kit's components exist once as a description (tokens, words, states) and are drawn twice: by a package
on `effect/ui` and by a package on React. Whether that can be done, and at what cost, is question 6 of this
packet. Nothing is built now.

## Rationale

Two separate kits are simpler and every component is written twice. Moving the product's screens to `effect/ui`
and retiring React is the largest change, on a module Effect 4.2 marks unstable. A builder whose apps have a
flexible screen layer needs the same split between what a component is and what draws it.

## How to reverse

A new decision that picks one of the other two. No code depends on this one yet.
