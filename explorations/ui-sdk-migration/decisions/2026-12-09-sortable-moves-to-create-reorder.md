---
type: Decision
title: "The sortable list moves to ui-sdk's createReorder"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep dnd-kit for now"
  - "Port to createReorder"
recommended: "Keep dnd-kit for now"
answer: "Port to createReorder"
---

# The sortable list moves to ui-sdk's createReorder

## Question

`sortable` (used by the data-table sort menu) is built on four `@dnd-kit` packages. ui-sdk ships `createReorder`, marked stable. Does this pull request keep dnd-kit or port the list?

## Answer

Port to createReorder.

## Rationale

I chose against the recommendation. The agent recommended keeping dnd-kit to keep the pull request smaller. I chose to port it: `sortable` becomes a primitive built with `definePrimitive` and `createParts` on `createReorder` (drag with a threshold, keyboard pick-up, a handle, announcements), and the four `@dnd-kit` packages leave the repository ([report 02](../research/02-ui-sdk-api-and-component-map.md), 2.4 and 3).

## How to reverse it

A new answered decision in this folder that supersedes this one, before the migration's pull request merges; after it,
a follow-up pull request.
