---
type: Decision
title: "The 18 lines no lane moved are moved before the close"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Move the 18 first (Recommended)"
  - "Accept the list, close"
  - "Close, 18 to a new goal"
recommended: "Move the 18 first (Recommended)"
answer: "Move the 18 first (Recommended)"
decides: goals/schema-and-unions#11
---

**Question:** At the close, 18 kept census lines had no reason but that no lane moved them
([420-row list shown in the dialog](https://github.com/beep-effect/inventory-import/blob/5acc74268b9bac887d761168c7bda423215fa415/goals/schema-and-unions/history/2026-12-01-step-11-kept-lines.md)): catalog-contract's hand makers
still called beside `X.cases` (5, 7, 8, 10, 12), the client's `""` member key that no reader made an Option
(client 2, app-inventory 41 and 42, access-host 2), and catalog-domain's `Problem`, `Proposal` and `redoes` shapes
that catalog-web reads flat (1, 2, 106, 120, 124, 128, 132, 137, 144). Does the goal close with them kept, or move
them first?

**Answer (Benjamin, 2026-12-03, by dialog with the orchestrator):** "Move the 18 first (Recommended)". I chose to
move them before the close; the agent recommended the same.

**What follows:** One pull request a package group, each merged through the gate when green: catalog-contract's
five first, then the member key as an Option, then catalog-domain's nine once ui-grammar step 12 (catalog-web) has
merged. If the member key as an Option would change anything a person sees or anything stored, that part stops and
comes back as a question. The 15 lines left to other goals' open work stay kept as written. The close waits for the
three pull requests and stays Markdown only.
