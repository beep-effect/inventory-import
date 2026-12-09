---
type: Decision
title: "The components nothing imports are ported too"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Delete them"
  - "Port them all"
recommended: "Delete them"
answer: "Port them all"
---

# The components nothing imports are ported too

## Question

The census found 18 to 19 vendored components that no file imports (accordion, tabs, carousel, chart, combobox, menubar, context-menu, navigation-menu, input-otp, resizable, pagination, tour, action-bar, message-scroller and others; [report 03](../research/03-repository-census.md), section 1). Does the one pull request delete them or port them?

## Answer

Port them all.

## Rationale

I chose against the recommendation. The agent recommended deleting them for a faster pull request (about 7,000 fewer lines to port), with their dependencies going with them. I chose to port them all: the kit stays whole, as `docs/ui.md` has it ("shadcn, all installed"), now on ui-sdk. Each is ported to the ui-sdk equivalent [report 02](../research/02-ui-sdk-api-and-component-map.md) names; `chart` keeps recharts, which ui-sdk has no part for.

## How to reverse it

A new answered decision in this folder that supersedes this one, before the migration's pull request merges; after it,
a follow-up pull request.
