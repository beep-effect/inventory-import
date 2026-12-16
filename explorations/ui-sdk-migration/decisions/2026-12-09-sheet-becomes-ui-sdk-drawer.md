---
type: Decision
title: "Sheet becomes ui-sdk's Drawer"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Dialog styled to an edge"
  - "ui-sdk Drawer"
recommended: "Dialog styled to an edge"
answer: "ui-sdk Drawer"
---

# Sheet becomes ui-sdk's Drawer

## Question

ui-sdk has no Sheet. Ours is a Radix Dialog with side variants, also used by the sidebar on phones. Does it become a Dialog styled to an edge or ui-sdk's `Drawer`?

## Answer

ui-sdk Drawer.

## Rationale

I chose against the recommendation. The agent recommended a Dialog styled to an edge, which keeps today's behaviour with no drag. I chose ui-sdk's `Drawer` (`side` left, right, top, bottom, start or end): it adds swipe to close and snap points, and positions its content itself, so the wrapper's side and size classes are rewritten to the drawer's and what a person sees on a phone changes ([report 02](../research/02-ui-sdk-api-and-component-map.md), 2.2). `drawer` (today on vaul) moves to the same part.

## How to reverse it

A new answered decision in this folder that supersedes this one, before the migration's pull request merges; after it,
a follow-up pull request.
