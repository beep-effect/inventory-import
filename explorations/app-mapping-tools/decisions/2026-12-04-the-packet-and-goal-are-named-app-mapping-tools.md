---
type: Decision
title: "The packet and goal are named app-mapping-tools"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "app-mapping-tools"
  - "product-mapping"
  - "app-map"
recommended: "app-mapping-tools"
answer: "app-mapping-tools"
---

# The packet and goal are named app-mapping-tools

## Question

What are this packet and its goal called?

## Answer

Benjamin chose; the agent recommended the same. `explorations/app-mapping-tools` and `goals/app-mapping-tools`;
the package is `@beep/app-map` and its commands are `bun run beep map <verb>`.

## Rationale

- product-mapping: reads as a whole product where the tools take one app at a time.
- app-map: one word for the packet, goal, package and command group, and harder to search for.

## How to reverse

Rename the two folders before the goal's first pull request merges; after that a rename moves every link.
